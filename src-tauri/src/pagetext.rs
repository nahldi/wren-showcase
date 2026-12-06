                                                                                                                                                                                                                                                                                  
   
                                                                                                                                                                                                                                                          
   
                                                                                                                                                                                                                             
   
                                                                                                                                                                                                                                   























































use serde::Serialize;
use std::time::{Duration, Instant};
use windows::core::Interface;
use windows::Win32::System::Com::*;
use windows::Win32::UI::Accessibility::*;

                                                                                                                                                                                                                                                                      











struct Apartment(bool);

impl Drop for Apartment {
    fn drop(&mut self) {
        if self.0 {
            unsafe { CoUninitialize() };
        }
    }
}

                                            
#[derive(Serialize, Default)]
pub struct ForegroundText {
                                                                                              
                                                                                      
    pub kind: String,
                                                                                         
    pub url: Option<String>,
    pub title: String,
    pub process: String,
    pub text: String,
    pub chars: usize,
                                                                              
    pub truncated: bool,
                                                                       
       
                                                                                                  
                                                                                                
                                                                                                  
                                                                                         
                    
    pub total_chars: Option<usize>,
    pub ms: u64,
                                                                                
    pub detail: Option<String>,
}

const DEFAULT_MAX_CHARS: usize = 60_000;
const HARD_MAX_CHARS: usize = 200_000;
const DEFAULT_BUDGET_MS: u64 = 1_500;
const HARD_BUDGET_MS: u64 = 5_000;

                                          
   
                                                                                                 
                                                                                           
             
#[tauri::command]
pub async fn foreground_text(max_chars: Option<usize>, budget_ms: Option<u64>) -> Result<ForegroundText, String> {
    let max = max_chars.unwrap_or(DEFAULT_MAX_CHARS).clamp(1, HARD_MAX_CHARS);
    let budget = Duration::from_millis(budget_ms.unwrap_or(DEFAULT_BUDGET_MS).clamp(100, HARD_BUDGET_MS));
                                                                                                
                                               
    tauri::async_runtime::spawn_blocking(move || read_foreground(max, budget))
        .await
        .map_err(|e| e.to_string())?
}

