                             
   
                                                                                            
                                                                                               
                                                                                                
                                         
use parking_lot::Mutex;
use serde::Serialize;
use std::collections::VecDeque;
use std::io::Write;
use std::sync::OnceLock;
use tauri::Emitter;

                                                                                     
const MAX_BYTES: u64 = 256 * 1024;
                                                                        
const RING: usize = 200;

#[derive(Serialize, Clone, Debug)]
pub struct Entry {
                                                    
    pub at: String,
    pub level: String,
    pub area: String,
    pub message: String,
}

static TAIL: OnceLock<Mutex<VecDeque<Entry>>> = OnceLock::new();

fn tail() -> &'static Mutex<VecDeque<Entry>> {
    TAIL.get_or_init(|| Mutex::new(VecDeque::with_capacity(RING)))
}

fn path() -> std::path::PathBuf {
    crate::paths::data_dir().join("logs").join("wren.log")
}

                                                                                            
                                                                                               
                                                           
fn errors_path() -> std::path::PathBuf {
    crate::paths::data_dir().join("logs").join("errors.jsonl")
}

                                                                                           
                                                                
pub fn redact(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for word in text.split_inclusive(|c: char| c.is_whitespace()) {
        let trimmed = word.trim_end();
        let core = trimmed.trim_matches(|c: char| !c.is_alphanumeric() && c != '-' && c != '_');
        let looks_like_key = core.len() >= 20
            && (core.starts_with("sk-")
                || core.starts_with("AIza")
                || core.starts_with("ghp_")
                || core.starts_with("gsk_")
                || core.starts_with("xox")
                || core.starts_with("Bearer")
                || (core.len() >= 32 && core.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')));
        if looks_like_key {
            let keep: String = core.chars().take(4).collect();
            out.push_str(&word.replace(core, &format!("{keep}...redacted")));
        } else {
            out.push_str(word);
        }
    }
    out
}

                                        
   
                                                                                          
                                                                                               
                                                               
                                                                                                
                                                                                               
                                                                            
   
                                                                                            
                                                                                             
                                                  
fn append_line(p: &std::path::Path, line: &str) {
    static PEN: Mutex<()> = Mutex::new(());
    let _held = PEN.lock();
    let mut s = String::with_capacity(line.len() + 1);
    s.push_str(line);
    s.push('\n');
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(p) {
        let _ = f.write_all(s.as_bytes());
    }
}

                                                                                              
                                                                        
fn trim_errors(p: &std::path::Path) {
    const CAP: u64 = 256 * 1024;
    let Ok(size) = std::fs::metadata(p).map(|m| m.len()) else { return };
    if size <= CAP {
        return;
    }
    let Ok(text) = std::fs::read_to_string(p) else { return };
    let mut lines: Vec<&str> = text.lines().collect();
    while lines.iter().map(|l| l.len() + 1).sum::<usize>() as u64 > CAP / 2 && !lines.is_empty() {
        lines.remove(0);
    }
    let _ = crate::paths::write_atomic(p, (lines.join("\n") + "\n").as_bytes());
}

fn write_error_record(entry: &Entry, extra: Option<&serde_json::Value>) {
    let p = errors_path();
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    trim_errors(&p);
    let mut rec = serde_json::json!({
        "at": entry.at,
        "level": entry.level,
        "area": entry.area,
        "message": entry.message,
    });
    if let (Some(v), Some(obj)) = (extra, rec.as_object_mut()) {
        if let Some(more) = v.as_object() {
            for (k, val) in more {
                obj.insert(k.clone(), val.clone());
            }
        }
    }
    append_line(&p, &rec.to_string());
}

                                                                       
#[tauri::command]
pub fn error_log_add(area: String, message: String, detail: Option<serde_json::Value>) {
    let entry = Entry {
        at: stamp(),
        level: "error".into(),
        area: redact(&area).chars().take(64).collect(),
        message: redact(&message).chars().take(2000).collect(),
    };
    write_error_record(&entry, detail.as_ref());
    {
        let mut t = tail().lock();
        if t.len() == RING {
            t.pop_front();
        }
        t.push_back(entry.clone());
    }
    if let Some(a) = crate::app_opt() {
        let _ = a.emit("app:error", entry);
    }
}

                                                                                             
                                                                                             
                                                                                                
                                          
#[tauri::command]
pub fn log_note(area: String, message: String) {
    let area: String = redact(&area).chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(16).collect();
    let message: String = redact(&message).chars().take(400).collect();
    info(if area.is_empty() { "webview" } else { &area }, message);
}

                                                            
#[tauri::command(async)]
pub fn error_log_tail(limit: Option<usize>) -> Vec<serde_json::Value> {
    let text = std::fs::read_to_string(errors_path()).unwrap_or_default();
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    let n = limit.unwrap_or(100).min(500);
    lines
        .iter()
        .skip(lines.len().saturating_sub(n))
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
        .collect()
}

#[tauri::command]
pub fn error_log_clear() -> Result<(), String> {
    crate::paths::write_atomic(&errors_path(), b"").map_err(|e| e.to_string())
}

                                                                                               
                         
pub fn install_panic_hook() {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let where_ = info.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        let what = info
            .payload()
            .downcast_ref::<&str>()
            .map(|s| (*s).to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "panic".into());
        let entry = Entry { at: stamp(), level: "error".into(), area: "panic".into(), message: redact(&format!("{what} at {where_}")) };
        write_error_record(&entry, None);
        append_line(&path(), &format!("{} {:<5} {:<9} {}", entry.at, entry.level, entry.area, entry.message));
        previous(info);
    }));
}

                                                                                    
                                                                                                
                                                        
pub fn stamp_now() -> String {
    stamp()
}

