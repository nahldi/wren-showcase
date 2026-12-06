use std::path::PathBuf;

                                         
pub fn data_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("Wren");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

pub fn home_dir() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

                                                                                             
                                                                                             
                                                                                         
                                                                 
const RUST_OWNED: [&str; 8] = [
    "settings.json",
    "secrets.bin",
    "reminders.json",
                                                                                             
                                                                                             
    "routine-claims.json",
    "bridge.json",
    ".data-migrated",
    "logs\\wren.log",
    "logs\\errors.jsonl",
];

                                                                                           
                                                                                          
                                          
const DEVICE_NAMES: [&str; 22] = [
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3",
    "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

                                                                   
   
                                                                                                  
                                                                                                 
                                                                                         
                                                                                            
                                                                                              
                                                                                  
fn normalise(rel: &str) -> Result<String, String> {
    let bad = |why: &str| Err(format!("path not allowed ({why}): {rel}"));
    if rel.is_empty() {
        return bad("empty");
    }
    if rel.contains(':') {
        return bad("a drive or a stream name");
    }
    if rel.contains('\0') {
        return bad("an embedded null");
    }
    let unified = rel.replace('/', "\\");
    if unified.starts_with('\\') {
        return bad("absolute or a UNC share");
    }
    let mut parts: Vec<String> = Vec::new();
    for raw in unified.split('\\') {
                                                                                                
                                                                                     
        let part = raw.trim_end_matches([' ', '.']);
        if part.is_empty() {
                                                                                                
                                                                                         
                                                                                         
            if raw.trim_matches(' ') == "." || raw.trim_matches(' ').is_empty() {
                continue;
            }
            return bad("a dot component");
        }
        let stem = part.split('.').next().unwrap_or(part).to_ascii_lowercase();
        if DEVICE_NAMES.contains(&stem.as_str()) {
            return bad("a Windows device name");
        }
        parts.push(part.to_string());
    }
    if parts.is_empty() {
        return bad("no file named");
    }
    Ok(parts.join("\\"))
}

fn is_rust_owned(norm: &str) -> bool {
    let lower = norm.to_ascii_lowercase();
                                                                                             
                                                                                             
                 
    if lower.starts_with("lessons\\") || lower.starts_with("lessons/") {
        return true;
    }
    RUST_OWNED.iter().any(|f| lower == f.to_ascii_lowercase())
}

                                                                                  
pub fn safe_join(rel: &str) -> Result<PathBuf, String> {
    Ok(data_dir().join(normalise(rel)?))
}

                                                                                       
pub fn safe_join_write(rel: &str) -> Result<PathBuf, String> {
    let norm = normalise(rel)?;
    if is_rust_owned(&norm) {
        return Err(format!(
            "{rel} belongs to the core, so it has one writer. Use the commands for it instead of writing the file."
        ));
    }
    Ok(data_dir().join(norm))
}

                                           
   
                                                                                              
                                                                                              
                                                                                                
                                                                                           
                                                                                        
                                                                  
pub fn is_absent(e: &std::io::Error) -> bool {
    matches!(e.kind(), std::io::ErrorKind::NotFound)
}

                                                                                           
                                                                                             
                                                                                        
                                                                                     
   
                                                                                              
                                                                                                
                                                                                              
                                                
pub fn safe_join_read_lesson(id: &str) -> Result<PathBuf, String> {
    let id = id.trim();
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("that is not a lesson id".into());
    }
    Ok(data_dir().join("lessons").join(format!("{id}.json")))
}

pub fn write_atomic(path: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension(format!("tmp{}", std::process::id()));
    std::fs::write(&tmp, bytes)?;
    let mut last = None;
    for attempt in 0..5u32 {
        match std::fs::rename(&tmp, path) {
            Ok(()) => return Ok(()),
            Err(e) => {
                last = Some(e);
                std::thread::sleep(std::time::Duration::from_millis(15 * (1 << attempt)));
            }
        }
    }
                                                                                                 
                                                                                   
    match std::fs::write(path, bytes) {
        Ok(()) => {
            let _ = std::fs::remove_file(&tmp);
            Ok(())
        }
        Err(_) => Err(last.unwrap_or_else(|| std::io::Error::other("rename failed"))),
    }
}

                                                                                                 
                                                                         
