                                                
   
                                                                                           
                                                                                               
                                                                                               
                                     
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex as StdMutex, OnceLock};
use std::time::Duration;
use tauri::Emitter;

                                                                    
const MAX_ITEMS: usize = 200;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Reminder {
    pub id: u64,
    pub text: String,
                                       
    pub due_ms: i64,
                                                   
    #[serde(default)]
    pub repeat_min: u32,
    #[serde(default)]
    pub created_ms: i64,
                                                               
    #[serde(default)]
    pub fired_ms: Option<i64>,
                                                
    #[serde(default)]
    pub kind: String,
}

                                                                                              
                                                                                               
                                                                                                
                                                                                             
                     
#[derive(Serialize, Deserialize, Default)]
struct Store {
                                                                           
    #[serde(default = "one")]
    v: u32,
    #[serde(default)]
    next_id: u64,
    #[serde(default)]
    items: Vec<Reminder>,
}

fn one() -> u32 {
    1
}

static STORE: OnceLock<Mutex<Store>> = OnceLock::new();
static WAKE: OnceLock<(StdMutex<bool>, Condvar)> = OnceLock::new();
static STOP: AtomicBool = AtomicBool::new(false);

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn path() -> std::path::PathBuf {
    crate::paths::data_dir().join("reminders.json")
}

fn store() -> &'static Mutex<Store> {
    STORE.get_or_init(|| {
        let text = std::fs::read_to_string(path()).unwrap_or_default();
        let trimmed = text.trim_start_matches('\u{feff}');
        let mut s: Store = if trimmed.trim().is_empty() {
            Store { v: 1, ..Default::default() }
        } else {
            match serde_json::from_str::<Store>(trimmed) {
                Ok(s) => s,
                Err(e) => {
                                                                                                 
                                                    
                    crate::log::error("reminders", format!("reminders.json was unreadable ({e}); keeping it as reminders.json.unreadable"));
                    let _ = std::fs::rename(path(), path().with_extension("json.unreadable"));
                    Store { v: 1, ..Default::default() }
                }
            }
        };
                                                                                           
                                                                                                
                                             
        let mut changed = false;
        let now = now_ms();
        for r in s.items.iter_mut() {
            if r.kind.is_empty() {
                r.kind = "reminder".into();
                changed = true;
            }
            if r.fired_ms.is_none() && r.repeat_min == 0 && r.due_ms > 0 && r.due_ms < now - 10 * 60_000 {
                                                                                 
                r.fired_ms = Some(r.due_ms);
                changed = true;
            }
        }
        let highest = s.items.iter().map(|r| r.id).max().unwrap_or(0);
        if s.next_id < highest {
            s.next_id = highest;
            changed = true;
        }
        if s.v == 0 {
            s.v = 1;
            changed = true;
        }
        if changed {
            crate::log::info("reminders", format!("converted reminders.json to the current shape, {} kept", s.items.len()));
            persist(&s);
        }
        Mutex::new(s)
    })
}

fn wake() -> &'static (StdMutex<bool>, Condvar) {
    WAKE.get_or_init(|| (StdMutex::new(false), Condvar::new()))
}

fn nudge() {
    let (m, cv) = wake();
    if let Ok(mut g) = m.lock() {
        *g = true;
        cv.notify_all();
    }
}

fn persist(s: &Store) {
    match serde_json::to_vec_pretty(s) {
        Ok(bytes) => {
            if let Err(e) = crate::paths::write_atomic(&path(), &bytes) {
                crate::log::error("reminders", format!("could not save reminders: {e}"));
            }
        }
        Err(e) => crate::log::error("reminders", format!("could not serialise reminders: {e}")),
    }
}

                                                                       
fn announce_change() {
    if let Some(a) = crate::app_opt() {
        let _ = a.emit("reminders:changed", reminder_list(Some(true)));
    }
}

                                                                              
fn prune(s: &mut Store) {
    let cutoff = now_ms() - 7 * 24 * 3600_000;
    s.items.retain(|r| r.repeat_min > 0 || r.fired_ms.map(|f| f > cutoff).unwrap_or(true));
    if s.items.len() > MAX_ITEMS {
        let drop = s.items.len() - MAX_ITEMS;
        s.items.drain(..drop);
    }
}

#[tauri::command]
pub fn reminder_add(text: String, due_ms: Option<i64>, in_minutes: Option<f64>, repeat_min: Option<u32>, kind: Option<String>) -> Reminder {
    let mut s = store().lock();
    s.next_id += 1;
    let due = due_ms.unwrap_or_else(|| now_ms() + (in_minutes.unwrap_or(5.0).max(0.0) * 60_000.0) as i64);
    let r = Reminder {
        id: s.next_id,
        text: text.chars().take(400).collect(),
        due_ms: due,
        repeat_min: repeat_min.unwrap_or(0),
        created_ms: now_ms(),
        fired_ms: None,
        kind: kind.unwrap_or_else(|| "reminder".into()),
    };
    s.items.push(r.clone());
    prune(&mut s);
    persist(&s);
    drop(s);
    nudge();
    announce_change();
    r
}

#[tauri::command]
pub fn reminder_list(include_done: Option<bool>) -> Vec<Reminder> {
    let s = store().lock();
    let all = include_done.unwrap_or(false);
    let mut v: Vec<Reminder> = s.items.iter().filter(|r| all || r.fired_ms.is_none() || r.repeat_min > 0).cloned().collect();
    v.sort_by_key(|r| r.due_ms);
    v
}

