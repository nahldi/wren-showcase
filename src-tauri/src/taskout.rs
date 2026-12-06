                                                                                           
   
                                                                                                 
                                                                                                 
                                                                                                    
                                                                                                   
                                                                             
                                                                                                   
                                                                                                

use std::io::Read;
use std::path::{Path, PathBuf};

                                                                                                    
                                                                                 
pub const READ_MAX: usize = 256 * 1024;

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct OutputRead {
                                                
    pub text: String,
                                 
    pub size: u64,
                                                                                     
    pub read: u64,
}

                                                                        
fn task_id_ok(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

                                                                                                
                                                                            
fn name_ok(name: &str) -> bool {
    if name.is_empty() || name.len() > 255 || name.contains(['\\', '/', ':', '\0']) {
        return false;
    }
    if name.ends_with(['.', ' ']) || name.trim_matches('.').is_empty() {
        return false;
    }
    let stem = name.split('.').next().unwrap_or(name).to_ascii_lowercase();
    !matches!(
        stem.as_str(),
        "con" | "prn" | "aux" | "nul" | "com1" | "com2" | "com3" | "com4" | "com5" | "com6" | "com7" | "com8" | "com9" | "lpt1" | "lpt2" | "lpt3" | "lpt4" | "lpt5" | "lpt6" | "lpt7" | "lpt8" | "lpt9"
    )
}

                                                                                            
                         
fn is_reparse(p: &Path) -> Result<bool, String> {
    let meta = std::fs::symlink_metadata(p).map_err(|e| format!("could not read {}: {e}", p.display()))?;
    if meta.file_type().is_symlink() {
        return Ok(true);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        if meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return Ok(true);
        }
    }
    Ok(false)
}

                                                                                       
pub fn read_in(data: &Path, task: &str, name: &str, max: usize) -> Result<OutputRead, String> {
    if !task_id_ok(task) {
        return Err("that is not a task id".into());
    }
    if !name_ok(name) {
        return Err(format!("not a file in the task's output folder: {name}"));
    }
    let max = max.clamp(1, READ_MAX);
                                                                                              
                                                                                           
    let mut at: PathBuf = data.to_path_buf();
    for part in ["tasks", task, "output", name] {
        at.push(part);
        if is_reparse(&at)? {
            return Err(format!("{} is a link to somewhere else, so it is not read", at.display()));
        }
    }
    let file = at;
                                                                                                  
                                                  
    let base = std::fs::canonicalize(data.join("tasks").join(task).join("output")).map_err(|e| format!("could not resolve the output folder: {e}"))?;
    let real = std::fs::canonicalize(&file).map_err(|e| format!("could not resolve {name}: {e}"))?;
    if real.parent() != Some(base.as_path()) {
        return Err(format!("{name} is not in the task's output folder"));
    }
    let meta = std::fs::metadata(&real).map_err(|e| format!("could not read {name}: {e}"))?;
    if !meta.is_file() {
        return Err(format!("{name} is not a file"));
    }
    let mut buf = Vec::with_capacity(max.min(meta.len() as usize));
    std::fs::File::open(&real)
        .and_then(|f| f.take(max as u64).read_to_end(&mut buf))
        .map_err(|e| format!("could not read {name}: {e}"))?;
    let (text, read) = decode(&buf);
    Ok(OutputRead { read: read as u64, text, size: meta.len() })
}

                                                                                               
                                                                                               
                                                                                              
                                                                              
fn decode(buf: &[u8]) -> (String, usize) {
    let utf16 = |body: &[u8], le: bool| -> (String, usize) {
        let mut units: Vec<u16> = body.chunks_exact(2).map(|p| if le { u16::from_le_bytes([p[0], p[1]]) } else { u16::from_be_bytes([p[0], p[1]]) }).collect();
                                                                                             
        if matches!(units.last(), Some(u) if (0xD800..0xDC00).contains(u)) {
            units.pop();
        }
        let text: String = char::decode_utf16(units.iter().copied()).map(|r| r.unwrap_or(char::REPLACEMENT_CHARACTER)).collect();
        (text, 2 + units.len() * 2)
    };
    match buf {
        [0xFF, 0xFE, rest @ ..] => utf16(rest, true),
        [0xFE, 0xFF, rest @ ..] => utf16(rest, false),
        [0xEF, 0xBB, 0xBF, rest @ ..] => {
            let (t, n) = utf8(rest);
            (t, 3 + n)
        }
        _ => utf8(buf),
    }
}

