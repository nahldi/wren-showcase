                                                                                           
                                                                                                
                                                                
use base64::Engine;
use serde::Serialize;
use parking_lot::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;
use windows::Win32::Graphics::Gdi::*;

use crate::cursor::Monitor;

                                                                           
pub static LAST_MS: AtomicU64 = AtomicU64::new(0);

#[derive(Serialize, Clone)]
pub struct Shot {
    pub jpeg_b64: String,
    pub width: u32,
    pub height: u32,
    pub monitor: Monitor,
                                                                                                
                                                                                              
    pub src_x: i32,
    pub src_y: i32,
    pub src_w: i32,
    pub src_h: i32,
                                                                                         
                                                                                          
                                                                                              
                                                                    
    pub read_ms: u64,
    pub mark_ms: u64,
    pub encode_ms: u64,
    pub b64_ms: u64,
                                                                            
    pub cursor: Option<(f64, f64)>,
                              
    pub kind: String,
                                                        
    pub label: String,
    pub ms: u128,
}

fn mark_cursor(buf: &mut [u8], w: usize, h: usize, cx: f64, cy: f64) {
                                                       
    let r_out = 11.0f64;
    let r_in = 7.5f64;
    let (x0, x1) = ((cx - r_out - 2.0).max(0.0) as usize, ((cx + r_out + 2.0) as usize).min(w.saturating_sub(1)));
    let (y0, y1) = ((cy - r_out - 2.0).max(0.0) as usize, ((cy + r_out + 2.0) as usize).min(h.saturating_sub(1)));
    for y in y0..=y1 {
        for x in x0..=x1 {
            let d = ((x as f64 - cx).powi(2) + (y as f64 - cy).powi(2)).sqrt();
            let i = (y * w + x) * 4;
            if (r_in..=r_out).contains(&d) {
                buf[i] = 60;     
                buf[i + 1] = 40;     
                buf[i + 2] = 255;     
            } else if (r_out..=r_out + 1.6).contains(&d) || (r_in - 1.6..r_in).contains(&d) {
                buf[i] = 255;
                buf[i + 1] = 255;
                buf[i + 2] = 255;
            }
        }
    }
}

                                                                                                                                                                                                                                                                                                                                                                                                                                                                              






























static GRAB_GUARD: Mutex<(usize, Vec<(isize, u32)>)> = Mutex::new((0, Vec::new()));

struct ExcludedForGrab;

impl ExcludedForGrab {
    fn new() -> Self {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowDisplayAffinity, SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE};
        let mut g = GRAB_GUARD.lock();
        g.0 += 1;
        if g.0 > 1 {
                                                                                                
                                                        
            return Self;
        }
        g.1.clear();
        let Some(app) = crate::app_opt() else { return Self };
                                                                                               
                                                                                           
                                                                                            
                                                                                               
                                                                                               
                                                                                      
        for label in ["overlay"] {
            let Some(w) = tauri::Manager::get_webview_window(app, label) else { continue };
            let Ok(raw) = w.hwnd() else { continue };
            let h = HWND(raw.0 as *mut _);
            unsafe {
                let mut was = 0u32;
                let _ = GetWindowDisplayAffinity(h, &mut was);
                if SetWindowDisplayAffinity(h, WDA_EXCLUDEFROMCAPTURE).is_ok() {
                    g.1.push((raw.0 as isize, was));
                }
            }
        }
        Self
    }
}