const TEMP_SWEEP_DEPTH: usize = 3;
const TEMP_SWEEP_LIMIT: usize = 4000;

                                                                                            
   
                                                                                                
                                                                                                   
                                                                          
fn temp_pid(name: &str) -> Option<u32> {
    let (stem, tail) = name.rsplit_once(".tmp")?;
    if stem.is_empty() || tail.is_empty() || !tail.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    tail.parse().ok()
}

                                                                                                  
   
                                                                                                
                                                                                             
                                                                                                 
                                                                                                 
                                                                                         
   
                                                 
                                                                               
                                                                                      
                                                                                               
                        
   
                                                                                               
                                                                                              
                                                              
pub fn sweep_temps(dir: &std::path::Path, before: std::time::SystemTime, ours: u32) -> (usize, usize) {
    let (mut removed, mut kept, mut seen) = (0usize, 0usize, 0usize);
    let mut todo = vec![(dir.to_path_buf(), 1usize)];
    while let Some((d, depth)) = todo.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            seen += 1;
            if seen > TEMP_SWEEP_LIMIT {
                return (removed, kept);
            }
            let p = e.path();
                                                             
            let Ok(meta) = std::fs::symlink_metadata(&p) else { continue };
            if meta.is_dir() {
                if depth < TEMP_SWEEP_DEPTH {
                    todo.push((p, depth + 1));
                }
                continue;
            }
            if !meta.is_file() {
                continue;
            }
            let Some(name) = e.file_name().to_str().map(str::to_owned) else { continue };
            let Some(pid) = temp_pid(&name) else { continue };
            if pid == ours || !matches!(meta.modified(), Ok(t) if t < before) {
                kept += 1;
                continue;
            }
            if std::fs::remove_file(&p).is_ok() {
                removed += 1;
            } else {
                kept += 1;
            }
        }
    }
    (removed, kept)
}

                                                                                            
                                                                             
