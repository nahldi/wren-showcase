                                                                                               
                                                                                                
                                                                           
use parking_lot::RwLock;
use serde_json::{json, Value};
use std::sync::OnceLock;

static SETTINGS: OnceLock<RwLock<Value>> = OnceLock::new();

                                                                                         
pub fn defaults() -> Value {
    json!({
        "version": 1,
        "onboarded": false,
                                                                                          



        "launchAtLogin": false,
                                                                                                                                                                                                             












        "taskbarEntry": false,

        "hotkeys": {
            "talk": ["ctrl", "alt"],
                                                                                                                                                                                                           














            "dictate": ["ctrl", "alt", "shift"],
            "quickbarTapKey": "ctrl",
            "quickbarTaps": 2,
            "quickbarKey": "space",
                                                                                                                                                                                                                       




            "dictateToggle": ["ctrl", "win"],
            "dictateToggleTaps": 2,
            "dictateToggleGapMs": 400,
            "minHoldMs": 300
        },

        "companion": {
            "color": "#7C9CFF",
            "size": 1.0,
            "followCursor": true,
            "hideInFullscreen": true,
            "style": "orb",
            "offsetX": 34,
            "offsetY": 24,
            "docked": false,
                                                                           
            "shakeToDetach": true,
            "shakeSensitivity": 0.5,
                                                                                        
            "highlightWhileTalking": true
        },

        "privacy": {
                                                                                                                                                                                             







            "showInRecordings": true,
            "keepScreensInHistory": false,
            "markCursor": true,
            "allMonitors": false,
                                                                
            "cropToWindow": true,
                                                                                     
            "localOnly": false,
            "monitor": null
        },

        "voice": {
            "speak": true,
            "speakTyped": false,
                                                                                               
            "tts": "system",
            "voice": "",
                                                                                          
                                                                                                  
                                                                                            
            "rate": 0,
            "pitch": 1.0,
            "volume": 1.0,
            "onnxModel": "",
            "stt": "whisper-local",
            "whisperModel": "onnx-community/whisper-base",
            "language": "auto",
            "micDeviceId": "",
            "outputDeviceId": "",
            "barge": true
        },

        "models": {
            "chat": { "provider": "", "model": "" },
            "fast": { "provider": "", "model": "" },
            "vision": { "provider": "", "model": "" },
            "agent": { "runner": "claude", "model": "" }
        },
        "providers": {},

        "smartContext": {
            "ocr": true,
            "uia": true,
            "activeWindow": true,
            "clipboard": false,
            "budgetMs": 1400,
            "waitMs": 900
        },

        "sessions": {
            "claudeEnabled": true,
            "codexEnabled": true,
            "announceFinished": true,
                                                                                                                                                                       



            "speakFinished": false
        },

        "tasks": {
            "runner": "claude",
            "folder": "",
            "maxConcurrent": 2,
            "autoApprove": false,
                                                                                         
            "speakAlerts": true
        },

                                                                                              
                                                                                                
                                                                           
        "answer": { "maxTokens": 1400 },

        "reminders": { "toasts": true, "speak": true, "snoozeMinutes": 10 },

                                                                                                                                           



        "notifications": { "toasts": true },

                                                                                                                   



        "actions": { "permission": "ask" },

        "watch": { "intervalSec": 3, "maxMinutes": 20 },

        "bridge": { "enabled": true },

        "memory": { "enabled": true, "maxFacts": 300 },

                                                                                                 
                                                                                                   
                                                                                                 
                                                                                             
                                                                                                  

        "sounds": { "enabled": true, "volume": 0.5 },

        "ui": { "theme": "system", "accent": "#7C9CFF", "reduceMotion": false, "startPage": "chat" },

                                                                                                
                                                                                                   
                                                                                 
                                                                                               
                                                            
        "notch": { "positions": {} },

                                                                                          
        "diagnostics": { "selfTest": false, "notchTrace": false, "layoutTrace": false },
                                                                                            
                                                                                            
                                                                                             
                                                                         
        "capture": { "maxEdge": 1456 },
                                                                                           
                                                                                                 
                                                                                                 
        "lessons": { "save": false, "maxCount": 50, "maxBytes": 8388608 },
                                                                                            
                                                                                              
                                                                                         
        "notices": {}
    })
}

fn path() -> std::path::PathBuf {
    crate::paths::data_dir().join("settings.json")
}

                               
   
                                                                                              
                                                                                              
                                                                                            
                                                                        