impl Drop for ExcludedForGrab {
    fn drop(&mut self) {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WINDOW_DISPLAY_AFFINITY};
        let mut g = GRAB_GUARD.lock();
        g.0 = g.0.saturating_sub(1);
        if g.0 > 0 {
            return;
        }
        for (h, was) in g.1.drain(..) {
            unsafe {
                let _ = SetWindowDisplayAffinity(HWND(h as *mut _), WINDOW_DISPLAY_AFFINITY(was));
            }
        }
    }
}

                                                                         
   
                                                                                               
                                                                                              
                                                    
pub fn clear_capture_exclusion() {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowDisplayAffinity, SetWindowDisplayAffinity, WDA_NONE};
    let Some(app) = crate::app_opt() else { return };
    let mut g = GRAB_GUARD.lock();
    if g.0 > 0 {
                                                                                      
        return;
    }
    g.1.clear();
    for label in ["overlay", "quickbar", "panel", crate::chatgptweb::LABEL] {
        let Some(w) = tauri::Manager::get_webview_window(app, label) else { continue };
        let Ok(raw) = w.hwnd() else { continue };
        let h = HWND(raw.0 as *mut _);
        unsafe {
            let mut was = 0u32;
            let _ = GetWindowDisplayAffinity(h, &mut was);
            if was != 0 {
                let _ = SetWindowDisplayAffinity(h, WDA_NONE);
                crate::log::info("capture", format!("put {label} back to capturable; it had been left excluded"));
            }
        }
    }
}

                                                                       
   
                                                                                             
                                                                   
fn blit(src: (i32, i32, i32, i32), tw: u32, th: u32) -> Result<Vec<u8>, String> {
    let _hidden = ExcludedForGrab::new();
    let (sx, sy, sw, sh) = src;
    unsafe {
        let screen = GetDC(None);
        if screen.is_invalid() {
            return Err("GetDC failed".into());
        }
        let mem = CreateCompatibleDC(Some(screen));
        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: tw as i32,
                biHeight: -(th as i32),
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
        let dib = match CreateDIBSection(Some(mem), &bmi, DIB_RGB_COLORS, &mut bits, None, 0) {
            Ok(b) => b,
            Err(e) => {
                let _ = DeleteDC(mem);
                ReleaseDC(None, screen);
                return Err(format!("CreateDIBSection: {e}"));
            }
        };
        let old = SelectObject(mem, dib.into());
        SetStretchBltMode(mem, HALFTONE);
        let _ = SetBrushOrgEx(mem, 0, 0, None);
        let ok = StretchBlt(mem, 0, 0, tw as i32, th as i32, Some(screen), sx, sy, sw, sh, SRCCOPY | CAPTUREBLT);
        let len = (tw * th * 4) as usize;
        let buf = std::slice::from_raw_parts(bits as *const u8, len).to_vec();
        SelectObject(mem, old);
        let _ = DeleteObject(dib.into());
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
        if !ok.as_bool() {
            return Err("StretchBlt failed".into());
        }
        Ok(buf)
    }
}

                                                                                 
   
                                                                                                 
                                                                                               
                                                                                                 
                                                                                               
                                                                                                
                                                                                 
   
                                                                                                 
                                                                                         
                               
pub struct Frame {
    bits: Vec<u8>,
    w: u32,
    h: u32,
    monitor: Monitor,
}

                                                                                               
                                              
static LAST_FRAME: Mutex<Option<(u64, std::sync::Arc<Frame>)>> = Mutex::new(None);

                                                                                
const FRAME_TTL: std::time::Duration = std::time::Duration::from_millis(1500);
static FRAME_AT: Mutex<Option<Instant>> = Mutex::new(None);

impl Frame {
                                                                                              
                                                        
    pub fn grab(m: &Monitor) -> Option<std::sync::Arc<Frame>> {
        let (w, h) = (m.w.max(1) as u32, m.h.max(1) as u32);
                                                                                                
                                                               
        let bits = blit((m.x, m.y, m.w, m.h), w, h).ok()?;
        Some(std::sync::Arc::new(Frame { bits, w, h, monitor: *m }))
    }

                                                                                               
                               
    pub fn bgra(&self) -> (&[u8], u32, u32) {
        (&self.bits, self.w, self.h)
    }

    pub fn monitor(&self) -> Monitor {
        self.monitor
    }

                                                               
       
                                                                                               
                                                                                              
                                                                                               
                                                                                                
                                                                                             
    pub fn gray(&self, tw: u32, th: u32) -> Vec<u8> {
        let (tw, th) = (tw.max(1), th.max(1));
        let mut out = Vec::with_capacity((tw * th) as usize);
        for y in 0..th {
            let sy = (y as u64 * self.h as u64 / th as u64).min(self.h as u64 - 1) as u32;
            for x in 0..tw {
                let sx = (x as u64 * self.w as u64 / tw as u64).min(self.w as u64 - 1) as u32;
                let i = ((sy * self.w + sx) * 4) as usize;
                let (b, g, r) = (self.bits[i] as u32, self.bits[i + 1] as u32, self.bits[i + 2] as u32);
                out.push(((r * 77 + g * 151 + b * 28) >> 8) as u8);
            }
        }
        out
    }

                                                                                        
                                                                                                
