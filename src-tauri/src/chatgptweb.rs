                                                                                               
                                      
   
                                                                                               
                                                                                            
                                                                                               
                                                                                         
                                                                                           
                                                                          
   
                                                                                               
                                                                                                
                                                                                                
                                                     
   
                                                                                              
                                                                                            
                                                                                              
                                                                                       
                                             
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub(crate) const LABEL: &str = "chatgptweb";

                                                                                   
const HOME: &str = "https://chatgpt.com/?temporary-chat=true";

                                                                                        
const PAGE: &str = include_str!("../../shared/providers/chatgptweb.page.js");

                                                                                              
const WIDTH: f64 = 1240.0;
const HEIGHT: f64 = 860.0;

                                                                                             
                                                                  
const IDLE_CLOSE_MS: u128 = 5 * 60 * 1000;

static LAST_USE: Mutex<Option<Instant>> = Mutex::new(None);
static REAPER: AtomicBool = AtomicBool::new(false);

                                                                              

fn find() -> Option<WebviewWindow> {
    crate::app_opt().and_then(|a| a.get_webview_window(LABEL))
}

fn touch() {
    *LAST_USE.lock() = Some(Instant::now());
}

                                                                                              
                                                                             
fn is_shown() -> bool {
    find().and_then(|w| w.is_visible().ok()).unwrap_or(false)
}

                                                                                              
                                                                                              
                         
fn allowed(url: &tauri::Url) -> bool {
    if url.scheme() == "about" || url.scheme() == "blob" {
        return true;
    }
    if url.scheme() != "https" {
        return false;
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    const SITES: [&str; 2] = ["chatgpt.com", "openai.com"];
    for s in SITES {
        if host == s || host.ends_with(&format!(".{s}")) {
            return true;
        }
    }
    const SIGN_IN: [&str; 5] = ["accounts.google.com", "login.microsoftonline.com", "login.live.com", "appleid.apple.com", "idmsa.apple.com"];
    SIGN_IN.contains(&host.as_str())
}

                                                                                    
fn create() -> Result<WebviewWindow, String> {
    let a = crate::app_opt().ok_or("Wren is still starting up")?;
    let url = tauri::Url::parse(HOME).map_err(|e| e.to_string())?;
    let show_rec = !crate::settings::hide_from_recordings();

                                                                                                                                                                                                                                        






    let w = WebviewWindowBuilder::new(a, LABEL, WebviewUrl::External(url))
        .title("ChatGPT, driven by Wren")
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(900.0, 620.0)
        .visible(false)
        .center()
        .initialization_script(PAGE)
        .on_navigation(|u| {
            if allowed(u) {
                return true;
            }
                                                                                 
            let _ = crate::system::shell_open(u.as_str(), None);
            false
        })
        .build()
        .map_err(|e| e.to_string())?;
                                                                                              
                                                                                           
    let _ = w.set_content_protected(!show_rec);
    touch();
    start_reaper();
                                                                             
    set_memory(true);
    Ok(w)
}

fn ensure() -> Result<WebviewWindow, String> {
    match find() {
        Some(w) => {
            touch();
            Ok(w)
        }
        None => create(),
    }
}

                                                                                               
                                                                                           
                                                                                              
                                                     
fn set_memory(idle: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL};
    use windows_core::Interface;
    let Some(w) = find() else { return };
    let level = if idle { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
    let _ = w.with_webview(move |pw| unsafe {
        if let Ok(core) = pw.controller().CoreWebView2() {
            if let Ok(v) = core.cast::<ICoreWebView2_19>() {
                let _ = v.SetMemoryUsageTargetLevel(level);
            }
        }
    });
}

                                                                       
fn close_now() -> bool {
    match find() {
        Some(w) => {
            let _ = w.destroy();
            true
        }
        None => false,
    }
}

                                                                                           
                                                               
fn start_reaper() {
    if REAPER.swap(true, Ordering::SeqCst) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(20)).await;
            if crate::stopping() {
                break;
            }
            if find().is_none() {
                break;
            }
            if is_shown() {
                continue;
            }
            let idle = LAST_USE.lock().map(|t| t.elapsed().as_millis()).unwrap_or(0);
            if idle > IDLE_CLOSE_MS {
                if let Some(a) = crate::app_opt() {
                    let _ = a.run_on_main_thread(|| {
                        close_now();
                    });
                }
                break;
            }
        }
        REAPER.store(false, Ordering::SeqCst);
    });
}

                                                                        
pub(crate) fn shutdown() {
    close_now();
}

                                                                              

                                                                                               
                                                                                        
const CALLABLE: [&str; 9] = ["state", "run", "job", "chunk", "stop", "cancel", "dismiss", "clearAttachments", "clearComposer"];

                                                                                                
                                
fn wrap(method: &str, args: &[Value]) -> Result<String, String> {
    if !CALLABLE.contains(&method) {
        return Err(format!("{method} is not a ChatGPT bridge function"));
    }
    let mut list = String::new();
    for (i, a) in args.iter().enumerate() {
        if i > 0 {
            list.push(',');
        }
                                                                                            
                                                                                  
        list.push_str(&serde_json::to_string(a).map_err(|e| e.to_string())?);
    }
    Ok(format!(
        "(function(){{try{{if(!window.__wren)return{{__wren:false}};return{{__wren:true,value:window.__wren.{method}({list})}};}}catch(e){{return{{__wren:true,error:String((e&&e.message)||e)}};}}}})()"
    ))
}

                                                                           
   
                                                                                              
                                                                                          
                                                                                           
                                                                                               
