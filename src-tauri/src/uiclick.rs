                                                                                                                                                                                          









use serde_json::{json, Value};
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Com::*;
use windows::Win32::UI::Accessibility::*;

fn com() {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

fn rect_of(el: &IUIAutomationElement) -> Option<(i32, i32, i32, i32)> {
    let r = unsafe { el.CurrentBoundingRectangle() }.ok()?;
    let (w, h) = (r.right - r.left, r.bottom - r.top);
    (w > 0 && h > 0).then_some((r.left, r.top, w, h))
}

fn name_of(el: &IUIAutomationElement) -> String {
    unsafe { el.CurrentName() }.map(|s| s.to_string()).unwrap_or_default()
}

                                                                       
fn work(el: &IUIAutomationElement) -> Option<&'static str> {
    unsafe {
        if let Ok(p) = el.GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId) {
            if p.Invoke().is_ok() {
                return Some("invoke");
            }
        }
        if let Ok(p) = el.GetCurrentPatternAs::<IUIAutomationTogglePattern>(UIA_TogglePatternId) {
            if p.Toggle().is_ok() {
                return Some("toggle");
            }
        }
        if let Ok(p) = el.GetCurrentPatternAs::<IUIAutomationSelectionItemPattern>(UIA_SelectionItemPatternId) {
            if p.Select().is_ok() {
                return Some("select");
            }
        }
        if let Ok(p) = el.GetCurrentPatternAs::<IUIAutomationExpandCollapsePattern>(UIA_ExpandCollapsePatternId) {
            let state = p.CurrentExpandCollapseState().unwrap_or(ExpandCollapseState_LeafNode);
            let r = if state == ExpandCollapseState_Expanded { p.Collapse() } else { p.Expand() };
            if r.is_ok() {
                return Some("expand");
            }
        }
        if let Ok(p) = el.GetCurrentPatternAs::<IUIAutomationLegacyIAccessiblePattern>(UIA_LegacyIAccessiblePatternId) {
            let action = p.CurrentDefaultAction().map(|s| s.to_string()).unwrap_or_default();
            if !action.is_empty() && p.DoDefaultAction().is_ok() {
                return Some("default action");
            }
        }
    }
    None
}

                                                                                
fn pointer_click(x: i32, y: i32) -> Result<(), String> {
    use windows::Win32::UI::Input::KeyboardAndMouse::*;
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetSystemMetrics, SetCursorPos, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN};
    unsafe {
        let mut was = POINT::default();
        let _ = GetCursorPos(&mut was);
        let (vx, vy) = (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN));
        let (vw, vh) = (GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1), GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1));
        let nx = ((x - vx) as i64 * 65535 / (vw - 1).max(1) as i64) as i32;
        let ny = ((y - vy) as i64 * 65535 / (vh - 1).max(1) as i64) as i32;
        let ev = |flags: MOUSE_EVENT_FLAGS| INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: nx, dy: ny, mouseData: 0, dwFlags: flags | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, time: 0, dwExtraInfo: 0 } },
        };
        let inputs = [ev(MOUSEEVENTF_MOVE), ev(MOUSEEVENTF_LEFTDOWN), ev(MOUSEEVENTF_LEFTUP)];
        let sent = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        let _ = SetCursorPos(was.x, was.y);
        if sent as usize != inputs.len() {
            return Err(format!("Windows took {sent} of the {} pointer events", inputs.len()));
        }
    }
    Ok(())
}

                                                                                                
                                                                                                  
                                                                                             
fn root_window(walker: &IUIAutomationTreeWalker, el: &IUIAutomationElement) -> isize {
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};
    let mut cur = el.clone();
    for _ in 0..48 {
        if let Ok(h) = unsafe { cur.CurrentNativeWindowHandle() } {
            if !h.0.is_null() {
                return unsafe { GetAncestor(h, GA_ROOT) }.0 as isize;
            }
        }
        match unsafe { walker.GetParentElement(&cur) } {
            Ok(p) => cur = p,
            Err(_) => break,
        }
    }
    0
}

                                                                                              
                                                                                              
                      
fn window_pid(root: isize) -> i32 {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    if root == 0 {
        return 0;
    }
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(HWND(root as *mut core::ffi::c_void), Some(&mut pid)) };
    pid as i32
}

                                                                                          
pub fn same_name(a: &str, b: &str) -> bool {
    let fold = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
    let (a, b) = (fold(a), fold(b));
    !a.is_empty() && a == b
}

                                       
#[derive(serde::Serialize, Clone, Debug)]
pub struct StepClick {
    pub ok: bool,
    pub how: String,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

                                                                                      
                                                                                            
                                                                                                
                                                                                                  
                                                                       
                                                                                              
pub fn click_step(x: i32, y: i32, hwnd: isize, name: &str) -> Result<StepClick, String> {
    com();
    let ours = std::process::id() as i32;
    let auto: IUIAutomation = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.map_err(|e| format!("UI Automation is not available: {e}"))?;
    let walker = unsafe { auto.ControlViewWalker() }.map_err(|e| e.to_string())?;
    let mut el = unsafe { auto.ElementFromPoint(POINT { x, y }) }.map_err(|e| format!("nothing answers at {x},{y}: {e}"))?;
    let root = root_window(&walker, &el);
    if hwnd == 0 || root == 0 || root != hwnd {
        return Err("not-the-step: the control at that point is in another window than the list was approved in".into());
    }
    if unsafe { el.CurrentProcessId() }.unwrap_or(0) == ours || window_pid(root) == ours {
        return Err("the point is on one of Wren's own windows, so nothing was clicked".into());
    }
    let mon = crate::cursor::monitor_at(x, y);
                                                                                                
                                                                                          
                                                                                               
                               
    let mut named = false;
    for _ in 0..7 {
        let big = match (rect_of(&el), mon) {
            (Some((_, _, w, h)), Some(m)) => w >= m.w * 9 / 10 && h >= m.h * 9 / 10,
            _ => false,
        };
        if !big && same_name(&name_of(&el), name) {
            named = true;
                                                                                              
                                                                                               
                                                                                       
            let ct = unsafe { el.CurrentControlType() }.unwrap_or_default();
            if (ct == UIA_EditControlTypeId || ct == UIA_DocumentControlTypeId) && unsafe { el.SetFocus() }.is_ok() {
                let has = unsafe { auto.GetFocusedElement().ok().and_then(|f| auto.CompareElements(&f, &el).ok()).map(|b| b.as_bool()).unwrap_or(false) };
                if has {
                    let (rx, ry, rw, rh) = rect_of(&el).unwrap_or((x, y, 0, 0));
                    crate::log::info("click", format!("focus on a field of an approved list at {x},{y} (control {rx},{ry} {rw}x{rh})"));
                    return Ok(StepClick { ok: true, how: "focus".into(), name: name_of(&el), x: rx, y: ry, w: rw, h: rh });
                }
            }
            if let Some(how) = work(&el) {
                let (rx, ry, rw, rh) = rect_of(&el).unwrap_or((x, y, 0, 0));
                crate::log::info("click", format!("{how} on a step of an approved list at {x},{y} (control {rx},{ry} {rw}x{rh})"));
                return Ok(StepClick { ok: true, how: how.into(), name: name_of(&el), x: rx, y: ry, w: rw, h: rh });
            }
        }
        match unsafe { walker.GetParentElement(&el) } {
            Ok(p) => el = p,
            Err(_) => break,
        }
    }
    if named {
        return Err("needs-pointer: that control offers no automation, so a real pointer click is needed".into());
    }
    Err("not-the-step: the control at that point does not read as the step's control".into())
}

                                                                                                 
                                                                                           
                                                                                            
                                                                                             
                                                                                              
pub fn focus_is(hwnd: isize, name: &str) -> bool {
    com();
    let Ok(auto) = (unsafe { CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }) else { return false };
    let Ok(walker) = (unsafe { auto.ControlViewWalker() }) else { return false };
    let Ok(mut el) = (unsafe { auto.GetFocusedElement() }) else { return false };
    if hwnd == 0 || root_window(&walker, &el) != hwnd {
        return false;
    }
                                                                                                
                                                                                                
                      
    for _ in 0..5 {
        let read = name_of(&el);
        if !read.trim().is_empty() {
            return same_name(&read, name);
        }
        match unsafe { walker.GetParentElement(&el) } {
            Ok(p) => el = p,
            Err(_) => break,
        }
    }
    false
}

#[cfg(test)]
mod step_tests {
    use super::same_name;

