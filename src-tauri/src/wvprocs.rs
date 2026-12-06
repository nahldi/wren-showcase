                                                                                                
                                                                                           
                                                    
   
                                                                                               
                                                                        
                                                                                         
                                                                                               
                                                                                                 
                                                                                            

use std::time::{Duration, Instant};

                                                                                               
                                                                                          
const IDENTIFIER: &str = "app.wren.desktop";
const EXE: &str = "msedgewebview2.exe";

                                                                                                
                                                                                                
                                                                 
pub fn is_wren_webview(exe: &str, cmdline: &str) -> bool {
    exe.eq_ignore_ascii_case(EXE) && cmdline.to_ascii_lowercase().contains(IDENTIFIER)
}

                                                                            
#[derive(Debug, Clone, Copy)]
pub struct Found {
    pub pid: u32,
    pub age: Option<Duration>,
}

                                                                                                 
                                                                                             
                                     
#[cfg(windows)]
pub fn find() -> Vec<Found> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
    let mut out = Vec::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return out };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        if Process32FirstW(snap, &mut e).is_ok() {
            loop {
                let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
                let exe = String::from_utf16_lossy(&e.szExeFile[..len]);
                if exe.eq_ignore_ascii_case(EXE) {
                    if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, e.th32ProcessID) {
                        if let Some(cmd) = command_line(h) {
                            if is_wren_webview(&exe, &cmd) {
                                out.push(Found { pid: e.th32ProcessID, age: age_of(h) });
                            }
                        }
                        let _ = CloseHandle(h);
                    }
                }
                if Process32NextW(snap, &mut e).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
    }
    out
}

#[cfg(not(windows))]
pub fn find() -> Vec<Found> {
    Vec::new()
}

#[cfg(windows)]
#[link(name = "ntdll")]
extern "system" {
    fn NtQueryInformationProcess(process: *mut core::ffi::c_void, class: u32, info: *mut core::ffi::c_void, len: u32, ret: *mut u32) -> i32;
}

                                                                                                
                                                                                                 
                                                        
#[cfg(windows)]
unsafe fn command_line(h: windows::Win32::Foundation::HANDLE) -> Option<String> {
    const PROCESS_COMMAND_LINE_INFORMATION: u32 = 60;
    const STATUS_INFO_LENGTH_MISMATCH: i32 = 0xC000_0004_u32 as i32;
                                                               
    let mut buf: Vec<u64> = vec![0; 1024];
    let mut ret = 0u32;
    let mut status = NtQueryInformationProcess(h.0, PROCESS_COMMAND_LINE_INFORMATION, buf.as_mut_ptr().cast(), (buf.len() * 8) as u32, &mut ret);
    if status == STATUS_INFO_LENGTH_MISMATCH && ret as usize > buf.len() * 8 && ret < 1 << 20 {
        buf = vec![0; (ret as usize).div_ceil(8)];
        status = NtQueryInformationProcess(h.0, PROCESS_COMMAND_LINE_INFORMATION, buf.as_mut_ptr().cast(), (buf.len() * 8) as u32, &mut ret);
    }
    if status < 0 {
        return None;
    }
    #[repr(C)]
    struct UnicodeString {
        length: u16,
        _maximum: u16,
        buffer: *const u16,
    }
    let us = &*(buf.as_ptr() as *const UnicodeString);
    if us.buffer.is_null() || us.length == 0 {
        return None;
    }
                                                                                  
    let start = buf.as_ptr() as usize;
    let end = start + buf.len() * 8;
    let at = us.buffer as usize;
    let bytes = us.length as usize;
    if at < start || at + bytes > end {
        return None;
    }
    Some(String::from_utf16_lossy(std::slice::from_raw_parts(us.buffer, bytes / 2)))
}

                                          
#[cfg(windows)]
unsafe fn age_of(h: windows::Win32::Foundation::HANDLE) -> Option<Duration> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetProcessTimes;
    let (mut created, mut exited, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
    GetProcessTimes(h, &mut created, &mut exited, &mut kernel, &mut user).ok()?;
                                                                         
    let ticks = ((created.dwHighDateTime as u64) << 32) | created.dwLowDateTime as u64;
    let unix_ms = (ticks / 10_000).checked_sub(11_644_473_600_000)?;
    let then = std::time::UNIX_EPOCH + Duration::from_millis(unix_ms);
    std::time::SystemTime::now().duration_since(then).ok()
}

                                                                                                
                                                                                                  
                                                                  
pub fn since_start_ms() -> u128 {
    #[cfg(windows)]
    unsafe {
        if let Some(d) = age_of(windows::Win32::System::Threading::GetCurrentProcess()) {
            return d.as_millis();
        }
    }
    0
}

                                                                                               
                                                                                                 
                                                                                                 
pub fn stage(what: &str) {
    crate::log::info("startup", stage_line(std::process::id(), since_start_ms(), what));
}

                                                                   
pub fn stage_line(pid: u32, ms: u128, what: &str) -> String {
    format!("+{ms} ms {what} (pid {pid})")
}

                                                                                                   
                                                  