    pub fn jpeg(&self, max_edge: u32, quality: u8, mark: bool, kind: &str, label: &str) -> Result<Shot, String> {
        let m = self.monitor;
        self.jpeg_rect((m.x, m.y, m.w, m.h), max_edge, quality, mark, kind, label)
    }

                                                                                        
    pub fn covers(&self, src: (i32, i32, i32, i32)) -> bool {
        let m = self.monitor;
        let (x, y, w, h) = src;
        w > 0 && h > 0 && x >= m.x && y >= m.y && x + w <= m.x + m.w && y + h <= m.y + m.h
    }

                                                                             
       
                                                                                        
                                                                                          
    pub fn jpeg_rect(&self, src: (i32, i32, i32, i32), max_edge: u32, quality: u8, mark: bool, kind: &str, label: &str) -> Result<Shot, String> {
        let t0 = Instant::now();
        let m = self.monitor;
        let (sx, sy, sw_px, sh_px) = src;
        if !self.covers(src) {
            return Err("that rectangle is not inside this frame".into());
        }
        let (tw, th) = fit(sw_px, sh_px, max_edge);
        let mut buf = rescale_rect(&self.bits, self.w, self.h, (sx - m.x, sy - m.y, sw_px, sh_px), tw, th)?;
        let read_ms = 0;
        let t_mark = Instant::now();
        let (cx, cy) = crate::cursor::cursor_pos();
        let inside = cx >= sx && cy >= sy && cx < sx + sw_px && cy < sy + sh_px;
        let cursor = inside.then(|| ((cx - sx) as f64 * tw as f64 / sw_px as f64, (cy - sy) as f64 * th as f64 / sh_px as f64));
        if mark {
            if let Some((ix, iy)) = cursor {
                mark_cursor(&mut buf, tw as usize, th as usize, ix, iy);
            }
        }
        let mark_ms = t_mark.elapsed().as_millis() as u64;
        let t_enc = Instant::now();
        let mut out = Vec::with_capacity(buf.len() / 8);
        let enc = jpeg_encoder::Encoder::new(&mut out, quality);
        enc.encode(&buf, tw as u16, th as u16, jpeg_encoder::ColorType::Bgra).map_err(|e| format!("jpeg: {e}"))?;
        let encode_ms = t_enc.elapsed().as_millis() as u64;
        let t_b64 = Instant::now();
        let jpeg_b64 = base64::engine::general_purpose::STANDARD.encode(&out);
        let b64_ms = t_b64.elapsed().as_millis() as u64;
        let ms = t0.elapsed().as_millis();
        crate::log::info(
            "capture",
            format!("{kind} {tw}x{th} from a held frame in {ms} ms: rescale+mark {mark_ms}, encode {encode_ms}, base64 {b64_ms}"),
        );
        Ok(Shot {
            jpeg_b64,
            read_ms,
            mark_ms,
            encode_ms,
            b64_ms,
            width: tw,
            height: th,
            monitor: m,
            src_x: sx,
            src_y: sy,
            src_w: sw_px,
            src_h: sh_px,
            cursor,
            kind: kind.into(),
            label: label.into(),
            ms,
        })
    }
}

                                                                                             
   
                                                                                             
                                                                                                
                                                                                               
                                                                                               
                                       
                                                                                               
                                                                             
fn rescale_rect(bits: &[u8], sw: u32, sh: u32, rect: (i32, i32, i32, i32), tw: u32, th: u32) -> Result<Vec<u8>, String> {
    let (rx, ry, rw, rh) = rect;
    if rw <= 0 || rh <= 0 {
        return Err("rescale: the source rectangle is empty".into());
    }
    if rx == 0 && ry == 0 && rw as u32 == sw && rh as u32 == sh && sw == tw && sh == th {
        return Ok(bits.to_vec());
    }
    unsafe {
        let screen = GetDC(None);
        let src_dc = CreateCompatibleDC(Some(screen));
        let dst_dc = CreateCompatibleDC(Some(screen));
        let header = |w: u32, h: u32| BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32),
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut src_bits: *mut core::ffi::c_void = std::ptr::null_mut();
        let mut dst_bits: *mut core::ffi::c_void = std::ptr::null_mut();
        let src_bmi = header(sw, sh);
        let dst_bmi = header(tw, th);
        let tidy = |a: HDC, b: HDC| {
            let _ = DeleteDC(a);
            let _ = DeleteDC(b);
            ReleaseDC(None, screen);
        };
        let Ok(src_dib) = CreateDIBSection(Some(src_dc), &src_bmi, DIB_RGB_COLORS, &mut src_bits, None, 0) else {
            tidy(src_dc, dst_dc);
            return Err("rescale: could not make the source bitmap".into());
        };
        let Ok(dst_dib) = CreateDIBSection(Some(dst_dc), &dst_bmi, DIB_RGB_COLORS, &mut dst_bits, None, 0) else {
            let _ = DeleteObject(src_dib.into());
            tidy(src_dc, dst_dc);
            return Err("rescale: could not make the destination bitmap".into());
        };
        let want = (sw * sh * 4) as usize;
        if bits.len() < want {
            let _ = DeleteObject(src_dib.into());
            let _ = DeleteObject(dst_dib.into());
            tidy(src_dc, dst_dc);
            return Err("rescale: the source buffer is smaller than its own size".into());
        }
        std::ptr::copy_nonoverlapping(bits.as_ptr(), src_bits as *mut u8, want);
        let old_src = SelectObject(src_dc, src_dib.into());
        let old_dst = SelectObject(dst_dc, dst_dib.into());
        SetStretchBltMode(dst_dc, HALFTONE);
        let _ = SetBrushOrgEx(dst_dc, 0, 0, None);
        let ok = StretchBlt(dst_dc, 0, 0, tw as i32, th as i32, Some(src_dc), rx, ry, rw, rh, SRCCOPY).as_bool();
        let out = if ok {
            Some(std::slice::from_raw_parts(dst_bits as *const u8, (tw * th * 4) as usize).to_vec())
        } else {
            None
        };
        SelectObject(src_dc, old_src);
        SelectObject(dst_dc, old_dst);
        let _ = DeleteObject(src_dib.into());
        let _ = DeleteObject(dst_dib.into());
        tidy(src_dc, dst_dc);
        out.ok_or_else(|| "rescale: StretchBlt failed".into())
    }
}

                                                                                 
pub fn hold_frame(gen: u64, f: std::sync::Arc<Frame>) {
    *LAST_FRAME.lock() = Some((gen, f));
    *FRAME_AT.lock() = Some(Instant::now());
}

                                                                                          
pub fn held_frame() -> Option<std::sync::Arc<Frame>> {
    let fresh = FRAME_AT.lock().map(|t| t.elapsed() < FRAME_TTL).unwrap_or(false);
    if !fresh {
        return None;
    }
    LAST_FRAME.lock().as_ref().map(|(_, f)| f.clone())
}

                                                                        
pub fn release_frame() {
    *LAST_FRAME.lock() = None;
    *FRAME_AT.lock() = None;
}

