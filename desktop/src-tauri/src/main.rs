// 창 없이 트레이에서만 돈다. 윈도우에서 콘솔 창이 뜨지 않게
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod classify;
mod server;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, RunEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;

fn main() {
    let shared = server::Shared::default();
    server::spawn(shared.clone());
    let paused = Arc::new(AtomicBool::new(false));

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_opener::init())
        .setup({
            let paused = paused.clone();
            move |app| {
                // 맥: Dock 에 아이콘 없이 메뉴 막대에만
                #[cfg(target_os = "macos")]
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);

                let cfg_path = app.path().app_config_dir()?.join("apps.json");
                let status = MenuItem::with_id(app, "status", "확인 중…", false, None::<&str>)?;
                let pause = CheckMenuItem::with_id(app, "pause", "잠시 끄기", true, false, None::<&str>)?;
                let auto_on = app.autolaunch().is_enabled().unwrap_or(false);
                let autostart = CheckMenuItem::with_id(app, "autostart", "컴퓨터 켜면 자동 실행", true, auto_on, None::<&str>)?;
                let edit = MenuItem::with_id(app, "edit", "앱 목록 편집…", true, None::<&str>)?;
                let quit = MenuItem::with_id(app, "quit", "끝내기", true, None::<&str>)?;
                let sep1 = PredefinedMenuItem::separator(app)?;
                let sep2 = PredefinedMenuItem::separator(app)?;
                let menu = Menu::with_items(app, &[&status, &sep1, &pause, &autostart, &edit, &sep2, &quit])?;

                let edit_path = cfg_path.clone();
                let paused_menu = paused.clone();
                TrayIconBuilder::with_id("main")
                    .icon(app.default_window_icon().cloned().expect("아이콘"))
                    .tooltip("Doit 도우미")
                    .menu(&menu)
                    .on_menu_event(move |app, ev| match ev.id().as_ref() {
                        "pause" => {
                            let v = !paused_menu.load(Ordering::Relaxed);
                            paused_menu.store(v, Ordering::Relaxed);
                        }
                        "autostart" => {
                            let al = app.autolaunch();
                            let _ = if al.is_enabled().unwrap_or(false) { al.disable() } else { al.enable() };
                        }
                        "edit" => {
                            let _ = app.opener().open_path(edit_path.to_string_lossy(), None::<&str>);
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .build(app)?;

                // 1초마다 맨 앞 앱을 보고 종류만 바꿔 둔다
                let shared = shared.clone();
                let paused = paused.clone();
                std::thread::spawn(move || {
                    let mut cls = classify::Classifier::new(&cfg_path);
                    let mut last = String::new();
                    loop {
                        let (name, cat) = if paused.load(Ordering::Relaxed) {
                            ("꺼 둠".to_string(), classify::Cat::Other)
                        } else {
                            match active_win_pos_rs::get_active_window() {
                                Ok(w) => {
                                    let c = cls.classify(&w.app_name);
                                    (w.app_name, c)
                                }
                                Err(_) => (String::new(), classify::Cat::Other),
                            }
                        };
                        shared.set(cat.as_str());
                        let text = if name.is_empty() { cat.label().to_string() } else { format!("{name} · {}", cat.label()) };
                        if text != last {
                            let _ = status.set_text(&text);
                            last = text;
                        }
                        std::thread::sleep(Duration::from_secs(1));
                    }
                });
                Ok(())
            }
        })
        .build(tauri::generate_context!())
        .expect("Doit 도우미를 시작하지 못했어요");

    // 창이 없으니, 창이 다 닫혔다는 이유로 꺼지지 않게
    app.run(|_, ev| {
        if let RunEvent::ExitRequested { api, code: None, .. } = ev {
            api.prevent_exit();
        }
    });
}