pub fn start_line(found: &[Found], took: Duration) -> String {
    if found.is_empty() {
        return format!("no WebView2 process of Wren's was running when this one started (looked in {} ms)", took.as_millis());
    }
    let oldest = found.iter().filter_map(|f| f.age).max();
    format!(
        "{} WebView2 process(es) of Wren's were already running when this one started, the oldest for {}; the overlay's webview may wait for them (looked in {} ms)",
        found.len(),
        oldest.map(|d| format!("{:.1} s", d.as_secs_f64())).unwrap_or_else(|| "an unknown time".into()),
        took.as_millis()
    )
}

                                                                                                 
                                                          
pub fn log_at_start() {
    let _ = std::thread::Builder::new().name("wren-webview-look".into()).spawn(|| {
        let t = Instant::now();
        let mine = since_start_ms();
                                                                                                
                                                                          
        let found: Vec<Found> = find().into_iter().filter(|f| f.age.map_or(true, |a| a.as_millis() > mine)).collect();
        crate::log::info("startup", start_line(&found, t.elapsed()));
    });
}

                     
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Waited {
    pub found: usize,
    pub gone: usize,
    pub ms: u128,
}

                                                                                                
                                                                                                
                                                                                                 
                                                                                                  
                                                                                  
pub fn keep_waiting(left: usize, elapsed: Duration, since_last_gone: Duration, max: Duration, stall: Duration) -> bool {
    left > 0 && elapsed < max && since_last_gone < stall
}

                                                                                                
                                                                                                     
#[cfg(windows)]
pub fn wait_gone(max: Duration, stall: Duration) -> Waited {
    use windows::Win32::Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0};
    use windows::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
    let t = Instant::now();
    let found = find();
    let mut handles: Vec<HANDLE> = found.iter().filter_map(|f| unsafe { OpenProcess(PROCESS_SYNCHRONIZE, false, f.pid).ok() }).collect();
                                                                                           
    let mut gone = found.len() - handles.len();
    let mut last_gone = t;
    while keep_waiting(handles.len(), t.elapsed(), last_gone.elapsed(), max, stall) {
        std::thread::sleep(Duration::from_millis(50));
        let before = gone;
        handles.retain(|&h| unsafe {
            if WaitForSingleObject(h, 0) == WAIT_OBJECT_0 {
                let _ = CloseHandle(h);
                gone += 1;
                false
            } else {
                true
            }
        });
        if gone > before {
            last_gone = Instant::now();
        }
    }
    for h in handles {
        unsafe {
            let _ = CloseHandle(h);
        }
    }
    Waited { found: found.len(), gone, ms: t.elapsed().as_millis() }
}

