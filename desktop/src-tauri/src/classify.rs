//! 앱 이름 → 'work' | 'play' | 'other' | 'browser'
//! 브라우저는 탭마다 다르니 판단을 크롬 확장 프로그램(또는 Doit 탭이 보이는지)에 맡긴다.

use serde::{Deserialize, Serialize};
use std::{fs, path::Path, time::SystemTime};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Cat {
    Work,
    Play,
    Other,
    Browser,
}

impl Cat {
    pub fn as_str(self) -> &'static str {
        match self {
            Cat::Work => "work",
            Cat::Play => "play",
            Cat::Other => "other",
            Cat::Browser => "browser",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Cat::Work => "작업",
            Cat::Play => "딴짓",
            Cat::Other => "기타",
            Cat::Browser => "브라우저",
        }
    }
}

const WORK: &[&str] = &[
    "code", "visual studio code", "cursor", "windsurf", "zed", "sublime text", "intellij idea", "pycharm",
    "webstorm", "clion", "goland", "rider", "datagrip", "android studio", "fleet", "xcode", "eclipse",
    "visual studio", "terminal", "iterm2", "warp", "ghostty", "alacritty", "kitty", "wezterm",
    "windows terminal", "powershell", "cmd", "figma", "notion", "obsidian", "postman", "insomnia", "docker desktop",
    "github desktop", "sourcetree", "fork", "unity", "unity hub", "godot", "blender", "tableplus", "dbeaver",
    "simulator", "preview", "pages", "keynote", "numbers", "microsoft word", "microsoft excel",
    "microsoft powerpoint", "hwp", "한글", "goodnotes", "anki", "claude",
];

const PLAY: &[&str] = &[
    "discord", "steam", "steamwebhelper", "league of legends", "leagueclient", "riot client", "valorant",
    "battle.net", "overwatch", "minecraft", "roblox", "robloxplayer", "maplestory", "lostark", "lost ark",
    "fc online", "genshin impact", "netflix", "epic games launcher", "tv", "twitch",
];

/// 브라우저: 탭이 무엇인지는 확장 프로그램이 안다
const BROWSER: &[&str] = &[
    "google chrome", "chrome", "safari", "arc", "microsoft edge", "msedge", "firefox", "whale", "naver whale",
    "brave browser", "brave", "opera", "vivaldi", "chromium",
];

#[derive(Default, Serialize, Deserialize)]
pub struct UserLists {
    #[serde(default)]
    pub work: Vec<String>,
    #[serde(default)]
    pub play: Vec<String>,
}

/// 사용자 목록 파일 (트레이 메뉴 "앱 목록 편집"으로 연다). 바뀌면 다시 읽는다
pub struct Classifier {
    path: std::path::PathBuf,
    stamp: Option<SystemTime>,
    user: UserLists,
}

impl Classifier {
    pub fn new(path: &Path) -> Self {
        if !path.exists() {
            if let Some(dir) = path.parent() {
                let _ = fs::create_dir_all(dir);
            }
            let sample = "{\n  \"work\": [\"여기에 작업 앱 이름\"],\n  \"play\": [\"여기에 딴짓 앱 이름\"]\n}\n";
            let _ = fs::write(path, sample);
        }
        let mut c = Classifier { path: path.to_path_buf(), stamp: None, user: UserLists::default() };
        c.reload();
        c
    }

    fn reload(&mut self) {
        let stamp = fs::metadata(&self.path).and_then(|m| m.modified()).ok();
        if stamp == self.stamp {
            return;
        }
        self.stamp = stamp;
        self.user = fs::read_to_string(&self.path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
    }

    pub fn classify(&mut self, app_name: &str) -> Cat {
        self.reload();
        classify_with(app_name, &self.user)
    }
}

fn norm(s: &str) -> String {
    s.trim().trim_end_matches(".exe").trim_end_matches(".app").to_lowercase()
}

pub fn classify_with(app_name: &str, user: &UserLists) -> Cat {
    let n = norm(app_name);
    if n.is_empty() {
        return Cat::Other;
    }
    let hit = |list: &[String]| list.iter().any(|x| norm(x) == n);
    // 사용자가 직접 넣은 건 기본 목록보다 먼저 (딴짓 > 작업)
    if hit(&user.play) {
        return Cat::Play;
    }
    if hit(&user.work) {
        return Cat::Work;
    }
    if BROWSER.iter().any(|b| *b == n) {
        return Cat::Browser;
    }
    if PLAY.iter().any(|b| *b == n) {
        return Cat::Play;
    }
    if WORK.iter().any(|b| *b == n) || n.starts_with("intellij") || n.starts_with("jetbrains") {
        return Cat::Work;
    }
    Cat::Other
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn defaults() {
        let u = UserLists::default();
        assert_eq!(classify_with("Code", &u), Cat::Work);
        assert_eq!(classify_with("IntelliJ IDEA Ultimate", &u), Cat::Work);
        assert_eq!(classify_with("Discord", &u), Cat::Play);
        assert_eq!(classify_with("Google Chrome", &u), Cat::Browser);
        assert_eq!(classify_with("Discord.exe", &u), Cat::Play);
        assert_eq!(classify_with("Finder", &u), Cat::Other);
    }
    #[test]
    fn user_lists_win() {
        let u = UserLists { work: vec!["Discord".into()], play: vec!["Code".into()] };
        assert_eq!(classify_with("Code", &u), Cat::Play);
        assert_eq!(classify_with("Discord", &u), Cat::Work);
    }
}
