                                                                                                                                                                       



































use windows::core::PCWSTR;
use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetSystemMetrics, LoadImageW, RegisterClassExW, SetWindowTextW, ShowWindow,
    CW_USEDEFAULT, HICON, HMENU, IMAGE_FLAGS, IMAGE_ICON, LR_DEFAULTCOLOR, LR_SHARED, SC_RESTORE, SM_CXICON, SM_CXSMICON,
    SM_CYICON, SM_CYSMICON, SW_SHOWMINNOACTIVE, WINDOW_EX_STYLE, WM_ACTIVATE, WM_CLOSE, WM_ENDSESSION, WM_QUERYENDSESSION,
    WM_SYSCOMMAND, WNDCLASSEXW, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_WINDOWEDGE, WS_MINIMIZEBOX, WS_OVERLAPPED, WS_SYSMENU,
};

                                                                    
const TITLE: &str = "Wren";

                                                                                                                                                                                                                                                                                            

























const ICON_ID: u16 = 32512;

                                                                                     
   
                                                                                               
                                                                                             
                
   
                                                                                                   
                                                                                                
                                                                                                  
                                                
pub const ACTIVATE: &str = "taskbar:activate";

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe extern "system" fn proc(h: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
                                                                                                  
                                                                                             
        WM_SYSCOMMAND if (wp.0 & 0xFFF0) == SC_RESTORE as usize => {
            announce();
            LRESULT(0)
        }
                                                                                              
        WM_ACTIVATE if (wp.0 & 0xFFFF) != 0 => {
            announce();
            LRESULT(0)
        }
                                                                                               
                                                                                                 
                                                                                           
          
                                                                                                
                                                                                               
                                                                                               
                                                                                                
                                                                                      
        WM_QUERYENDSESSION => {
            crate::note_exit_reason("Windows asked every window to close: a sign-out, a shutdown, or an installer replacing our files");
            LRESULT(1)
        }
        WM_ENDSESSION => {
            crate::note_exit_reason("Windows ended the session");
            LRESULT(0)
        }
                                                                                                  
                                                                             
        WM_CLOSE => {
            crate::log::info("taskbar", "something asked the taskbar entry to close; it stays, because the entry is not a window to close");
            LRESULT(0)
        }
        _ => unsafe { DefWindowProcW(h, msg, wp, lp) },
    }
}

                                                                          
   
                                                                                                   
                                                                                                  
                                                                         
pub fn ask_for(page: Option<&str>, who: &str) {
    if let Some(a) = crate::app_opt() {
        use tauri::Emitter;
        let _ = a.emit(ACTIVATE, page);
    }
    match page {
        Some(p) => crate::log::info("taskbar", format!("{who}, so the companion is being raised on its {p} page")),
        None => crate::log::info("taskbar", format!("{who}, so the companion is being raised")),
    }
}

fn announce() {
    ask_for(None, "the taskbar entry was activated");
}

                                                                                     
   
                                                                                               
                                                                                        
static WINDOW: std::sync::atomic::AtomicPtr<std::ffi::c_void> =
    std::sync::atomic::AtomicPtr::new(std::ptr::null_mut());

                                                                        
   
                                                                                               
                                                                                             
unsafe fn own_icon(hmod: HINSTANCE, cx: i32, cy: i32) -> Result<HICON, String> {
                                                                                              
                                                                                              
                                                                                  
    let flags = IMAGE_FLAGS(LR_DEFAULTCOLOR.0 | LR_SHARED.0);
    match LoadImageW(Some(hmod), PCWSTR(ICON_ID as usize as *const u16), IMAGE_ICON, cx, cy, flags) {
        Ok(h) if !h.0.is_null() => Ok(HICON(h.0)),
        Ok(_) => Err("the loader returned nothing and reported no error".into()),
        Err(e) => Err(format!("{e}")),
    }
}

                                                                                                  
                                                                                    
   
                                                                                          
                                                                                              
   
                                                                                                 
                                                                                 
pub fn apply(shown: bool) {
    let have = !WINDOW.load(std::sync::atomic::Ordering::SeqCst).is_null();
    if shown == have {
        return;
    }
    if shown {
        make();
    } else {
        remove();
    }
}

fn remove() {
    let raw = WINDOW.swap(std::ptr::null_mut(), std::sync::atomic::Ordering::SeqCst);
    if raw.is_null() {
        return;
    }
    unsafe {
        if let Err(e) = DestroyWindow(HWND(raw)) {
            crate::log::error_log_add("taskbar".into(), format!("could not remove the taskbar entry: {e}"), None);
            return;
        }
    }
    crate::log::info("taskbar", "the taskbar entry is gone, because the setting is off");
}

fn make() {
    unsafe {
        let Ok(hmod) = GetModuleHandleW(None) else {
            crate::log::error_log_add("taskbar".into(), "could not read our own module handle, so there is no taskbar entry".into(), None);
            return;
        };
        let class = wide("WrenTaskbarButton");
                                                                                                 
                                                                            
                                                                                    
        static REGISTERED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
        if !REGISTERED.load(std::sync::atomic::Ordering::SeqCst) {
                                                                                                
                                                                                                
                                                                                          
            let big = own_icon(hmod.into(), GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON));
            let small = own_icon(hmod.into(), GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON));
            for (what, r) in [("large", &big), ("small", &small)] {
                if let Err(e) = r {
                    crate::log::error_log_add(
                        "taskbar".into(),
                        format!("could not load our {what} icon from resource {ICON_ID}, so the taskbar entry will show a blank square: {e}"),
                        None,
                    );
                }
            }
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                lpfnWndProc: Some(proc),
                hInstance: hmod.into(),
                lpszClassName: PCWSTR(class.as_ptr()),
                hIcon: big.unwrap_or_default(),
                hIconSm: small.unwrap_or_default(),
                ..Default::default()
            };
            if RegisterClassExW(&wc) == 0 {
                crate::log::error_log_add("taskbar".into(), "could not register the taskbar window class, so there is no taskbar entry".into(), None);
                return;
            }
            REGISTERED.store(true, std::sync::atomic::Ordering::SeqCst);
        }
        let name = wide(TITLE);
                                                                                                
                                                                                                  
                                                                                                 
                                                                    
        let h = CreateWindowExW(
            WINDOW_EX_STYLE(WS_EX_APPWINDOW.0 | WS_EX_WINDOWEDGE.0),
            PCWSTR(class.as_ptr()),
            PCWSTR(name.as_ptr()),
            WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            199,
            34,
            None,
            None::<HMENU>,
            Some(hmod.into()),
            None,
        );
        let Ok(h) = h else {
            crate::log::error_log_add("taskbar".into(), "could not create the taskbar entry window".into(), None);
            return;
        };
        WINDOW.store(h.0, std::sync::atomic::Ordering::SeqCst);
        let _ = SetWindowTextW(h, PCWSTR(name.as_ptr()));
                                                                                            
                                                                                               
                                                          
        let _ = ShowWindow(h, SW_SHOWMINNOACTIVE);
        crate::log::info("taskbar", "the taskbar entry is up, because the setting asks for it");
    }
}
