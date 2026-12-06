                                                                                                                                                                                                                                                                                                                          
   
                                                                                                                                                                                                                                                  

















































use parking_lot::Mutex;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex as StdMutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

const DEFAULT_TIMEOUT_MS: u64 = 60_000;
const MAX_TIMEOUT_MS: u64 = 300_000;

                                                                
struct Armed {
    id: String,
    name: String,
    kind: String,
    hwnd: isize,
                                                                                                  
    rect: (i32, i32, i32, i32),
    expires: Instant,
    dwell: Option<Duration>,
    dwell_since: Option<Instant>,
    dwell_sent: bool,
}

                                          
#[derive(Serialize)]
pub struct ArmedTarget {
    pub id: String,
    pub name: String,
    pub kind: String,
                                                                                        
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub timeout_ms: u64,
}

static ARMED: Mutex<Option<Armed>> = Mutex::new(None);
                                            
   
                                                                                               
                                                                                             
                                                                                             
                                                                                               
                                          
   
                                                                      
static HAS_TARGET: AtomicBool = AtomicBool::new(false);
                                                                 
static CLICKS: Mutex<Vec<(i32, i32)>> = Mutex::new(Vec::new());
static WORKER: OnceLock<(StdMutex<bool>, Condvar)> = OnceLock::new();
static WORKER_RUNNING: AtomicBool = AtomicBool::new(false);

fn waker() -> &'static (StdMutex<bool>, Condvar) {
    WORKER.get_or_init(|| (StdMutex::new(false), Condvar::new()))
}

fn nudge() {
    let (m, cv) = waker();
    if let Ok(mut g) = m.lock() {
        *g = true;
        cv.notify_one();
    }
}

                                                                                
fn set_armed(next: Option<Armed>) {
    let on = next.is_some();
    *ARMED.lock() = next;
    HAS_TARGET.store(on, Ordering::SeqCst);
}

fn emit(outcome: &str, id: &str, clicked: Option<serde_json::Value>, ms: u64) {
    let Some(a) = crate::app_opt() else { return };
    let _ = a.emit(
        "step:target",
        serde_json::json!({ "id": id, "outcome": outcome, "clicked": clicked, "ms": ms }),
    );
}

                                                                 
   
                                                                                             
                                                                                              
                                                                                           
#[tauri::command]
pub async fn step_arm(x: i32, y: i32, radius: Option<f64>, timeout_ms: Option<u64>, dwell_ms: Option<u64>) -> Result<ArmedTarget, String> {
    let timeout = timeout_ms.unwrap_or(DEFAULT_TIMEOUT_MS).clamp(1_000, MAX_TIMEOUT_MS);
    let found = tauri::async_runtime::spawn_blocking(move || crate::smart::click_target(x, y, radius))
        .await
        .map_err(|e| e.to_string())?;
    let el = found.ok_or("there is no control at or near that point to arm")?;
    let id = format!("t{}", uuid::Uuid::new_v4().simple());
    let hwnd = crate::system::active_window().hwnd;
    let out = ArmedTarget {
        id: id.clone(),
        name: el.name.clone(),
        kind: el.kind.clone(),
        x: el.x,
        y: el.y,
        w: el.w,
        h: el.h,
        timeout_ms: timeout,
    };
    set_armed(Some(Armed {
        id,
        name: el.name,
        kind: el.kind,
        hwnd,
        rect: (el.x, el.y, el.w, el.h),
        expires: Instant::now() + Duration::from_millis(timeout),
        dwell: dwell_ms.map(Duration::from_millis),
        dwell_since: None,
        dwell_sent: false,
    }));
    CLICKS.lock().clear();
    start_worker();
    Ok(out)
}

                                                                 
#[tauri::command]
pub fn step_disarm() {
    set_armed(None);
    CLICKS.lock().clear();
    nudge();
}

                                                                                               
pub fn armed() -> bool {
    HAS_TARGET.load(Ordering::Relaxed)
}

                                                                                         
                                                                                    
pub fn note_click(x: i32, y: i32) {
    if !armed() {
        return;
    }
    let mut q = CLICKS.lock();
                                                                                             
    if q.len() < 32 {
        q.push((x, y));
    }
    drop(q);
    nudge();
}

                                                                                  
pub fn note_pointer(x: i32, y: i32) {
    if !armed() {
        return;
    }
    let mut g = ARMED.lock();
    let Some(a) = g.as_mut() else { return };
    let Some(dwell) = a.dwell else { return };
    if a.dwell_sent {
        return;
    }
    let (rx, ry, rw, rh) = a.rect;
    let inside = x >= rx && y >= ry && x < rx + rw && y < ry + rh;
    if !inside {
        a.dwell_since = None;
        return;
    }
    match a.dwell_since {
        None => a.dwell_since = Some(Instant::now()),
        Some(since) if since.elapsed() >= dwell => {
            a.dwell_sent = true;
            let id = a.id.clone();
            drop(g);
            emit("dwell", &id, None, dwell.as_millis() as u64);
        }
        Some(_) => {}
    }
}

                                                                                          
                                   
