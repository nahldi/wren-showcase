                                                                                                                                                                                                       




























use serde_json::{json, Value};
use std::sync::OnceLock;
use tauri::Emitter;

static TOKEN: OnceLock<String> = OnceLock::new();

                                                                                    
                                                                             
static HOLD_OPENS_UNTIL: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);

                                                                                                                                                                           


pub const HOLD_OPENS_MS: i64 = 15 * 60_000;

fn clock_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

                                                                
fn hold_is_on(until: i64, now: i64) -> bool {
    until > 0 && now < until
}

                                                                                           
                                                                                   
pub fn opens_held() -> bool {
    on() && hold_is_on(HOLD_OPENS_UNTIL.load(std::sync::atomic::Ordering::SeqCst), clock_ms())
}

#[cfg(test)]
mod hold_opens_tests {
    use super::{hold_is_on, HOLD_OPENS_MS};

    #[test]
    fn a_hold_lapses_on_its_own() {
        let set = 1_000_000;
        let until = set + HOLD_OPENS_MS;
        assert!(hold_is_on(until, set));
        assert!(hold_is_on(until, until - 1));
        assert!(!hold_is_on(until, until), "held at the moment it lapses");
        assert!(!hold_is_on(until, until + 60_000));
        assert!(!hold_is_on(0, set), "never set reads as held");
    }
}

                                                                                             
                                              
pub const METHODS: [&str; 6] = [
    "Runtime.evaluate",
    "Input.dispatchMouseEvent",
    "Input.dispatchKeyEvent",
    "Input.insertText",
    "Page.captureScreenshot",
    "Emulation.setFocusEmulationEnabled",
];

fn info_path() -> std::path::PathBuf {
    crate::paths::data_dir().join("test-channel.json")
}

                                                                              
pub fn init() {
    if std::env::var("WREN_TEST_CHANNEL").ok().as_deref() != Some("1") {
        return;
    }
    let token = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
    let _ = TOKEN.set(token.clone());
    let info = json!({"token": token, "pid": std::process::id()});
    let _ = crate::paths::write_atomic(&info_path(), serde_json::to_vec_pretty(&info).unwrap_or_default().as_slice());
    crate::log::info("testchan", "agent test channel on (launched with WREN_TEST_CHANNEL=1)");
}

pub fn shutdown() {
    if TOKEN.get().is_some() {
        let _ = std::fs::remove_file(info_path());
    }
}

                                                                                                                                      



static STAGE: parking_lot::Mutex<Option<crate::cursor::Monitor>> = parking_lot::Mutex::new(None);

pub fn stage() -> Option<crate::cursor::Monitor> {
    *STAGE.lock()
}

                                                           
pub fn on() -> bool {
    TOKEN.get().is_some()
}

                                                                                
pub fn token_ok(given: &str) -> bool {
    match TOKEN.get() {
        Some(t) => t.len() == given.len() && t.bytes().zip(given.bytes()).fold(0u8, |a, (x, y)| a | (x ^ y)) == 0,
        None => false,
    }
}

                                                                                               
                    
pub fn off_screen_spot() -> (i32, i32) {
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN};
    unsafe {
        let right = GetSystemMetrics(SM_XVIRTUALSCREEN) + GetSystemMetrics(SM_CXVIRTUALSCREEN);
        (right + 200, GetSystemMetrics(SM_YVIRTUALSCREEN) + 40)
    }
}

                                                                                                                           