#[tauri::command]
pub fn reminder_cancel(id: u64) -> bool {
    let mut s = store().lock();
    let before = s.items.len();
    s.items.retain(|r| r.id != id);
    let hit = s.items.len() != before;
    if hit {
        persist(&s);
    }
    drop(s);
    nudge();
    announce_change();
    hit
}

#[tauri::command]
pub fn reminder_snooze(id: u64, minutes: Option<f64>) -> bool {
    let mut s = store().lock();
    let add = (minutes.unwrap_or(10.0).max(0.5) * 60_000.0) as i64;
    let mut hit = false;
    for r in s.items.iter_mut().filter(|r| r.id == id) {
        r.due_ms = now_ms() + add;
        r.fired_ms = None;
        hit = true;
    }
    if hit {
        persist(&s);
    }
    drop(s);
    nudge();
    announce_change();
    hit
}

                                                                                      
   
                                                                                                 
                                                                                                 
                                                                                              
                                                                                               
                                                                              
static ACTION_TOKENS: Mutex<Option<std::collections::HashMap<u64, String>>> = Mutex::new(None);

fn issue_action_token(id: u64) -> String {
    let key = uuid::Uuid::new_v4().simple().to_string();
    let mut g = ACTION_TOKENS.lock();
    let map = g.get_or_insert_with(std::collections::HashMap::new);
                                                                                          
                                                                   
    map.insert(id, key.clone());
    key
}

                                                                      
pub fn spend_action_token(id: u64, key: &str) -> bool {
    if key.is_empty() {
        return false;
    }
    let mut g = ACTION_TOKENS.lock();
    let Some(map) = g.as_mut() else { return false };
    match map.get(&id) {
        Some(want) if want.len() == key.len() && want.bytes().zip(key.bytes()).fold(0u8, |a, (x, y)| a | (x ^ y)) == 0 => {
            map.remove(&id);
            true
        }
        _ => false,
    }
}

pub fn snooze(id: u64, minutes: f64) -> bool {
    reminder_snooze(id, Some(minutes))
}

pub fn done(id: u64) -> bool {
    reminder_cancel(id)
}

                                                                                            
                                                                                
fn is_routine_kind(kind: &str) -> bool {
    kind.starts_with("routine:")
}

#[cfg(test)]
mod routine_kind_tests {
    use super::is_routine_kind;

    #[test]
    fn only_a_routine_wake_up_is_kept_off_the_toast() {
        assert!(is_routine_kind("routine:r_abc"));
        assert!(!is_routine_kind("reminder"));
        assert!(!is_routine_kind("timer"));
        assert!(!is_routine_kind(""));
        assert!(!is_routine_kind("my routine: stretch"));
    }
}

#[derive(Serialize, Clone)]
struct Due {
    id: u64,
    text: String,
    kind: String,
}

                                                                           
fn tick() -> Option<i64> {
    let now = now_ms();
    let mut fire: Vec<Reminder> = Vec::new();
    let mut next: Option<i64> = None;
    {
        let mut s = store().lock();
        let mut dirty = false;
        for r in s.items.iter_mut() {
            if r.fired_ms.is_none() && r.due_ms <= now {
                r.fired_ms = Some(now);
                fire.push(r.clone());
                dirty = true;
            }
        }
                                                                                   
        for r in s.items.iter_mut() {
            if r.repeat_min > 0 && r.fired_ms.is_some() {
                let step = r.repeat_min as i64 * 60_000;
                while r.due_ms <= now {
                    r.due_ms += step;
                }
                r.fired_ms = None;
                dirty = true;
            }
        }
        for r in s.items.iter() {
            if r.fired_ms.is_none() {
                next = Some(next.map_or(r.due_ms, |n: i64| n.min(r.due_ms)));
            }
        }
        if dirty {
            prune(&mut s);
            persist(&s);
        }
    }
    if !fire.is_empty() {
        announce_change();
    }
    for r in fire {
        if let Some(a) = crate::app_opt() {
            let _ = a.emit("reminder:due", Due { id: r.id, text: r.text.clone(), kind: r.kind.clone() });
        }
                                                                                               
                                                                                          
                                                                                               
                                                                  
        if !is_routine_kind(&r.kind) && crate::settings::read_bool("reminders.toasts", true) {
            let snooze = crate::settings::read("reminders.snoozeMinutes").as_f64().unwrap_or(10.0);
            let title = if r.kind == "timer" { "Timer" } else { "Reminder" };
                                                                                              
                                              
                                                                                                
                                                                                              
                                                                                             
                                                                                               
                          
            let key = issue_action_token(r.id);
            crate::system::toast_tagged(
                title,
                &r.text,
                &[
                    ("Done", &format!("wren://reminder/done/{}/{key}", r.id)),
                    (&format!("Snooze {} min", snooze.round() as i64), &format!("wren://reminder/snooze/{}/{key}", r.id)),
                ],
                &format!("reminder-{}", r.id),
            );
        }
    }
    next
}

pub fn start() {
    if STOP.load(Ordering::Relaxed) {
        return;
    }
    std::thread::Builder::new()
        .name("dth-reminders".into())
        .spawn(|| {
            loop {
                if STOP.load(Ordering::Relaxed) {
                    return;
                }
                let next = tick();
                                                                                            
                let nap = match next {
                    Some(t) => ((t - now_ms()).max(50) as u64).min(60_000),
                    None => 60_000,
                };
                let (m, cv) = wake();
                let mut g = m.lock().expect("reminder wake");
                if !*g {
                    let (ng, _) = cv.wait_timeout(g, Duration::from_millis(nap)).expect("reminder wait");
                    g = ng;
                }
                *g = false;
            }
        })
        .expect("spawn reminder thread");
}

pub fn stop() {
    STOP.store(true, Ordering::Relaxed);
    nudge();
}
