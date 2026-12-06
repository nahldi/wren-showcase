                                                                                              
                                                                                          
                                                                                
   
                                          
                                                                                              
                                                                
                                                                                                
                                           
                                                                                             
                                                                                  
use parking_lot::Mutex;
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use windows::core::Interface;
use windows::Foundation::Rect;
use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::DataWriter;
use windows::Win32::Foundation::{HANDLE, HGLOBAL, POINT};
use windows::Win32::System::Com::*;
use windows::Win32::System::DataExchange::*;
use windows::Win32::System::Memory::*;
use windows::Win32::UI::Accessibility::*;

use crate::cursor::Monitor;

                                                                  
const BUDGET: Duration = Duration::from_millis(1400);
                                                                                        
const CACHE_TTL: Duration = Duration::from_secs(45);

#[derive(Serialize, Clone, Debug)]
pub struct Element {
    pub name: String,
    pub kind: String,
                               
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
                                                                                        
    #[serde(default)]
    pub distance: f64,
                                                                        
    #[serde(default)]
    pub clickable: bool,
}

struct Snapshot {
    value: Value,
                                                                        
    hwnd: isize,
    print: Vec<u8>,
    at: Instant,
    complete: bool,
}

static SNAP: Mutex<Option<Snapshot>> = Mutex::new(None);
static GEN: AtomicU64 = AtomicU64::new(0);
static DONE: AtomicU64 = AtomicU64::new(0);
                                                                            
static LAST_MS: AtomicU64 = AtomicU64::new(0);

fn com() {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

                                                                                             
                                                                                
pub fn com_for_this_thread() {
    com();
}

fn ocr_frame(frame: &crate::capture::Frame) -> windows::core::Result<Vec<Value>> {
    let (buf, w, h) = frame.bgra();
    let writer = DataWriter::new()?;
    writer.WriteBytes(&buf)?;
    let ibuf = writer.DetachBuffer()?;
    let bmp = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(&ibuf, BitmapPixelFormat::Bgra8, w as i32, h as i32, BitmapAlphaMode::Ignore)?;
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()?;
    let result = engine.RecognizeAsync(&bmp)?.get()?;
    let mut out = Vec::new();
    for line in result.Lines()? {
        let text = line.Text()?.to_string();
        if text.trim().is_empty() {
            continue;
        }
                                          
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for word in line.Words()? {
            let r: Rect = word.BoundingRect()?;
            x0 = x0.min(r.X);
            y0 = y0.min(r.Y);
            x1 = x1.max(r.X + r.Width);
            y1 = y1.max(r.Y + r.Height);
        }
        if x0 < x1 {
            out.push(json!({ "t": text, "x": x0.round() as i32, "y": y0.round() as i32, "w": (x1 - x0).round() as i32, "h": (y1 - y0).round() as i32 }));
        }
        if out.len() >= 400 {
            break;
        }
    }
    Ok(out)
}

                                                                                  
pub fn ocr_lines(m: &Monitor) -> Vec<Value> {
    com();
                                                                                         
    match crate::capture::Frame::grab(m) {
        Some(f) => ocr_frame(&f).unwrap_or_default(),
        None => vec![],
    }
}

#[allow(non_upper_case_globals)]
fn control_name(id: UIA_CONTROLTYPE_ID) -> &'static str {
    match id {
        UIA_ButtonControlTypeId => "button",
        UIA_EditControlTypeId => "textbox",
        UIA_HyperlinkControlTypeId => "link",
        UIA_MenuItemControlTypeId => "menu item",
        UIA_TabItemControlTypeId => "tab",
        UIA_CheckBoxControlTypeId => "checkbox",
        UIA_RadioButtonControlTypeId => "radio",
        UIA_ComboBoxControlTypeId => "dropdown",
        UIA_ListItemControlTypeId => "list item",
        UIA_TreeItemControlTypeId => "tree item",
        UIA_SliderControlTypeId => "slider",
        UIA_SplitButtonControlTypeId => "button",
        UIA_DataItemControlTypeId => "item",
        UIA_ImageControlTypeId => "image",
        UIA_TextControlTypeId => "text",
        UIA_DocumentControlTypeId => "document",
        UIA_PaneControlTypeId => "pane",
        UIA_WindowControlTypeId => "window",
        _ => "element",
    }
}

                                                           
const CLICKABLE: [UIA_CONTROLTYPE_ID; 13] = [
    UIA_ButtonControlTypeId,
    UIA_EditControlTypeId,
    UIA_HyperlinkControlTypeId,
    UIA_MenuItemControlTypeId,
    UIA_TabItemControlTypeId,
    UIA_CheckBoxControlTypeId,
    UIA_RadioButtonControlTypeId,
    UIA_ComboBoxControlTypeId,
    UIA_ListItemControlTypeId,
    UIA_TreeItemControlTypeId,
    UIA_SplitButtonControlTypeId,
    UIA_SliderControlTypeId,
    UIA_DataItemControlTypeId,
];

