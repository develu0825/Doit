//! 127.0.0.1 에서 Doit 페이지에게 지금 앱 종류만 알려 주는 아주 작은 HTTP 서버.
//! - GET /state  → {"cat":"work"}
//! - GET /events → Server-Sent Events: 바뀔 때마다 (+15초마다) 보낸다. 숨겨진 탭에서도 바로 받는다
//! 앱 이름·창 제목은 보내지 않는다. Doit 주소(localhost, *.web.app, *.firebaseapp.com)만 읽을 수 있다.

use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;

pub const PORT: u16 = 47613;

#[derive(Default)]
struct Inner {
    cat: &'static str,
    version: u64,
}

#[derive(Clone, Default)]
pub struct Shared(Arc<(Mutex<Inner>, Condvar)>);

impl Shared {
    pub fn set(&self, cat: &'static str) {
        let (m, cv) = &*self.0;
        let mut g = m.lock().unwrap();
        if g.cat != cat {
            g.cat = cat;
            g.version += 1;
            cv.notify_all();
        }
    }
    fn get(&self) -> (&'static str, u64) {
        let g = self.0 .0.lock().unwrap();
        (if g.cat.is_empty() { "other" } else { g.cat }, g.version)
    }
    /// 바뀌거나 timeout 이 지나면 돌아온다
    fn wait_change(&self, seen: u64, timeout: Duration) -> (&'static str, u64) {
        let (m, cv) = &*self.0;
        let g = m.lock().unwrap();
        let (g, _) = cv.wait_timeout_while(g, timeout, |g| g.version == seen).unwrap();
        (if g.cat.is_empty() { "other" } else { g.cat }, g.version)
    }
}

pub fn allowed_origin(origin: &str) -> bool {
    let rest = match origin.strip_prefix("https://").or_else(|| origin.strip_prefix("http://")) {
        Some(r) => r,
        None => return false,
    };
    let host = rest.split(':').next().unwrap_or("");
    host == "localhost" || host == "127.0.0.1" || host.ends_with(".web.app") || host.ends_with(".firebaseapp.com")
}

pub fn spawn(shared: Shared) {
    thread::spawn(move || {
        let listener = match TcpListener::bind(("127.0.0.1", PORT)) {
            Ok(l) => l,
            Err(e) => {
                eprintln!("포트 {PORT} 를 열 수 없어요 (이미 실행 중?): {e}");
                return;
            }
        };
        for stream in listener.incoming().flatten() {
            let s = shared.clone();
            thread::spawn(move || {
                let _ = handle(stream, s);
            });
        }
    });
}

fn handle(mut stream: TcpStream, shared: Shared) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    reader.read_line(&mut line)?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("").to_string();
    let mut origin = String::new();
    loop {
        let mut h = String::new();
        if reader.read_line(&mut h)? == 0 || h == "\r\n" || h == "\n" {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            if k.eq_ignore_ascii_case("origin") {
                origin = v.trim().to_string();
            }
        }
    }
    if !allowed_origin(&origin) {
        return stream.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    }
    let cors = format!(
        "Access-Control-Allow-Origin: {origin}\r\nVary: Origin\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Allow-Methods: GET\r\n"
    );
    match (method.as_str(), path.as_str()) {
        ("OPTIONS", _) => stream.write_all(format!("HTTP/1.1 204 No Content\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n").as_bytes()),
        ("GET", "/state") => {
            let body = format!("{{\"cat\":\"{}\"}}", shared.get().0);
            stream.write_all(
                format!("HTTP/1.1 200 OK\r\n{cors}Content-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len())
                    .as_bytes(),
            )
        }
        ("GET", "/events") => {
            stream.set_read_timeout(None)?;
            stream.write_all(format!("HTTP/1.1 200 OK\r\n{cors}Content-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: keep-alive\r\n\r\n").as_bytes())?;
            let (mut cat, mut ver) = shared.get();
            loop {
                stream.write_all(format!("data: {{\"cat\":\"{cat}\"}}\n\n").as_bytes())?;
                stream.flush()?;
                (cat, ver) = shared.wait_change(ver, Duration::from_secs(15));
            }
        }
        _ => stream.write_all(format!("HTTP/1.1 404 Not Found\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n").as_bytes()),
    }
}

#[cfg(test)]
mod tests {
    use super::allowed_origin;
    #[test]
    fn origins() {
        assert!(allowed_origin("http://localhost:5173"));
        assert!(allowed_origin("https://doit-123.web.app"));
        assert!(!allowed_origin("https://evil.com"));
        assert!(!allowed_origin("https://web.app.evil.com"));
        assert!(!allowed_origin(""));
    }
}
