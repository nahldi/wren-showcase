                                                                                                                                                                                                                                                                                                              







































use serde::{Deserialize, Serialize};
use serde_json::Value;

                                                                               
#[derive(Serialize, Deserialize, Clone)]
pub struct TimedMark {
    pub at_ms: u64,
                                                                       
    pub mark: Value,
}

                                       
#[derive(Serialize, Deserialize, Clone)]
pub struct TimedLine {
    pub at_ms: u64,
    pub text: String,
}

                                                                
#[derive(Serialize, Deserialize, Clone)]
pub struct LessonScreen {
    pub w: i32,
    pub h: i32,
    pub scale: f64,
}

                    
#[derive(Serialize, Deserialize, Clone)]
pub struct Lesson {
                                                                                               
    pub v: u32,
    pub id: String,
    pub title: String,
                                                             
    pub created_at: String,
    pub duration_ms: u64,
                                                                                          
    pub process: String,
    pub window_title: String,
    pub screen: LessonScreen,
    pub marks: Vec<TimedMark>,
    pub narration: Vec<TimedLine>,
}

                                                            
#[derive(Serialize)]
pub struct LessonMeta {
    pub id: String,
    pub title: String,
    pub created_at: String,
    pub duration_ms: u64,
    pub process: String,
    pub window_title: String,
    pub marks: usize,
    pub narration: usize,
    pub bytes: u64,
}

const SHAPE: u32 = 1;
const DEFAULT_MAX_COUNT: u64 = 50;
const DEFAULT_MAX_BYTES: u64 = 8 * 1024 * 1024;

fn dir() -> std::path::PathBuf {
    crate::paths::data_dir().join("lessons")
}

fn saving_on() -> bool {
    crate::settings::read_bool("lessons.save", false)
}

fn meta_of(l: &Lesson, bytes: u64) -> LessonMeta {
    LessonMeta {
        id: l.id.clone(),
        title: l.title.clone(),
        created_at: l.created_at.clone(),
        duration_ms: l.duration_ms,
        process: l.process.clone(),
        window_title: l.window_title.clone(),
        marks: l.marks.len(),
        narration: l.narration.len(),
        bytes,
    }
}

                                             
pub struct Scan {
    pub lessons: Vec<(Lesson, u64)>,
                                                                                           
