                                                               
   
                                                                                                 
                                                                                                    
                                                                                              
                                                                                                
   
                                                                                                  
                                                                                               
                                                                                                 
                                                             
use std::path::{Path, PathBuf};

                                                                                             
pub const MARKER: &str = ".data-migrated";

                                                                 
const LEGACY_DIR: &str = "DTHelper";

                                                             
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Report {
                                                                                           
    pub ran: bool,
    pub moved: Vec<String>,
                                                                                  
    pub copied: Vec<String>,
                                                                                     
    pub skipped: Vec<String>,
    pub failed: Vec<String>,
                                                               
    pub old_dir_removed: bool,
}

impl Report {
    fn nothing_to_do() -> Self {
        Self::default()
    }

    pub fn touched_anything(&self) -> bool {
        !self.moved.is_empty() || !self.copied.is_empty() || !self.failed.is_empty()
    }
}

                                                           
fn legacy_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join(LEGACY_DIR)
}

                                                                                               
                                                        
pub fn run() {
    let old = legacy_dir();
                                                                                                
                                                                                        
    let new = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Wren");
    match migrate(&old, &new) {
        Ok(r) if r.touched_anything() => println!(
            "data folder migrated to {}: {} moved, {} copied, {} skipped, {} failed",
            new.display(),
            r.moved.len(),
            r.copied.len(),
            r.skipped.len(),
            r.failed.len()
        ),
        Ok(_) => {}
        Err(e) => eprintln!("could not migrate the old data folder: {e}"),
    }
}

                                               
   
                                                                                                
                                                                               