fn uia() -> windows::core::Result<IUIAutomation> {
    unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }
}

fn bstr(b: windows::core::Result<windows::core::BSTR>) -> String {
    b.map(|s| s.to_string()).unwrap_or_default()
}

                                                                                 
   
                                                                                              
                                                                               
                                                                                             
                                                                                                
                                                                           
   
                                                                                           
                                                                                              
                                                                                             
fn element_roots() -> Vec<(windows::Win32::Foundation::HWND, bool)> {
    use windows::Win32::Foundation::{HWND, POINT};
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GetForegroundWindow, GetWindowTextLengthW, IsWindowVisible, WindowFromPoint, GA_ROOT};
    let mut roots: Vec<(HWND, bool)> = Vec::new();
    let mut push = |h: HWND, ours: bool| {
        if h.0.is_null() || roots.iter().any(|(e, _)| e.0 == h.0) {
            return;
        }
        roots.push((h, ours));
    };
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.0.is_null() {
            push(fg, crate::system::window_is_ours(fg.0 as isize));
        }
                                                                                      
        let (cx, cy) = crate::cursor::cursor_pos();
        let under = WindowFromPoint(POINT { x: cx, y: cy });
        if !under.0.is_null() {
            let top = GetAncestor(under, GA_ROOT);
            if !top.0.is_null() {
                push(top, crate::system::window_is_ours(top.0 as isize));
            }
        }
                                                                                                
                                                                                                 
        if let Some(a) = crate::app_opt() {
            for label in ["panel", "quickbar"] {
                let Some(w) = tauri::Manager::get_webview_window(a, label) else { continue };
                let Ok(raw) = w.hwnd() else { continue };
                let h = HWND(raw.0 as *mut _);
                if IsWindowVisible(h).as_bool() && GetWindowTextLengthW(h) > 0 {
                    push(h, true);
                }
            }
        }
    }
    roots
}

                                                                                               
                                                                                           
                                                            
fn ui_elements(budget: Duration, m: &Monitor) -> windows::core::Result<Vec<Value>> {
    let t0 = Instant::now();
    unsafe {
        let auto = uia()?;
        let roots = element_roots();
        if roots.is_empty() {
            return Ok(vec![]);
        }
        let cache = auto.CreateCacheRequest()?;
        cache.AddProperty(UIA_NamePropertyId)?;
        cache.AddProperty(UIA_BoundingRectanglePropertyId)?;
        cache.AddProperty(UIA_ControlTypePropertyId)?;
        cache.AddProperty(UIA_IsOffscreenPropertyId)?;
        let mut conds: Vec<IUIAutomationCondition> = Vec::new();
        for id in CLICKABLE {
            let v = windows::Win32::System::Variant::VARIANT::from(id.0);
            conds.push(auto.CreatePropertyCondition(UIA_ControlTypePropertyId, &v)?);
        }
                                                                                
        let mut cond: IUIAutomationCondition = conds[0].clone();
        for c in conds.iter().skip(1) {
            cond = auto.CreateOrCondition(&cond, c)?.cast()?;
        }
        if t0.elapsed() > budget {
            return Ok(vec![]);
        }
        let mut out = Vec::new();
        let offered = roots.len();
        let mut walked = 0usize;
                                                                                         
                                                                                         
                                                                             
        for (hwnd, ours) in roots {
            if t0.elapsed() > budget || out.len() >= 260 {
                break;
            }
            let Ok(root) = auto.ElementFromHandle(hwnd) else { continue };
            walked += 1;
            let Ok(found) = root.FindAllBuildCache(TreeScope_Descendants, &cond, &cache) else { continue };
            let n = found.Length().unwrap_or(0);
            for i in 0..n.min(1500) {
                if t0.elapsed() > budget || out.len() >= 260 {
                    break;
                }
                let Ok(el) = found.GetElement(i) else { continue };
                if el.CachedIsOffscreen().map(|b| b.as_bool()).unwrap_or(false) {
                    continue;
                }
                let Ok(r) = el.CachedBoundingRectangle() else { continue };
                let (w, h) = (r.right - r.left, r.bottom - r.top);
                if w < 4 || h < 4 || r.left >= m.x + m.w || r.top >= m.y + m.h || r.right <= m.x || r.bottom <= m.y {
                    continue;
                }
                let name = bstr(el.CachedName());
                let kind = control_name(el.CachedControlType().unwrap_or_default());
                if name.trim().is_empty() && kind != "textbox" {
                    continue;
                }
                let name: String = name.chars().take(80).collect();
                let mut item = json!({ "n": name, "k": kind, "x": r.left - m.x, "y": r.top - m.y, "w": w, "h": h });
                if ours {
                    item["app"] = json!("wren");
                }
                out.push(item);
            }
        }
                                                                                         
                                                         
        crate::log::info(
            "smart",
            format!("{} elements from {walked} of {offered} window(s) in {} ms", out.len(), t0.elapsed().as_millis()),
        );
        Ok(out)
    }
}

