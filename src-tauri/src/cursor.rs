                                                                                             
                                                                     
   
                                                                                            
                                                                                              
                                                                                             
                            
use parking_lot::Mutex;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex as StdMutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    EnumDisplaySettingsW, GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, DEVMODEW, ENUM_CURRENT_SETTINGS, HMONITOR, MONITORINFO,
    MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect, SetWindowPos, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_NOZORDER,
};

#[derive(Clone, Copy, Serialize, serde::Deserialize, Debug, PartialEq)]
pub struct Monitor {
    pub id: isize,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub scale: f64,
                                                                                       
    pub hz: u32,
}

                                                                                  
pub static BUSY: AtomicBool = AtomicBool::new(false);
                                                                                   
   
                                                                                                
                                                                                             
                                                                                              
                                                                  
pub static FOCUS_HELD: AtomicBool = AtomicBool::new(false);
static CURRENT: Mutex<Option<Monitor>> = Mutex::new(None);
                                                                                             
                                                                                            
static HIT_RECTS: Mutex<Vec<(f64, f64, f64, f64)>> = Mutex::new(Vec::new());
static MOVED: AtomicBool = AtomicBool::new(false);
                                                                                              
   
                                                                                             
                                                                                               
                                                                                                                      
                                                                                                 
                                                                                                   
                                                                                                      
                                                                                    
static HOP_READY: AtomicBool = AtomicBool::new(false);
                                                                                               
                                                                                           
const HOP_WAIT: Duration = Duration::from_millis(60);

                                                         
pub fn hop_ready() {
    HOP_READY.store(true, Ordering::SeqCst);
}

                                                                                  
fn wait_until(done: impl Fn() -> bool, limit: Duration) -> bool {
    let t = Instant::now();
    loop {
        if done() {
            return true;
        }
        if t.elapsed() >= limit {
            return false;
        }
        std::thread::sleep(Duration::from_millis(2));
    }
}
                                                                                            
                                                                                             
                                                                                     
pub static FULLSCREEN: AtomicBool = AtomicBool::new(false);

                                                                                            
   
                                                                                              
                                                                                          
                                                                                           
                                                                                            
                                                                                           
                                                                                               
                                                                                               
                                                                        
   
                                                                                          
                                                                                             
                                                                                                
         
static PINNED: Mutex<Option<Monitor>> = Mutex::new(None);

                                                                                  
pub fn pin_monitor(m: Option<Monitor>) {
    *PINNED.lock() = m;
    wake();
}

                                                 
pub fn pinned() -> Option<Monitor> {
    *PINNED.lock()
}
                                                                                                
static HELD_SINCE: Mutex<Option<Instant>> = Mutex::new(None);
                                                                                                                                                                                                    






const HOLD_LIMIT: Duration = Duration::from_secs(60);

                                                                                  
pub fn note_hold_started() {
    *HELD_SINCE.lock() = Some(Instant::now());
}

                                                                                               
                          
   
                                                                                               
                                                                                                           
                                                                                                 
                                                                                                
                                                                                                
static WATCHED_AT: Mutex<Option<Instant>> = Mutex::new(None);
                                                                                                 
                                                  
const WATCH_LIMIT: Duration = Duration::from_secs(600);
                                                                                              
                                              
const WATCH_FRESH: Duration = Duration::from_secs(6);

                                                                         
pub fn note_watching() {
    *WATCHED_AT.lock() = Some(Instant::now());
}

                                                                                              
                                   
fn hold_limit_for(watched: Option<Duration>) -> Duration {
    match watched {
        Some(d) if d < WATCH_FRESH => WATCH_LIMIT,
        _ => HOLD_LIMIT,
    }
}
static STOP: AtomicBool = AtomicBool::new(false);
static WAKE: OnceLock<(StdMutex<bool>, Condvar)> = OnceLock::new();

