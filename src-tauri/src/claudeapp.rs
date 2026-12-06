                                                                                                                                                                  























use serde::Serialize;
use std::time::{Duration, Instant};
use windows::core::{Interface, BSTR};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, VIRTUAL_KEY, VK_CONTROL, VK_RETURN, VK_SHIFT};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId, IsIconic, IsWindowVisible};

                                                                                
#[derive(Serialize, Clone, Default, Debug)]
pub struct PaneState {
                                                                        
    pub panes: usize,
                                                   
    pub draft: bool,
                                                   
    pub detail: String,
}

                             
#[derive(Serialize, Clone, Default, Debug)]
pub struct Sent {
    pub ok: bool,
                                                                                      
    pub sent: bool,
                                                             
    pub queued: bool,
    pub detail: String,
}

                                                                                                                                                                                            


const RENAME_SUFFIX: &str = ", rename session";
                                                     
const COMPOSER_NAME: &str = "Prompt";

struct Apartment(bool);
impl Drop for Apartment {
    fn drop(&mut self) {
        if self.0 {
            unsafe { CoUninitialize() };
        }
    }
}

                                                             
fn claude_windows() -> Vec<HWND> {
    struct Acc(Vec<HWND>);
    unsafe extern "system" fn visit(h: HWND, data: LPARAM) -> windows::core::BOOL {
        let acc = &mut *(data.0 as *mut Acc);
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
            return true.into();
        }
        let mut class = [0u16; 64];
        let n = GetClassNameW(h, &mut class);
        if String::from_utf16_lossy(&class[..n.max(0) as usize]) != "Chrome_WidgetWin_1" {
            return true.into();
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, Some(&mut pid));
        if exe_stem(pid).eq_ignore_ascii_case("claude") {
            acc.0.push(h);
        }
        true.into()
    }
    let mut acc = Acc(Vec::new());
    unsafe {
        let _ = EnumWindows(Some(visit), LPARAM(&mut acc as *mut Acc as isize));
    }
    acc.0
}

fn exe_stem(pid: u32) -> String {
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
        let mut path = [0u16; 1024];
        let mut len = path.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, windows::core::PWSTR(path.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        if !ok {
            return String::new();
        }
        let exe = String::from_utf16_lossy(&path[..len as usize]);
        std::path::Path::new(&exe).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
    }
}

fn name(el: &IUIAutomationElement) -> String {
    unsafe { el.CurrentName() }.map(|s| s.to_string()).unwrap_or_default()
}

fn value(el: &IUIAutomationElement) -> Option<String> {
    unsafe {
        let p = el.GetCurrentPattern(UIA_ValuePatternId).ok()?;
        let v = p.cast::<IUIAutomationValuePattern>().ok()?;
        v.CurrentValue().ok().map(|s| s.to_string())
    }
}

                                                        
struct Found {
    window: HWND,
    composer: IUIAutomationElement,
}

                                                                           
   
                                                                                                  
                                                                                                
                                                                             
unsafe fn find(auto: &IUIAutomation, title: &str) -> windows::core::Result<Vec<Found>> {
    let walker = auto.ControlViewWalker()?;
    let edit = auto.CreatePropertyCondition(UIA_ControlTypePropertyId, &windows::Win32::System::Variant::VARIANT::from(UIA_EditControlTypeId.0))?;
    let composer_name = auto.CreatePropertyCondition(UIA_NamePropertyId, &windows::Win32::System::Variant::VARIANT::from(BSTR::from(COMPOSER_NAME)))?;
    let composers = auto.CreateAndCondition(&edit, &composer_name)?;
    let button = auto.CreatePropertyCondition(UIA_ControlTypePropertyId, &windows::Win32::System::Variant::VARIANT::from(UIA_ButtonControlTypeId.0))?;
    let want = title.trim();
    let mut out = Vec::new();
    for hwnd in claude_windows() {
        let Ok(root) = auto.ElementFromHandle(hwnd) else { continue };
                                                                                                                            

        let mut list = root.FindAll(TreeScope_Descendants, &composers)?;
        if list.Length().unwrap_or(0) == 0 {
            list = root.FindAll(TreeScope_Descendants, &composers)?;
        }
        for i in 0..list.Length().unwrap_or(0).min(8) {
            let Ok(c) = list.GetElement(i) else { continue };
            let mut el = c.clone();
            for _ in 0..14 {
                let Ok(parent) = walker.GetParentElement(&el) else { break };
                el = parent;
                let Ok(buttons) = el.FindAll(TreeScope_Descendants, &button) else { continue };
                let mut titles = Vec::new();
                for j in 0..buttons.Length().unwrap_or(0).min(400) {
                    if let Ok(b) = buttons.GetElement(j) {
                        let n = name(&b);
                        if let Some(t) = n.strip_suffix(RENAME_SUFFIX) {
                            titles.push(t.trim().to_string());
                        }
                    }
                }
                if titles.is_empty() {
                    continue;
                }
                if titles.len() == 1 && titles[0] == want {
                    out.push(Found { window: hwnd, composer: c.clone() });
                }
                break;
            }
        }
    }
    Ok(out)
}

