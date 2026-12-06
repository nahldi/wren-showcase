                                                                                                    











use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;
use tauri::Manager;

                                                                                              
                                                                                           
pub const WINDOWS: [&str; 3] = ["overlay", "quickbar", "panel"];

                                                                                               
                                                             
pub fn params(format: &str, quality: u8, scale: f64, css: Option<(f64, f64)>) -> Value {
    let png = format == "png";
    let mut p = json!({ "format": if png { "png" } else { "jpeg" } });
    if !png {
        p["quality"] = json!(quality.clamp(1, 100));
    }
    if let Some((w, h)) = css {
        if scale > 0.0 && scale < 0.999 {
            p["clip"] = json!({ "x": 0, "y": 0, "width": w, "height": h, "scale": scale.max(0.05) });
        }
    }
    p
}

                                                          
pub fn image_of(reply: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    let v: Value = serde_json::from_str(reply).map_err(|e| format!("the webview's reply was not JSON: {e}"))?;
    let data = v.get("data").and_then(Value::as_str).ok_or("the webview's reply had no picture in it")?;
    base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| format!("the picture did not decode: {e}"))
}

                                                             
pub async fn capture(label: &str, format: &str, quality: u8, scale: f64) -> Result<Vec<u8>, String> {
    if !WINDOWS.contains(&label) {
        return Err(format!("no picture of \"{label}\": only {} can be captured", WINDOWS.join(", ")));
    }
    let app = crate::app_opt().ok_or("Wren is still starting")?;
    let w = app.get_webview_window(label).ok_or_else(|| format!("the {label} window does not exist right now"))?;
    let css = match (w.inner_size(), w.scale_factor()) {
        (Ok(s), Ok(f)) if f > 0.0 => Some((s.width as f64 / f, s.height as f64 / f)),
        _ => None,
    };
    let body = params(format, quality, scale, css).to_string();
    let reply = devtools(label, "Page.captureScreenshot", &body).await?;
    image_of(&reply)
}

                                                                                               
                                                                                               
                                                                                           
                                                                       
pub async fn devtools(label: &str, method_name: &str, body: &str) -> Result<String, String> {
    if !WINDOWS.contains(&label) {
        return Err(format!("no DevTools call on \"{label}\": only {} are allowed", WINDOWS.join(", ")));
    }
    let app = crate::app_opt().ok_or("Wren is still starting")?;
    let w = app.get_webview_window(label).ok_or_else(|| format!("the {label} window does not exist right now"))?;
    let body = body.to_string();
    let method_name = method_name.to_string();
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<String, String>>();
    let slot = Arc::new(Mutex::new(Some(tx)));
    let slot_in = slot.clone();
    w.with_webview(move |pw| unsafe {
        use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
        use windows_core::PCWSTR;
        let bad = slot_in.clone();
        let give_up = move |e: String| {
            if let Some(t) = bad.lock().take() {
                let _ = t.send(Err(e));
            }
        };
        let core = match pw.controller().CoreWebView2() {
            Ok(c) => c,
            Err(e) => {
                give_up(format!("the window has no webview yet: {e}"));
                return;
            }
        };
        let done = slot_in.clone();
        let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |res, json| {
            let out = match res {
                Ok(()) => Ok(json),
                Err(e) => Err(e.to_string()),
            };
            if let Some(t) = done.lock().take() {
                let _ = t.send(out);
            }
            Ok(())
        }));
        let method: Vec<u16> = method_name.encode_utf16().chain(std::iter::once(0)).collect();
        let args: Vec<u16> = body.encode_utf16().chain(std::iter::once(0)).collect();
        if let Err(e) = core.CallDevToolsProtocolMethod(PCWSTR(method.as_ptr()), PCWSTR(args.as_ptr()), &handler) {
            give_up(format!("the webview would not take the call: {e}"));
        }
    })
    .map_err(|e| e.to_string())?;
    match tokio::time::timeout(Duration::from_secs(10), rx).await {
        Ok(Ok(r)) => r,
        Ok(Err(_)) => Err("the window went away during the call".into()),
        Err(_) => {
            slot.lock().take();
            Err("no reply in 10 s".into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_jpeg_at_full_size_asks_for_nothing_else() {
        assert_eq!(params("jpeg", 70, 1.0, Some((2048.0, 1152.0))), json!({"format": "jpeg", "quality": 70}));
    }

    #[test]
    fn a_smaller_picture_clips_the_whole_page_at_that_scale() {
        let p = params("jpg", 250, 0.5, Some((2048.0, 1152.0)));
        assert_eq!(p["format"], "jpeg");
        assert_eq!(p["quality"], 100, "quality is clamped");
        assert_eq!(p["clip"], json!({"x": 0, "y": 0, "width": 2048.0, "height": 1152.0, "scale": 0.5}));
        assert!(params("png", 70, 0.5, None).get("clip").is_none(), "no size, no clip");
        assert!(params("png", 70, 0.5, Some((10.0, 10.0))).get("quality").is_none(), "a PNG has no quality");
    }

    #[test]
    fn the_reply_gives_its_bytes_or_says_what_was_wrong() {
        assert_eq!(image_of(r#"{"data":"AQID"}"#).unwrap(), vec![1, 2, 3]);
        assert!(image_of("{}").unwrap_err().contains("no picture"));
        assert!(image_of("not json").unwrap_err().contains("not JSON"));
    }

    #[test]
    fn only_wrens_own_pages_can_be_captured() {
        assert!(!WINDOWS.contains(&crate::chatgptweb::LABEL), "the ChatGPT window is never captured");
    }
}