pub fn migrate(old: &Path, new: &Path) -> std::io::Result<Report> {
    migrate_with(old, new, |src, dest| std::fs::rename(src, dest))
}

                                                                                           
fn migrate_with<M>(old: &Path, new: &Path, mover: M) -> std::io::Result<Report>
where
    M: Fn(&Path, &Path) -> std::io::Result<()>,
{
    if new.join(MARKER).exists() {
        return Ok(Report::nothing_to_do());
    }
    if !old.is_dir() {
        return Ok(Report::nothing_to_do());
    }
                                                                                                
                                                                                                
    if new.exists() && new.read_dir()?.next().is_some() {
        return Ok(Report::nothing_to_do());
    }

    let mut report = Report { ran: true, ..Report::default() };
    std::fs::create_dir_all(new)?;

    let mut entries: Vec<_> = old.read_dir()?.filter_map(|e| e.ok()).collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let name = entry.file_name().to_string_lossy().to_string();
        let src = entry.path();
        let dest = new.join(entry.file_name());
        if dest.exists() {
            report.skipped.push(name);
            continue;
        }
        match mover(&src, &dest) {
            Ok(()) => report.moved.push(name),
                                                                                                 
                                                                                              
                                                                   
            Err(_) => match copy_entry(&src, &dest) {
                Ok(()) => report.copied.push(name),
                Err(_) => report.failed.push(name),
            },
        }
    }

                                                                                                
                                                                                               
                                        
    if report.failed.is_empty() && report.copied.is_empty() && std::fs::remove_dir(old).is_ok() {
        report.old_dir_removed = true;
    }

    let note = format!(
        "{{\"from\":\"{LEGACY_DIR}\",\"moved\":{},\"copied\":{},\"skipped\":{},\"failed\":{}}}",
        report.moved.len(),
        report.copied.len(),
        report.skipped.len(),
        report.failed.len()
    );
    crate::paths::write_atomic(&new.join(MARKER), note.as_bytes())?;
    Ok(report)
}

                                                                                
fn copy_entry(src: &Path, dest: &Path) -> std::io::Result<()> {
    if src.is_dir() {
        std::fs::create_dir_all(dest)?;
        for entry in src.read_dir()? {
            let entry = entry?;
            copy_entry(&entry.path(), &dest.join(entry.file_name()))?;
        }
        Ok(())
    } else {
        std::fs::copy(src, dest).map(|_| ())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::ErrorKind;

                                                                                               
    struct Scratch(PathBuf);

    impl Scratch {
        fn new(tag: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "wren-migrate-test-{tag}-{}-{:?}",
                std::process::id(),
                std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()
            ));
            std::fs::create_dir_all(&dir).expect("scratch dir");
            Self(dir)
        }
        fn path(&self, rel: &str) -> PathBuf {
            self.0.join(rel)
        }
    }

    impl Drop for Scratch {
                                                                                                  
                                                            
        fn drop(&mut self) {
            fn clear(dir: &Path) {
                let Ok(entries) = dir.read_dir() else { return };
                for entry in entries.filter_map(|e| e.ok()) {
                    let p = entry.path();
                                                                                       
                    let meta = match entry.metadata() {
                        Ok(m) => m,
                        Err(_) => continue,
                    };
                    if meta.is_dir() && !meta.file_type().is_symlink() {
                        clear(&p);
                        let _ = std::fs::remove_dir(&p);
                    } else {
                        let _ = std::fs::remove_file(&p);
                    }
                }
            }
            clear(&self.0);
            let _ = std::fs::remove_dir(&self.0);
        }
    }

                                                                                             
                          
    fn seed_old(old: &Path) {
        std::fs::create_dir_all(old.join("history")).expect("history dir");
        std::fs::write(old.join("settings.json"), br#"{"onboarded":true}"#).expect("settings");
        std::fs::write(old.join("reminders.json"), b"[]").expect("reminders");
                                                                                      
        std::fs::write(old.join("secrets.bin"), [0x01u8, 0x00, 0x00, 0x00, 0xD0, 0x8C, 0x9D, 0xDF]).expect("secrets");
        std::fs::write(old.join("history").join("0001.json"), b"{\"q\":\"hello\"}").expect("history file");
    }

    #[test]
    fn the_old_data_folder_is_moved_once_and_byte_for_byte() {
        let s = Scratch::new("happy");
        let old = s.path("Old");
        let new = s.path("Wren");
        seed_old(&old);
        let secrets_before = std::fs::read(old.join("secrets.bin")).expect("read secrets");

        let r = migrate(&old, &new).expect("migrate");

        assert!(r.ran, "a populated old folder and an absent new one must run the migration");
        assert_eq!(r.moved, vec!["history", "reminders.json", "secrets.bin", "settings.json"]);
        assert!(r.copied.is_empty() && r.failed.is_empty() && r.skipped.is_empty(), "{r:?}");
        assert_eq!(
            std::fs::read_to_string(new.join("settings.json")).expect("settings arrived"),
            r#"{"onboarded":true}"#
        );
        assert_eq!(
            std::fs::read(new.join("secrets.bin")).expect("secrets arrived"),
            secrets_before,
            "the DPAPI blob must arrive byte for byte, or the key inside it is lost"
        );
        assert_eq!(
            std::fs::read_to_string(new.join("history").join("0001.json")).expect("history arrived"),
            "{\"q\":\"hello\"}"
        );
        assert!(new.join(MARKER).exists(), "the marker must be written so this never runs twice");
        assert!(r.old_dir_removed && !old.exists(), "an emptied old folder is removed, not left behind");

                                                                                    
        seed_old(&old);
        std::fs::write(new.join("settings.json"), br#"{"onboarded":true,"voice":"x"}"#).expect("newer settings");
        let again = migrate(&old, &new).expect("second migrate");
        assert_eq!(again, Report::nothing_to_do(), "the migration must never run a second time");
        assert_eq!(
            std::fs::read_to_string(new.join("settings.json")).expect("settings"),
            r#"{"onboarded":true,"voice":"x"}"#,
            "a second run must not put the older settings file back"
        );
    }

                                                                                                 
                                                                           
    #[test]
    fn a_refused_move_copies_and_keeps_the_original() {
        let s = Scratch::new("fallback");
        let old = s.path("Old");
        let new = s.path("Wren");
        seed_old(&old);

        let r = migrate_with(&old, &new, |_, _| {
            Err(std::io::Error::new(ErrorKind::PermissionDenied, "held open by another process"))
        })
        .expect("migrate");

        assert!(r.ran);
        assert_eq!(r.copied, vec!["history", "reminders.json", "secrets.bin", "settings.json"]);
        assert!(r.moved.is_empty() && r.failed.is_empty(), "{r:?}");
        for rel in ["settings.json", "reminders.json", "secrets.bin"] {
            assert_eq!(
                std::fs::read(old.join(rel)).expect("original survives"),
                std::fs::read(new.join(rel)).expect("copy exists"),
                "{rel} must be copied byte for byte"
            );
        }
        assert_eq!(
            std::fs::read_to_string(new.join("history").join("0001.json")).expect("history copied"),
            "{\"q\":\"hello\"}"
        );
        assert!(old.exists(), "a copy fallback must leave the old folder alone");
        assert!(!r.old_dir_removed);
        assert!(new.join(MARKER).exists());
    }

                                                                                   
    #[test]
    fn existing_data_is_never_overwritten() {
        let s = Scratch::new("existing");
        let old = s.path("Old");
        let new = s.path("Wren");
        seed_old(&old);
        std::fs::create_dir_all(&new).expect("new dir");
        std::fs::write(new.join("settings.json"), br#"{"onboarded":false}"#).expect("current settings");

        let r = migrate(&old, &new).expect("migrate");

        assert_eq!(r, Report::nothing_to_do(), "a new folder with data in it must stop the migration");
        assert_eq!(
            std::fs::read_to_string(new.join("settings.json")).expect("settings"),
            r#"{"onboarded":false}"#
        );
        assert!(!new.join(MARKER).exists(), "a migration that did not run writes no marker");
        assert!(old.join("secrets.bin").exists(), "the old folder is untouched");
    }

                                                                                    
    #[test]
    fn a_fresh_install_does_nothing() {
        let s = Scratch::new("fresh");
        let new = s.path("Wren");

        let r = migrate(&s.path("Old"), &new).expect("migrate");

        assert_eq!(r, Report::nothing_to_do());
        assert!(!new.exists(), "nothing should be created when there is nothing to migrate");
    }
}