fn merge_with(base: &mut Value, patch: &Value, null_removes: bool) {
    match (base, patch) {
        (Value::Object(b), Value::Object(p)) => {
            for (k, v) in p {
                if v.is_null() && null_removes {
                    b.remove(k);
                } else if let Some(slot) = b.get_mut(k) {
                    if slot.is_object() && v.is_object() {
                        merge_with(slot, v, null_removes);
                    } else {
                        *slot = v.clone();
                    }
                } else {
                    b.insert(k.clone(), v.clone());
                }
            }
        }
        (b, p) => *b = p.clone(),
    }
}

fn merge(base: &mut Value, patch: &Value) {
    merge_with(base, patch, true);
}

fn store() -> &'static RwLock<Value> {
    SETTINGS.get_or_init(|| {
        let mut v = defaults();
        if let Ok(text) = std::fs::read_to_string(path()) {
                                                                                              
                                                                                             
            let text = text.trim_start_matches('\u{feff}');
            match serde_json::from_str::<Value>(text) {
                                                                                  
                Ok(saved) => merge_with(&mut v, &saved, false),
                Err(e) => {
                                                                                            
                    eprintln!("settings.json is not readable ({e}); using defaults");
                    let _ = std::fs::rename(path(), path().with_extension("json.unreadable"));
                }
            }
        }
        RwLock::new(v)
    })
}

pub fn get() -> Value {
    store().read().clone()
}

                                                                                              
                                                                                                
                           
pub fn patch(p: &Value) -> Result<Value, String> {
    let mut w = store().write();
    merge(&mut w, p);
    let snapshot = w.clone();
    drop(w);
    write_merged(p)?;
    Ok(snapshot)
}

                                              
fn read_file() -> Option<Value> {
    std::fs::read_to_string(path())
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(t.trim_start_matches('\u{feff}')).ok())
}

                                                                              
   
                                                                                              
                                                                                           
                                                                                             
                                                               
   
                                                                                              
                                                                                            
                                                                                               
                                                                                             
                                                                                            
                                                     
fn write_merged(p: &Value) -> Result<(), String> {
    let mut on_disk = read_file().unwrap_or_else(|| Value::Object(Default::default()));
    merge_with(&mut on_disk, p, true);
    write_whole(&on_disk)
}

fn write_whole(snapshot: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(snapshot).map_err(|e| format!("could not serialise settings: {e}"))?;
    crate::paths::write_atomic(&path(), &bytes).map_err(|e| {
        let msg = format!("could not write {}: {e}", path().display());
        crate::log::error("settings", &msg);
        msg
    })
}

                                                                                      
   
                                                                                            
                                                                                              
                                                                                           
                                                                                                 
                                                                                           
   
                                                                                                 
                                                                                               
                                                                                           
                                                                                              
pub fn repair_hotkey_collision() {
    let s = get();
    let as_set = |key: &str| -> Vec<String> {
        let mut v: Vec<String> = s
            .pointer(key)
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str()).map(|x| x.to_ascii_lowercase()).collect())
            .unwrap_or_default();
        v.sort();
        v.dedup();
        v
    };
    let hold = as_set("/hotkeys/dictate");
    let toggle = as_set("/hotkeys/dictateToggle");
    if hold.is_empty() || toggle.is_empty() || hold != toggle {
        return;
    }
    let replacement = serde_json::json!(["ctrl", "alt", "shift"]);
                                                                                                
                                                                                              
                                                                                                
                                                                                             
                                                                 
    let notice = serde_json::json!({
        "from": hold.join("+"),
        "to": "ctrl+alt+shift",
        "at": crate::log::stamp_now(),
        "why": "the double-tap toggle is on the same chord, so hold-to-dictate could never fire",
    });
    match patch(&serde_json::json!({
        "hotkeys": { "dictate": replacement },
        "notices": { "hotkeyRepair": notice },
    })) {
        Ok(_) => crate::log::info(
            "settings",
            format!(
                "moved hold-to-dictate off {} because the double-tap toggle is on the same chord and could never fire; it is now ctrl+alt+shift",
                hold.join("+")
            ),
        ),
        Err(e) => crate::log::error("settings", format!("could not move hold-to-dictate off the toggle's chord: {e}")),
    }
}

                                                                
   
                                                                                                
                                                                                                 
                                                                                                
                                                                                              
          
   
                                                                                              
                                                                                               