fn fit(sw: i32, sh: i32, max_edge: u32) -> (u32, u32) {
    let (sw, sh) = (sw.max(1) as u32, sh.max(1) as u32);
    let k = (max_edge as f64 / sw.max(sh) as f64).min(1.0);
    (((sw as f64 * k).round() as u32).max(1), ((sh as f64 * k).round() as u32).max(1))
}

                                                                                                                                                                                                                                                                                                                                                   














pub fn default_max_edge() -> u32 {
    crate::settings::read_u64("capture.maxEdge", 1456).clamp(256, 4096) as u32
}

pub fn capture_rect(
    m: &Monitor,
    src: (i32, i32, i32, i32),
    max_edge: u32,
    quality: u8,
    mark: bool,
    kind: &str,
    label: &str,
) -> Result<Shot, String> {
    let t0 = std::time::Instant::now();
    let (sx, sy, sw, sh) = src;
    if sw < 8 || sh < 8 {
        return Err("capture region is too small".into());
    }
    let (tw, th) = fit(sw, sh, max_edge);
    let mut buf = blit(src, tw, th)?;
    let read_ms = t0.elapsed().as_millis() as u64;
    let t_mark = std::time::Instant::now();
    let (cx, cy) = crate::cursor::cursor_pos();
    let inside = cx >= sx && cy >= sy && cx < sx + sw && cy < sy + sh;
    let cursor = inside.then(|| ((cx - sx) as f64 * tw as f64 / sw as f64, (cy - sy) as f64 * th as f64 / sh as f64));
    if mark {
        if let Some((ix, iy)) = cursor {
            mark_cursor(&mut buf, tw as usize, th as usize, ix, iy);
        }
    }
    let mark_ms = t_mark.elapsed().as_millis() as u64;
    let t_enc = std::time::Instant::now();
    let mut out = Vec::with_capacity(buf.len() / 8);
    let enc = jpeg_encoder::Encoder::new(&mut out, quality);
    enc.encode(&buf, tw as u16, th as u16, jpeg_encoder::ColorType::Bgra)
        .map_err(|e| format!("jpeg: {e}"))?;
    let encode_ms = t_enc.elapsed().as_millis() as u64;
    let t_b64 = std::time::Instant::now();
    let jpeg_b64 = base64::engine::general_purpose::STANDARD.encode(&out);
    let b64_ms = t_b64.elapsed().as_millis() as u64;
    let ms = t0.elapsed().as_millis();
    LAST_MS.store(ms as u64, Ordering::Relaxed);
    crate::log::info(
        "capture",
        format!("{kind} {tw}x{th} in {ms} ms: read {read_ms}, mark {mark_ms}, encode {encode_ms}, base64 {b64_ms}"),
    );
    Ok(Shot {
        jpeg_b64,
        read_ms,
        mark_ms,
        encode_ms,
        b64_ms,
        width: tw,
        height: th,
        monitor: *m,
        src_x: sx,
        src_y: sy,
        src_w: sw,
        src_h: sh,
        cursor,
        kind: kind.into(),
        label: label.into(),
        ms,
    })
}