async fn eval(expr: String, timeout_ms: u64) -> Result<Value, String> {
    let w = find().ok_or("the ChatGPT window is not open")?;
    touch();
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<String, String>>();
    let slot = Arc::new(Mutex::new(Some(tx)));
    let slot_in = slot.clone();
    w.with_webview(move |pw| unsafe {
        use webview2_com::ExecuteScriptCompletedHandler;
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
                give_up(format!("the ChatGPT window has no webview yet: {e}"));
                return;
            }
        };
        let done = slot_in.clone();
        let handler = ExecuteScriptCompletedHandler::create(Box::new(move |res, json| {
            let out = match res {
                Ok(()) => Ok(json),
                Err(e) => Err(e.to_string()),
            };
            if let Some(t) = done.lock().take() {
                let _ = t.send(out);
            }
            Ok(())
        }));
        let wide: Vec<u16> = expr.encode_utf16().chain(std::iter::once(0)).collect();
        if let Err(e) = core.ExecuteScript(PCWSTR(wide.as_ptr()), &handler) {
            give_up(format!("the ChatGPT window would not run the bridge: {e}"));
        }
    })
    .map_err(|e| e.to_string())?;

    let raw = match tokio::time::timeout(Duration::from_millis(timeout_ms), rx).await {
        Ok(Ok(r)) => r?,
        Ok(Err(_)) => return Err("the ChatGPT window closed mid call".into()),
        Err(_) => return Err("the ChatGPT window did not answer the bridge in time".into()),
    };
    serde_json::from_str::<Value>(&raw).map_err(|_| format!("the ChatGPT window returned something that is not JSON: {}", raw.chars().take(120).collect::<String>()))
}

                                                                                      
                                                                                               
                                                                                            
                                                            
async fn on_main<T, F>(f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> T + Send + 'static,
{
    let a = crate::app_opt().ok_or("Wren is still starting up")?;
    let (tx, rx) = tokio::sync::oneshot::channel::<T>();
    a.run_on_main_thread(move || {
        let _ = tx.send(f());
    })
    .map_err(|e| e.to_string())?;
    rx.await.map_err(|_| "the window thread went away".to_string())
}

                                                                                             
                                  
pub(crate) fn show_now() -> Result<(), String> {
    let w = ensure()?;
    let _ = w.unminimize();
    let _ = w.show();
    let _ = w.set_focus();
                                                                              
    set_memory(false);
    Ok(())
}

                                                                            

                                                                   
#[tauri::command]
pub async fn chatgptweb_open(show: Option<bool>) -> Result<Value, String> {
    let want = show.unwrap_or(false);
    on_main(move || {
        let existed = find().is_some();
        let w = ensure()?;
        if want {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
        }
        Ok::<Value, String>(json!({ "created": !existed, "visible": w.is_visible().unwrap_or(false) }))
    })
    .await?
}

                                                                              
#[tauri::command]
pub async fn chatgptweb_show() -> Result<(), String> {
    on_main(show_now).await?
}

#[tauri::command]
pub async fn chatgptweb_hide() -> Result<(), String> {
    on_main(|| {
        if let Some(w) = find() {
            let _ = w.hide();
            set_memory(true);
        }
    })
    .await
}

#[tauri::command]
pub async fn chatgptweb_close() -> Result<bool, String> {
    on_main(close_now).await
}

#[tauri::command]
pub fn chatgptweb_info() -> Value {
    let w = find();
    let url = w.as_ref().and_then(|w| w.url().ok()).map(|u| u.to_string());
    json!({
        "open": w.is_some(),
        "visible": is_shown(),
        "url": url,
        "idleMs": LAST_USE.lock().map(|t| t.elapsed().as_millis() as u64).unwrap_or(0),
        "idleCloseMs": IDLE_CLOSE_MS as u64,
        "script": PAGE.len(),
    })
}

                                                                                             
                                                             
#[tauri::command]
pub async fn chatgptweb_call(method: String, args: Option<Vec<Value>>, timeout_ms: Option<u64>) -> Result<Value, String> {
    let expr = wrap(&method, &args.unwrap_or_default())?;
                                                                              
    if method == "run" {
        set_memory(false);
    }
    let out = eval(expr, timeout_ms.unwrap_or(15_000).clamp(1_000, 120_000)).await?;
                                                                                            
    let ended = method == "job" && out.pointer("/value/state").and_then(Value::as_str).is_some_and(|s| s != "running");
    if (ended || method == "cancel") && !is_shown() {
        set_memory(true);
    }
    if out.get("__wren").and_then(Value::as_bool) != Some(true) {
        return Ok(json!({ "ok": false, "missing": true, "detail": "the ChatGPT page has not loaded Wren bridge yet" }));
    }
    if let Some(e) = out.get("error").and_then(Value::as_str) {
        return Ok(json!({ "ok": false, "detail": e }));
    }
    Ok(json!({ "ok": true, "value": out.get("value").cloned().unwrap_or(Value::Null) }))
}

                                                                                             
                                                          
#[tauri::command]
pub async fn chatgptweb_reset() -> Result<(), String> {
    let w = find().ok_or("the ChatGPT window is not open")?;
    touch();
    let url = tauri::Url::parse(HOME).map_err(|e| e.to_string())?;
    w.navigate(url).map_err(|e| e.to_string())
}