#[cfg(not(windows))]
pub fn wait_gone(_max: Duration, _stall: Duration) -> Waited {
    Waited { found: 0, gone: 0, ms: 0 }
}

                                        
pub fn quit_line(w: Waited) -> String {
    if w.found == 0 {
        return "no WebView2 process of Wren's was left to wait for".into();
    }
    if w.gone == w.found {
        return format!("all {} WebView2 process(es) of Wren's had gone after {} ms", w.found, w.ms);
    }
    format!("{} of {} WebView2 process(es) of Wren's had gone after {} ms; the rest were left running, never ended", w.gone, w.found, w.ms)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_wrens_own_webview_processes_match() {
        let ours = r#""C:\Program Files (x86)\Microsoft\EdgeWebView\Application\131.0\msedgewebview2.exe" --embedded-browser-webview=1 --webview-exe-name=wren.exe --user-data-dir="C:\Users\op\AppData\Local\app.wren.desktop\EBWebView" --noerrdialogs"#;
        let theirs = r#""C:\...\msedgewebview2.exe" --embedded-browser-webview=1 --webview-exe-name=ms-teams.exe --user-data-dir="C:\Users\op\AppData\Local\Packages\MSTeams\EBWebView""#;
        assert!(is_wren_webview("msedgewebview2.exe", ours));
        assert!(is_wren_webview("MSEdgeWebView2.EXE", &ours.to_uppercase()), "case does not decide");
        assert!(!is_wren_webview("msedgewebview2.exe", theirs), "another app's WebView2 is not ours");
        assert!(!is_wren_webview("wren.exe", ours), "the app itself is not a WebView2 process");
        assert!(!is_wren_webview("notepad.exe", r"notepad C:\Users\op\AppData\Local\app.wren.desktop\notes.txt"), "a program handed the path is not ours");
        assert!(!is_wren_webview("msedgewebview2.exe", ""), "an unread command line is not ours");
    }

    #[test]
    fn the_start_line_says_how_many_and_the_oldest() {
        assert!(start_line(&[], Duration::from_millis(7)).starts_with("no WebView2 process of Wren's"));
        let l = start_line(&[Found { pid: 1, age: Some(Duration::from_millis(9_400)) }, Found { pid: 2, age: Some(Duration::from_secs(31)) }, Found { pid: 3, age: None }], Duration::from_millis(12));
        assert!(l.starts_with("3 WebView2 process(es)"), "{l}");
        assert!(l.contains("the oldest for 31.0 s"), "{l}");
        assert!(l.contains("12 ms"), "{l}");
    }

    #[test]
    fn the_quit_line_never_claims_what_did_not_happen() {
        assert_eq!(quit_line(Waited { found: 0, gone: 0, ms: 0 }), "no WebView2 process of Wren's was left to wait for");
        assert!(quit_line(Waited { found: 6, gone: 6, ms: 840 }).starts_with("all 6"));
        let part = quit_line(Waited { found: 6, gone: 2, ms: 3000 });
        assert!(part.starts_with("2 of 6") && part.contains("never ended"), "{part}");
    }

                                                                                           
                                                                                           
    #[test]
    #[ignore]
    fn probe_the_real_process_table() {
        let t = Instant::now();
        let found = find();
        println!("{}", start_line(&found, t.elapsed()));
        println!("this process began {} ms ago", since_start_ms());
    }

                                                                                                    
                                  
    #[test]
    fn the_wait_is_bounded() {
        let t = Instant::now();
        let w = wait_gone(Duration::from_millis(400), Duration::from_millis(200));
        assert!(t.elapsed() < Duration::from_millis(1500), "took {:?}", t.elapsed());
        assert!(w.gone <= w.found);
    }

    #[test]
    fn a_stage_line_names_its_process() {
        assert_eq!(stage_line(4242, 812, "setup began"), "+812 ms setup began (pid 4242)");
    }

    #[test]
    fn the_wait_stops_after_a_quiet_second_at_any_point() {
        let s = |ms: u64| Duration::from_millis(ms);
        let (max, stall) = (s(3000), s(1000));
                                      
        assert!(!keep_waiting(0, s(0), s(0), max, stall));
                                          
        assert!(keep_waiting(3, s(200), s(200), max, stall));
                                      
        assert!(!keep_waiting(3, s(1000), s(1000), max, stall));
                                                                                    
        assert!(keep_waiting(2, s(1500), s(900), max, stall));
        assert!(!keep_waiting(2, s(1600), s(1000), max, stall));
                                                 
        assert!(keep_waiting(1, s(2900), s(100), max, stall));
        assert!(!keep_waiting(1, s(3000), s(100), max, stall));
    }
}