fn with_uia<T>(f: impl FnOnce(&IUIAutomation) -> Result<T, String>) -> Result<T, String> {
    unsafe {
        let _apartment = Apartment(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let auto: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).map_err(|e| format!("UI Automation is unavailable: {e}"))?;
        f(&auto)
    }
}

                                                                                            
pub fn pane(title: &str) -> PaneState {
    let r = with_uia(|auto| {
        let found = unsafe { find(auto, title) }.map_err(|e| format!("could not read the Claude app: {e}"))?;
        let mut st = PaneState { panes: found.len(), ..Default::default() };
        match found.len() {
            0 => st.detail = "That session is not open in a Claude app window, so there is nothing to type into.".into(),
            1 => st.draft = value(&found[0].composer).map(|v| !v.trim().is_empty()).unwrap_or(false),
            n => st.detail = format!("{n} Claude app panes are titled that, so Wren cannot tell which one you mean."),
        }
        Ok(st)
    });
    r.unwrap_or_else(|e| PaneState { detail: e, ..Default::default() })
}

fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT { wVk: vk, dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) }, dwExtraInfo: crate::system::INJECT_TAG, ..Default::default() },
        },
    }
}

fn unit(u: u16, up: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(0),
                wScan: u,
                dwFlags: if up { KEYEVENTF_UNICODE | KEYEVENTF_KEYUP } else { KEYEVENTF_UNICODE },
                dwExtraInfo: crate::system::INJECT_TAG,
                ..Default::default()
            },
        },
    }
}

                                                                                            
                       
fn keys_for(text: &str) -> Vec<INPUT> {
    let mut out = Vec::new();
    for line_i in text.replace("\r\n", "\n").split('\n').enumerate() {
        let (i, line) = line_i;
        if i > 0 {
            out.extend([key(VK_SHIFT, false), key(VK_RETURN, false), key(VK_RETURN, true), key(VK_SHIFT, true)]);
        }
        for u in line.encode_utf16() {
            out.push(unit(u, false));
            out.push(unit(u, true));
        }
    }
    out
}

fn send_inputs(inputs: &[INPUT]) -> usize {
                                                                                     
    let mut sent = 0usize;
    for chunk in inputs.chunks(64) {
        sent += unsafe { SendInput(chunk, std::mem::size_of::<INPUT>() as i32) } as usize;
        std::thread::sleep(Duration::from_millis(4));
    }
    sent
}

                                                                                                
                                                                  