fn utf8(buf: &[u8]) -> (String, usize) {
    let whole = match std::str::from_utf8(buf) {
        Ok(_) => buf.len(),
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => buf.len(),
    };
    (String::from_utf8_lossy(&buf[..whole]).into_owned(), whole)
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                                
                                                                                                 
                                
    struct Scratch(PathBuf);
    impl Scratch {
        fn new(tag: &str) -> Self {
            let p = std::env::temp_dir().join(format!("wren-taskout-{tag}-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
            std::fs::create_dir_all(&p).unwrap();
            Scratch(p)
        }
    }
    fn remove_tree(p: &Path) {
        let Ok(rd) = std::fs::read_dir(p) else { return };
        for e in rd.flatten() {
            let q = e.path();
            let link = is_reparse(&q).unwrap_or(true);
            let dir = std::fs::symlink_metadata(&q).map(|m| m.is_dir()).unwrap_or(false);
            if link {
                                                                                
                if std::fs::remove_dir(&q).is_err() {
                    let _ = std::fs::remove_file(&q);
                }
            } else if dir {
                remove_tree(&q);
                let _ = std::fs::remove_dir(&q);
            } else {
                let _ = std::fs::remove_file(&q);
            }
        }
    }
    impl Drop for Scratch {
        fn drop(&mut self) {
            remove_tree(&self.0);
            let _ = std::fs::remove_dir(&self.0);
        }
    }

    fn write(p: &Path, text: &[u8]) {
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, text).unwrap();
    }

    #[test]
    fn a_file_in_the_tasks_own_output_folder_is_read() {
        let s = Scratch::new("ok");
        let f = s.0.join("tasks").join("jab12").join("output").join("notes.md");
        write(&f, b"# Notes\nThree things.\n");
        let r = read_in(&s.0, "jab12", "notes.md", READ_MAX).unwrap();
        assert_eq!(r, OutputRead { text: "# Notes\nThree things.\n".into(), size: 22, read: 22 });
    }

    #[test]
    fn names_and_ids_that_could_leave_the_folder_are_refused() {
        let s = Scratch::new("names");
        for bad in ["..", ".", "a\\b.md", "a/b.md", "c:x.md", "notes.md.", "notes.md ", "con.txt", "NUL", ""] {
            assert!(read_in(&s.0, "jab12", bad, 10).is_err(), "{bad:?}");
        }
        for bad in ["", "..", "j/1", "j\\1", "j 1"] {
            assert!(read_in(&s.0, bad, "notes.md", 10).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn a_big_file_is_read_up_to_the_cap_at_a_whole_character() {
        let s = Scratch::new("cap");
        let f = s.0.join("tasks").join("j1").join("output").join("big.log");
                                                                 
        write(&f, "éééé".as_bytes());
        let r = read_in(&s.0, "j1", "big.log", 5).unwrap();
        assert_eq!((r.text.as_str(), r.read, r.size), ("éé", 4, 8));
                                                           
        let big = vec![b'x'; READ_MAX + 1000];
        write(&f, &big);
        let r = read_in(&s.0, "j1", "big.log", usize::MAX).unwrap();
        assert_eq!((r.read as usize, r.size as usize), (READ_MAX, READ_MAX + 1000));
    }

                                                                                             
                                                                              
    #[test]
    fn a_byte_order_mark_decides_the_encoding() {
        let s = Scratch::new("bom");
        let f = s.0.join("tasks").join("j1").join("output").join("out.txt");
        let le = |t: &str| [vec![0xFF, 0xFE], t.encode_utf16().flat_map(|u| u.to_le_bytes()).collect()].concat();
        let be = |t: &str| [vec![0xFE, 0xFF], t.encode_utf16().flat_map(|u| u.to_be_bytes()).collect()].concat();
                                                                     
        write(&f, &le("Done: 3 files\r\nhéllo 😀"));
        let r = read_in(&s.0, "j1", "out.txt", READ_MAX).unwrap();
        assert_eq!((r.text.as_str(), r.read, r.size), ("Done: 3 files\r\nhéllo 😀", r.size, r.size));
        write(&f, &be("big end ü"));
        assert_eq!(read_in(&s.0, "j1", "out.txt", READ_MAX).unwrap().text, "big end ü");
        write(&f, &[&[0xEF, 0xBB, 0xBF][..], "utf8 é".as_bytes()].concat());
        let r = read_in(&s.0, "j1", "out.txt", READ_MAX).unwrap();
        assert_eq!((r.text.as_str(), r.read), ("utf8 é", r.size));
                                                                                           
        write(&f, &le("abc"));
        let r = read_in(&s.0, "j1", "out.txt", 7).unwrap();
        assert_eq!((r.text.as_str(), r.read, r.size), ("ab", 6, 8));
                                                                                                   
        write(&f, &le("a😀"));
        let r = read_in(&s.0, "j1", "out.txt", 6).unwrap();
        assert_eq!((r.text.as_str(), r.read, r.size), ("a", 4, 8));
                                               
        write(&f, "plain".as_bytes());
        assert_eq!(read_in(&s.0, "j1", "out.txt", READ_MAX).unwrap().text, "plain");
    }

                                                                                                 
                                                                                         
    #[cfg(windows)]
    #[test]
    fn a_junction_inside_the_task_folder_is_refused() {
        let s = Scratch::new("junction");
        let outside = s.0.join("outside");
        write(&outside.join("secret.txt"), b"not the task's");
        let junction = |link: &Path, target: &Path| {
            std::fs::create_dir_all(link.parent().unwrap()).unwrap();
            let ok = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(link).arg(target).output().map(|o| o.status.success()).unwrap_or(false);
            assert!(ok, "could not make a junction at {}", link.display());
        };
                                                               
        let out_link = s.0.join("tasks").join("j1").join("output");
        junction(&out_link, &outside);
        let e = read_in(&s.0, "j1", "secret.txt", 100).unwrap_err();
        assert!(e.contains("link"), "{e}");
                                                                                   
        write(&outside.join("output").join("secret.txt"), b"not the task's either");
        let task_link = s.0.join("tasks").join("j2");
        junction(&task_link, &outside);
        let e = read_in(&s.0, "j2", "secret.txt", 100).unwrap_err();
        assert!(e.contains("link"), "{e}");
                                                                                          
        drop(s);
        let gone = !outside.exists();
        assert!(gone, "scratch left behind at {}", outside.display());
    }
}
