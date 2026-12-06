                                                                                   
                                                                                   
use parking_lot::Mutex;
use serde_json::{Map, Value};
use std::sync::OnceLock;
use windows::Win32::Foundation::{HLOCAL, LocalFree};
use windows::Win32::Security::Cryptography::{
    CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
};

static CACHE: OnceLock<Mutex<Map<String, Value>>> = OnceLock::new();

                                                                                        
static STORE_PATH: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);

fn path() -> std::path::PathBuf {
    if let Some(p) = STORE_PATH.lock().clone() {
        return p;
    }
    crate::paths::data_dir().join("secrets.bin")
}

                                                                
   
                                                                                            
                                                                                              
                                                                                                
                                                                                                
                                               
#[cfg(test)]
pub fn use_store_at(p: std::path::PathBuf) {
    *STORE_PATH.lock() = Some(p);
}

fn protect(data: &[u8]) -> Option<Vec<u8>> {
    unsafe {
        let input = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
        let mut out = CRYPT_INTEGER_BLOB::default();
        CryptProtectData(&input, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out).ok()?;
        let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData as _)));
        Some(bytes)
    }
}

fn unprotect(data: &[u8]) -> Option<Vec<u8>> {
    unsafe {
        let input = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
        let mut out = CRYPT_INTEGER_BLOB::default();
        CryptUnprotectData(&input, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out).ok()?;
        let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData as _)));
        Some(bytes)
    }
}

                                                                                        
                                                                                               
                                                                                        
static UNREADABLE: Mutex<Option<String>> = Mutex::new(None);

fn cache() -> &'static Mutex<Map<String, Value>> {
    CACHE.get_or_init(|| {
        let map = match std::fs::read(path()) {
                                                      
            Err(e) if crate::paths::is_absent(&e) => Map::new(),
            Err(e) => {
                let msg = format!("the secret store could not be read: {e}");
                crate::log::error("secrets", &msg);
                *UNREADABLE.lock() = Some(msg);
                Map::new()
            }
            Ok(bytes) => match unprotect(&bytes).and_then(|b| serde_json::from_slice::<Map<String, Value>>(&b).ok()) {
                Some(m) => m,
                None => {
                                                                                               
                                                                                               
                    let msg = "the secret store exists but could not be decrypted for this Windows account".to_string();
                    crate::log::error("secrets", &msg);
                    *UNREADABLE.lock() = Some(msg);
                    Map::new()
                }
            },
        };
        Mutex::new(map)
    })
}

                                                                         
pub fn unreadable() -> Option<String> {
    cache();
    UNREADABLE.lock().clone()
}

                                                                                              
                                                                                          
                            
fn persist(map: &Map<String, Value>) -> Result<(), String> {
    let plain = serde_json::to_vec(map).map_err(|e| format!("could not serialise the secret store: {e}"))?;
    let enc = protect(&plain).ok_or("Windows refused to encrypt the secret store (DPAPI)")?;
    crate::paths::write_atomic(&path(), &enc).map_err(|e| format!("could not write {}: {e}", path().display()))?;
                                                                          
    let check = std::fs::read(path()).map_err(|e| format!("could not read back {}: {e}", path().display()))?;
    let plain_again = unprotect(&check).ok_or("the secret store did not decrypt after writing")?;
    let map_again: Map<String, Value> =
        serde_json::from_slice(&plain_again).map_err(|e| format!("the secret store was unreadable after writing: {e}"))?;
    if map_again.len() != map.len() {
        return Err("the secret store on disk does not match what was just saved".into());
    }
    Ok(())
}

pub fn get(name: &str) -> Option<String> {
    cache().lock().get(name).and_then(|v| v.as_str().map(String::from))
}

#[allow(dead_code)]
pub fn get_json(name: &str) -> Option<Value> {
    cache().lock().get(name).cloned()
}

                                                                                                
                                                    
pub fn set(name: &str, value: Value) -> Result<(), String> {
                                                                               
    if let Some(why) = unreadable() {
        return Err(format!("{why}; refusing to overwrite it"));
    }
    let mut m = cache().lock();
    let previous = m.get(name).cloned();
    if value.is_null() {
        m.remove(name);
    } else {
        m.insert(name.to_string(), value);
    }
    match persist(&m) {
        Ok(()) => Ok(()),
        Err(e) => {
            match previous {
                Some(v) => {
                    m.insert(name.to_string(), v);
                }
                None => {
                    m.remove(name);
                }
            }
            crate::log::error("secrets", &e);
            Err(e)
        }
    }
}

pub fn names() -> Vec<String> {
    cache().lock().keys().cloned().collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

                                                                                                
                                                                                           
       
                                                                                            
                                                                                                
                                        
    #[test]
    fn a_null_value_clears_the_key() {
        let real = crate::paths::data_dir().join("secrets.bin");
        let before = std::fs::read(&real).ok();

        let dir = std::env::temp_dir().join(format!("wren-secrets-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("temp dir");
        let temp_store = dir.join("secrets.bin");
        use_store_at(temp_store.clone());
        assert_eq!(path(), temp_store, "the store must be redirected before anything reads it");

        let name = "__lane_a_selftest_key__";
        set(name, json!("a-value-that-must-not-survive"));
        assert_eq!(get(name).as_deref(), Some("a-value-that-must-not-survive"));
        assert!(names().iter().any(|n| n == name), "the key should be listed after it is set");

        set(name, Value::Null);

        assert_eq!(get(name), None, "a null value must clear the stored secret");
        assert!(!names().iter().any(|n| n == name), "a cleared key must not stay in the list");
                                                                                
        let on_disk = std::fs::read(path())
            .ok()
            .and_then(|b| unprotect(&b))
            .and_then(|b| serde_json::from_slice::<Map<String, Value>>(&b).ok())
            .unwrap_or_default();
        assert!(!on_disk.contains_key(name), "a cleared key must not stay in secrets.bin");

                                                                         
        let after = std::fs::read(&real).ok();
        assert_eq!(before, after, "the real secrets.bin at {} was modified by a test", real.display());

        let _ = std::fs::remove_file(&temp_store);
        let _ = std::fs::remove_dir(&dir);
    }
}