fn waker() -> &'static (StdMutex<bool>, Condvar) {
    WAKE.get_or_init(|| (StdMutex::new(false), Condvar::new()))
}

                                                                        
   
                                                                                             
                                                                                                
                                                                                             
                                                                                          
                                                                                
pub fn wake() {
    if !MOVED.swap(true, Ordering::Relaxed) {
        let (m, cv) = waker();
        if let Ok(mut g) = m.try_lock() {
            *g = true;
            cv.notify_one();
        }
    }
}

                                                                               
   
                                                                                         
                                                                                              
                                                                                             
                                                                                                
                                                                                            
                                                                                            
   
                                                                                             
                                                                
static HOOK_X: std::sync::atomic::AtomicI32 = std::sync::atomic::AtomicI32::new(0);
static HOOK_Y: std::sync::atomic::AtomicI32 = std::sync::atomic::AtomicI32::new(0);
static HOOK_SEEN: AtomicBool = AtomicBool::new(false);
                                                                                                                                                                                                  







static HOOK_FRESH: AtomicBool = AtomicBool::new(false);
                                                                                                                                                                                                                                                   










static RESYNC: AtomicBool = AtomicBool::new(false);

                                                        
pub fn wake_at(x: i32, y: i32) {
    HOOK_X.store(x, Ordering::Relaxed);
    HOOK_Y.store(y, Ordering::Relaxed);
    HOOK_SEEN.store(true, Ordering::Relaxed);
    HOOK_FRESH.store(true, Ordering::Relaxed);
    wake();
}

                                                                                          
                                                                                 
pub fn resync_click_through() {
    RESYNC.store(true, Ordering::Relaxed);
    MOVED.store(false, Ordering::Relaxed);
    wake();
}

                                                                                                                                                                                                               











pub fn since_input() -> Option<Duration> {
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    unsafe {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if !GetLastInputInfo(&mut info).as_bool() {
            return None;
        }
                                                                                               
                                                                                    
        Some(Duration::from_millis(GetTickCount().wrapping_sub(info.dwTime) as u64))
    }
}

                                                                                                   
                                                                                                 
                                                                                           
                                                                                           
static VIRTUAL: Mutex<Option<(i32, i32, u8)>> = Mutex::new(None);

                                                                                    
pub fn set_virtual(p: Option<(i32, i32, u8)>) {
    *VIRTUAL.lock() = p;
    MOVED.store(false, Ordering::Relaxed);
    wake();
}

pub fn virtual_pointer() -> Option<(i32, i32, u8)> {
    *VIRTUAL.lock()
}

                                                                                             
                                                                                         
fn input_pos() -> (i32, i32) {
    if HOOK_FRESH.swap(false, Ordering::Relaxed) && HOOK_SEEN.load(Ordering::Relaxed) {
        return (HOOK_X.load(Ordering::Relaxed), HOOK_Y.load(Ordering::Relaxed));
    }
    cursor_pos()
}