    #[test]
    fn a_step_is_pressed_only_on_the_name_it_was_matched_on() {
        assert!(same_name("Save", "Save"));
        assert!(same_name("  Display   name ", "Display name"));
        assert!(!same_name("Save", "Save and send"));
        assert!(!same_name("Save", "save"));
        assert!(!same_name("", ""));
        assert!(!same_name("  ", ""));
    }
}

                                                                                    
pub fn click_at(x: i32, y: i32, pointer: bool) -> Result<Value, String> {
    com();
    let ours = std::process::id() as i32;
    let auto: IUIAutomation = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.map_err(|e| format!("UI Automation is not available: {e}"))?;
    let walker = unsafe { auto.ControlViewWalker() }.map_err(|e| e.to_string())?;
    let mut el = unsafe { auto.ElementFromPoint(POINT { x, y }) }.map_err(|e| format!("nothing answers at {x},{y}: {e}"))?;
    let pid = unsafe { el.CurrentProcessId() }.unwrap_or(0);
                                                                                               
                                                                                            
                                          
    if pid == ours || window_pid(root_window(&walker, &el)) == ours {
        return Err("the point is on one of Wren's own windows, so nothing was clicked".into());
    }
    let mon = crate::cursor::monitor_at(x, y);
    let first_name = name_of(&el);
    for _ in 0..7 {
        let big = match (rect_of(&el), mon) {
            (Some((_, _, w, h)), Some(m)) => w >= m.w * 9 / 10 && h >= m.h * 9 / 10,
            _ => false,
        };
        if !big {
            if let Some(how) = work(&el) {
                let (rx, ry, rw, rh) = rect_of(&el).unwrap_or((x, y, 0, 0));
                let name = name_of(&el);
                crate::log::info("click", format!("{how} on \"{}\" at {x},{y} (control {rx},{ry} {rw}x{rh})", name.chars().take(80).collect::<String>()));
                return Ok(json!({ "ok": true, "how": how, "name": name, "x": rx, "y": ry, "w": rw, "h": rh }));
            }
        }
        match unsafe { walker.GetParentElement(&el) } {
            Ok(p) => el = p,
            Err(_) => break,
        }
    }
                                                                                                
                                                                                                
    if !pointer {
        return Err(format!("needs-pointer: \"{}\" offers no automation, so a real pointer click is needed", first_name.chars().take(80).collect::<String>()));
    }
    pointer_click(x, y)?;
    crate::log::info("click", format!("pointer click at {x},{y} on \"{}\": the control offers no automation", first_name.chars().take(80).collect::<String>()));
    Ok(json!({ "ok": true, "how": "pointer", "name": first_name, "x": x, "y": y, "w": 0, "h": 0 }))
}