pub fn repair_voice_rate() {
    let stored = get().pointer("/voice/rate").and_then(|v| v.as_f64());
    if stored != Some(1.0) {
        return;
    }
    match patch(&serde_json::json!({ "voice": { "rate": 0 } })) {
        Ok(_) => crate::log::info("settings", "voice.rate was the old default 1 (one percent fast on a percent scale); set to 0, normal speed"),
        Err(e) => crate::log::error("settings", format!("could not reset voice.rate from the old default 1: {e}")),
    }
}

                                                                                
   
                                                                                            
                                                                                         
                                                                                           
                                                                                
pub fn normalise_file() {
    let on_disk = read_file();
                                                                                         
                                                                                               
                                    
    let mut merged = get();
    if let Some(d) = &on_disk {
        merge_with(&mut merged, d, false);
    }
    if on_disk.as_ref() == Some(&merged) {
        return;
    }
    match write_whole(&merged) {
        Ok(()) => crate::log::info(
            "settings",
            match on_disk {
                Some(_) => "rewrote settings.json in full, since the file was a fragment",
                None => "wrote settings.json for the first time",
            },
        ),
        Err(e) => crate::log::error("settings", format!("could not normalise settings.json: {e}")),
    }
}

                                                                   
   
                                                                                                
                                                                                             
                                 
pub fn hide_from_recordings() -> bool {
    !read_bool("privacy.showInRecordings", true)
}

                                                       
pub fn read(key: &str) -> Value {
    let s = store().read();
    let mut cur = &*s;
    for part in key.split('.') {
        match cur.get(part) {
            Some(v) => cur = v,
            None => return Value::Null,
        }
    }
    cur.clone()
}

pub fn read_bool(key: &str, default: bool) -> bool {
    read(key).as_bool().unwrap_or(default)
}

pub fn read_u64(key: &str, default: u64) -> u64 {
    read(key).as_u64().unwrap_or(default)
}

                                                                 
pub fn local_only() -> bool {
    read_bool("privacy.localOnly", false)
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                         
                                                                                                
    #[test]
    fn a_complete_file_round_trips_without_changing() {
        let mut loaded = defaults();
        let written = serde_json::to_string_pretty(&defaults()).expect("serialise");
        let parsed: Value = serde_json::from_str(&written).expect("parse");
        merge_with(&mut loaded, &parsed, false);
        assert_eq!(loaded, parsed, "loading the defaults back must produce exactly what was written");
        assert!(parsed.pointer("/privacy/monitor").is_some(), "a null value must survive the round trip");
    }

                                                               
    #[test]
    fn a_patch_null_still_removes() {
        let mut v = serde_json::json!({ "a": 1, "b": { "c": 2 } });
        merge(&mut v, &serde_json::json!({ "a": null }));
        assert!(v.get("a").is_none());
        assert_eq!(v.pointer("/b/c"), Some(&serde_json::json!(2)));
    }
}

#[cfg(test)]
mod no_clobber_tests {
    use super::*;

                                                            
       
                                                                                                
                                                                                             
                                                                                           
                                                                                              
                                       
    #[test]
    fn a_write_keeps_the_keys_it_was_not_given() {
                                                                                         
        let mut on_disk: Value = serde_json::json!({
            "privacy": { "showInRecordings": true, "somethingWeHaveNeverHeardOf": 7 },
            "aKeyFromAFutureVersion": { "deep": ["values", 1, null] },
            "voice": { "tts": "system", "rate": 1.0 }
        });

                            
        merge_with(&mut on_disk, &serde_json::json!({ "voice": { "rate": 1.5 } }), true);

        assert_eq!(on_disk.pointer("/voice/rate").and_then(Value::as_f64), Some(1.5), "the changed leaf is changed");
        assert_eq!(on_disk.pointer("/voice/tts").and_then(Value::as_str), Some("system"), "its sibling survives");
        assert_eq!(
            on_disk.pointer("/privacy/showInRecordings").and_then(Value::as_bool),
            Some(true),
            "an unrelated branch survives, which is the edit that was being reverted"
        );
        assert_eq!(
            on_disk.pointer("/privacy/somethingWeHaveNeverHeardOf").and_then(Value::as_u64),
            Some(7),
            "a key this version does not know must not be dropped"
        );
        assert!(on_disk.pointer("/aKeyFromAFutureVersion/deep").is_some(), "a whole unknown branch survives");

                                                                                             
        merge_with(&mut on_disk, &serde_json::json!({ "privacy": { "somethingWeHaveNeverHeardOf": null } }), true);
        assert!(
            on_disk.pointer("/privacy/somethingWeHaveNeverHeardOf").is_none(),
            "an explicit null in a patch is still a removal"
        );
    }
}
