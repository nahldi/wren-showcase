                                                                                                                                      


















use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;
use tauri::Manager;

pub const KEEP_MS: u64 = 60_000;
pub const CAP_BYTES: usize = 30 * 1024 * 1024;
                             
pub const FRAME_GAP_MS: u64 = 100;
const SAVE_GAP_MS: u64 = 15_000;
const KEEP_SAVES: usize = 20;

pub struct Frame {
    pub at_ms: u64,
    pub jpeg: Vec<u8>,
}

#[derive(Default)]
pub struct Ring {
    pub frames: VecDeque<Frame>,
    pub bytes: usize,
}

impl Ring {
                                                                                              
                                                                                            
    pub fn push(&mut self, at_ms: u64, jpeg: Vec<u8>) {
        self.bytes += jpeg.len();
        self.frames.push_back(Frame { at_ms, jpeg });
        while self.frames.len() > 1 {
            let old = self.frames.front().map(|f| f.at_ms).unwrap_or(at_ms);
            if at_ms.saturating_sub(old) <= KEEP_MS && self.bytes <= CAP_BYTES {
                break;
            }
            if let Some(f) = self.frames.pop_front() {
                self.bytes -= f.jpeg.len();
            }
        }
    }

                                                                                                 
                                                                                                 
                                
    pub fn trim(&mut self, now_ms: u64) {
        while let Some(f) = self.frames.front() {
            if now_ms.saturating_sub(f.at_ms) <= KEEP_MS {
                break;
            }
            self.bytes -= f.jpeg.len();
            self.frames.pop_front();
        }
    }
}

static RING: Mutex<Ring> = Mutex::new(Ring { frames: VecDeque::new(), bytes: 0 });
static STARTED: AtomicBool = AtomicBool::new(false);
static LAST_FRAME: AtomicU64 = AtomicU64::new(0);
static LAST_SAVE: Mutex<Option<(u64, PathBuf)>> = Mutex::new(None);
static FRAMES_SEEN: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

pub fn on() -> bool {
    crate::settings::read_bool("flightRecorder.on", true)
}

                                                                                                 
            
pub fn start() {
    if !on() || STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let Some(app) = crate::app_opt() else {
        STARTED.store(false, Ordering::SeqCst);
        return;
    };
    let Some(w) = app.get_webview_window("overlay") else {
        STARTED.store(false, Ordering::SeqCst);
        return;
    };
    let r = w.with_webview(|pw| unsafe {
        use webview2_com::{CallDevToolsProtocolMethodCompletedHandler, DevToolsProtocolEventReceivedEventHandler};
        use windows_core::{PCWSTR, PWSTR};
        let core = match pw.controller().CoreWebView2() {
            Ok(c) => c,
            Err(e) => {
                crate::log::error("flight", format!("no overlay webview to record: {e}"));
                return;
            }
        };
        let name: Vec<u16> = "Page.screencastFrame".encode_utf16().chain(std::iter::once(0)).collect();
        let receiver = match core.GetDevToolsProtocolEventReceiver(PCWSTR(name.as_ptr())) {
            Ok(r) => r,
            Err(e) => {
                crate::log::error("flight", format!("the overlay would not report its frames: {e}"));
                return;
            }
        };
        let handler = DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_sender, args| {
            let Some(args) = args else { return Ok(()) };
            let mut p = PWSTR::null();
            if args.ParameterObjectAsJson(&mut p).is_err() {
                return Ok(());
            }
            let text = webview2_com::take_pwstr(p);
            frame_arrived(&text);
            Ok(())
        }));
        let mut token = 0i64;
        if let Err(e) = receiver.add_DevToolsProtocolEventReceived(&handler, &mut token) {
            crate::log::error("flight", format!("could not listen for the overlay's frames: {e}"));
            return;
        }
                                                                                                 
        let method: Vec<u16> = "Page.startScreencast".encode_utf16().chain(std::iter::once(0)).collect();
        let params = json!({ "format": "jpeg", "quality": 50, "maxWidth": 960, "maxHeight": 540, "everyNthFrame": 1 }).to_string();
        let params: Vec<u16> = params.encode_utf16().chain(std::iter::once(0)).collect();
        let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|res, _json| {
            match res {
                Ok(()) => crate::log::info("flight", "recording Wren's own layer: the last 60 s, about 10 frames a second, 30 MB at most"),
                Err(e) => crate::log::error("flight", format!("the overlay would not start its screencast: {e}")),
            }
            Ok(())
        }));
        let _ = core.CallDevToolsProtocolMethod(PCWSTR(method.as_ptr()), PCWSTR(params.as_ptr()), &done);
    });
    if let Err(e) = r {
        STARTED.store(false, Ordering::SeqCst);
        crate::log::error("flight", format!("could not reach the overlay to record it: {e}"));
    }
}

                                                                                               
                                                                  