pub fn stop() {
    set_armed(None);
    CLICKS.lock().clear();
    nudge();
}

                                                                                    
   
                                                                                              
                                                                                                
                                                                                                
                                                           
   
                                                                                                
                                                                                            
fn leaving() -> bool {
    WORKER_RUNNING.store(false, Ordering::SeqCst);
    if ARMED.lock().is_none() {
        return true;
    }
                                                                                              
    WORKER_RUNNING.swap(true, Ordering::SeqCst)
}

fn start_worker() {
    if WORKER_RUNNING.swap(true, Ordering::SeqCst) {
        nudge();
        return;
    }
    let spawned = std::thread::Builder::new().name("dth-steps".into()).spawn(|| {
        crate::smart::com_for_this_thread();
        loop {
                                                                                               
                                                                
            {
                let (m, cv) = waker();
                let Ok(mut g) = m.lock() else { break };
                if !*g {
                    let (ng, _) = match cv.wait_timeout(g, Duration::from_millis(250)) {
                        Ok(pair) => pair,
                        Err(_) => break,
                    };
                    g = ng;
                }
                *g = false;
            }

                                                                
            let (expired, id) = {
                let g = ARMED.lock();
                match g.as_ref() {
                    None => (false, String::new()),
                    Some(a) => (Instant::now() >= a.expires, a.id.clone()),
                }
            };
            if ARMED.lock().is_none() {
                if leaving() {
                    return;
                }
                continue;
            }
            if expired {
                set_armed(None);
                CLICKS.lock().clear();
                emit("expired", &id, None, 0);
                if leaving() {
                    return;
                }
                continue;
            }

                                                                                         
                                                                                               
                                                                                                
                                                                                             
                                                                                                
                                                                                            
                                                                         
            {
                let (px, py) = crate::cursor::cursor_pos();
                note_pointer(px, py);
            }

            let pending: Vec<(i32, i32)> = std::mem::take(&mut *CLICKS.lock());
            let mut hit = false;
            for (x, y) in pending {
                let Some((outcome, clicked)) = judge(x, y) else { continue };
                let id = { ARMED.lock().as_ref().map(|a| a.id.clone()).unwrap_or_default() };
                if outcome == "hit" {
                    set_armed(None);
                    hit = true;
                }
                emit(outcome, &id, clicked, 0);
                if hit {
                    break;
                }
            }
            if hit {
                if leaving() {
                    return;
                }
                continue;
            }
        }
        WORKER_RUNNING.store(false, Ordering::SeqCst);
    });
    if spawned.is_err() {
        WORKER_RUNNING.store(false, Ordering::SeqCst);
    }
}

                                                         
fn judge(x: i32, y: i32) -> Option<(&'static str, Option<serde_json::Value>)> {
    let (rect, name, kind, hwnd) = {
        let g = ARMED.lock();
        let a = g.as_ref()?;
        (a.rect, a.name.clone(), a.kind.clone(), a.hwnd)
    };

                                                                                                 
                                                                                                 
                                                                                             
                                                                                                
                                               
    let same_window = crate::system::active_window().hwnd == hwnd;

                                                                                           
                                                                                        
    let (rx, ry, rw, rh) = rect;
    if same_window && x >= rx && y >= ry && x < rx + rw && y < ry + rh {
        return Some(("hit", None));
    }

                                                                                                 
                                                 
    let hit_el = crate::smart::click_target(x, y, Some(24.0));
    match hit_el {
        Some(el) => {
            let same_name = !name.trim().is_empty() && el.name.trim().eq_ignore_ascii_case(name.trim());
            if same_name && el.kind == kind && same_window {
                return Some(("hit", None));
            }
            Some((
                "miss",
                Some(serde_json::json!({
                    "name": el.name,
                    "kind": el.kind,
                    "x": el.x, "y": el.y, "w": el.w, "h": el.h,
                    "sameWindow": same_window,
                })),
            ))
        }
                                                                                                 
                                                                        
        None => Some(("miss", Some(serde_json::json!({ "name": "", "kind": "", "sameWindow": same_window })))),
    }
}