pub fn monitor_info(h: HMONITOR) -> Option<Monitor> {
    unsafe {
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(h, &mut mi).as_bool() {
            return None;
        }
        let (mut dx, mut dy) = (96u32, 96u32);
        let _ = GetDpiForMonitor(h, MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
        let r = mi.rcMonitor;
        Some(Monitor { id: h.0 as isize, x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, scale: dx as f64 / 96.0, hz: refresh_hz(h) })
    }
}

                                                                                
   
                                                                                              
                                                                 
fn refresh_hz(h: HMONITOR) -> u32 {
    unsafe {
        let mut mi = MONITORINFOEXW {
            monitorInfo: MONITORINFO { cbSize: std::mem::size_of::<MONITORINFOEXW>() as u32, ..Default::default() },
            ..Default::default()
        };
        if !GetMonitorInfoW(h, &mut mi.monitorInfo as *mut _ as *mut MONITORINFO).as_bool() {
            return 60;
        }
        let mut dm = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
        let name = windows::core::PCWSTR(mi.szDevice.as_ptr());
        if EnumDisplaySettingsW(name, ENUM_CURRENT_SETTINGS, &mut dm).as_bool() && dm.dmDisplayFrequency > 1 {
            return dm.dmDisplayFrequency;
        }
        60
    }
}

#[cfg(test)]
mod rate_tests {
    use super::*;

                                                                  
    #[test]
    fn the_event_rate_follows_the_panel_within_bounds() {
                                                                                
        let fast = frame_interval(164);
        assert!(fast.as_micros() > 6000 && fast.as_micros() < 6200, "164 Hz is about 6.1 ms, got {fast:?}");
        assert!(fast < std::time::Duration::from_millis(16));

                                                     
        assert_eq!(frame_interval(60).as_micros(), 16_666);

                                                                                               
                                    
        assert_eq!(frame_interval(30), frame_interval(60));
        assert_eq!(frame_interval(0), frame_interval(60));
        assert_eq!(frame_interval(540), frame_interval(250));
        assert_eq!(frame_interval(250).as_micros(), 4_000);
    }
}

                                                                            
   
                                                                                          
                                                                                         
                                                                                           
                                                                                               
        
   
                                                                                                
                                                                                            
                                                                                                
                                                                                               
                                                                                              
fn frame_interval(hz: u32) -> std::time::Duration {
    std::time::Duration::from_micros(1_000_000 / hz.clamp(60, 250) as u64)
}

pub fn cursor_pos() -> (i32, i32) {
    let mut p = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut p);
    }
    (p.x, p.y)
}

                                                                                                                                                                                            











































pub(crate) fn place_overlay<R: tauri::Runtime>(w: &tauri::WebviewWindow<R>, m: Monitor) {
    let Ok(raw) = w.hwnd() else {
                                                                                             
                                                                               
        let _ = w.set_position(PhysicalPosition::new(m.x, m.y));
        let _ = w.set_size(PhysicalSize::new(m.w as u32, m.h as u32));
        return;
    };
    let h = HWND(raw.0 as *mut _);
    let flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    unsafe {
        let _ = SetWindowPos(h, None, m.x, m.y, m.w, m.h, flags);
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r).is_ok() && !rect_is(&r, m) {
            let _ = SetWindowPos(h, None, m.x, m.y, m.w, m.h, flags);
        }
    }
}

                                                                  
fn rect_is(r: &RECT, m: Monitor) -> bool {
    r.left == m.x && r.top == m.y && r.right - r.left == m.w && r.bottom - r.top == m.h
}

#[cfg(test)]
mod place_tests {
    use super::*;

    fn mon(x: i32, y: i32, w: i32, h: i32, scale: f64) -> Monitor {
        Monitor { id: 1, x, y, w, h, scale, hz: 60 }
    }

                                                                     
       
                                                                                                 
                                                                                                  
                                                                                              
                                                                               
    fn at(x: i32, y: i32, w: i32, h: i32) -> RECT {
        RECT { left: x, top: y, right: x + w, bottom: y + h }
    }

                                                                                       
                                  
       
                                                                                                  
                                                                                                  
                                                         
    #[test]
    fn a_window_that_is_on_the_right_monitor_at_the_wrong_size_is_not_accepted() {
        let big = mon(0, 0, 2560, 1440, 1.25);

                                                              
        assert!(rect_is(&at(0, 0, 2560, 1440), big));

                                                                                   
        assert!(!rect_is(&at(0, 0, 1920, 1080), big), "new origin with the old size must be rejected");

                                                                                              
                                                                                              
        assert!(!rect_is(&at(0, 0, 2400, 1350), big), "tao's logical-size-preserving resize must be rejected");

                                                                                              
                                                                                         
                                                           
        let left = mon(-1920, 158, 1920, 1080, 1.0);
        assert!(rect_is(&at(-1920, 158, 1920, 1080), left));
        assert!(!rect_is(&at(0, 0, 1920, 1080), left), "the right size on the wrong monitor must be rejected");

                                                                                                
                                                                                           
        assert!(!rect_is(&at(-1920, 158, 2048, 1152), left));

                                                                                                
                                                                
        assert!(!rect_is(&at(0, 0, 2560, 1439), big));
        assert!(!rect_is(&at(1, 0, 2560, 1440), big));
    }
}