pub fn capture(m: &Monitor, max_edge: u32, quality: u8, mark: bool) -> Result<Shot, String> {
    capture_rect(m, (m.x, m.y, m.w, m.h), max_edge, quality, mark, "monitor", "")
}

                                                                                    
pub fn window_rect(hwnd: isize) -> Option<(i32, i32, i32, i32)> {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::UI::WindowsAndMessaging::GetWindowRect;
    let h = HWND(hwnd as *mut _);
    unsafe {
        let mut r = RECT::default();
        let ok = DwmGetWindowAttribute(
            h,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut r as *mut _ as *mut core::ffi::c_void,
            std::mem::size_of::<RECT>() as u32,
        )
        .is_ok();
        if !ok && GetWindowRect(h, &mut r).is_err() {
            return None;
        }
        Some((r.left, r.top, r.right - r.left, r.bottom - r.top))
    }
}

                                                                                
pub fn capture_active_window(max_edge: u32, quality: u8, mark: bool) -> Result<Shot, String> {
    let (m, rect, title) = active_window_rect()?;
    capture_rect(&m, rect, max_edge, quality, mark, "window", &title)
}

                                                                                             
   
                                                                                               
                                                                                
pub fn active_window_rect() -> Result<(Monitor, (i32, i32, i32, i32), String), String> {
    let win = crate::system::active_window();
    if win.hwnd == 0 {
        return Err("no active window".into());
    }
    let (mut x, mut y, mut w, mut h) = window_rect(win.hwnd).ok_or("window has no bounds")?;
    let m = crate::cursor::monitor_at(x + w / 2, y + h / 2).ok_or("no monitor for window")?;
                                                                                           
    let (mx2, my2) = (m.x + m.w, m.y + m.h);
    let (x2, y2) = ((x + w).min(mx2), (y + h).min(my2));
    x = x.max(m.x);
    y = y.max(m.y);
    w = x2 - x;
    h = y2 - y;
    Ok((m, (x, y, w, h), win.title))
}

                                                                         
   
                                                                                               
                                                                                              
                                                                                                 
fn paint_stroke(buf: &mut [u8], w: usize, h: usize, points: &[(f64, f64)], color: (u8, u8, u8)) {
    if points.len() < 2 {
        return;
    }
                                                                                    
    let radius = 4.0f64;
    let mut dot = |cx: f64, cy: f64| {
        let (x0, x1) = ((cx - radius).max(0.0) as usize, ((cx + radius) as usize).min(w.saturating_sub(1)));
        let (y0, y1) = ((cy - radius).max(0.0) as usize, ((cy + radius) as usize).min(h.saturating_sub(1)));
        for y in y0..=y1 {
            for x in x0..=x1 {
                let d = ((x as f64 - cx).powi(2) + (y as f64 - cy).powi(2)).sqrt();
                if d > radius {
                    continue;
                }
                let i = (y * w + x) * 4;
                if i + 2 >= buf.len() {
                    continue;
                }
                                                                                     
                let mix = |old: u8, new: u8| ((old as u16 + new as u16) / 2) as u8;
                buf[i] = mix(buf[i], color.2);
                buf[i + 1] = mix(buf[i + 1], color.1);
                buf[i + 2] = mix(buf[i + 2], color.0);
            }
        }
    };
    for pair in points.windows(2) {
        let (ax, ay) = pair[0];
        let (bx, by) = pair[1];
        let steps = ((bx - ax).abs().max((by - ay).abs()).ceil() as usize).max(1).min(4000);
        for s in 0..=steps {
            let t = s as f64 / steps as f64;
            dot(ax + (bx - ax) * t, ay + (by - ay) * t);
        }
    }
}

                                                     
   
                                                                                            
                                                                                        