fn rect_of(el: &IUIAutomationElement) -> Option<(i32, i32, i32, i32)> {
    let r = unsafe { el.CurrentBoundingRectangle() }.ok()?;
    let (w, h) = (r.right - r.left, r.bottom - r.top);
    (w > 0 && h > 0).then_some((r.left, r.top, w, h))
}

fn to_element(el: &IUIAutomationElement, clickable: bool, distance: f64) -> Option<Element> {
    let (x, y, w, h) = rect_of(el)?;
    Some(Element {
        name: bstr(unsafe { el.CurrentName() }),
        kind: control_name(unsafe { el.CurrentControlType() }.unwrap_or_default()).into(),
        x,
        y,
        w,
        h,
        distance,
        clickable,
    })
}

                                                                      
pub fn element_at(x: i32, y: i32) -> Option<Element> {
    com();
    unsafe {
        let auto = uia().ok()?;
        let el = auto.ElementFromPoint(POINT { x, y }).ok()?;
        to_element(&el, CLICKABLE.contains(&el.CurrentControlType().unwrap_or_default()), 0.0)
    }
}

fn dist_to_rect(px: i32, py: i32, r: (i32, i32, i32, i32)) -> f64 {
    let (x, y, w, h) = r;
    let dx = (x - px).max(0).max(px - (x + w)) as f64;
    let dy = (y - py).max(0).max(py - (y + h)) as f64;
    (dx * dx + dy * dy).sqrt()
}

                                                           
   
                                                                                               
                                                                                               
                                                                                        
pub fn click_target(x: i32, y: i32, radius: Option<f64>) -> Option<Element> {
    com();
    let radius = radius.unwrap_or(140.0);
    let found = unsafe {
        let auto = uia().ok()?;
        let walker = auto.ControlViewWalker().ok()?;
        let mut el = auto.ElementFromPoint(POINT { x, y }).ok()?;
        let mut best: Option<Element> = None;
        for _ in 0..7 {
            let ct = el.CurrentControlType().unwrap_or_default();
            if CLICKABLE.contains(&ct) {
                if let Some((rx, ry, rw, rh)) = rect_of(&el) {
                                                                                                 
                    let big = crate::cursor::monitor_at(x, y).map(|m| rw >= m.w * 9 / 10 && rh >= m.h * 9 / 10).unwrap_or(false);
                    if !big {
                        best = to_element(&el, true, dist_to_rect(x, y, (rx, ry, rw, rh)));
                        break;
                    }
                }
            }
            match walker.GetParentElement(&el) {
                Ok(p) => el = p,
                Err(_) => break,
            }
        }
        best
    };
    if let Some(e) = found {
        return Some(e);
    }
                                                                                              
                                                                                             
    let m = crate::cursor::monitor_at(x, y)?;
    let cached: Option<Vec<Value>> = SNAP
        .lock()
        .as_ref()
        .filter(|s| s.at.elapsed() < CACHE_TTL)
        .and_then(|s| s.value.get("elements").and_then(Value::as_array).cloned())
        .filter(|v| !v.is_empty());
    let els = match cached {
        Some(v) => v,
        None => ui_elements(Duration::from_millis(400), &m).unwrap_or_default(),
    };
    let mut best: Option<Element> = None;
    for e in els.iter() {
        let g = |k: &str| e.get(k).and_then(Value::as_i64).unwrap_or(0) as i32;
        let r = (g("x") + m.x, g("y") + m.y, g("w"), g("h"));
        let d = dist_to_rect(x, y, r);
        if d <= radius && best.as_ref().map(|b| d < b.distance).unwrap_or(true) {
            best = Some(Element {
                name: e.get("n").and_then(Value::as_str).unwrap_or("").to_string(),
                kind: e.get("k").and_then(Value::as_str).unwrap_or("element").to_string(),
                x: r.0,
                y: r.1,
                w: r.2,
                h: r.3,
                distance: d,
                clickable: true,
            });
        }
    }
    best
}

                                                              
   
                                                                                        
                                                                                           
                                                                                                
                                                           