pub fn monitor_at(x: i32, y: i32) -> Option<Monitor> {
    unsafe { monitor_info(MonitorFromPoint(POINT { x, y }, MONITOR_DEFAULTTONEAREST)) }
}

pub fn current_monitor() -> Option<Monitor> {
    *CURRENT.lock()
}

                                                                                                 
                                                                                         
   
                                                                                                  
                                                                                                 
                                                                               
                                                         
pub fn pointer_on_wren() -> bool {
    let (x, y) = cursor_pos();
    FOCUS_HELD.load(Ordering::Relaxed) || hit(x, y)
}

                                                                                           
   
                                                                                           
                                                                                 
                                                                                       
pub fn hit_report() -> serde_json::Value {
    let (x, y) = cursor_pos();
    let style = OVERLAY_HWND.lock().map(|h| unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, GWL_EXSTYLE};
        GetWindowLongW(HWND(h as *mut _), GWL_EXSTYLE) as u32
    });
    let overlay_through = style.map(|s| s & windows::Win32::UI::WindowsAndMessaging::WS_EX_TRANSPARENT.0 != 0);
    serde_json::json!({
        "rects": HIT_RECTS.lock().clone(),
        "monitor": current_monitor(),
        "pointer": [x, y],
        "hit_at_pointer": hit(x, y),
        "click_through": overlay_through,
                                                                                           
                                                                                       
        "ex_style": style.map(|s| format!("0x{s:X}")),
        "focus_held": FOCUS_HELD.load(Ordering::Relaxed),
    })
}
                                                                         
static OVERLAY_HWND: Mutex<Option<isize>> = Mutex::new(None);

pub fn set_hit_rects(rects: Vec<(f64, f64, f64, f64)>) {
    let covers_screen = rects.iter().any(|r| rect_covers_monitor(r));
    *HIT_RECTS.lock() = rects;
    *WIDE_SINCE.lock() = if covers_screen { Some(Instant::now()) } else { None };
    wake();
}

                                                                 
   
                                                                                           
                                                    
fn rect_covers_monitor(r: &(f64, f64, f64, f64)) -> bool {
    match current_monitor() {
        Some(m) => {
            let (w, h) = (m.w as f64 / m.scale, m.h as f64 / m.scale);
            r.2 >= w * 0.9 && r.3 >= h * 0.9
        }
        None => false,
    }
}

                                                                                                                                                                                                           









static WIDE_SINCE: Mutex<Option<Instant>> = Mutex::new(None);
const WIDE_LIMIT: Duration = Duration::from_secs(20);

fn hit(x: i32, y: i32) -> bool {
    let rects = HIT_RECTS.lock();
    if rects.is_empty() {
        return false;
    }
    match current_monitor().or_else(|| monitor_at(x, y)) {
        Some(m) => {
            let (lx, ly) = ((x - m.x) as f64 / m.scale, (y - m.y) as f64 / m.scale);
            rects.iter().any(|(rx, ry, rw, rh)| lx >= *rx && ly >= *ry && lx <= rx + rw && ly <= ry + rh)
        }
        None => false,
    }
}

                                                                                                                                                       





























fn set_click_through(h: HWND, through: bool) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, SetWindowLongW, GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT};
    unsafe {
        let cur = GetWindowLongW(h, GWL_EXSTYLE);
        let bits = (WS_EX_LAYERED.0 | WS_EX_TRANSPARENT.0) as i32;
        let base = (cur | WS_EX_TOOLWINDOW.0 as i32) & !(WS_EX_APPWINDOW.0 as i32);
        let next = if through { base | bits } else { base & !bits };
        if next == cur {
            return false;
        }
        SetWindowLongW(h, GWL_EXSTYLE, next);
        true
    }
}

                                                                                     
   
                                                                                                   
                                                                                                
                                                                                                                    
                                                                                               
                                                                                               
                                                                                                
                                                                                                 
                                          