fn stamp() -> String {
    use windows::Win32::System::SystemInformation::GetLocalTime;
    use windows::Win32::System::Time::{GetTimeZoneInformation, TIME_ZONE_INFORMATION};
    unsafe {
        let t = GetLocalTime();
        let mut tz = TIME_ZONE_INFORMATION::default();
        let kind = GetTimeZoneInformation(&mut tz);
                                                                                          
        let bias = tz.Bias + if kind == 2 { tz.DaylightBias } else { tz.StandardBias };
        let off = -bias;
        let (sign, mins) = if off < 0 { ('-', -off) } else { ('+', off) };
        format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02} {}{:02}:{:02}",
            t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, sign, mins / 60, mins % 60
        )
    }
}

fn rotate_if_needed(p: &std::path::Path) {
    if std::fs::metadata(p).map(|m| m.len()).unwrap_or(0) < MAX_BYTES {
        return;
    }
    let old = p.with_extension("log.1");
    let _ = std::fs::remove_file(&old);
    let _ = std::fs::rename(p, &old);
}

fn write(level: &str, area: &str, message: &str) {
    let entry = Entry {
        at: stamp(),
        level: level.into(),
        area: area.into(),
                                                                                      
        message: redact(message).chars().take(2000).collect(),
    };
    {
        let mut t = tail().lock();
        if t.len() == RING {
            t.pop_front();
        }
        t.push_back(entry.clone());
    }
    let p = path();
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    rotate_if_needed(&p);
    append_line(&p, &format!("{} {:<5} {:<9} {}", entry.at, entry.level, entry.area, entry.message));
                                                                       
    if level == "error" {
        eprintln!("{} {} {}", entry.at, entry.area, entry.message);
    } else {
        println!("{} {} {}", entry.at, entry.area, entry.message);
    }
                                                                                             
                                             
    if level == "error" {
        write_error_record(&entry, None);
        if let Some(a) = crate::app_opt() {
            let _ = a.emit("app:error", entry);
        }
    }
}

pub fn info(area: &str, message: impl AsRef<str>) {
    write("info", area, message.as_ref());
}

pub fn error(area: &str, message: impl AsRef<str>) {
    write("error", area, message.as_ref());
}

                                                        
#[tauri::command]
pub fn log_tail(limit: Option<usize>) -> Vec<Entry> {
    let t = tail().lock();
    let n = limit.unwrap_or(100).min(RING);
    t.iter().skip(t.len().saturating_sub(n)).cloned().collect()
}

                                                               
#[tauri::command]
pub fn log_path() -> String {
    path().to_string_lossy().into_owned()
}

                                                            
   
                                                                                            
                                                                                                
                                                                                               
                                                                             
#[tauri::command]
pub fn log_dir() -> String {
    path().parent().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default()
}