static STARTED: std::sync::OnceLock<std::time::SystemTime> = std::sync::OnceLock::new();

                                                                         
pub fn note_start() {
    let _ = STARTED.set(std::time::SystemTime::now());
}

                                                                                              
                                                                                                 
                                                          
pub fn sweep_stale_temps() {
    let started = STARTED.get().copied().unwrap_or_else(std::time::SystemTime::now);
    let (removed, kept) = sweep_temps(&data_dir(), started, std::process::id());
    if removed > 0 {
        crate::log::info("app", format!("cleared {removed} temp file(s) an interrupted write left behind, and left {kept} in place"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                           
    #[test]
    fn the_core_owned_files_cannot_be_written_from_a_webview() {
        for name in ["settings.json", "secrets.bin", "reminders.json", "bridge.json", "logs/wren.log", "logs/errors.jsonl", r"LOGS\WREN.LOG", "/settings.json"] {
            assert!(safe_join_write(name).is_err(), "{name} must be refused for writing");
                                                                      
            assert!(safe_join(name.trim_start_matches('/')).is_ok(), "{name} should still resolve for reading");
        }
    }

    #[test]
    fn ordinary_files_are_still_writable() {
        for name in ["memory.json", "history/2026-10-29.jsonl", "history/shots/x.jpg", "tasks/abc/log.txt", "turns/2026/screen-1.jpg"] {
            assert!(safe_join_write(name).is_ok(), "{name} should be writable");
        }
    }

                                                                                      
    #[test]
    fn a_missing_thing_is_an_absence_and_everything_else_is_a_failure() {
        let missing = std::io::Error::from(std::io::ErrorKind::NotFound);
        assert!(is_absent(&missing), "a missing file is an absence");
                                                                                           
        assert!(is_absent(&std::io::Error::from_raw_os_error(2)));
        assert!(is_absent(&std::io::Error::from_raw_os_error(3)));
                                                                                 
        assert!(!is_absent(&std::io::Error::from_raw_os_error(5)), "access denied is a failure");
        assert!(!is_absent(&std::io::Error::from(std::io::ErrorKind::PermissionDenied)));
    }

    #[test]
    fn escaping_the_data_directory_is_refused() {
        for bad in ["../outside.txt", r"C:\windows\system32\x", r"\\server\share\x"] {
            assert!(safe_join_write(bad).is_err(), "{bad} must be refused");
        }
    }

                                                                                              
                                                                                              
    #[test]
    fn the_core_owned_guard_holds_for_every_spelling_of_the_same_file() {
        for name in [
            r".\settings.json",
            "./settings.json",
            "settings.json.",
            "settings.json ",
            "settings.json. ",
            "SETTINGS.JSON",
            r"logs\.\wren.log",
            r"logs\\wren.log",
            "logs/wren.log.",
            r".\secrets.bin",
        ] {
            assert!(
                safe_join_write(name).is_err(),
                "{name:?} resolves to a core-owned file and must be refused for writing"
            );
        }
    }

                                                                                             
                                       
    #[test]
    fn a_parent_directory_is_refused_in_every_spelling() {
        for bad in ["..", "../x", r"..\x", "a/../../x", r"a\..\..\x", ".. /x", "...", r"a\...\x"] {
            assert!(safe_join(bad).is_err(), "{bad:?} must be refused");
        }
    }

                                                                                             
                                                                                     
    #[test]
    fn windows_device_names_are_refused() {
        for bad in ["NUL", "con", "history/con.jsonl", "aux.txt", "COM1", r"turns\lpt3.jpg", "nul."] {
            assert!(safe_join(bad).is_err(), "{bad:?} is a device name and must be refused");
        }
                                                               
        assert!(safe_join("console.json").is_ok());
        assert!(safe_join("auxiliary/notes.txt").is_ok());
    }

                                                                                 
    #[test]
    fn every_resolved_path_stays_under_the_data_directory() {
        let base = data_dir();
        for ok in ["memory.json", "history/2026-10-29.jsonl", r"tasks\abc\log.txt", "./notes.txt", "a//b/c.txt"] {
            let p = safe_join(ok).unwrap_or_else(|e| panic!("{ok:?} should resolve: {e}"));
            assert!(p.starts_with(&base), "{ok:?} resolved outside the data dir: {}", p.display());
            assert!(!p.to_string_lossy().contains(r"\.\"), "{ok:?} kept a dot component: {}", p.display());
        }
    }

                                                                                                  
                                      
    #[test]
    fn a_temp_is_recognised_by_the_pid_in_its_name() {
        assert_eq!(temp_pid("settings.tmp13172"), Some(13172));
        assert_eq!(temp_pid("wren.tmp4"), Some(4));
                                                                                         
        assert_eq!(temp_pid(".data-migrated.tmp900"), Some(900));
        for real in ["settings.json", "notes.tmp", "report.tmpl", "secrets.bin", ".tmp7", "a.tmp12x", "a.tmp-3", "tmp99"] {
            assert_eq!(temp_pid(real), None, "{real} is somebody's real file");
        }
    }

                                                                                               
                                                                     
    #[test]
    fn the_sweep_removes_a_stale_temp_and_leaves_every_real_file() {
        let ours = std::process::id();
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let root = std::env::temp_dir().join(format!("wren-sweep-{ours}-{stamp}"));
        std::fs::create_dir_all(root.join("logs")).expect("scratch tree");
        std::fs::create_dir_all(root.join("keep.tmp999")).expect("scratch tree");

        let mine = format!("settings.tmp{ours}");
        let survivors = ["settings.json", mine.as_str(), "notes.tmp", "report.tmpl"];
        let doomed = ["settings.tmp13172", "logs/wren.tmp424242"];
        for f in survivors.iter().chain(doomed.iter()) {
            std::fs::write(root.join(f), b"x").expect("scratch file");
        }

        let now = std::time::SystemTime::now();
        let minute = std::time::Duration::from_secs(60);

                                                                                                  
                                                                      
        assert_eq!(sweep_temps(&root, now - minute, ours).0, 0, "a temp newer than the process stays");
        assert!(root.join("settings.tmp13172").exists(), "the age guard has to hold on its own");

        let (removed, kept) = sweep_temps(&root, now + minute, ours);
        assert_eq!(removed, 2, "both stale temps go");
        assert_eq!(kept, 1, "our own temp is the one it kept");
        for f in survivors {
            assert!(root.join(f).exists(), "{f} must survive the sweep");
        }
        for f in doomed {
            assert!(!root.join(f).exists(), "{f} should be gone");
        }
        assert!(root.join("keep.tmp999").is_dir(), "a directory named like a temp is never removed");

                                                                                      
        for f in survivors.iter().chain(doomed.iter()) {
            let _ = std::fs::remove_file(root.join(f));
        }
        for d in ["logs", "keep.tmp999"] {
            let _ = std::fs::remove_dir(root.join(d));
        }
        let _ = std::fs::remove_dir(&root);
        assert!(!root.exists(), "the test cleans up after itself");
    }
}