#[tauri::command(async)]
pub fn capture_with_stroke(points: Vec<(f64, f64)>, monitor: Option<isize>, max_edge: Option<u32>) -> Result<Shot, String> {
    let mons = all_monitors();
    let m = monitor
        .and_then(|id| mons.iter().find(|m| m.id == id).copied())
        .or_else(|| {
                                                               
            points.first().and_then(|(x, y)| crate::cursor::monitor_at(*x as i32, *y as i32))
        })
        .or_else(|| {
            let (cx, cy) = crate::cursor::cursor_pos();
            crate::cursor::monitor_at(cx, cy)
        })
        .ok_or("no monitor")?;

    let t0 = std::time::Instant::now();
    let src = (m.x, m.y, m.w, m.h);
    let (tw, th) = fit(m.w, m.h, max_edge.unwrap_or_else(default_max_edge));
    let mut buf = blit(src, tw, th)?;

                                                                         
    let sx = tw as f64 / m.w.max(1) as f64;
    let sy = th as f64 / m.h.max(1) as f64;
    let mapped: Vec<(f64, f64)> = points.iter().map(|(x, y)| ((x - m.x as f64) * sx, (y - m.y as f64) * sy)).collect();
    let hex = crate::settings::read("companion.color");
    let color = hex.as_str().and_then(parse_hex).unwrap_or((255, 196, 0));
    paint_stroke(&mut buf, tw as usize, th as usize, &mapped, color);

    let (cx, cy) = crate::cursor::cursor_pos();
    let inside = cx >= m.x && cy >= m.y && cx < m.x + m.w && cy < m.y + m.h;
    let cursor = inside.then(|| ((cx - m.x) as f64 * sx, (cy - m.y) as f64 * sy));
    let t_enc = std::time::Instant::now();
    let mut out = Vec::with_capacity(buf.len() / 8);
    let enc = jpeg_encoder::Encoder::new(&mut out, 82);
    enc.encode(&buf, tw as u16, th as u16, jpeg_encoder::ColorType::Bgra).map_err(|e| format!("jpeg: {e}"))?;
    let encode_ms = t_enc.elapsed().as_millis() as u64;
    let t_b64 = std::time::Instant::now();
    let jpeg_b64 = base64::engine::general_purpose::STANDARD.encode(&out);
    let b64_ms = t_b64.elapsed().as_millis() as u64;
    let ms = t0.elapsed().as_millis();
    LAST_MS.store(ms as u64, Ordering::Relaxed);
    Ok(Shot {
        jpeg_b64,
                                                                                             
                                                              
        read_ms: 0,
        mark_ms: 0,
        encode_ms,
        b64_ms,
        width: tw,
        height: th,
        monitor: m,
        src_x: m.x,
        src_y: m.y,
        src_w: m.w,
        src_h: m.h,
        cursor,
        kind: "monitor".into(),
        label: String::new(),
        ms,
    })
}