pub fn place_off_screen(w: &tauri::WebviewWindow) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOSIZE};
    let Ok(h) = w.hwnd() else { return false };
    let (x, y) = off_screen_spot();
    unsafe {
        let _ = SetWindowPos(HWND(h.0 as *mut _), Some(HWND_BOTTOM), x, y, 0, 0, SWP_NOACTIVATE | SWP_NOSIZE);
    }
    off_every_screen(w, "placed")
}

                                                                                             
                                                                                                 
                                                                                             
pub fn off_every_screen(w: &tauri::WebviewWindow, when: &str) -> bool {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, GetWindowRect, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN};
    let Ok(h) = w.hwnd() else { return false };
    unsafe {
        let (vx, vy) = (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN));
        let (vw, vh) = (GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN));
        let mut r = RECT::default();
        if GetWindowRect(HWND(h.0 as *mut _), &mut r).is_err() {
            return false;
        }
        let off = r.left >= vx + vw || r.right <= vx || r.top >= vy + vh || r.bottom <= vy;
        crate::log::info("testchan", format!("{} {when}: {},{} to {},{} (desktop {vx},{vy} {vw}x{vh}); off every screen: {off}", if w.label() == "panel" { "quiet panel" } else { w.label() }, r.left, r.top, r.right, r.bottom));
        off
    }
}

                                                           
pub fn hide(w: &tauri::WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE};
    if let Ok(h) = w.hwnd() {
        unsafe {
            let _ = ShowWindow(HWND(h.0 as *mut _), SW_HIDE);
        }
    }
}

                                                                                              
pub fn show_no_activate(w: &tauri::WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
    if let Ok(h) = w.hwnd() {
        unsafe {
            let _ = ShowWindow(HWND(h.0 as *mut _), SW_SHOWNOACTIVATE);
        }
    }
}

                                                             
pub async fn route(method: &str, path: &str, body: &str) -> Option<(&'static str, Value)> {
    if !path.starts_with("/test/") {
        return None;
    }
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let app = crate::app_opt();
    Some(match (method, path) {
        ("POST", "/test/cdp") => {
            let window = s("window");
            let m = s("method");
            if !METHODS.contains(&m.as_str()) {
                return Some(("403 Forbidden", json!({"error": format!("method {m} is not allowed on the test channel")})));
            }
            let params = v.get("params").cloned().unwrap_or(json!({})).to_string();
            match crate::snapshot::devtools(&window, &m, &params).await {
                Ok(text) => {
                    let result: Value = serde_json::from_str(&text).unwrap_or(Value::String(text));
                    ("200 OK", json!({"ok": true, "result": result}))
                }
                Err(e) => ("503 Service Unavailable", json!({"error": e})),
            }
        }
        ("POST", "/test/pointer") => {
            if v.get("release").and_then(Value::as_bool).unwrap_or(false) {
                crate::cursor::set_virtual(None);
                ("200 OK", json!({"ok": true, "pointer": null}))
            } else {
                let x = v.get("x").and_then(Value::as_f64);
                let y = v.get("y").and_then(Value::as_f64);
                let b = v.get("buttons").and_then(Value::as_u64).unwrap_or(0).min(255) as u8;
                match (x, y) {
                    (Some(x), Some(y)) => {
                        crate::cursor::set_virtual(Some((x.round() as i32, y.round() as i32, b)));
                        ("200 OK", json!({"ok": true, "pointer": [x.round(), y.round(), b]}))
                    }
                    _ => ("400 Bad Request", json!({"error": "x and y are required, in screen pixels"})),
                }
            }
        }
        ("POST", "/test/ptt") => {
            let Some(a) = app else { return Some(("503 Service Unavailable", json!({"error": "Wren is still starting"}))) };
            match s("state").as_str() {
                "down" => crate::talk_down(&a),
                "up" => crate::talk_end(&a, false),
                "cancel" => crate::talk_end(&a, true),
                other => return Some(("400 Bad Request", json!({"error": format!("state {other:?}: down, up or cancel")}))),
            }
            crate::log::info("testchan", format!("talk {} from the test channel", s("state")));
            ("200 OK", json!({"ok": true}))
        }
        ("POST", "/test/key") => {
            let Some(a) = app else { return Some(("503 Service Unavailable", json!({"error": "Wren is still starting"}))) };
            let _ = match s("name").as_str() {
                "esc" => a.emit("esc", json!({ "over": v.get("over").and_then(Value::as_bool).unwrap_or(true) })),
                "dictate-down" => a.emit("dictate", "down"),
                "dictate-up" => a.emit("dictate", "up"),
                other => return Some(("400 Bad Request", json!({"error": format!("key {other:?}: esc, dictate-down or dictate-up")}))),
            };
            ("200 OK", json!({"ok": true}))
        }
        ("POST", "/test/hold-opens") => {
            let on = v.get("on").and_then(Value::as_bool).unwrap_or(true);
            let until = if on { clock_ms() + HOLD_OPENS_MS } else { 0 };
            HOLD_OPENS_UNTIL.store(until, std::sync::atomic::Ordering::SeqCst);
            crate::log::info("testchan", format!("opens held by the test channel: {on}{}", if on { format!(", for {} minutes", HOLD_OPENS_MS / 60_000) } else { String::new() }));
            ("200 OK", json!({"ok": true, "held": on, "for_ms": if on { HOLD_OPENS_MS } else { 0 }}))
        }
        ("POST", "/test/panel") => {
                                                                                         
                                                                                                 
            if let Some(w) = app.as_ref().and_then(|a| tauri::Manager::get_webview_window(*a, "panel")) {
                if !off_every_screen(&w, "found open") {
                    return Some(("409 Conflict", json!({"error": "the panel is open on a screen; the test channel leaves it alone"})));
                }
            }
            let page = v.get("page").and_then(Value::as_str).map(str::to_string);
            crate::open_panel_quietly(page);
            ("200 OK", json!({"ok": true, "at": off_screen_spot()}))
        }
        ("POST", "/test/stage") => {
            if v.get("on").and_then(Value::as_bool).unwrap_or(true) {
                let (right, top) = off_screen_spot();
                let m = crate::cursor::Monitor { id: -7, x: right + 1600, y: top, w: 1920, h: 1080, scale: 1.0, hz: 60 };
                *STAGE.lock() = Some(m);
                crate::cursor::pin_monitor(Some(m));
                crate::log::info("testchan", format!("overlay on the off-screen stage at {},{} 1920x1080", m.x, m.y));
                ("200 OK", json!({"ok": true, "stage": m}))
            } else {
                *STAGE.lock() = None;
                crate::cursor::pin_monitor(None);
                ("200 OK", json!({"ok": true, "stage": null}))
            }
        }
        ("GET", "/test/state") => {
            let p = crate::cursor::virtual_pointer();
            ("200 OK", json!({"ok": true, "pointer": p.map(|(x, y, b)| json!([x, y, b]))}))
        }
        _ => ("404 Not Found", json!({"error": "no such test endpoint"})),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn off_without_the_launch_flag_and_no_token_matches() {
                                                                                              
        assert!(!token_ok(""));
        assert!(!token_ok("anything"));
    }

    #[test]
    fn only_page_methods_are_allowed() {
        assert!(METHODS.contains(&"Runtime.evaluate"));
        for m in ["Page.navigate", "Network.getCookies", "Storage.clearDataForOrigin", "Fetch.enable", "Target.createTarget"] {
            assert!(!METHODS.contains(&m), "{m} must stay off the test channel");
        }
    }
}