#[tauri::command]
pub async fn text_under(points: Vec<(f64, f64)>, budget_ms: Option<u64>) -> Vec<String> {
    let budget = Duration::from_millis(budget_ms.unwrap_or(900).clamp(100, 4000));
    tauri::async_runtime::spawn_blocking(move || text_under_blocking(&points, budget))
        .await
        .unwrap_or_default()
}

fn text_under_blocking(points: &[(f64, f64)], budget: Duration) -> Vec<String> {
    if points.is_empty() {
        return Vec::new();
    }
    let t0 = Instant::now();
    let Some(m) = crate::cursor::monitor_at(points[0].0 as i32, points[0].1 as i32) else { return Vec::new() };
                                                                                             
                                                     
    let pad = 22.0f64;
    let (mut x0, mut y0, mut x1, mut y1) = (f64::MAX, f64::MAX, f64::MIN, f64::MIN);
    for (x, y) in points {
        let (lx, ly) = (x - m.x as f64, y - m.y as f64);
        x0 = x0.min(lx);
        y0 = y0.min(ly);
        x1 = x1.max(lx);
        y1 = y1.max(ly);
    }
    let (bx0, by0, bx1, by1) = (x0 - pad, y0 - pad, x1 + pad, y1 + pad);

                                                                                 
    let cached: Option<Vec<Value>> = SNAP
        .lock()
        .as_ref()
        .filter(|s| s.at.elapsed() < CACHE_TTL && s.value.get("monitor").map(|v| v.get("id").and_then(Value::as_i64) == Some(m.id as i64)).unwrap_or(false))
        .and_then(|s| s.value.get("ocr").and_then(Value::as_array).cloned())
        .filter(|v| !v.is_empty());
    let lines = match cached {
        Some(v) => v,
        None if t0.elapsed() < budget => ocr_lines(&m),
        None => return Vec::new(),
    };

    let mut out: Vec<String> = Vec::new();
    for line in lines {
        let g = |k: &str| line.get(k).and_then(Value::as_i64).unwrap_or(0) as f64;
        let (lx, ly, lw, lh) = (g("x"), g("y"), g("w"), g("h"));
                                                                         
        let overlaps = lx < bx1 && lx + lw > bx0 && ly < by1 && ly + lh > by0;
        if !overlaps {
            continue;
        }
        if let Some(t) = line.get("t").and_then(Value::as_str) {
            let t = t.trim();
            if !t.is_empty() && !out.iter().any(|o| o == t) {
                out.push(t.to_string());
            }
        }
        if out.len() >= 40 {
            break;
        }
    }
    out
}

                                                                                             
                                             