fn let_go_of_hover(h: HWND) {
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumChildWindows, PostMessageW};
                                                                                                 
    const WM_MOUSELEAVE: u32 = 0x02A3;
    unsafe extern "system" fn each(child: HWND, _: LPARAM) -> windows::core::BOOL {
        let _ = unsafe { PostMessageW(Some(child), WM_MOUSELEAVE, WPARAM(0), LPARAM(0)) };
        windows::core::BOOL(1)
    }
    unsafe {
        let _ = EnumChildWindows(Some(h), Some(each), LPARAM(0));
    }
}

                                            
   
                                                                                              
                                                                                               
                                          
   
                                                                                             
                                                                                            
                     
fn window_is_ours(w: HWND) -> bool {
    crate::system::window_is_ours(w.0 as isize)
}

                                                                                    
   
                                                                                             
                                                                                               
                                                                                               
                                                                                             
                                            
fn fullscreen_app(fg: HWND) -> bool {
    use windows::Win32::System::Threading::GetCurrentProcessId;
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    unsafe {
        if fg.0.is_null() {
            return false;
        }
        let mut owner = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut owner));
        if owner == GetCurrentProcessId() {
            return false;
        }
        let mut cls = [0u16; 64];
        let n = GetClassNameW(fg, &mut cls);
        let name = String::from_utf16_lossy(&cls[..n.max(0) as usize]);
        if matches!(name.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Windows.UI.Core.CoreWindow") {
            return false;
        }
        let mut r = RECT::default();
        if GetWindowRect(fg, &mut r).is_err() {
            return false;
        }
        match monitor_info(MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST)) {
            Some(m) => r.left <= m.x && r.top <= m.y && r.right >= m.x + m.w && r.bottom >= m.y + m.h,
            None => false,
        }
    }
}

#[derive(Serialize, Clone)]
struct CursorEvt {
    x: f64,
    y: f64,
                                                                                             
                                                                
    buttons: u8,
}

fn buttons_down() -> u8 {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON};
    unsafe {
        let down = |vk: windows::Win32::UI::Input::KeyboardAndMouse::VIRTUAL_KEY| (GetAsyncKeyState(vk.0 as i32) as u16 & 0x8000) != 0;
                                                                                    
                                                                                       
        (down(VK_LBUTTON) as u8) | ((down(VK_RBUTTON) as u8) << 1) | ((down(VK_MBUTTON) as u8) << 2) | ((crate::hook::drawing() as u8) << 3)
    }
}

