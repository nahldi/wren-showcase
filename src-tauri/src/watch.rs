                                                           
   
                                                                                            
                                                                                              
                                                                                            
                                                                                       
use parking_lot::Mutex;
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

const MAX_WATCHES: usize = 2;
                             
const SAMPLE_MS: u64 = 2500;
                                                               
const OCR_GAP_MS: u128 = 6000;
                                                                   
const PIXEL_THRESHOLD: f32 = 0.015;

#[derive(Serialize, Clone)]
pub struct WatchInfo {
    pub id: String,
    pub what: String,
    pub monitor: isize,
    pub started_ms: i64,
    pub expires_ms: i64,
    pub hits: u32,
}

struct Entry {
    info: WatchInfo,
    stop: Arc<AtomicBool>,
}

static WATCHES: OnceLock<Mutex<HashMap<String, Entry>>> = OnceLock::new();

fn watches() -> &'static Mutex<HashMap<String, Entry>> {
    WATCHES.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Serialize, Clone)]
struct Hit {
    id: String,
    what: String,
    added: Vec<String>,
    gone: Vec<String>,
    changed_pixels: f32,
    elapsed_s: u64,
}

#[derive(Serialize, Clone)]
struct End {
    id: String,
    what: String,
    reason: String,
    hits: u32,
}

fn lines_of(v: &[Value]) -> HashSet<String> {
    v.iter()
        .filter_map(|x| x.get("t").and_then(Value::as_str))
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() > 2)
        .collect()
}

fn diff_fraction(a: &[u8], b: &[u8]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 1.0;
    }
    let moved = a.iter().zip(b.iter()).filter(|(x, y)| (**x as i16 - **y as i16).abs() > 12).count();
    moved as f32 / a.len() as f32
}

                                                                                    
#[tauri::command]
pub fn watch_start(what: String, minutes: Option<f64>, monitor: Option<isize>) -> Result<WatchInfo, String> {
    {
        let m = watches().lock();
        if m.len() >= MAX_WATCHES {
            return Err(format!("already watching {} things; stop one first", m.len()));
        }
    }
    let mins = minutes.unwrap_or(20.0).clamp(0.5, 180.0);
    let (cx, cy) = crate::cursor::cursor_pos();
    let mon = match monitor {
        Some(id) => crate::capture::all_monitors().into_iter().find(|m| m.id == id).or_else(|| crate::cursor::monitor_at(cx, cy)),
        None => crate::cursor::monitor_at(cx, cy),
    }
    .ok_or("no monitor")?;
    let id = format!("w{}", crate::reminders::now_ms());
    let info = WatchInfo {
        id: id.clone(),
        what: what.chars().take(300).collect(),
        monitor: mon.id,
        started_ms: crate::reminders::now_ms(),
        expires_ms: crate::reminders::now_ms() + (mins * 60_000.0) as i64,
        hits: 0,
    };
    let stop = Arc::new(AtomicBool::new(false));
    watches().lock().insert(id.clone(), Entry { info: info.clone(), stop: stop.clone() });

    let w = info.clone();
    std::thread::Builder::new()
        .name("dth-watch".into())
        .spawn(move || {
            let t0 = Instant::now();
            let deadline = Duration::from_secs_f64(mins * 60.0);
            let mut prev_thumb: Vec<u8> = Vec::new();
            let mut prev_lines: HashSet<String> = HashSet::new();
            let mut last_ocr = Instant::now() - Duration::from_millis(OCR_GAP_MS as u64);
            let mut hits = 0u32;
            let reason = loop {
                if stop.load(Ordering::Relaxed) {
                    break "stopped";
                }
                if t0.elapsed() > deadline {
                    break "expired";
                }
                std::thread::sleep(Duration::from_millis(SAMPLE_MS));
                if stop.load(Ordering::Relaxed) {
                    break "stopped";
                }
                                                                                                                                                                                                                                    







                if crate::cursor::FULLSCREEN.load(Ordering::Relaxed) {
                    continue;
                }
                let Some(thumb) = crate::capture::gray_thumb(&mon, 96, 54) else { continue };
                let moved = if prev_thumb.is_empty() { 0.0 } else { diff_fraction(&prev_thumb, &thumb) };
                prev_thumb = thumb;
                if moved < PIXEL_THRESHOLD || last_ocr.elapsed().as_millis() < OCR_GAP_MS {
                    continue;
                }
                last_ocr = Instant::now();
                let now_lines = lines_of(&crate::smart::ocr_lines(&mon));
                if now_lines.is_empty() {
                    continue;
                }
                if prev_lines.is_empty() {
                    prev_lines = now_lines;
                    continue;
                }
                let added: Vec<String> = now_lines.difference(&prev_lines).take(40).cloned().collect();
                let gone: Vec<String> = prev_lines.difference(&now_lines).take(20).cloned().collect();
                prev_lines = now_lines;
                if added.is_empty() && gone.is_empty() {
                    continue;
                }
                hits += 1;
                if let Some(e) = watches().lock().get_mut(&w.id) {
                    e.info.hits = hits;
                }
                if let Some(a) = crate::app_opt() {
                    let _ = a.emit(
                        "watch:hit",
                        Hit { id: w.id.clone(), what: w.what.clone(), added, gone, changed_pixels: moved, elapsed_s: t0.elapsed().as_secs() },
                    );
                }
            };
            watches().lock().remove(&w.id);
            if let Some(a) = crate::app_opt() {
                let _ = a.emit("watch:end", End { id: w.id.clone(), what: w.what.clone(), reason: reason.into(), hits });
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(info)
}

#[tauri::command]
pub fn watch_stop(id: Option<String>) -> usize {
    let m = watches().lock();
    let mut n = 0;
    for (k, e) in m.iter() {
        if id.as_deref().map(|x| x == k).unwrap_or(true) {
            e.stop.store(true, Ordering::Relaxed);
            n += 1;
        }
    }
    n
}

#[tauri::command]
pub fn watch_list() -> Vec<WatchInfo> {
    watches().lock().values().map(|e| e.info.clone()).collect()
}

                                                  
pub fn stop_all() {
    watch_stop(None);
}
