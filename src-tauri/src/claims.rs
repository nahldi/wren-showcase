                                                           
   
                                                                                              
                                                                                            
                                                                                             
                                                                                             
                                                                                           
                                                                                            
                                                                              
   
                                                                                             
                                                                                               
                                                                                             
                                                                                             
                                                                   

use parking_lot::Mutex;
use std::collections::HashMap;

                                                                                              
                                                                                    
const DEFAULT_WINDOW_MS: u64 = 45_000;

                                                                                             
                                                                  
const FORGET_AFTER_MS: u64 = 7 * 24 * 60 * 60 * 1000;

static CLAIMS: Mutex<Option<HashMap<String, u64>>> = Mutex::new(None);

fn path() -> std::path::PathBuf {
    crate::paths::data_dir().join("routine-claims.json")
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn load() -> HashMap<String, u64> {
    let Ok(text) = std::fs::read_to_string(path()) else {
        return HashMap::new();
    };
    serde_json::from_str::<HashMap<String, u64>>(text.trim_start_matches('\u{feff}')).unwrap_or_default()
}

fn persist(map: &HashMap<String, u64>) {
    let Ok(bytes) = serde_json::to_vec_pretty(map) else { return };
    if let Err(e) = crate::paths::write_atomic(&path(), &bytes) {
                                                                                                
                                                                         
        crate::log::error("routines", format!("could not record a routine claim: {e}"));
    }
}

                                                                            
   
                                                                                               
                                                                                
fn decide(map: &mut HashMap<String, u64>, id: &str, now: u64, window: u64) -> bool {
    let last = map.get(id).copied().unwrap_or(0);
    if last != 0 && now.saturating_sub(last) < window {
        return false;
    }
    map.insert(id.to_string(), now);
    true
}

                                                                    
   
                                                                                               
                                                                   
#[tauri::command]
pub fn routine_claim(id: String, window_ms: Option<u64>) -> bool {
    let id = id.trim().to_string();
    if id.is_empty() {
        return false;
    }
    let window = window_ms.unwrap_or(DEFAULT_WINDOW_MS);
    let now = now_ms();
    let snapshot = {
        let mut g = CLAIMS.lock();
        let map = g.get_or_insert_with(load);
        if !decide(map, &id, now, window) {
            crate::log::info("routines", format!("refused a duplicate claim for {id}"));
            return false;
        }
        map.retain(|_, at| now.saturating_sub(*at) < FORGET_AFTER_MS);
        map.clone()
    };
    persist(&snapshot);
    true
}

                                                                                             
   
                                                                                              
                                                                     
#[tauri::command]
pub fn routine_release(id: String) {
    let snapshot = {
        let mut g = CLAIMS.lock();
        let map = g.get_or_insert_with(load);
        if map.remove(id.trim()).is_none() {
            return;
        }
        map.clone()
    };
    persist(&snapshot);
}

#[cfg(test)]
mod tests {
    use super::*;

                                             
       
                                                                                                
                                                               
    #[test]
    fn exactly_one_caller_wins_a_window() {
        let mut map = HashMap::new();
        let t = 1_000_000_u64;

        assert!(decide(&mut map, "daily-standup", t, 45_000), "the first asker runs it");
        assert!(!decide(&mut map, "daily-standup", t, 45_000), "a second asker at the same instant must not");
        assert!(!decide(&mut map, "daily-standup", t + 44_999, 45_000), "nor one just inside the window");
        assert!(decide(&mut map, "daily-standup", t + 45_000, 45_000), "the next occurrence may run");

                                                                      
        assert!(decide(&mut map, "other", t, 45_000), "a different routine has its own claim");

                                                                                      
        map.remove("other");
        assert!(decide(&mut map, "other", t + 1, 45_000), "a released claim can be retaken");
    }

                                                                                               
    #[test]
    fn old_claims_expire_and_are_forgotten() {
        let mut map = HashMap::new();
        let old = 10_u64;
        map.insert("ancient".to_string(), old);
        let now = old + FORGET_AFTER_MS + 1;
        assert!(decide(&mut map, "ancient", now, 45_000), "a claim far in the past does not block");
        map.retain(|_, at| now.saturating_sub(*at) < FORGET_AFTER_MS);
        assert_eq!(map.len(), 1, "the pruned map keeps only the fresh claim");
        assert!(map.contains_key("ancient"));
    }
}