    pub unreadable: usize,
}

                                                                      
   
                                                                                               
                                                                                               
                                                                                               
                                                                                               
                                                                          
fn read_all() -> Result<Scan, String> {
    let entries = match std::fs::read_dir(dir()) {
        Ok(e) => e,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Scan { lessons: Vec::new(), unreadable: 0 }),
        Err(e) => return Err(format!("the lessons folder could not be read: {e}")),
    };
    let mut unreadable = 0usize;
    let mut out: Vec<(Lesson, u64)> = Vec::new();
    for e in entries.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()) != Some("json") {
            continue;
        }
        let bytes = e.metadata().map(|m| m.len()).unwrap_or(0);
        let Ok(text) = std::fs::read_to_string(&p) else {
            unreadable += 1;
            crate::log::error("lessons", format!("a lesson file could not be opened: {}", p.display()));
            continue;
        };
                                                                                               
                                                                                                 
                                                                 
        match serde_json::from_str::<Lesson>(text.trim_start_matches('\u{feff}')) {
            Ok(l) => out.push((l, bytes)),
            Err(e) => {
                unreadable += 1;
                crate::log::error("lessons", format!("skipping an unreadable lesson at {}: {e}", p.display()));
            }
        }
    }
    out.sort_by(|a, b| b.0.created_at.cmp(&a.0.created_at));
    Ok(Scan { lessons: out, unreadable })
}

                                                   
fn enforce_caps(keep: &str) {
    let max_count = crate::settings::read_u64("lessons.maxCount", DEFAULT_MAX_COUNT).clamp(1, 1000);
    let max_bytes = crate::settings::read_u64("lessons.maxBytes", DEFAULT_MAX_BYTES).clamp(64 * 1024, 512 * 1024 * 1024);
    let Ok(scan) = read_all() else { return };
    let all = scan.lessons;
    let mut total: u64 = all.iter().map(|(_, b)| *b).sum();
    let mut count = all.len() as u64;
                                                                                               
                                                                                            
                                                                                              
                           
    for (l, bytes) in all.iter().rev() {
        if l.id == keep {
            continue;
        }
        if count <= max_count && total <= max_bytes {
            break;
        }
        let p = dir().join(format!("{}.json", l.id));
        match std::fs::remove_file(&p) {
            Ok(()) => {
                total = total.saturating_sub(*bytes);
                count = count.saturating_sub(1);
                crate::log::info("lessons", format!("dropped the oldest lesson {} to stay inside the cap", l.id));
            }
            Err(e) => {
                crate::log::error("lessons", format!("could not drop {}: {e}", l.id));
                break;
            }
        }
    }
}

                                                
#[tauri::command]
pub fn lesson_save(
    title: String,
    process: String,
    window_title: String,
    screen: LessonScreen,
    duration_ms: u64,
    marks: Vec<TimedMark>,
    narration: Vec<TimedLine>,
) -> Result<LessonMeta, String> {
    if !saving_on() {
                                                                                               
                                                                                       
        return Err("saving lessons is off. Turn on lessons.save first.".into());
    }
    if marks.is_empty() {
        return Err("there are no marks to save".into());
    }
    let id = format!("l{}", uuid::Uuid::new_v4().simple());
    let lesson = Lesson {
        v: SHAPE,
        id: id.clone(),
        title: title.chars().take(120).collect(),
        created_at: crate::log::stamp_now(),
        duration_ms,
        process: process.chars().take(80).collect(),
        window_title: window_title.chars().take(160).collect(),
        screen,
        marks,
        narration,
    };
    let bytes = serde_json::to_vec_pretty(&lesson).map_err(|e| format!("could not serialise the lesson: {e}"))?;

                                                                                                
                                                                                              
                       
    let max_bytes = crate::settings::read_u64("lessons.maxBytes", DEFAULT_MAX_BYTES).clamp(64 * 1024, 512 * 1024 * 1024);
    if bytes.len() as u64 > max_bytes {
        return Err(format!(
            "that lesson is {} bytes and the whole store is capped at {max_bytes}. Raise lessons.maxBytes or draw a shorter lesson.",
            bytes.len()
        ));
    }

    std::fs::create_dir_all(dir()).map_err(|e| format!("could not make the lessons folder: {e}"))?;
    let path = dir().join(format!("{id}.json"));
    crate::paths::write_atomic(&path, &bytes).map_err(|e| format!("could not save the lesson: {e}"))?;
    let meta = meta_of(&lesson, bytes.len() as u64);
    enforce_caps(&id);
                                                                                              
                                                                                                 
                                                                                              
    if !path.exists() {
        crate::log::error("lessons", format!("{id} did not survive being saved"));
        return Err("the lesson was written and is no longer there, so it was not saved".into());
    }
    crate::log::info(
        "lessons",
        format!("saved {id}: {} marks, {} spoken lines, {} ms, {} bytes", meta.marks, meta.narration, meta.duration_ms, meta.bytes),
    );
    Ok(meta)
}

                                                        
   
                                                                                               
                                                                                                 
                                                              
#[derive(Serialize)]
pub struct LessonListing {
    pub lessons: Vec<LessonMeta>,
    pub unreadable: usize,
}

#[tauri::command(async)]
pub fn lesson_list() -> Result<LessonListing, String> {
    let scan = read_all()?;
    Ok(LessonListing {
        lessons: scan.lessons.iter().map(|(l, b)| meta_of(l, *b)).collect(),
        unreadable: scan.unreadable,
    })
}

                                          
#[tauri::command(async)]
pub fn lesson_get(id: String) -> Result<Lesson, String> {
    let p = crate::paths::safe_join_read_lesson(&id)?;
    let text = std::fs::read_to_string(&p).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            "there is no lesson with that id".to_string()
        } else {
            format!("could not read that lesson: {e}")
        }
    })?;
    serde_json::from_str::<Lesson>(text.trim_start_matches('\u{feff}')).map_err(|e| format!("that lesson could not be read: {e}"))
}

                                                                            
#[tauri::command]
pub fn lesson_delete(id: String) -> Result<(), String> {
    let p = crate::paths::safe_join_read_lesson(&id)?;
    match std::fs::remove_file(&p) {
        Ok(()) => {
            crate::log::info("lessons", format!("deleted {id}"));
            Ok(())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("could not delete that lesson: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                            
       
                                                                                                  
                                                                              
    #[test]
    fn saving_is_refused_until_the_operator_turns_it_on() {
                                                                                               
        assert!(!saving_on(), "lessons.save must default to off");
        let r = lesson_save(
            "test".into(),
            "test.exe".into(),
            "test".into(),
            LessonScreen { w: 1920, h: 1080, scale: 1.0 },
            1000,
            vec![TimedMark { at_ms: 0, mark: serde_json::json!({ "kind": "point" }) }],
            vec![],
        );
        let err = r.err().expect("saving must be refused while it is off");
        assert!(err.contains("lessons.save"), "the refusal has to name the setting, got: {err}");
    }
}