pub fn send(title: &str, text: &str, busy: bool) -> Sent {
    let text = text.trim();
    if text.is_empty() {
        return Sent { detail: "There was nothing to send.".into(), ..Default::default() };
    }
    let before = unsafe { GetForegroundWindow() }.0 as isize;
    let r = with_uia(|auto| {
        let found = unsafe { find(auto, title) }.map_err(|e| format!("could not read the Claude app: {e}"))?;
        let one = match found.len() {
            0 => return Err("That session is not open in a Claude app window, so Wren did not send it. Open it there and send again.".into()),
            1 => &found[0],
            n => return Err(format!("{n} Claude app panes are titled that, so Wren did not send it rather than guess which.")),
        };
        if value(&one.composer).map(|v| !v.trim().is_empty()).unwrap_or(false) {
            return Err("That session's box in the Claude app already has words in it, so Wren did not add to them. Send or clear them there first.".into());
        }
        crate::system::restore_foreground(one.window.0 as isize);
        unsafe { one.composer.SetFocus() }.map_err(|e| format!("could not put the cursor in that session's box: {e}"))?;
                                                                                                  
                                                                                 
        let t0 = Instant::now();
        let focused = loop {
            let ok = unsafe { auto.GetFocusedElement().ok().and_then(|f| auto.CompareElements(&f, &one.composer).ok()).map(|b| b.as_bool()).unwrap_or(false) };
            if ok || t0.elapsed() > Duration::from_millis(800) {
                break ok;
            }
            std::thread::sleep(Duration::from_millis(40));
        };
        let fg_ok = unsafe { GetForegroundWindow() } == one.window;
        if !focused || !fg_ok {
            return Err("The Claude app would not take the keyboard, so nothing was typed.".into());
        }
        let keys = keys_for(text);
        if send_inputs(&keys) != keys.len() {
            return Err("Windows did not take every key, so the message was not sent. Check that session's box.".into());
        }
        std::thread::sleep(Duration::from_millis(60));
        let enter: Vec<INPUT> = if busy {
            vec![key(VK_CONTROL, false), key(VK_RETURN, false), key(VK_RETURN, true), key(VK_CONTROL, true)]
        } else {
            vec![key(VK_RETURN, false), key(VK_RETURN, true)]
        };
        send_inputs(&enter);
        let t1 = Instant::now();
        let sent = loop {
            let empty = value(&one.composer).map(|v| v.trim().is_empty()).unwrap_or(false);
            if empty || t1.elapsed() > Duration::from_millis(1500) {
                break empty;
            }
            std::thread::sleep(Duration::from_millis(60));
        };
        Ok(Sent {
            ok: sent,
            sent,
            queued: busy,
            detail: if !sent {
                "The words are in that session's box in the Claude app, but it did not take them. Press Enter there.".into()
            } else if busy {
                "Queued in the Claude app. It goes in when the session finishes its turn.".into()
            } else {
                "Sent in the Claude app, the same as typing it there.".into()
            },
        })
    });
                                                                                     
    if before != 0 {
        crate::system::restore_foreground(before);
    }
    match r {
        Ok(s) => {
            crate::log::info("claudeapp", format!("reply to '{}': sent={} queued={} ({} chars)", title.chars().take(60).collect::<String>(), s.sent, s.queued, text.chars().count()));
            s
        }
        Err(e) => {
            crate::log::info("claudeapp", format!("reply to '{}' not sent: {e}", title.chars().take(60).collect::<String>()));
            Sent { detail: e, ..Default::default() }
        }
    }
}

                                                                                            
                                                                                               
#[tauri::command(async)]
pub fn claude_app_pane(title: String) -> PaneState {
    pane(&title)
}

                                                                                           
                      
#[tauri::command(async)]
pub fn claude_app_send(title: String, text: String, busy: bool) -> Sent {
    send(&title, &text, busy)
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                               
    #[test]
    fn a_line_break_is_a_new_line_and_not_a_send() {
        let k = keys_for("ab\ncd");
                                                                                              
        assert_eq!(k.len(), 4 + 4 + 4);
        let vk = |i: usize| unsafe { k[i].Anonymous.ki.wVk };
        assert_eq!(vk(4), VK_SHIFT);
        assert_eq!(vk(5), VK_RETURN);
        assert_eq!(vk(7), VK_SHIFT);
        for i in [0, 1, 2, 3, 8, 9, 10, 11] {
            assert_eq!(vk(i), VIRTUAL_KEY(0), "text goes in as unicode units, not virtual keys");
        }
    }

                                                                                          
    #[test]
    fn every_key_is_stamped_as_ours() {
        for i in keys_for("hi\nthere") {
            assert_eq!(unsafe { i.Anonymous.ki.dwExtraInfo }, crate::system::INJECT_TAG);
        }
    }
}