fn parse_hex(s: &str) -> Option<(u8, u8, u8)> {
    let h = s.trim_start_matches('#');
    if h.len() != 6 {
        return None;
    }
    Some((
        u8::from_str_radix(&h[0..2], 16).ok()?,
        u8::from_str_radix(&h[2..4], 16).ok()?,
        u8::from_str_radix(&h[4..6], 16).ok()?,
    ))
}

                                                                                       
pub fn gray_thumb(m: &Monitor, tw: u32, th: u32) -> Option<Vec<u8>> {
    let buf = blit((m.x, m.y, m.w, m.h), tw, th).ok()?;
    Some(
        buf.chunks_exact(4)
            .map(|p| ((p[2] as u32 * 77 + p[1] as u32 * 151 + p[0] as u32 * 28) >> 8) as u8)
            .collect(),
    )
}

                                                                                               
                                                                             
#[derive(Serialize, Clone)]
pub struct Detail {
    pub cols: u32,
    pub rows: u32,
                                                                        
    pub cells: Vec<u8>,
                                                                                                
                                                                                                 
                                                                                                  
                                                                                      
    pub front: Option<[i32; 4]>,
}

                                                                                   
fn clip_to(rect: (i32, i32, i32, i32), region: (i32, i32, i32, i32)) -> Option<[i32; 4]> {
    let (x0, y0) = (rect.0.max(region.0), rect.1.max(region.1));
    let (x1, y1) = ((rect.0 + rect.2).min(region.0 + region.2), (rect.1 + rect.3).min(region.1 + region.3));
    (x1 > x0 && y1 > y0).then(|| [x0, y0, x1 - x0, y1 - y0])
}

                                                                         
fn front_in(region: (i32, i32, i32, i32)) -> Option<[i32; 4]> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindowVisible};
    let h = crate::front_window()?;
    let hw = HWND(h as *mut _);
    if unsafe { IsIconic(hw).as_bool() || !IsWindowVisible(hw).as_bool() } {
        return None;
    }
    clip_to(window_rect(h)?, region)
}

                                                                                     
   
                                                                                                           
                                                                                                 
                                                                                                
                                                                                             
                            
#[tauri::command(async)]
pub fn screen_detail(x: i32, y: i32, w: i32, h: i32) -> Result<Detail, String> {
    const TW: u32 = 192;
    const TH: u32 = 108;
    const COLS: u32 = 24;
    const ROWS: u32 = 12;
    if w <= 0 || h <= 0 {
        return Err("an empty region has no detail".into());
    }
    let buf = blit((x, y, w, h), TW, TH)?;
    Ok(Detail { cols: COLS, rows: ROWS, cells: detail_grid(&buf, TW, TH, COLS, ROWS), front: front_in((x, y, w, h)) })
}

                                                                                  
fn detail_grid(bgra: &[u8], tw: u32, th: u32, cols: u32, rows: u32) -> Vec<u8> {
    let gray: Vec<i32> = bgra.chunks_exact(4).map(|p| (p[2] as i32 * 77 + p[1] as i32 * 151 + p[0] as i32 * 28) >> 8).collect();
    let (cw, ch) = (tw / cols, th / rows);
    let mut cells = vec![0u8; (cols * rows) as usize];
    for r in 0..rows {
        for c in 0..cols {
            let (mut sum, mut n) = (0i64, 0i64);
            for yy in r * ch..((r + 1) * ch).min(th) {
                for xx in c * cw..((c + 1) * cw).min(tw) {
                    let i = (yy * tw + xx) as usize;
                    if xx + 1 < tw {
                        sum += (gray[i] - gray[i + 1]).abs() as i64;
                        n += 1;
                    }
                    if yy + 1 < th {
                        sum += (gray[i] - gray[i + tw as usize]).abs() as i64;
                        n += 1;
                    }
                }
            }
            cells[(r * cols + c) as usize] = (sum / n.max(1)).min(255) as u8;
        }
    }
    cells
}