fn read_foreground(max: usize, budget: Duration) -> Result<ForegroundText, String> {
    let t0 = Instant::now();
    let win = crate::system::active_window();
    let mut out = ForegroundText {
        title: win.title.clone(),
        process: win.process.clone(),
        kind: "none".into(),
        ..Default::default()
    };
    if win.hwnd == 0 {
        out.detail = Some("nothing is in the foreground".into());
        out.ms = t0.elapsed().as_millis() as u64;
        return Ok(out);
    }
    unsafe {
                                                                                               
        let _apartment = Apartment(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let auto: IUIAutomation = match CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) {
            Ok(a) => a,
            Err(e) => {
                out.detail = Some(format!("UI Automation is unavailable: {e}"));
                out.ms = t0.elapsed().as_millis() as u64;
                return Ok(out);
            }
        };
        let hwnd = windows::Win32::Foundation::HWND(win.hwnd as *mut _);
        let Ok(root) = auto.ElementFromHandle(hwnd) else {
            out.detail = Some("the window in front does not answer UI Automation".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };

                                                                                                                                                                                                                                                                                                                                             




















        let mut target = None;
        'search: for _ in 0..2 {
            for ctl in [UIA_DocumentControlTypeId, UIA_EditControlTypeId] {
                if t0.elapsed() > budget {
                    break 'search;
                }
                let v = windows::Win32::System::Variant::VARIANT::from(ctl.0);
                if let Ok(cond) = auto.CreatePropertyCondition(UIA_ControlTypePropertyId, &v) {
                    if let Ok(found) = root.FindFirst(TreeScope_Descendants, &cond) {
                        if found.GetCurrentPattern(UIA_TextPatternId).is_ok() {
                            let kind = if ctl == UIA_DocumentControlTypeId { "document" } else { "field" };
                                                                                                   
                                                                                                
                                                                                    
                            if kind == "field" && is_address_bar(&found) {
                                continue;
                            }
                            target = Some((found, kind));
                            break 'search;
                        }
                    }
                }
            }
        }
        if target.is_none() && root.GetCurrentPattern(UIA_TextPatternId).is_ok() {
            target = Some((root.clone(), "document"));
        }
        let Some((el, kind)) = target else {
            out.kind = "none".into();
            out.detail = Some("the window in front exposes no readable text through UI Automation".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };
        out.kind = kind.into();

                                                                                                
                                                                                              
                                                                                                 
        if let Ok(p) = el.GetCurrentPattern(UIA_ValuePatternId) {
            if let Ok(v) = p.cast::<IUIAutomationValuePattern>() {
                if let Ok(s) = v.CurrentValue() {
                    let s = s.to_string();
                    let looks_like_url = s.starts_with("http://") || s.starts_with("https://") || s.starts_with("file://") || s.starts_with("about:");
                    if looks_like_url {
                        out.url = Some(s.chars().take(2048).collect());
                        out.kind = "page".into();
                    }
                }
            }
        }

        if t0.elapsed() > budget {
            out.truncated = true;
            out.detail = Some("ran out of time before the text could be read".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        }

        let Ok(pattern) = el.GetCurrentPattern(UIA_TextPatternId).and_then(|p| p.cast::<IUIAutomationTextPattern>()) else {
            out.detail = Some("the text pattern disappeared between finding it and using it".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };
        let Ok(range) = pattern.DocumentRange() else {
            out.detail = Some("the window offered a text pattern with no document range".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };
                                                                                                 
                                        
        let want = (max + 1).min(HARD_MAX_CHARS + 1) as i32;
        match range.GetText(want) {
            Ok(s) => {
                let text = s.to_string();
                let full = text.chars().count();
                out.truncated = full > max;
                out.text = text.chars().take(max).collect();
                out.chars = out.text.chars().count();
                                                                                             
                                                                                             
                out.total_chars = if out.truncated { None } else { Some(full) };
            }
            Err(e) => {
                out.detail = Some(format!("the text could not be read: {e}"));
            }
        }
        if out.chars == 0 && out.detail.is_none() {
            out.detail = Some("the window exposes a text pattern but it is empty".into());
        }
    }
    out.ms = t0.elapsed().as_millis() as u64;
                                                                                                
                                                                                      
    crate::log::info(
        "pagetext",
        format!(
            "read {} chars of {} from {} in {} ms{}",
            out.chars,
            out.kind,
            out.process,
            out.ms,
            if out.truncated { ", truncated" } else { "" }
        ),
    );
    Ok(out)
}

                                                     
   
                                                                                                 
                                                                                                
                                                                                                 
                                                                                
#[derive(Serialize, Default)]
pub struct CaretContext {
                                                                                           
    pub found: bool,
                                                                                              
    pub kind: String,
                                                                                                
                                                                                        
    pub host: Option<String>,
    pub title: String,
    pub process: String,
                                                                                        
    pub before: String,
                                                                                      
    pub after: String,
                                                          
    pub selected: String,
                                                                                                 
                                                                           
       
                                                                                                 
                                                                                          
                                           
    pub selection: String,
    pub ms: u64,
    pub detail: Option<String>,
}

                                                                                             
                                                                                                
                 
const DEFAULT_AROUND: i32 = 300;
const MAX_AROUND: i32 = 2_000;

                                                           
   
                                                                                 
#[tauri::command]
pub async fn caret_context(around: Option<i32>) -> Result<CaretContext, String> {
    let around = around.unwrap_or(DEFAULT_AROUND).clamp(0, MAX_AROUND);
    tauri::async_runtime::spawn_blocking(move || read_caret(around))
        .await
        .map_err(|e| e.to_string())?
}

fn read_caret(around: i32) -> Result<CaretContext, String> {
    use windows::Win32::UI::Accessibility::{TextPatternRangeEndpoint_End, TextPatternRangeEndpoint_Start, TextUnit_Character};
    let t0 = Instant::now();
    let win = crate::system::active_window();
    let mut out = CaretContext {
        title: win.title.clone(),
        process: win.process.clone(),
        kind: "none".into(),
        selection: "unavailable".into(),
        ..Default::default()
    };
    if win.hwnd == 0 {
        out.detail = Some("nothing is in the foreground".into());
        out.ms = t0.elapsed().as_millis() as u64;
        return Ok(out);
    }
    unsafe {
        let _apartment = Apartment(CoInitializeEx(None, COINIT_MULTITHREADED).is_ok());
        let auto: IUIAutomation = match CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) {
            Ok(a) => a,
            Err(_) => {
                out.detail = Some("UI Automation is unavailable".into());
                out.ms = t0.elapsed().as_millis() as u64;
                return Ok(out);
            }
        };
                                                                                       
                                                                                               
        let Ok(el) = auto.GetFocusedElement() else {
            out.detail = Some("nothing has keyboard focus".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };
        let owner = el.CurrentNativeWindowHandle().map(|h| h.0 as isize).unwrap_or(0);
        let same = owner == 0 || owner == win.hwnd || {
            use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};
            GetAncestor(windows::Win32::Foundation::HWND(owner as *mut _), GA_ROOT).0 as isize == win.hwnd
        };
        if !same {
            out.detail = Some("the focused control is not in the window in front".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        }

        let Ok(pattern) = el.GetCurrentPattern(UIA_TextPatternId).and_then(|p| p.cast::<IUIAutomationTextPattern>()) else {
            out.detail = Some("the focused control exposes no text pattern, so it has no caret to read around".into());
            out.ms = t0.elapsed().as_millis() as u64;
            return Ok(out);
        };
        out.found = true;
        out.kind = if el.CurrentControlType().unwrap_or_default() == UIA_DocumentControlTypeId {
            "document".into()
        } else {
            "field".into()
        };

                                                                                               
                                                                                                 
                             
        if let Ok(p) = el.GetCurrentPattern(UIA_ValuePatternId) {
            if let Ok(v) = p.cast::<IUIAutomationValuePattern>() {
                if let Ok(s) = v.CurrentValue() {
                    out.host = host_of(&s.to_string());
                }
            }
        }

        match pattern.GetSelection() {
            Ok(ranges) => {
                let n = ranges.Length().unwrap_or(0);
                if n == 0 {
                    out.selection = "unavailable".into();
                    out.detail = Some("the control reports no selection and no caret".into());
                } else if let Ok(sel) = ranges.GetElement(0) {
                    let text = sel.GetText(MAX_AROUND).map(|s| s.to_string()).unwrap_or_default();
                    out.selection = if text.is_empty() { "empty".into() } else { "text".into() };
                    out.selected = text;

                    if around > 0 {
                                                                                          
                        if let Ok(before) = sel.Clone() {
                            let _ = before.MoveEndpointByRange(TextPatternRangeEndpoint_End, &sel, TextPatternRangeEndpoint_Start);
                            if before.MoveEndpointByUnit(TextPatternRangeEndpoint_Start, TextUnit_Character, -around).is_ok() {
                                out.before = before.GetText(around).map(|s| s.to_string()).unwrap_or_default();
                            }
                        }
                                                                                      
                        if let Ok(after) = sel.Clone() {
                            let _ = after.MoveEndpointByRange(TextPatternRangeEndpoint_Start, &sel, TextPatternRangeEndpoint_End);
                            if after.MoveEndpointByUnit(TextPatternRangeEndpoint_End, TextUnit_Character, around).is_ok() {
                                out.after = after.GetText(around).map(|s| s.to_string()).unwrap_or_default();
                            }
                        }
                    }
                }
            }
            Err(e) => {
                                                                                           
                                                                                              
                out.selection = "unavailable".into();
                out.detail = Some(format!("the control does not expose a selection: {e}"));
            }
        }
    }
    out.ms = t0.elapsed().as_millis() as u64;
                                                                                           
                                                                  
    crate::log::info(
        "pagetext",
        format!(
            "caret context from {}: {} before, {} after, selection {} of {} chars, {} ms",
            out.process,
            out.before.chars().count(),
            out.after.chars().count(),
            out.selection,
            out.selected.chars().count(),
            out.ms
        ),
    );
    Ok(out)
}

                                                                          
   
                                                                                                  
                                                                                               
                                                                                                  
                                                                                              
   
                                                                                            
                                                            
unsafe fn is_address_bar(el: &IUIAutomationElement) -> bool {
    let Ok(value) = el
        .GetCurrentPattern(UIA_ValuePatternId)
        .and_then(|p| p.cast::<IUIAutomationValuePattern>())
        .and_then(|v| v.CurrentValue())
    else {
        return false;
    };
    let value = value.to_string();
    if value.is_empty() {
        return false;
    }
    let Ok(pattern) = el
        .GetCurrentPattern(UIA_TextPatternId)
        .and_then(|p| p.cast::<IUIAutomationTextPattern>())
    else {
        return false;
    };
    let Ok(range) = pattern.DocumentRange() else {
        return false;
    };
                                                                                           
                                                                                    
    let Ok(text) = range.GetText(2_100) else {
        return false;
    };
    let (v, t) = (bare_url(&value), bare_url(&text.to_string()));
    !t.is_empty() && (v == t || v.starts_with(&t) || t.starts_with(&v))
}

                                                                         
   
                                                                                             
                                                                                              
fn bare_url(s: &str) -> String {
    let s = s.trim();
    let s = match s.find("://") {
        Some(i) => &s[i + 3..],
        None => s,
    };
                                                                                                 
                                                                                                 
                                                                                                
                                                                                          
                                                                                 
    s.trim_start_matches('/').trim_end_matches('/').to_ascii_lowercase()
}

                                                       
fn host_of(s: &str) -> Option<String> {
    let rest = s.strip_prefix("https://").or_else(|| s.strip_prefix("http://"))?;
    let host = rest.split(['/', '?', '#']).next()?;
                                                                           
    let host = host.rsplit('@').next()?;
    let host = host.split(':').next()?;
    (!host.is_empty() && host.contains('.')).then(|| host.to_ascii_lowercase())
}

#[cfg(test)]
mod address_bar_tests {
    use super::bare_url;

                                                                                                
       
                                                                                                  
                                                                                           
                                                                               
    #[test]
    fn an_address_with_and_without_its_scheme_reduces_to_the_same_thing() {
        assert_eq!(bare_url("https://example.com/a"), bare_url("example.com/a"));
        assert_eq!(bare_url("HTTPS://Example.COM/a/"), "example.com/a");
        assert_eq!(bare_url("  https://example.com/  "), "example.com");
                                                                                               
                                                                                              
                                                                                        
        assert_eq!(bare_url("file:///C:/notes.md"), "c:/notes.md");
        assert_eq!(bare_url("C:/notes.md"), bare_url("file:///C:/notes.md"));
        assert_eq!(bare_url(""), "");
                                                                         
        assert_ne!(bare_url("Inbox - Outlook"), bare_url("https://example.com"));
    }
}

#[cfg(test)]
mod caret_tests {
    use super::host_of;

                                                     
       
                                                                                               
                                                                                 
    #[test]
    fn a_host_is_only_taken_from_something_that_is_actually_a_url() {
        assert_eq!(host_of("https://example.com/a/b?c=1"), Some("example.com".into()));
        assert_eq!(host_of("http://Docs.Example.COM/x"), Some("docs.example.com".into()));
        assert_eq!(
            host_of("https://user:pw@inner.example.com:8443/p"),
            Some("inner.example.com".into()),
            "credentials and a port are not the host"
        );
        assert_eq!(host_of("about:blank"), None, "not a site");
        assert_eq!(host_of("file:///C:/notes.md"), None, "a local file has no host to pass on");
        assert_eq!(host_of("Inbox - Outlook"), None, "a window title is not a URL");
        assert_eq!(host_of("https://localhost/x"), None, "no dot, so not a host worth reporting");
        assert_eq!(host_of(""), None);
    }
}

#[cfg(test)]
mod com_tests {
                                                                                                                                                                                                                         






    #[test]
    fn a_second_coinitialize_on_one_thread_reports_an_existing_apartment() {
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
        unsafe {
            let first = CoInitializeEx(None, COINIT_MULTITHREADED);
            let second = CoInitializeEx(None, COINIT_MULTITHREADED);
                                                                                             
                                                                                         
            assert!(first.is_ok(), "the first call should initialise the apartment: {first:?}");
            assert_eq!(second.0, 1, "the second call should report S_FALSE (1), not S_OK (0): {second:?}");
                                                                                 
            CoUninitialize();
            CoUninitialize();
        }
    }
}