fn frame_arrived(text: &str) {
    let v: Value = serde_json::from_str(text).unwrap_or(Value::Null);
    let Some(session) = v.get("sessionId").and_then(Value::as_i64) else { return };
    let now = now_ms();
    let last = LAST_FRAME.load(Ordering::Relaxed);
    let since = now.saturating_sub(last);
    let gaming = crate::cursor::FULLSCREEN.load(Ordering::Relaxed);
    if since >= FRAME_GAP_MS && !gaming {
        if let Some(data) = v.get("data").and_then(Value::as_str) {
            use base64::Engine;
            if let Ok(jpeg) = base64::engine::general_purpose::STANDARD.decode(data) {
                LAST_FRAME.store(now, Ordering::Relaxed);
                FRAMES_SEEN.fetch_add(1, Ordering::Relaxed);
                RING.lock().push(now, jpeg);
            }
        }
    }
                                                                                              
    let wait = FRAME_GAP_MS.saturating_sub(now.saturating_sub(LAST_FRAME.load(Ordering::Relaxed)));
    if wait == 0 {
        ack(session);
    } else {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(wait));
            ack(session);
        });
    }
}

fn ack(session: i64) {
    let Some(app) = crate::app_opt() else { return };
    let Some(w) = app.get_webview_window("overlay") else { return };
    let _ = w.with_webview(move |pw| unsafe {
        use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
        use windows_core::PCWSTR;
        let Ok(core) = pw.controller().CoreWebView2() else { return };
        let method: Vec<u16> = "Page.screencastFrameAck".encode_utf16().chain(std::iter::once(0)).collect();
        let params: Vec<u16> = json!({ "sessionId": session }).to_string().encode_utf16().chain(std::iter::once(0)).collect();
        let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_, _| Ok(())));
        let _ = core.CallDevToolsProtocolMethod(PCWSTR(method.as_ptr()), PCWSTR(params.as_ptr()), &done);
    });
}

                                  
pub fn state() -> Value {
    let mut r = RING.lock();
    r.trim(now_ms());
    let span = match (r.frames.front(), r.frames.back()) {
        (Some(a), Some(b)) => b.at_ms - a.at_ms,
        _ => 0,
    };
    json!({
        "on": on(),
        "started": STARTED.load(Ordering::Relaxed),
        "frames": r.frames.len(),
        "bytes": r.bytes,
        "spanMs": span,
        "framesSeen": FRAMES_SEEN.load(Ordering::Relaxed),
        "dir": saves_dir().display().to_string(),
    })
}

pub fn saves_dir() -> PathBuf {
    crate::paths::data_dir().join("evidence").join("auto")
}

                                                                                          
pub fn slug(reason: &str) -> String {
    let mut s = String::new();
    for c in reason.chars().flat_map(char::to_lowercase) {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if !s.ends_with('-') && !s.is_empty() {
            s.push('-');
        }
        if s.len() >= 40 {
            break;
        }
    }
    let s = s.trim_matches('-').to_string();
    if s.is_empty() { "saved".into() } else { s }
}

                                                                                                                                                                                                                                                      



pub fn save(reason: &str, trace: Option<String>) -> Result<PathBuf, String> {
    let now = now_ms();
    {
        let last = LAST_SAVE.lock();
        if let Some((at, dir)) = last.as_ref() {
            if now.saturating_sub(*at) < SAVE_GAP_MS {
                return Ok(dir.clone());
            }
        }
    }
                                                                                              
    let frames: Vec<(u64, Vec<u8>)> = {
        let mut r = RING.lock();
        r.trim(now);
        r.frames.iter().map(|f| (f.at_ms, f.jpeg.clone())).collect()
    };
    let stamp = crate::log::stamp_now();
                              
    let compact: String = stamp.chars().take(19).filter(|c| c.is_ascii_digit() || *c == ' ' || *c == '-').collect::<String>().replace(' ', "-");
    let dir = saves_dir().join(format!("{}-{}", compact.replace("--", "-"), slug(reason)));
    std::fs::create_dir_all(&dir).map_err(|e| format!("could not make {}: {e}", dir.display()))?;
    let first = frames.first().map(|f| f.0).unwrap_or(now);
    let mut index = Vec::with_capacity(frames.len());
    let mut bytes = 0usize;
    for (i, (at, jpeg)) in frames.iter().enumerate() {
        let name = format!("f{:04}.jpg", i + 1);
        std::fs::write(dir.join(&name), jpeg).map_err(|e| format!("could not write {name}: {e}"))?;
        bytes += jpeg.len();
        index.push(json!({ "file": name, "ms": at - first, "agoMs": now.saturating_sub(*at) }));
    }
    let _ = std::fs::write(dir.join("frames.json"), serde_json::to_vec_pretty(&index).unwrap_or_default());
    let meta = json!({
        "reason": reason,
        "savedAt": stamp,
        "build": crate::BUILD,
        "frames": frames.len(),
        "bytes": bytes,
        "spanMs": frames.last().map(|f| f.0 - first).unwrap_or(0),
        "note": "Wren's own layer only, from the overlay's compositor at half size. Black is transparent. ms is from the first frame; agoMs is before the save.",
    });
    let _ = std::fs::write(dir.join("meta.json"), serde_json::to_vec_pretty(&meta).unwrap_or_default());
    if let Some(t) = trace.filter(|t| !t.trim().is_empty()) {
        let _ = std::fs::write(dir.join("trace.json"), t.as_bytes());
    }
    let _ = std::fs::write(dir.join("log.txt"), recent_log(&stamp));
    crate::log::info("flight", format!("saved the last {} frames ({} KB) to {}: {reason}", frames.len(), bytes / 1024, dir.display()));
    *LAST_SAVE.lock() = Some((now, dir.clone()));
    prune();
    Ok(dir)
}

                                                                                               
                                                                         