#[cfg(test)]
mod detail_tests {
    #[test]
    fn flat_is_zero_and_a_checkerboard_is_busy() {
        let (tw, th) = (16u32, 8u32);
        let mut buf = vec![0u8; (tw * th * 4) as usize];
        for y in 0..th {
            for x in 0..tw {
                let v = if x >= 8 && (x + y) % 2 == 0 { 255 } else { 0 };
                let i = ((y * tw + x) * 4) as usize;
                buf[i] = v;
                buf[i + 1] = v;
                buf[i + 2] = v;
            }
        }
        let g = super::detail_grid(&buf, tw, th, 2, 1);
                                                                                 
        assert!(g[0] < 16, "the flat left half scores almost nothing, got {}", g[0]);
        assert!(g[1] > 100, "the checkered right half is busy, got {}", g[1]);
    }

    #[test]
    fn the_front_window_is_clipped_to_the_monitor_and_dropped_off_it() {
        let monitor = (0, 0, 2560, 1440);
                                                                                       
        assert_eq!(super::clip_to((624, 224, 1400, 756), monitor), Some([624, 224, 1400, 756]));
                                                                                             
        assert_eq!(super::clip_to((-8, -8, 2576, 1456), monitor), Some([0, 0, 2560, 1440]));
                                                                     
        assert_eq!(super::clip_to((-1920, 158, 1920, 1080), monitor), None);
    }
}

pub fn all_monitors() -> Vec<Monitor> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{LPARAM, RECT};
    unsafe extern "system" fn cb(h: HMONITOR, _: HDC, _: *mut RECT, data: LPARAM) -> BOOL {
        let v = &mut *(data.0 as *mut Vec<Monitor>);
        if let Some(m) = crate::cursor::monitor_info(h) {
            v.push(m);
        }
        BOOL(1)
    }
    let mut v: Vec<Monitor> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(cb), LPARAM(&mut v as *mut _ as isize));
    }
    v
}

                                                                                               
                       
pub fn capture_affinity(hwnd: isize) -> u32 {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::GetWindowDisplayAffinity;
    let mut v = 0u32;
    unsafe {
        let _ = GetWindowDisplayAffinity(HWND(hwnd as *mut _), &mut v);
    }
    v
}

#[cfg(test)]
mod guard_tests {
    use super::*;

                                                                                                                                                                                                                         






    #[test]
    fn only_the_outermost_grab_releases_the_exclusion() {
        assert_eq!(GRAB_GUARD.lock().0, 0, "nothing should be holding it at the start");

        let outer = ExcludedForGrab::new();
        assert_eq!(GRAB_GUARD.lock().0, 1);

        let inner = ExcludedForGrab::new();
        assert_eq!(GRAB_GUARD.lock().0, 2, "a second grab nests rather than replacing");

        drop(inner);
        assert_eq!(GRAB_GUARD.lock().0, 1, "the inner guard must not release what it did not take");

        drop(outer);
        assert_eq!(GRAB_GUARD.lock().0, 0, "the outermost guard releases it");

                                                                                        
        let again = ExcludedForGrab::new();
        assert_eq!(GRAB_GUARD.lock().0, 1);
        drop(again);
        assert_eq!(GRAB_GUARD.lock().0, 0);
    }
}