pub fn start(app: AppHandle) {
    std::thread::Builder::new()
        .name("dth-cursor".into())
        .spawn(move || {
            let mut last = (i32::MIN, i32::MIN);
            let mut last_emit = Instant::now() - Duration::from_secs(1);
            let mut last_fs = Instant::now() - Duration::from_secs(5);
            let mut last_full_check = Instant::now() - Duration::from_secs(60);
            let mut last_fg = HWND::default();
            let mut hidden_for_fs = false;
                                                                                              
            let mut overlay_hwnd: Option<HWND> = None;
            let mut focus_elsewhere = 0u8;
            let mut last_hold_note = Instant::now();
            loop {
                if STOP.load(Ordering::Relaxed) {
                    return;
                }
                                                                                                 
                                                                                    
                {
                    let (m, cv) = waker();
                    let mut g = m.lock().expect("cursor wake");
                    if !*g {
                        let (ng, _) = cv.wait_timeout(g, Duration::from_millis(2000)).expect("cursor wait");
                        g = ng;
                    }
                    *g = false;
                }
                MOVED.store(false, Ordering::Relaxed);

                                                                                           
                                                                                            
                                                                                          
                                                                                                
                let real = if hidden_for_fs { (last.0, last.1) } else { input_pos() };
                let test = virtual_pointer();
                let (x, y) = match test {
                    Some((vx, vy, _)) if !hidden_for_fs => (vx, vy),
                    _ => real,
                };
                if !hidden_for_fs && (x, y) != last {
                    last = (x, y);
                                                                                           
                                                                                            
                                                               
                    if let Some(m) = pinned().or_else(|| monitor_at(x, y)) {
                        let changed = { CURRENT.lock().map(|c| c != m).unwrap_or(true) };
                        if changed && !BUSY.load(Ordering::Relaxed) {
                                                                                           
                                                                                            
                            let hop = CURRENT.lock().is_some();
                            let overlay = app.get_webview_window("overlay");
                            if hop && overlay.is_some() {
                                HOP_READY.store(false, Ordering::SeqCst);
                                if app.emit_to("overlay", "overlay:hop", ()).is_ok() {
                                    let _ = wait_until(|| HOP_READY.load(Ordering::SeqCst), HOP_WAIT);
                                }
                            }
                                                                                                    
                                                                                            
                                                                                                 
                                                                                                 
                            if hop {
                                set_hit_rects(Vec::new());
                            }
                                                                                                  
                                                                                                  
                                                                                                 
                                                                                             
                            *CURRENT.lock() = Some(m);
                            if let Some(w) = overlay {
                                place_overlay(&w, m);
                            }
                            let _ = app.emit_to("overlay", "overlay:monitor", m);
                        }
                                                                                         
                        if last_emit.elapsed() >= frame_interval(m.hz) && !hidden_for_fs {
                            last_emit = Instant::now();
                            let cur = CURRENT.lock().unwrap_or(m);
                            let buttons = match test {
                                Some((_, _, b)) => b,
                                None => buttons_down(),
                            };
                            let evt = CursorEvt { x: (x - cur.x) as f64 / cur.scale, y: (y - cur.y) as f64 / cur.scale, buttons };
                            let _ = app.emit_to("overlay", "overlay:cursor", evt);
                        }
                    }
                }

                                                                                           
                                                                                          
                  
                                                                                               
                                                                                            
                                                                                                
                                                                                         
                                                                                                 
                                                                                              
                                                                                           
                                                                                            
                                                                                            
                  
                                                                                             
                                                                                              
                                                                                            
                                                                                          
                                                                                         
                                                                                              
                                                                                               
                                                                                           
                let want = hit(real.0, real.1);
                                                                                                  
                                                                                                 
                                                                                                 
                                                                                             
                                     
                RESYNC.store(false, Ordering::Relaxed);
                if overlay_hwnd.is_none() {
                    overlay_hwnd = app.get_webview_window("overlay").and_then(|w| w.hwnd().ok()).map(|h| HWND(h.0 as *mut _));
                    *OVERLAY_HWND.lock() = overlay_hwnd.map(|h| h.0 as isize);
                }
                if let Some(h) = overlay_hwnd {
                    let before = unsafe { GetForegroundWindow() };
                    if set_click_through(h, !want) {
                        if !want {
                            let_go_of_hover(h);
                        }
                                                                                  
                                                                                                 
                                                                                              
                                                                            
                        let after = unsafe { GetForegroundWindow() };
                        if after != before && !window_is_ours(before) && window_is_ours(after) {
                            crate::log::error("overlay", "toggling click-through took the foreground away from another window");
                        }
                    }
                }

                                                                                               
                                                                                    
                if last_fs.elapsed() > Duration::from_millis(1800) {
                    last_fs = Instant::now();
                                                                                              
                                                                                             
                                                     
                    let overdue = WIDE_SINCE.lock().map(|t| t.elapsed() > WIDE_LIMIT).unwrap_or(false);
                    if overdue {
                        *WIDE_SINCE.lock() = None;
                        HIT_RECTS.lock().retain(|r| !rect_covers_monitor(r));
                        crate::log::error(
                            "overlay",
                            format!(
                                "dropped an interactive region covering the whole monitor after {}s: it was swallowing every click on the desktop",
                                WIDE_LIMIT.as_secs()
                            ),
                        );
                                                                                             
                                                                                             
                                                                                      
                        let _ = app.emit_to("overlay", "overlay:regions-dropped", "whole-monitor region timed out");
                    }
                    let fg = unsafe { GetForegroundWindow() };
                                                                                                
                                                                                           
                                                                                             
                                                                                          
                    if FOCUS_HELD.load(Ordering::Relaxed) {
                                                                                              
                                                                                           
                                                                                                
                                                                                            
                                                                                            
                                                                              
                        let held_for = HELD_SINCE.lock().map(|t| t.elapsed());
                        let quiet = match (since_input(), held_for) {
                            (Some(i), Some(h)) => i.min(h),
                            (None, Some(h)) => h,
                            _ => Duration::ZERO,
                        };
                        let limit = hold_limit_for(WATCHED_AT.lock().map(|t| t.elapsed()));
                        if window_is_ours(fg) && quiet > limit {
                            *HELD_SINCE.lock() = None;
                            focus_elsewhere = 0;
                            crate::force_release_overlay_focus(if limit == HOLD_LIMIT {
                                "no key or click for a minute with our own window still in front"
                            } else {
                                "no key or click for ten minutes while a live chat was open"
                            });
                        } else if window_is_ours(fg) {
                                                                                              
                                                                             
                            if held_for.is_some_and(|d| d > Duration::from_secs(10)) && last_hold_note.elapsed() > Duration::from_secs(10) {
                                last_hold_note = Instant::now();
                                crate::log::info(
                                    "overlay",
                                    format!(
                                        "the keyboard hold has been in force for {}s, quiet for {}s, limit {}s, and our own window has the foreground",
                                        held_for.map(|d| d.as_secs()).unwrap_or(0),
                                        quiet.as_secs(),
                                        limit.as_secs()
                                    ),
                                );
                            }
                            focus_elsewhere = 0;
                        } else {
                            focus_elsewhere += 1;
                            if focus_elsewhere >= 2 {
                                focus_elsewhere = 0;
                                FOCUS_HELD.store(false, Ordering::Relaxed);
                                crate::log::info("overlay", "released the keyboard hold: the foreground went elsewhere");
                                                                                            
                                                                                                
                                                                                           
                                let _ = app.emit_to("overlay", "overlay:hold-released", "the foreground went elsewhere");
                            }
                        }
                    }
                    if fg != last_fg || last_full_check.elapsed() > Duration::from_secs(10) {
                        last_fg = fg;
                        last_full_check = Instant::now();
                        let want_hide = crate::settings::read_bool("companion.hideInFullscreen", true)
                            && !BUSY.load(Ordering::Relaxed)
                            && fullscreen_app(fg);
                        if want_hide != hidden_for_fs {
                            hidden_for_fs = want_hide;
                            FULLSCREEN.store(want_hide, Ordering::Relaxed);
                            if let Some(w) = app.get_webview_window("overlay") {
                                let _ = if want_hide { w.hide() } else { w.show() };
                            }
                                                                                                  
                                                                                                 
                                                                                         
                            if !want_hide {
                                if let Some(h) = overlay_hwnd {
                                    let (cx, cy) = cursor_pos();
                                    set_click_through(h, !hit(cx, cy));
                                }
                            }
                                                                                              
                                                                                             
                                                                                             
                                                                                            
                                                                                                
                                                                                                
                                                                                            
                                                                                               
                                                                                              
                            crate::hook::mouse_hook(!want_hide);
                        }
                    }
                }
                                                                   
                if MOVED.load(Ordering::Relaxed) {
                    std::thread::sleep(Duration::from_millis(8));
                }
            }
        })
        .expect("spawn cursor thread");
}