fn recent_log(stamp: &str) -> String {
    let path = crate::paths::data_dir().join("logs").join("wren.log");
    let Ok(bytes) = std::fs::read(&path) else { return String::new() };
    let tail = &bytes[bytes.len().saturating_sub(256 * 1024)..];
    let text = String::from_utf8_lossy(tail);
    let cut = minute_before(stamp);
    text.lines().filter(|l| l.get(..19).map(|s| s.as_bytes() >= cut.as_bytes()).unwrap_or(false)).collect::<Vec<_>>().join("\n")
}

                                                          
                                                                                              
pub fn minute_before(stamp: &str) -> String {
    let s: String = stamp.chars().take(19).collect();
    if s.len() < 19 {
        return String::new();
    }
    let (Ok(h), Ok(m)) = (s[11..13].parse::<u32>(), s[14..16].parse::<u32>()) else { return String::new() };
    let total = h * 60 + m;
    if total == 0 {
        return format!("{} 00:00:00", &s[..10]);
    }
    let t = total - 1;
    format!("{} {:02}:{:02}:{}", &s[..10], t / 60, t % 60, &s[17..19])
}

                                                                                         
                                                 
fn prune() {
    let Ok(rd) = std::fs::read_dir(saves_dir()) else { return };
    let mut dirs: Vec<PathBuf> = rd
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .map(|e| e.path())
        .filter(|p| p.file_name().and_then(|n| n.to_str()).map(|n| n.len() > 18 && n.as_bytes()[..4].iter().all(u8::is_ascii_digit)).unwrap_or(false))
        .collect();
    if dirs.len() <= KEEP_SAVES {
        return;
    }
    dirs.sort();
    for d in &dirs[..dirs.len() - KEEP_SAVES] {
        if let Ok(files) = std::fs::read_dir(d) {
            for f in files.filter_map(|e| e.ok()) {
                if f.file_type().map(|t| t.is_file()).unwrap_or(false) {
                    let _ = std::fs::remove_file(f.path());
                }
            }
        }
        let _ = std::fs::remove_dir(d);
    }
}

#[tauri::command]
pub fn flight_save(reason: String, trace: Option<String>) -> Result<String, String> {
    save(&reason, trace).map(|p| p.display().to_string())
}

#[tauri::command]
pub fn flight_state() -> Value {
    state()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_ring_keeps_one_minute() {
        let mut r = Ring::default();
        for i in 0..700u64 {
            r.push(i * 100, vec![0; 10]);
        }
        assert_eq!(r.frames.front().unwrap().at_ms, 69_900 - KEEP_MS);
        assert_eq!(r.frames.len(), 601);
        assert_eq!(r.bytes, 6010);
    }

    #[test]
    fn the_ring_never_passes_its_cap_but_keeps_the_newest() {
        let mut r = Ring::default();
        for i in 0..40u64 {
            r.push(i, vec![0; 1024 * 1024]);
        }
        assert!(r.bytes <= CAP_BYTES);
        assert_eq!(r.frames.back().unwrap().at_ms, 39);
        let mut big = Ring::default();
        big.push(1, vec![0; CAP_BYTES + 5]);
        assert_eq!(big.frames.len(), 1, "the one frame there is was dropped");
    }

    #[test]
    fn a_quiet_spell_empties_the_window() {
        let mut r = Ring::default();
        r.push(1_000, vec![1; 5]);
        r.trim(1_000 + KEEP_MS + 1);
        assert_eq!(r.frames.len(), 0);
        assert_eq!(r.bytes, 0);
    }

    #[test]
    fn names_and_times() {
        assert_eq!(slug("Operator said: that was janky!"), "operator-said-that-was-janky");
        assert_eq!(slug("***"), "saved");
        assert_eq!(minute_before("2026-11-12 22:40:05 -05:00"), "2026-11-12 22:39:05");
        assert_eq!(minute_before("2026-11-12 10:00:30 -05:00"), "2026-11-12 09:59:30");
        assert_eq!(minute_before("2026-11-12 00:00:30 -05:00"), "2026-11-12 00:00:00");
    }
}