fn print_matches(a: &[u8], b: &[u8]) -> bool {
    if a.is_empty() || a.len() != b.len() {
        return false;
    }
    let moved = a.iter().zip(b.iter()).filter(|(x, y)| (**x as i16 - **y as i16).abs() > 10).count();
    (moved as f32 / a.len() as f32) < 0.01
}

                                                                            
pub fn prefetch() {
    let gen = GEN.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        com();
        let t0 = Instant::now();
        let (cx, cy) = crate::cursor::cursor_pos();
        let Some(m) = crate::cursor::monitor_at(cx, cy) else { return };
        let win = crate::system::active_window();
                                                                                   
        let frame = crate::capture::Frame::grab(&m);
        let print = frame.as_ref().map(|f| f.gray(96, 54)).unwrap_or_default();

                                                                                               
        {
            let mut snap = SNAP.lock();
            let reuse = snap
                .as_ref()
                .map(|s| s.complete && s.hwnd == win.hwnd && s.at.elapsed() < CACHE_TTL && print_matches(&s.print, &print))
                .unwrap_or(false);
            if reuse {
                if let Some(s) = snap.as_mut() {
                    s.value["cached"] = json!(true);
                    s.value["ms"] = json!(t0.elapsed().as_millis() as u64);
                }
                LAST_MS.store(t0.elapsed().as_millis() as u64, Ordering::Relaxed);
                DONE.store(gen, Ordering::SeqCst);
                return;
            }
        }

        let base = json!({
            "window": win,
            "monitor": m,
            "cursor": { "x": cx - m.x, "y": cy - m.y },
            "ocr": [],
            "elements": [],
            "cached": false,
            "ms": 0u64,
        });
        *SNAP.lock() = Some(Snapshot { value: base, hwnd: win.hwnd, print: print.clone(), at: Instant::now(), complete: false });

        let want_ocr = crate::settings::read_bool("smartContext.ocr", true);
        let want_uia = crate::settings::read_bool("smartContext.uia", true);
                                                                                             
                                                                                                
                                                                                    
        let ocr_frame_handle = frame.clone();
        let ocr_handle = want_ocr.then(|| {
            std::thread::Builder::new()
                .name("dth-ocr".into())
                .spawn(move || {
                    com();
                    match ocr_frame_handle {
                        Some(f) => ocr_frame(&f).unwrap_or_default(),
                        None => vec![],
                    }
                })
                .ok()
        });
                                                                                              
                                                                                            
                                                                                       
        if let Some(f) = frame {
            crate::capture::hold_frame(gen, f);
        }
                                                                                               
                                                            
        if want_uia {
            let left = BUDGET.saturating_sub(t0.elapsed());
            let els = ui_elements(left, &m).unwrap_or_default();
            if GEN.load(Ordering::SeqCst) == gen {
                if let Some(s) = SNAP.lock().as_mut() {
                    s.value["elements"] = Value::Array(els);
                    s.value["ms"] = json!(t0.elapsed().as_millis() as u64);
                }
            }
        }
        if let Some(Some(h)) = ocr_handle {
            let text = h.join().unwrap_or_default();
            if GEN.load(Ordering::SeqCst) == gen {
                if let Some(s) = SNAP.lock().as_mut() {
                    s.value["ocr"] = Value::Array(text);
                }
            }
        }
        if GEN.load(Ordering::SeqCst) == gen {
            if let Some(s) = SNAP.lock().as_mut() {
                s.value["ms"] = json!(t0.elapsed().as_millis() as u64);
                s.complete = true;
                s.at = Instant::now();
            }
            LAST_MS.store(t0.elapsed().as_millis() as u64, Ordering::Relaxed);
            DONE.store(gen, Ordering::SeqCst);
        }
    });
}

                                                                                             
                                                                                              
                                                                  
   
                                                                                                
                                                                                            
pub async fn take_async(wait_ms: Option<u64>) -> Value {
    let wait = Duration::from_millis(wait_ms.unwrap_or(900).clamp(50, 6000));
    if SNAP.lock().is_none() {
        prefetch();
    }
    let gen = GEN.load(Ordering::SeqCst);
    let deadline = Instant::now() + wait;
    while DONE.load(Ordering::SeqCst) != gen && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    SNAP.lock().as_ref().map(|s| s.value.clone()).unwrap_or(Value::Null)
}

pub fn last_ms() -> u64 {
    LAST_MS.load(Ordering::Relaxed)
}

pub fn clipboard_get() -> Option<String> {
    unsafe {
        OpenClipboard(None).ok()?;
        let res = (|| {
            let h = GetClipboardData(13u32).ok()?;                  
            let p = GlobalLock(HGLOBAL(h.0)) as *const u16;
            if p.is_null() {
                return None;
            }
            let mut len = 0usize;
            while *p.add(len) != 0 {
                len += 1;
            }
            let s = String::from_utf16_lossy(std::slice::from_raw_parts(p, len));
            let _ = GlobalUnlock(HGLOBAL(h.0));
            Some(s)
        })();
        let _ = CloseClipboard();
        res
    }
}

pub fn clipboard_set(text: &str) -> Result<(), String> {
    let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        OpenClipboard(None).map_err(|e| e.to_string())?;
        let r = (|| -> Result<(), String> {
            EmptyClipboard().map_err(|e| e.to_string())?;
            let h = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2).map_err(|e| e.to_string())?;
            let p = GlobalLock(h) as *mut u16;
            std::ptr::copy_nonoverlapping(wide.as_ptr(), p, wide.len());
            let _ = GlobalUnlock(h);
            SetClipboardData(13u32, Some(HANDLE(h.0))).map_err(|e| e.to_string())?;
            Ok(())
        })();
        let _ = CloseClipboard();
        r
    }
}