pub fn stop() {
    STOP.store(true, Ordering::Relaxed);
    let (m, cv) = waker();
    if let Ok(mut g) = m.lock() {
        *g = true;
        cv.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                                
                                                                                                            
    #[test]
    fn a_live_view_holds_longer_only_while_it_keeps_saying_so() {
        assert_eq!(hold_limit_for(None), HOLD_LIMIT, "no watch, the ordinary minute");
        assert_eq!(hold_limit_for(Some(Duration::from_secs(2))), WATCH_LIMIT, "a fresh note, the longer limit");
        assert_eq!(hold_limit_for(Some(WATCH_FRESH)), HOLD_LIMIT, "a stale note is a page that stopped");
        assert_eq!(hold_limit_for(Some(Duration::from_secs(120))), HOLD_LIMIT);
        assert!(WATCH_LIMIT > HOLD_LIMIT && WATCH_LIMIT <= Duration::from_secs(600), "longer, and still bounded");
    }

                                                                                                                                                                    






    #[test]
    fn a_whole_monitor_region_is_recognised_and_expires() {
        *CURRENT.lock() = Some(Monitor { id: 1, x: 0, y: 0, w: 2560, h: 1440, scale: 1.0, hz: 60 });

        let strip = (1248.0, 0.0, 64.0, 7.0);
        let full = (0.0, 0.0, 2560.0, 1440.0);
        let nearly = (0.0, 0.0, 2560.0 * 0.95, 1440.0 * 0.95);
        assert!(!rect_covers_monitor(&strip), "a 64 by 7 strip is not the whole monitor");
        assert!(rect_covers_monitor(&full), "the whole monitor is the whole monitor");
        assert!(rect_covers_monitor(&nearly), "95 percent of the monitor counts, since a region meant to be the screen is rarely exact");

                                                             
        set_hit_rects(vec![strip]);
        assert!(WIDE_SINCE.lock().is_none(), "a small region must not arm the expiry");
        assert!(hit(1250, 3), "a point inside the strip is interactive");
        assert!(!hit(400, 700), "a point outside every region is not");

                                                                                         
        set_hit_rects(vec![full]);
        assert!(WIDE_SINCE.lock().is_some(), "a whole-monitor region must arm the expiry");
        assert!(hit(400, 700), "while it is young the wide region still takes the mouse, so marking works");

                                                                                            
        *WIDE_SINCE.lock() = Some(Instant::now() - WIDE_LIMIT - Duration::from_secs(1));
        let overdue = WIDE_SINCE.lock().map(|t| t.elapsed() > WIDE_LIMIT).unwrap_or(false);
        assert!(overdue, "the limit should have passed");
        HIT_RECTS.lock().retain(|r| !rect_covers_monitor(r));
        assert!(!hit(400, 700), "after the limit the desktop takes its own clicks again");

        set_hit_rects(vec![]);
        *CURRENT.lock() = None;
    }
}

#[cfg(test)]
mod hop_tests {
    use super::*;
    use std::sync::Arc;

                                                                           
    #[test]
    fn a_hop_waits_for_the_page_and_no_longer_than_the_limit() {
        assert!(wait_until(|| true, HOP_WAIT), "an answer already in is taken at once");

        let t = Instant::now();
        assert!(!wait_until(|| false, Duration::from_millis(30)), "no answer is a timeout");
        let waited = t.elapsed();
        assert!(waited >= Duration::from_millis(30) && waited < Duration::from_millis(200), "waited {waited:?}");

        let flag = Arc::new(AtomicBool::new(false));
        let f = flag.clone();
        let setter = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(10));
            f.store(true, Ordering::SeqCst);
        });
        let t = Instant::now();
        assert!(wait_until(|| flag.load(Ordering::SeqCst), Duration::from_millis(500)), "an answer mid-wait is taken");
        assert!(t.elapsed() < Duration::from_millis(400), "and the wait ends when it comes, not at the limit");
        setter.join().unwrap();
    }
}
