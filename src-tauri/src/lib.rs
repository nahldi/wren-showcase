                                                                                   
                                                                                              
                                     
mod taskbar;
mod bridge;
mod capture;
mod claims;
mod chatgptweb;
mod claudeapp;
mod cursor;
mod flight;
mod hook;
mod log;
mod migrate;
mod net;
mod pagetext;
mod lessons;
mod paths;
mod quiet;
mod steps;
mod procs;
mod reminders;
mod secrets;
mod sessions;
mod settings;
mod smart;
mod snapshot;
mod system;
mod testchan;
mod uiclick;
mod taskout;
mod watch;
mod wvprocs;

use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Listener, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

static APP: OnceLock<AppHandle> = OnceLock::new();
                                                                                       
static PENDING: Mutex<Option<Vec<capture::Shot>>> = Mutex::new(None);
static QUITTING: AtomicBool = AtomicBool::new(false);
                                                                              
static CAPTURE_TX: Mutex<Option<tokio::sync::oneshot::Sender<Vec<String>>>> = Mutex::new(None);
                                                             
static LAST_HOTKEY: Mutex<Option<std::time::Instant>> = Mutex::new(None);

fn app() -> &'static AppHandle {
    APP.get().expect("app handle")
}

                                                          
pub(crate) fn app_opt() -> Option<&'static AppHandle> {
    APP.get()
}

                                                                              
pub(crate) fn stopping() -> bool {
    QUITTING.load(Ordering::Relaxed)
}

                                           

fn apply_settings(s: &Value) {
    hook::configure(s);
                                                                                               
                                                                                               
    let show = s.pointer("/privacy/showInRecordings").and_then(Value::as_bool).unwrap_or(true);
    for label in ["overlay", "quickbar", "panel", chatgptweb::LABEL] {
        if let Some(w) = app().get_webview_window(label) {
            let _ = w.set_content_protected(!show);
        }
    }
}

#[tauri::command]
fn settings_get() -> Value {
    settings::get()
}

#[tauri::command]
fn settings_set(patch: Value) -> Result<Value, String> {
    let before = settings::read("launchAtLogin");
    let had_entry = settings::read_bool("taskbarEntry", false);
    let s = settings::patch(&patch)?;
    apply_settings(&s);
    if s.get("launchAtLogin") != Some(&before) {
        let want = s.get("launchAtLogin").and_then(Value::as_bool).unwrap_or(false);
        if let Err(e) = system::set_autostart(want) {
            log::info("settings", &e);
        }
    }
                                                                                                 
                                                                                               
                                                                                                
                                                                                                  
                                
    let want_entry = s.get("taskbarEntry").and_then(Value::as_bool).unwrap_or(false);
    if want_entry != had_entry {
        on_main(move || taskbar::apply(want_entry));
    }
    let _ = app().emit("settings", s.clone());
    Ok(s)
}

                                                                                             
                                                             
#[tauri::command]
fn secret_set(name: String, value: Value) -> Result<Vec<String>, String> {
    if name.trim().is_empty() {
        return Err("a secret needs a name".into());
    }
    let clearing = value.is_null();
    secrets::set(&name, value)?;
    let names = secrets::names();
    let stored = names.iter().any(|n| *n == name);
    if clearing == stored {
        let what = if clearing { "clear" } else { "store" };
        let msg = format!("could not {what} {name}: the store does not reflect the change");
        log::error("secrets", &msg);
        return Err(msg);
    }
    log::info("secrets", format!("{} {name}", if clearing { "cleared" } else { "stored" }));
    let _ = app().emit("secrets", names.clone());
    Ok(names.into_iter().filter(|n| !n.ends_with("_pkce")).collect())
}

                                                                                           
                                                                                             
                                      
#[tauri::command(async)]
fn secret_names() -> Result<Vec<String>, String> {
    if let Some(why) = secrets::unreadable() {
        return Err(why);
    }
    Ok(secrets::names().into_iter().filter(|n| !n.ends_with("_pkce")).collect())
}

                                          

fn chosen_monitor() -> Option<cursor::Monitor> {
    let pick = settings::read("privacy.monitor");
    let (cx, cy) = cursor::cursor_pos();
    match pick.as_i64() {
        Some(id) => capture::all_monitors().into_iter().find(|m| m.id == id as isize).or_else(|| cursor::monitor_at(cx, cy)),
        None => cursor::monitor_at(cx, cy),
    }
}

fn grab(all: bool, max_edge: u32) -> Vec<capture::Shot> {
    let mark = settings::read_bool("privacy.markCursor", true);
    let mons = if all { capture::all_monitors() } else { chosen_monitor().into_iter().collect() };
                                                                                               
                                                                                           
                                  
    let mut shots: Vec<capture::Shot> = Vec::new();
                                                                                              
                                                                                              
                                                                         
    let held = capture::held_frame();
    for m in mons.iter() {
        let from_held = held.as_ref().filter(|f| f.monitor().id == m.id);
        let taken = match from_held {
            Some(f) => f.jpeg(max_edge, 82, mark, "monitor", ""),
            None => capture::capture(m, max_edge, 82, mark),
        };
        match taken {
            Ok(shot) => shots.push(shot),
            Err(e) => log::error("capture", format!("monitor {} could not be captured: {e}", m.id)),
        }
    }
                                                                                              
    if settings::read_bool("privacy.cropToWindow", true) {
                                                                                              
                                                                                            
                        
        let cropped = capture::active_window_rect().ok().and_then(|(_, rect, title)| {
            held.as_ref()
                .filter(|f| f.covers(rect))
                .map(|f| f.jpeg_rect(rect, max_edge, 82, mark, "window", &title))
        });
        let window_shot = match cropped {
            Some(r) => r,
            None => capture::capture_active_window(max_edge, 82, mark),
        };
        if let Ok(win) = window_shot {
                                                                                     
            let covers = shots
                .first()
                .map(|s| win.src_w as f64 * win.src_h as f64 > 0.92 * s.src_w as f64 * s.src_h as f64)
                .unwrap_or(false);
            if !covers {
                shots.push(win);
            }
        }
    }
    shots
}

#[tauri::command]
async fn capture_now(all: Option<bool>, max_edge: Option<u32>) -> Result<Vec<capture::Shot>, String> {
    let all = all.unwrap_or_else(|| settings::read_bool("privacy.allMonitors", false));
    let edge = max_edge.unwrap_or_else(capture::default_max_edge);
    let shots = tauri::async_runtime::spawn_blocking(move || grab(all, edge)).await.map_err(|e| e.to_string())?;
    if shots.is_empty() {
        return Err("no screen could be captured; see the error log for the reason".into());
    }
    Ok(shots)
}

                                                                               
#[tauri::command]
async fn capture_take() -> Result<Vec<capture::Shot>, String> {
    if let Some(v) = PENDING.lock().take() {
        if !v.is_empty() {
            return Ok(v);
        }
    }
    capture_now(None, None).await
}

                                                                                   
#[tauri::command]
async fn capture_window(max_edge: Option<u32>) -> Result<capture::Shot, String> {
    let edge = max_edge.unwrap_or_else(capture::default_max_edge);
    let mark = settings::read_bool("privacy.markCursor", true);
    tauri::async_runtime::spawn_blocking(move || capture::capture_active_window(edge, 82, mark))
        .await
        .map_err(|e| e.to_string())?
}

                                                                                               
                                                           
#[tauri::command]
fn monitors() -> Result<Vec<cursor::Monitor>, String> {
    let m = capture::all_monitors();
    if m.is_empty() {
        return Err("Windows reported no monitors".into());
    }
    Ok(m)
}

#[tauri::command]
fn active_window() -> system::ActiveWindow {
    system::active_window()
}

#[tauri::command]
async fn smart_context_take(wait_ms: Option<u64>) -> Value {
    smart::take_async(wait_ms.or_else(|| Some(settings::read_u64("smartContext.waitMs", 900)))).await
}

#[tauri::command]
async fn element_at(x: i32, y: i32) -> Option<smart::Element> {
    tauri::async_runtime::spawn_blocking(move || smart::element_at(x, y)).await.ok().flatten()
}

                                                                             
                                                                                               
#[tauri::command]
async fn ui_click(x: i32, y: i32, pointer: Option<bool>) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || uiclick::click_at(x, y, pointer.unwrap_or(false))).await.map_err(|e| e.to_string())?
}

                                                                                    
                                                                                               
#[tauri::command]
async fn ui_click_step(x: i32, y: i32, hwnd: i64, name: String) -> Result<uiclick::StepClick, String> {
    tauri::async_runtime::spawn_blocking(move || uiclick::click_step(x, y, hwnd as isize, &name)).await.map_err(|e| e.to_string())?
}

                                                                                              
                                                                        
#[tauri::command]
async fn focus_is_step(hwnd: i64, name: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || uiclick::focus_is(hwnd as isize, &name)).await.unwrap_or(false)
}

                                                                                          
#[tauri::command]
async fn click_target(x: i32, y: i32, radius: Option<f64>) -> Option<smart::Element> {
    tauri::async_runtime::spawn_blocking(move || smart::click_target(x, y, radius)).await.ok().flatten()
}

                                                                                               
                                                                                            
#[tauri::command]
fn privacy_check() -> Value {
    let mut out = serde_json::Map::new();
    for label in ["overlay", "quickbar", "panel"] {
        if let Some(w) = app().get_webview_window(label) {
            if let Ok(h) = w.hwnd() {
                let v = capture::capture_affinity(h.0 as isize);
                let name = match v {
                    0x11 => "excluded from capture",
                    1 => "blanked on capture",
                    0 => "visible to capture",
                    _ => "unknown",
                };
                out.insert(label.into(), json!({ "value": v, "state": name, "hidden": v != 0 }));
            }
        }
    }
    json!({ "windows": out, "localOnly": settings::local_only() })
}

                                

                                                                            
#[tauri::command]
async fn hotkey_capture(timeout_ms: Option<u64>) -> Vec<String> {
    let (tx, rx) = tokio::sync::oneshot::channel::<Vec<String>>();
    *CAPTURE_TX.lock() = Some(tx);
    hook::start_capture();
    let wait = std::time::Duration::from_millis(timeout_ms.unwrap_or(8000).clamp(500, 30_000));
    match tokio::time::timeout(wait, rx).await {
        Ok(Ok(parts)) => parts,
        _ => {
            hook::cancel_capture();
            CAPTURE_TX.lock().take();
            Vec::new()
        }
    }
}

#[tauri::command]
fn hotkey_capture_cancel() {
    hook::cancel_capture();
    CAPTURE_TX.lock().take();
}

                                                                                             
                                                                                          
                                               
#[tauri::command]
fn latency_mark(tag: String) -> u64 {
    let us = LAST_HOTKEY.lock().map(|t| t.elapsed().as_micros() as u64).unwrap_or(0);
    println!("latency {tag}: {:.2} ms round trip (hook to webview to core)", us as f64 / 1000.0);
    us
}

                               

                                                                   
   
                                                                                                
                                                                                                
                                                                                         
                                                                                             
                                                                                              
                                                                                          
                                                                                            
                                                                                    
#[tauri::command]
fn open_target(target: String, args: Option<String>) -> Result<(), String> {
    if args.as_deref().is_some_and(|a| !a.trim().is_empty()) {
        return Err("open_target does not take arguments. Use open_terminal for a terminal, or proc_spawn to run a program.".into());
    }
    system::check_open_target(&target)?;
                                                                                   
                                                                                            
    if testchan::opens_held() {
        log::info("testchan", format!("open held, not sent to the shell: {}", target.chars().take(400).collect::<String>()));
        return Ok(());
    }
    system::shell_open(&target, None)
}

                                                                                                 
                                                                                              
#[tauri::command]
fn path_kind(target: String) -> &'static str {
    system::path_kind(&target)
}

                                                                                           
                             
   
                                                                                        
                                                                                                
                                                                                             
                                                                                              
                                                                                           
                                   
#[tauri::command]
fn open_terminal(program: String, prompt: Option<String>, cwd: Option<String>) -> Result<(), String> {
    system::open_terminal(&program, prompt.as_deref(), cwd.as_deref())
}

                                                                                           
                                                                               
#[tauri::command]
fn open_signin(which: String) -> Result<(), String> {
    system::open_signin(&which)
}

                                                              
#[tauri::command]
fn projects_list(root: String) -> Result<Vec<String>, String> {
    system::projects_list(&root)
}

                                                                                               
                                                       
#[tauri::command]
fn project_make(root: String, name: String) -> Result<String, String> {
    let made = system::project_make(&root, &name)?;
    log::info("project", &format!("project folder ready: {made}"));
    Ok(made)
}

                                                                                        
#[tauri::command]
fn open_in_claude_app(cwd: String, session: String) -> Result<(), String> {
    system::open_in_claude_app(&cwd, &session)
}

#[tauri::command]
fn media_key(name: String, times: Option<u32>) -> Result<(), String> {
    system::media_key(&name, times.unwrap_or(1))
}

#[tauri::command]
fn lock_pc() -> Result<(), String> {
    system::lock_pc()
}

#[tauri::command]
fn notify(title: String, body: Option<String>) {
    system::toast(&title, body.as_deref().unwrap_or(""), &[]);
}

#[tauri::command]
fn clipboard_get() -> Option<String> {
    smart::clipboard_get()
}

#[tauri::command]
async fn type_text(text: String) -> Result<(), String> {
                                                                                             
    let previous = smart::clipboard_get();
    smart::clipboard_set(&text)?;
    tokio::time::sleep(std::time::Duration::from_millis(40)).await;
    system::paste();
    tokio::time::sleep(std::time::Duration::from_millis(350)).await;
    if let Some(p) = previous {
        let _ = smart::clipboard_set(&p);
    }
    Ok(())
}

#[tauri::command]
fn clipboard_set(text: String) -> Result<(), String> {
    smart::clipboard_set(&text)
}

                                                                                           
                                                                                            
                                                               
#[tauri::command(async)]
fn metrics() -> Value {
    let m = system::process_tree_metrics();
    let mb = |b: u64| (b as f64 / 1_048_576.0 * 10.0).round() / 10.0;
    json!({
                                                                                     
        "privateWorkingSetMB": mb(m.private_working_bytes),
        "commitMB": mb(m.private_bytes),
        "workingSetMB": mb(m.working_bytes),
        "processes": m.processes,
        "threads": m.threads,
        "captureMs": capture::LAST_MS.load(Ordering::Relaxed),
        "contextMs": smart::last_ms(),
        "watches": watch::watch_list().len(),
    })
}

                                                                                                                                                                                                                                          












#[tauri::command(async)]
fn fs_read(rel: String) -> Result<String, String> {
    std::fs::read_to_string(paths::safe_join(&rel)?).map_err(|e| e.to_string())
}

                                                                                        
                                                                                             
               
#[tauri::command(async)]
fn task_output_read(task: String, name: String, max: Option<usize>) -> Result<taskout::OutputRead, String> {
    taskout::read_in(&paths::data_dir(), &task, &name, max.unwrap_or(taskout::READ_MAX))
}

#[tauri::command]
fn fs_write(rel: String, text: String) -> Result<(), String> {
    paths::write_atomic(&paths::safe_join_write(&rel)?, text.as_bytes()).map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_write_b64(rel: String, b64: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
    let p = paths::safe_join_write(&rel)?;
    paths::write_atomic(&p, &bytes).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().into_owned())
}

                                                                                               
                                                               
#[tauri::command(async)]
fn fs_read_b64(rel: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = std::fs::read(paths::safe_join(&rel)?).map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

                                                                                            
                                                                                           
                                                                                      
#[tauri::command]
fn fs_append(rel: String, text: String) -> Result<(), String> {
    use std::io::Write;
    let p = paths::safe_join_write(&rel)?;
    if let Some(dir) = p.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&p).map_err(|e| format!("could not open {}: {e}", p.display()))?;
                                                                            
    f.write_all(text.as_bytes()).map_err(|e| format!("could not append to {}: {e}", p.display()))
}

                                   
   
                                                                                              
                                                                                               
                                                                                            
#[tauri::command(async)]
fn fs_list(rel: String) -> Result<Vec<String>, String> {
    let p = paths::safe_join(&rel)?;
    match std::fs::read_dir(&p) {
        Ok(rd) => {
            let mut out = Vec::new();
            for entry in rd {
                match entry {
                    Ok(e) => out.push(e.file_name().to_string_lossy().into_owned()),
                    Err(e) => return Err(format!("could not read an entry in {}: {e}", p.display())),
                }
            }
            Ok(out)
        }
        Err(e) if paths::is_absent(&e) => Ok(Vec::new()),
        Err(e) => {
            let msg = format!("could not list {}: {e}", p.display());
            log::error("files", &msg);
            Err(msg)
        }
    }
}

                                                             
   
                                                                                      
                                                                                          
                                                                                             
                                                                                                
                                                                                               
                                                                   
#[tauri::command]
fn fs_remove(rel: String) -> Result<(), String> {
    let p = paths::safe_join_write(&rel)?;
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(file_err) => {
            if !p.is_dir() {
                return Err(file_err.to_string());
            }
            match std::fs::remove_dir(&p) {
                Ok(()) => Ok(()),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
                Err(e) => Err(e.to_string()),
            }
        }
    }
}

#[tauri::command]
fn data_dir() -> String {
    paths::data_dir().to_string_lossy().into_owned()
}

#[tauri::command]
fn home_dir() -> String {
    paths::home_dir().to_string_lossy().into_owned()
}

                                

                                                           
   
                                                                                                 
                                                                                             
                                                 
fn webview_transparent(label: &str) {
    webview_background(label, false)
}

                                                                                                                                                                                                                        











fn webview_background(label: &str, opaque: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Controller2, COREWEBVIEW2_COLOR};
    use windows_core::Interface;
    let Some(w) = app_opt().and_then(|a| a.get_webview_window(label)) else { return };
                                                                                              
                                                                                                
    let colour = if opaque {
        COREWEBVIEW2_COLOR { A: 255, R: 0x14, G: 0x16, B: 0x1b }
    } else {
        COREWEBVIEW2_COLOR { A: 0, R: 0, G: 0, B: 0 }
    };
    let _ = w.with_webview(move |pw| unsafe {
        if let Ok(c2) = pw.controller().cast::<ICoreWebView2Controller2>() {
            let _ = c2.SetDefaultBackgroundColor(colour);
        }
    });
}

                                                                                                                                              





static MOUNTED: Mutex<Option<std::collections::HashMap<String, u64>>> = Mutex::new(None);

                                                                                     
fn mounts<'a>(g: &'a mut Option<std::collections::HashMap<String, u64>>) -> &'a mut std::collections::HashMap<String, u64> {
    g.get_or_insert_with(std::collections::HashMap::new)
}

                                                               
   
                                                                              
   
                                                                                                
                                                                                              
                                                                                               
                                                                                            
   
                                                                                        
                                                                                             
                                                                                        
fn boot_script(label: &str) -> String {
    format!(
        r#"(function() {{
  var LABEL = {label:?};
  function invoke(cmd, args) {{
    try {{
      if (window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke) return window.__TAURI_INTERNALS__.invoke(cmd, args);
      if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) return window.__TAURI__.core.invoke(cmd, args);
    }} catch (e) {{}}
    return null;
  }}
  var sent = 0;
  function report(kind, message) {{
    if (sent > 20) return;
    sent++;
    try {{ invoke('error_log_add', {{ area: 'page ' + LABEL, message: (kind + ': ' + message).slice(0, 2000), detail: null }}); }} catch (e) {{}}
  }}
  addEventListener('error', function(e) {{
    var m = (e && (e.message || (e.error && (e.error.stack || e.error.message)))) || 'unknown error';
    report('uncaught', String(m));
  }});
  addEventListener('unhandledrejection', function(e) {{
    var r = e && e.reason;
    report('unhandled rejection', String((r && (r.stack || r.message)) || r));
  }});
  var realError = console.error;
  console.error = function() {{
    try {{ report('console.error', Array.prototype.map.call(arguments, String).join(' ')); }} catch (e) {{}}
    try {{ realError.apply(console, arguments); }} catch (e) {{}}
  }};
  var told = false;
  function tell() {{
    if (told) return;
    told = true;
    invoke('page_mounted', {{ label: LABEL }});
  }}
  // Treat the page as ready only after the React content reports painting. The static boot shell does not prove that the interactive application mounted. Preserve recovery paths when the webview event loop is alive but the application surface has not appeared.













  function painted() {{
    if (document.documentElement.getAttribute('data-mounted') === 'true') return true;
    if (window.__wrenMounted === true) return true;
    var root = document.getElementById('root');
    if (!root) return !!(document.body && document.body.childElementCount > 0);
    for (var i = 0; i < root.children.length; i++) {{
      var k = root.children[i];
      if (k.id === 'boot' || k.hasAttribute('data-wren-boot')) continue;
      return true;
    }}
    return false;
  }}
  var waited = 0;
  function check() {{
    if (painted()) {{
      requestAnimationFrame(function() {{ requestAnimationFrame(tell); }});
      return;
    }}
    waited += 50;
    if (waited > 20000) return;
    setTimeout(check, 50);
  }}
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', check);
  else check();
}})();"#
    )
}

                                                                  
   
                                                                                                
                                                                                                 
                                                                                                 
                                                                                                
                                                        
fn note_paint(label: &str) -> bool {
    let mut g = MOUNTED.lock();
    let n = mounts(&mut g).entry(label.to_string()).or_insert(0);
    *n += 1;
    *n == 1
}

                                                                            
#[tauri::command]
fn page_mounted(label: String) {
                                                                       
      
                                                                                                 
                                                                                           
                                                                                            
                                                                                                
                                                           
    let first = note_paint(&label);
    if first {
        log::info("window", format!("{label} painted"));
    }
    if label == "panel" || label == "overlay" || label == "quickbar" {
        webview_background(&label, false);
    }
                                                                                  
    if label == "overlay" {
        flight::start();
    }
}

                                                                                             
fn mount_count(label: &str) -> u64 {
    MOUNTED.lock().as_ref().and_then(|m| m.get(label).copied()).unwrap_or(0)
}

                                                                                         
fn forget_mount(label: &str) {
    if let Some(m) = MOUNTED.lock().as_mut() {
        m.remove(label);
    }
}

                                       
   
                                                                                           
                                                                                             
                                
                                                                
#[derive(Debug, PartialEq, Eq)]
enum PaintVerdict {
                                                                                     
    Painted,
                                                                        
    Gone,
                                                                                  
    Blank,
}

                                                                                              
                                                                                            
                   
fn paint_verdict(armed_at: u64, now: u64, window_exists: bool) -> PaintVerdict {
    if now > armed_at {
        PaintVerdict::Painted
    } else if !window_exists {
        PaintVerdict::Gone
    } else {
        PaintVerdict::Blank
    }
}

                                                               
   
                                                                                          
                                                                                              
                                
fn should_watch_on_reuse(label: &str) -> bool {
    mount_count(label) == 0
}

fn watch_for_paint(label: &'static str) {
                                                                                                
                                                                                              
                               
    let armed_at = mount_count(label);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(8)).await;
        let window = app_opt().and_then(|a| a.get_webview_window(label));
        match paint_verdict(armed_at, mount_count(label), window.is_some()) {
            PaintVerdict::Painted => return,
                                                                                                
                                                                                                  
                                                                                                
                                                                                               
                                                                                            
            PaintVerdict::Gone => return,
            PaintVerdict::Blank => {}
        }
        let Some(w) = window else { return };
                                                                                               
                                                                                                
                                                                                             
        let hung = w
            .hwnd()
            .ok()
            .map(|h| unsafe { windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow(windows::Win32::Foundation::HWND(h.0 as *mut _)).as_bool() })
            .unwrap_or(false);
        let how = if hung {
            "and Windows reports it as not responding, so its message loop is wedged rather than merely unpainted"
        } else {
            "and it is still responding, so the page rendered nothing rather than the window hanging"
        };
        log::error_log_add(
            "window".into(),
            format!("the {label} window never painted within 8 seconds, {how}"),
            Some(serde_json::json!({ "label": label, "hung": hung })),
        );
        if let Some(a) = app_opt() {
            let _ = a.emit("window:blank", serde_json::json!({ "label": label, "hung": hung }));
        }
    });
}

#[cfg(test)]
mod paint_watch_tests {
    use super::*;

                                                                                                                                                                           





    #[test]
    fn a_watch_armed_after_an_earlier_paint_still_reports_a_blank_window() {
        let label = "test-window";
        forget_mount(label);
        assert_eq!(mount_count(label), 0, "starts with no paints recorded");

                                                                                          
                                             
        assert!(note_paint(label), "the first paint reports as the first");
        assert_eq!(mount_count(label), 1);

                                                                                            
        let armed_at = mount_count(label);
        assert_eq!(armed_at, 1, "the earlier paint is still counted, which is the stale state");
        assert!(
            mount_count(label) <= armed_at,
            "with no new paint the count has not moved, so the watch must report rather than return early"
        );

                                                                                             
        assert!(!note_paint(label), "a later paint is not the first");
        assert!(mount_count(label) > armed_at, "a real paint moves the count past the token");

                                                                              
        forget_mount(label);
        assert_eq!(mount_count(label), 0, "destroying the window clears its record");
    }

                                                                                                                                                               






    #[test]
    fn a_window_that_already_painted_is_not_watched_again() {
        let label = "test-reuse";
        forget_mount(label);
        assert!(should_watch_on_reuse(label), "a window that has never painted is worth watching");
        assert!(note_paint(label));
        assert!(!should_watch_on_reuse(label), "a window that painted cannot report again, so watching it only writes a false report");
        forget_mount(label);
        assert!(should_watch_on_reuse(label), "destroying it makes the question live again");
        forget_mount(label);
    }

                                                                                      
       
                                                                                                  
                                                                                               
                                                                                              
                                                                                                  
                                                                  
    #[test]
    fn a_window_that_went_away_is_never_reported_as_blank() {
                                                                                     
        assert_eq!(paint_verdict(0, 1, true), PaintVerdict::Painted);
        assert_eq!(paint_verdict(0, 1, false), PaintVerdict::Painted);

                                                                      
        assert_eq!(paint_verdict(0, 0, true), PaintVerdict::Blank);
                                                                                  
        assert_eq!(paint_verdict(1, 1, true), PaintVerdict::Blank);

                                                                                                 
                                                                                           
        assert_eq!(paint_verdict(0, 0, false), PaintVerdict::Gone);
        assert_eq!(paint_verdict(1, 0, false), PaintVerdict::Gone);
    }
}

                                                                                           
                                                                                             
                                                                                      
fn webview_memory(label: &str, idle: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;
    let Some(w) = app_opt().and_then(|a| a.get_webview_window(label)) else { return };
    let level = if idle { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
    let _ = w.with_webview(move |pw| unsafe {
        if let Ok(core) = pw.controller().CoreWebView2() {
            if let Ok(v) = core.cast::<ICoreWebView2_19>() {
                let _ = v.SetMemoryUsageTargetLevel(level);
            }
        }
    });
}

                                                                                         
   
                                                                                            
                                                                                                  
                                                                                                
                                                                                     
                                                                                             
   
                                                                                              
                                                                                                
                                                                                              
                                                                                                
                                   
fn answer_permissions(label: &str) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CAMERA, COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
        COREWEBVIEW2_PERMISSION_STATE_ALLOW, COREWEBVIEW2_PERMISSION_STATE_DENY,
    };
    use webview2_com::PermissionRequestedEventHandler;
    let Some(w) = app_opt().and_then(|a| a.get_webview_window(label)) else { return };
    let owner = label.to_string();
    let hooked = w.with_webview(move |pw| unsafe {
        let Ok(core) = pw.controller().CoreWebView2() else {
            log::error_log_add(
                "permission".into(),
                format!("could not reach the {owner} webview to answer its permission requests, so the microphone will be refused there"),
                None,
            );
            return;
        };
        let mut token = Default::default();
        let who = owner.clone();
        let handler = PermissionRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
            args.PermissionKind(&mut kind)?;
            let mut uri = windows_core::PWSTR::null();
            args.Uri(&mut uri)?;
                                                                                              
                                                                                          
            let from = if uri.is_null() {
                String::new()
            } else {
                let s = uri.to_string().unwrap_or_default();
                windows::Win32::System::Com::CoTaskMemFree(Some(uri.0 as *const core::ffi::c_void));
                s
            };
            let ours = is_our_page(&from);
            let what = if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE {
                "microphone"
            } else if kind == COREWEBVIEW2_PERMISSION_KIND_CAMERA {
                "camera"
            } else {
                                                                                                
                                                                                        
                return Ok(());
            };
                                                                                             
                                         
            let allow = ours && kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE;
            args.SetState(if allow { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY })?;
            if allow {
                log::info("permission", format!("{who}: allowed the {what} to {from}"));
            } else {
                log::error_log_add(
                    "permission".into(),
                    format!("{who}: refused the {what} to {from}"),
                    Some(serde_json::json!({ "window": who, "kind": what, "uri": from, "ours": ours })),
                );
            }
            Ok(())
        }));
        if core.add_PermissionRequested(&handler, &mut token).is_err() {
            log::error_log_add(
                "permission".into(),
                format!("the {owner} webview refused to take a permission handler, so the microphone will be refused there"),
                None,
            );
        }
    });
    if hooked.is_err() {
        log::error_log_add(
            "permission".into(),
            format!("could not attach a permission handler to {label}, so the microphone will be refused there"),
            None,
        );
    }
}

                                                                                     
   
                                                                                                 
                                                                                                
                      
fn is_our_page(uri: &str) -> bool {
    let rest = match uri.split_once("://") {
        Some((scheme, rest)) if scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https") => rest,
        _ => return false,
    };
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host = host.rsplit('@').next().unwrap_or("");
    let host = host.split(':').next().unwrap_or("");
    host.eq_ignore_ascii_case("tauri.localhost")
}

#[cfg(test)]
mod permission_tests {
    use super::*;

                                                                                           
                                                                                                
    #[test]
    fn only_our_own_pages_count_as_ours() {
        assert!(is_our_page("http://tauri.localhost/panel.html"));
        assert!(is_our_page("https://tauri.localhost/overlay.html#notch"));
        assert!(is_our_page("HTTP://TAURI.LOCALHOST/quickbar.html"));

        assert!(!is_our_page("https://chatgpt.com/"));
        assert!(!is_our_page("https://tauri.localhost.example.com/"));
        assert!(!is_our_page("https://evil.com/?x=tauri.localhost"));
        assert!(!is_our_page("https://user@evil.com/"));
        assert!(!is_our_page("file:///C:/x.html"));
        assert!(!is_our_page(""));
    }
}

#[tauri::command]
fn overlay_busy(busy: bool) {
    cursor::BUSY.store(busy, Ordering::Relaxed);
    webview_memory("overlay", !busy);
                                                                                                                                     

    if !busy {
                                                                                             
                                       
        steps::stop();
        capture::release_frame();
                                                                                                                           


        capture::clear_capture_exclusion();
    }
    if busy {
        if let Some(w) = app().get_webview_window("overlay") {
            let _ = w.show();
        }
    }
                                                                                                                                                     



    static LOGGED: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(2);
    if testchan::on() && LOGGED.swap(busy as u8, Ordering::Relaxed) != busy as u8 {
        if let Some(w) = app().get_webview_window("overlay") {
            let when = if busy { "at a turn's start" } else { "at a turn's end" };
            let off = testchan::off_every_screen(&w, when);
                                                                                                    
                                                                                                  
            if !off && testchan::stage().is_some() {
                log::error("testchan", format!("the stage is set but this turn's overlay is on a screen the operator can see ({when})"));
            } else if !off {
                log::info("testchan", format!("no stage: this turn ({when}) is on a real screen"));
            }
        }
    }
}

                                                                                                                                                                                                                                                                                                                                      
















#[tauri::command]
fn fullscreen_app_active() -> bool {
    cursor::FULLSCREEN.load(Ordering::Relaxed)
}

#[tauri::command]
fn overlay_pin_monitor(monitor: Option<isize>) -> Result<(), String> {
                                                                                                  
                                                              
    if testchan::stage().is_some() {
        return Ok(());
    }
    let m = match monitor {
        Some(id) => {
            let found = capture::all_monitors().into_iter().find(|m| m.id == id);
            if found.is_none() {
                cursor::pin_monitor(None);
                return Err(format!("no monitor with id {id}; the overlay was released instead"));
            }
            found
        }
        None => None,
    };
    let where_to = m.map(|m| format!("{}x{} at {},{}", m.w, m.h, m.x, m.y));
    cursor::pin_monitor(m);
    log::info(
        "overlay",
        match where_to {
            Some(d) => format!("held on the monitor {d} while marks point at it"),
            None => "released back to following the cursor".into(),
        },
    );
    Ok(())
}

#[tauri::command]
fn overlay_hit_rects(rects: Vec<(f64, f64, f64, f64)>) {
    cursor::set_hit_rects(rects);
}

                                                                                         
#[tauri::command]
fn overlay_hop_ready() {
    cursor::hop_ready();
}

                                                                                              
                                                                                                 
                                                                                                 
#[tauri::command]
fn overlay_watching() {
    cursor::note_watching();
}

                                                         
static PREV_FOREGROUND: Mutex<Option<isize>> = Mutex::new(None);

                                                                                                 
                                                                                              
                         
pub(crate) fn front_window() -> Option<isize> {
    system::foreground_window()
        .filter(|h| !system::window_is_ours(*h))
        .or_else(|| *PREV_FOREGROUND.lock())
}

                                                            
   
                                                                                              
                                                                                           
                                                                                        
                                                                                           
                                                                                           
                               
#[tauri::command]
async fn overlay_focus(on: bool) -> Result<(), String> {
                                                                                               
                                                                                         
                                                              
    if testchan::on() {
        if on {
            log::info("testchan", "keyboard hold skipped: a test-channel run never takes the foreground");
        }
        return Ok(());
    }
    let a = app().clone();
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let run = move || {
        let res = (|| -> Result<(), String> {
            let w = a.get_webview_window("overlay").ok_or("the overlay is not open")?;
            if on {
                                                                                           
                                                                                                
                                                                                                
                                                                                            
                                                                           
                let prev = hook::previous_foreground()
                    .or_else(|| system::foreground_window().filter(|p| !system::window_is_ours(*p)));
                *PREV_FOREGROUND.lock() = prev;
                log::info(
                    "overlay",
                    match prev {
                        Some(p) => format!("holding the keyboard; the foreground to return was {p:#x}"),
                        None => "holding the keyboard; nothing was remembered to return the foreground to".into(),
                    },
                );
                                                                                         
                                                                                        
                cursor::FOCUS_HELD.store(true, Ordering::Relaxed);
                cursor::note_hold_started();
                let _ = w.set_ignore_cursor_events(false);
                w.set_focusable(true).map_err(|e| e.to_string())?;
                let _ = w.show();
                w.set_focus().map_err(|e| e.to_string())?;
                                                                                             
                                                                                               
                                                                                         
                                                                                               
                                              
                cursor::resync_click_through();
                                                                                                                   

                hook::reinstall_soon();
            } else {
                cursor::FOCUS_HELD.store(false, Ordering::Relaxed);
                w.set_focusable(false).map_err(|e| e.to_string())?;
                                                                                              
                                                                                        
                                                                                              
                                                                                             
                                                                                                
                                                 
                let remembered = PREV_FOREGROUND.lock().take();
                let usable = remembered.filter(|p| !system::window_is_ours(*p));
                match restore_target(remembered) {
                    Some(target) => {
                        system::restore_foreground(target);
                        let how = if usable.is_some() {
                            "the window that had it before the click"
                        } else if Some(target) == visible_panel_hwnd() {
                            "our own panel, which is open and is what they were working in"
                        } else {
                            "the top window that is not ours, since nothing better was available"
                        };
                        log::info("overlay", format!("released the keyboard; foreground given to {target:#x}, {how}"));
                    }
                    None => log::error("overlay", "released the keyboard and found no window at all to give the foreground to"),
                }
                cursor::resync_click_through();
                hook::reinstall_soon();
            }
            Ok(())
        })();
        let _ = tx.send(res);
    };
    app().run_on_main_thread(run).map_err(|e| e.to_string())?;
    rx.await.map_err(|e| e.to_string())?
}

                                         
   
                                                                                              
                                                                                                 
                                                                                           
                                                                                              
                                                          
pub(crate) fn foreground_changed(hwnd: isize) {
    let ours = system::window_is_ours(hwnd);
                                                                                             
                                                                         
    if !ours {
        hook::note_foreground(hwnd);
    }
    let Some(a) = app_opt() else { return };
                                                                                                                                                                                                                                                                







    if ours && !cursor::FOCUS_HELD.load(Ordering::Relaxed) {
                                                                                              
                                                                                
        let is_overlay = a.get_webview_window("overlay").and_then(|w| w.hwnd().ok()).map(|h| h.0 as isize) == Some(system::root_window(hwnd));
        if is_overlay {
                                                                                                 
                                                                             
            if let Some(prev) = restore_target(hook::previous_foreground()) {
                on_main(move || {
                    if cursor::FOCUS_HELD.load(Ordering::Relaxed) || system::foreground_window().map(system::root_window) != Some(system::root_window(hwnd)) {
                        return;
                    }
                    system::restore_foreground(prev);
                    log::info("overlay", format!("the overlay was made the foreground with no keyboard hold, so it was given back to {prev:#x}"));
                });
            }
        }
    }
    let w = system::active_window();
    let _ = a.emit(
        "overlay:foreground",
        serde_json::json!({
            "hwnd": hwnd,
            "process": w.process,
            "exe": w.exe,
            "title": w.title,
            "ours": ours,
        }),
    );
}

                                                                
   
                                                                
   
                                                                                           
   
                                                                                              
                                                                                               
                                                                                             
                                                                                             
                                                                                           
                
   
                                                                                                
fn restore_target(remembered: Option<isize>) -> Option<isize> {
                                                                                              
                                                                                               
                                                                                               
                                                                                                 
    if let Some(p) = remembered.filter(|p| !system::window_is_ours(*p) && system::window_is_usable(*p)) {
        return Some(p);
    }
    if let Some(h) = visible_panel_hwnd() {
        return Some(h);
    }
    system::next_foreground_candidate()
}

                                                                       
fn visible_panel_hwnd() -> Option<isize> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindowVisible};
    let w = app_opt()?.get_webview_window("panel")?;
    let raw = w.hwnd().ok()?;
    let h = HWND(raw.0 as *mut _);
    unsafe {
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
            return None;
        }
    }
    Some(raw.0 as isize)
}

                                                                       
   
                                                                                                
                                                                                              
                                                                                            
                                                                                            
                                                                                              
                                                   
   
                                                                                                 
                                                                                      
pub(crate) fn force_release_overlay_focus(why: &str) {
    cursor::FOCUS_HELD.store(false, Ordering::Relaxed);
    let why = why.to_string();
    on_main(move || {
        if let Some(w) = app_opt().and_then(|a| a.get_webview_window("overlay")) {
            let _ = w.set_focusable(false);
        }
        let remembered = PREV_FOREGROUND.lock().take();
        match restore_target(remembered) {
            Some(target) => {
                system::restore_foreground(target);
                log::error_log_add(
                    "overlay".into(),
                    format!("took the keyboard hold back from the page ({why}); foreground given to {target:#x}"),
                    None,
                );
            }
            None => log::error("overlay", format!("took the keyboard hold back from the page ({why}) and found no window to give the foreground to")),
        }
        if let Some(a) = app_opt() {
            let _ = a.emit("overlay:hold-released", why.clone());
        }
        cursor::resync_click_through();
        hook::reinstall_soon();
    });
}

#[tauri::command]
fn quickbar_show() {
    on_main(|| show_quickbar());
}

#[tauri::command]
fn quickbar_hide() {
    if let Some(w) = app().get_webview_window("quickbar") {
        let _ = w.hide();
    }
    webview_memory("quickbar", true);
}

                                                                               
static PANEL_REOPEN: AtomicBool = AtomicBool::new(false);

                                                       
   
                                                                                              
                                                                                              
                                                                                                
                                                                           
   
                                                                                                 
                             
   
                                                                                              
                                                                                             
                                                                                                
                                                                               
                                                                                              
                                                                                             
                                                                                                
                                                                                              
                                            
#[tauri::command]
fn panel_reset() -> Result<(), String> {
    let a = app_opt().ok_or("Wren is still starting up")?;
    let Some(w) = a.get_webview_window("panel") else {
                                                                                               
                                                                                 
        taskbar::ask_for(None, "panel_reset found no panel window");
        return Ok(());
    };
    let hung = w
        .hwnd()
        .ok()
        .map(|h| unsafe { windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow(windows::Win32::Foundation::HWND(h.0 as *mut _)).as_bool() })
        .unwrap_or(false);
    log::info("window", format!("resetting the panel; Windows reported it as not responding: {hung}"));
    PANEL_REOPEN.store(true, Ordering::SeqCst);
    if let Err(e) = w.destroy() {
        PANEL_REOPEN.store(false, Ordering::SeqCst);
        return Err(format!("the panel would not close even when destroyed: {e}"));
    }
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        if PANEL_REOPEN.swap(false, Ordering::SeqCst) {
            log::error("window", "the panel never reported being destroyed, so the expanded notch is being opened anyway".to_string());
            taskbar::ask_for(None, "the panel never reported being destroyed");
        }
    });
    Ok(())
}

                                                                                        
                                                                                                 
                                                                                                  
#[tauri::command]
fn panel_open(page: Option<String>) {
    taskbar::ask_for(page.as_deref(), "panel_open was called");
}

#[tauri::command]
fn app_quit() {
    quit_now();
}

                                                           
                                                                    
   
                                                                                                 
                                                                                                
                                                                                              
                                                                                             
                                                                                               
                                                                                    
   
                                                                                                
                                                                                       
static EXIT_REASON: Mutex<Option<String>> = Mutex::new(None);

pub(crate) fn note_exit_reason(why: &str) {
    let mut g = EXIT_REASON.lock();
    if g.is_none() {
        *g = Some(why.to_string());
    }
}

pub(crate) fn quit_now() {
    quit_with("the app was asked to quit");
}

                                                                                       
static QUIT_STARTED: AtomicBool = AtomicBool::new(false);

                                                                                                 
                                                                                               
   
                                                                        
                                                                                                  
                                                                                                  
                                                                                                               
                                                                                         
                                                                                                
                                                                                                
pub(crate) fn quit_with(why: &str) {
    note_exit_reason(why);
    shutdown();
    let Some(a) = app_opt() else { return };
    if QUIT_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
                                                                                        
                                                                             
    for (_, w) in a.webview_windows() {
        let _ = w.destroy();
    }
    let exit_handle = a.clone();
    let waiter = std::thread::Builder::new().name("wren-quit".into()).spawn(move || {
        let w = wvprocs::wait_gone(std::time::Duration::from_secs(3), std::time::Duration::from_secs(1));
        log::info("app", wvprocs::quit_line(w));
        exit_handle.exit(0);
    });
    if waiter.is_err() {
        a.exit(0);
    }
}

                                                                                 
fn shutdown() {
    if QUITTING.swap(true, Ordering::SeqCst) {
        return;
    }
    watch::stop_all();
    reminders::stop();
    steps::stop();
    capture::release_frame();
    capture::clear_capture_exclusion();
    cursor::stop();
                                                                                              
                                                           
    hook::stop();
    procs::kill_all();
    bridge::shutdown();
    testchan::shutdown();
    chatgptweb::shutdown();
                                                                                             
                                                                         
    system::clear_our_toasts();
}

fn on_main(f: impl FnOnce() + Send + 'static) {
    let _ = app().run_on_main_thread(f);
}

                                                                                               
                      
   
                                                                                       
                                                                                      
                                                                                                 
                                                                                                 
                                                                    
   
                                                                                                  
                                                                                                 
                                      
fn later(f: impl FnOnce() + Send + 'static) {
    tauri::async_runtime::spawn(async move {
        if let Some(a) = app_opt() {
            let _ = a.run_on_main_thread(f);
        }
    });
}

fn show_quickbar() {
    let Some(w) = app().get_webview_window("quickbar") else { return };
    let (cx, cy) = cursor::cursor_pos();
    if let Some(m) = cursor::monitor_at(cx, cy) {
        let width = (680.0 * m.scale) as i32;
        let x = (cx - width / 2).clamp(m.x + 16, (m.x + m.w - width - 16).max(m.x + 16));
        let y = (cy + (28.0 * m.scale) as i32).min(m.y + m.h - (150.0 * m.scale) as i32);
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    webview_memory("quickbar", false);
    let _ = w.show();
    let _ = w.set_focus();
    let _ = w.emit("quickbar:open", ());
}

                                                                                                                                                                                      





























#[allow(dead_code)]
fn open_panel(page: Option<String>) {
    later(move || open_panel_on_main(page));
}

fn open_panel_on_main(page: Option<String>) {
    let a = app();
    if let Some(w) = a.get_webview_window("panel") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if let Some(p) = page {
            let _ = w.emit("panel:page", p);
        }
                                                                                                                                                                                                        








        if should_watch_on_reuse("panel") {
            watch_for_paint("panel");
        }
                                                                                              
                                      
        return;
    }
    let url = match &page {
        Some(p) => format!("panel.html#{p}"),
        None => "panel.html".into(),
    };
    let show_rec = !settings::hide_from_recordings();
    let built = WebviewWindowBuilder::new(a, "panel", WebviewUrl::App(url.into()))
        .initialization_script(&boot_script("panel"))
        .title("Wren")
        .inner_size(1080.0, 720.0)
        .min_inner_size(820.0, 560.0)
        .decorations(false)
        .transparent(true)
        .shadow(true)
        .center()
        .effects(tauri::window::EffectsBuilder::new().effect(tauri::window::Effect::Mica).build())
        .build();
                                                                                               
                                                                                              
                            
    let built = match built {
        Ok(w) => w,
        Err(e) => {
            log::error_log_add("window".into(), format!("the panel window could not be created: {e}"), None);
            notify("Wren could not open its window".into(), Some(e.to_string()));
            return;
        }
    };
    {
        let w = built;
        let _ = w.set_content_protected(!show_rec);
                                                                                               
                                                                                              
                                                                                                
        forget_mount("panel");
        webview_background("panel", true);
        answer_permissions("panel");
        watch_for_paint("panel");
    }
}

fn build_windows(a: &AppHandle) -> tauri::Result<()> {
    let show_rec = !settings::hide_from_recordings();
                                                                             
                                                                                       
    wvprocs::stage("building the overlay webview");
    let overlay = WebviewWindowBuilder::new(a, "overlay", WebviewUrl::App("overlay.html".into()))
        .initialization_script(&boot_script("overlay"))
        .title("Wren overlay")
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()?;
    wvprocs::stage("overlay webview built");
    let _ = overlay.set_content_protected(!show_rec);
    let _ = overlay.set_ignore_cursor_events(true);
                                                                                            
                                                                                            
                                                                   
    forget_mount("overlay");
    forget_mount("quickbar");
                                                                                              
                                                                                              
                                                                                               
                                                                                             
                                                                                     
    answer_permissions("overlay");
    watch_for_paint("overlay");
    watch_for_paint("quickbar");
    let (cx, cy) = cursor::cursor_pos();
    if let Some(m) = cursor::monitor_at(cx, cy) {
                                                                                                                                                                                                                              






        cursor::place_overlay(&overlay, m);
    }
    let _ = overlay.show();

    wvprocs::stage("building the quick bar webview");
    let quick = WebviewWindowBuilder::new(a, "quickbar", WebviewUrl::App("quickbar.html".into()))
        .initialization_script(&boot_script("quickbar"))
        .title("Ask Wren")
        .inner_size(680.0, 140.0)
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .visible(false)
                                                                                                
                                                                                                 
                                                                                               
        .disable_drag_drop_handler()
        .build()?;
    wvprocs::stage("quick bar webview built");
    let _ = quick.set_content_protected(!show_rec);
    answer_permissions("quickbar");
    Ok(())
}

fn build_tray(a: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(a, "open", "Open Wren", true, None::<&str>)?;
    let ask = MenuItem::with_id(a, "ask", "Ask something", true, None::<&str>)?;
    let pause = MenuItem::with_id(a, "pause", "Pause listening", true, None::<&str>)?;
    let settings_i = MenuItem::with_id(a, "settings", "Settings", true, None::<&str>)?;
                                                                                                
                                                        
    let chatgpt = MenuItem::with_id(a, "chatgpt", "Show the ChatGPT window", true, None::<&str>)?;
                                                                                                                                                                                         







    let fix = MenuItem::with_id(a, "fix", "Fix the frozen window", true, None::<&str>)?;
    let quit = MenuItem::with_id(a, "quit", "Quit Wren", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(a)?;
    let menu = Menu::with_items(a, &[&open, &ask, &pause, &sep, &chatgpt, &settings_i, &fix, &quit])?;
    let paused = std::sync::Arc::new(AtomicBool::new(false));
    let pause_item = pause.clone();
    TrayIconBuilder::with_id("main")
        .icon(a.default_window_icon().cloned().expect("icon"))
        .tooltip(format!("Wren, build {BUILD}"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, e| match e.id().as_ref() {
                                                                                                 







            "open" => taskbar::ask_for(None, "the tray asked for Wren"),
            "ask" => show_quickbar(),
            "settings" => taskbar::ask_for(Some("settings"), "the tray asked for the settings"),
            "chatgpt" => {
                if let Err(e) = chatgptweb::show_now() {
                    eprintln!("could not show the ChatGPT window: {e}");
                }
            }
            "fix" => {
                if let Err(e) = panel_reset() {
                    log::error("window", format!("the panel would not reset: {e}"));
                    notify("Wren could not fix the window".into(), Some(e));
                }
            }
            "pause" => {
                let now = !paused.load(Ordering::Relaxed);
                paused.store(now, Ordering::Relaxed);
                hook::set_paused(now);
                let _ = pause_item.set_text(if now { "Resume listening" } else { "Pause listening" });
                let _ = app.emit("paused", now);
            }
            "quit" => quit_with("the Quit item in the tray menu"),
            _ => {}
        })
        .on_tray_icon_event(|_, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                                                                                             
                                                                                  
                taskbar::ask_for(None, "the tray icon was clicked");
            }
        })
        .build(a)?;
    Ok(())
}

                                   

                                                                                           
                                                                                      
pub(crate) fn handle_deep_link(url: &str) {
    let rest = url.trim().trim_start_matches("wren://").trim_start_matches('/');
    let (path, query) = rest.split_once('?').unwrap_or((rest, ""));
    let parts: Vec<&str> = path.split('/').filter(|p| !p.is_empty()).collect();
    match parts.as_slice() {
                                                                                                   







        [] | ["open"] => taskbar::ask_for(None, "a link asked for Wren"),
                                                                                                  
                                                                                            
                                                                                                   
                                                                                                   
                                                                                                  
                                                                                    
        ["settings"] => taskbar::ask_for(Some("settings"), "a link asked for the settings"),
                                                                                                  
                                                                                                 
                   
        ["chatgpt"] => later(|| {
            if let Err(e) = chatgptweb::show_now() {
                log::error("chatgpt", format!("could not show the ChatGPT window: {e}"));
            }
        }),
                                                                                                                                                                                                                                                                                                                                   

















        ["panel", "reset"] => {
            if let Err(e) = panel_reset() {
                log::error("window", format!("a reset asked for over a link failed: {e}"));
            }
        }
        ["panel", page] => taskbar::ask_for(Some(page), format!("a link asked for the {page} page").as_str()),
        ["ask"] => {
            let q = query.strip_prefix("q=").unwrap_or("");
            let text = percent_decode(q);
            if let Some(a) = app_opt() {
                let _ = a.emit("bridge:ask", json!({"id": "", "text": text}));
            }
                                                                                               
                                                                                               
                                                                                               
                                               
            later(|| show_quickbar());
        }
                                                                                        
                                                                                          
                                                                                    
        ["focus", state] => {
            let on = matches!(*state, "on" | "true" | "1");
            tauri::async_runtime::spawn(async move {
                if let Err(e) = overlay_focus(on).await {
                    log::error("overlay", format!("focus {on} failed: {e}"));
                }
            });
        }
                                                                                                
                                                                                                 
                                                                                     
        ["reminder", "done", id, key] => {
            if let Ok(n) = id.parse::<u64>() {
                if reminders::spend_action_token(n, key) {
                    reminders::done(n);
                } else {
                    log::info("reminders", format!("ignored a done link for {n} with no valid token"));
                }
            }
        }
        ["reminder", "snooze", id, key] => {
            if let Ok(n) = id.parse::<u64>() {
                if reminders::spend_action_token(n, key) {
                    let mins = settings::read("reminders.snoozeMinutes").as_f64().unwrap_or(10.0);
                    reminders::snooze(n, mins);
                } else {
                    log::info("reminders", format!("ignored a snooze link for {n} with no valid token"));
                }
            }
        }
                                                                                                                                                                








        [name, ..] => taskbar::ask_for(Some(name), format!("a link asked for {name}").as_str()),
    }
}

fn percent_decode(s: &str) -> String {
    let b = s.replace('+', " ").into_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&String::from_utf8_lossy(&b[i + 1..i + 3]), 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

                                        

                                                                                               
                                                                                                  
                                                     
pub(crate) fn talk_down(a: &AppHandle) {
    let _ = a.emit("ptt", "down");
    std::thread::Builder::new()
        .name("dth-precapture".into())
        .spawn(|| {
            let shots = grab(settings::read_bool("privacy.allMonitors", false), capture::default_max_edge());
            *PENDING.lock() = Some(shots);
        })
        .ok();
    smart::prefetch();
}

                                                                                                       
pub(crate) fn talk_end(a: &AppHandle, cancel: bool) {
    if cancel {
        let _ = a.emit("ptt", "cancel");
        PENDING.lock().take();
    } else {
        let _ = a.emit("ptt", "up");
    }
}

                                                                                 
pub const BUILD: &str = env!("WREN_BUILD");

                                                                                      
#[tauri::command]
fn app_build() -> serde_json::Value {
    serde_json::json!({ "build": BUILD.parse::<u32>().unwrap_or(0), "version": env!("CARGO_PKG_VERSION") })
}

                                                                                               
                                                                                                 
                                                     
pub(crate) fn open_panel_quietly(page: Option<String>) {
    later(move || {
        let a = app();
        if a.get_webview_window("panel").is_none() {
            let url = match &page {
                Some(p) => format!("panel.html#{p}"),
                None => "panel.html".into(),
            };
            let (right, top) = testchan::off_screen_spot();
            let built = WebviewWindowBuilder::new(a, "panel", WebviewUrl::App(url.into()))
                .initialization_script(&boot_script("panel"))
                .title("Wren")
                .inner_size(1080.0, 720.0)
                .decorations(false)
                .transparent(true)
                .skip_taskbar(true)
                .focused(false)
                .visible(false)
                .position(right as f64, top as f64)
                .build();
            match built {
                Ok(w) => {
                    forget_mount("panel");
                    webview_background("panel", true);
                                                                                       
                                                                                                
                    if testchan::place_off_screen(&w) {
                        testchan::show_no_activate(&w);
                                                                                             
                                                                                                 
                                                                                                
                        if !testchan::off_every_screen(&w, "shown") {
                            testchan::hide(&w);
                        }
                        std::thread::spawn(|| {
                            for ms in [250u64, 1000, 3000] {
                                std::thread::sleep(std::time::Duration::from_millis(ms));
                                on_main(move || {
                                    if let Some(w) = app().get_webview_window("panel") {
                                        if !testchan::off_every_screen(&w, &format!("{ms} ms after the show")) {
                                            testchan::hide(&w);
                                            log::error("testchan", "the quiet panel moved onto a screen after it was shown, so it was hidden".to_string());
                                        }
                                    }
                                });
                            }
                        });
                    } else {
                        log::error("testchan", "quiet panel could not be placed off screen, so it was not shown".to_string());
                    }
                }
                Err(e) => log::error("testchan", format!("quiet panel could not be built: {e}")),
            }
        } else if let Some(w) = a.get_webview_window("panel") {
            if let Some(p) = page {
                let _ = w.emit("panel:page", p);
            }
        }
    });
}

fn start_key_dispatch(a: AppHandle) {
    let (tx, rx) = std::sync::mpsc::channel::<hook::KeyEvt>();
    hook::start(tx);
    std::thread::Builder::new()
        .name("dth-keys".into())
        .spawn(move || {
                                                                                                
                                                                                       
                                                                                              
                            
            log::info("hotkey", "dispatch running".to_string());
            for evt in rx {
                use hook::Kind::*;
                *LAST_HOTKEY.lock() = Some(evt.at);
                match evt.kind {
                                                                                               
                                                                                              
                              
                    TalkDown => {
                        talk_down(&a);
                                                                                                                                                                                             












                        log::info("hotkey", format!("talk down, dispatched in {} us", evt.at.elapsed().as_micros()));
                    }
                    TalkUp => {
                        talk_end(&a, false);
                        log::info("hotkey", "talk up, the turn is on its way".to_string());
                    }
                    TalkCancel => {
                        talk_end(&a, true);
                        log::info("hotkey", "talk cancelled, held for less than the minimum".to_string());
                    }
                    DictateDown => {
                        let _ = a.emit("dictate", "down");
                        log::info("hotkey", "dictate down".to_string());
                    }
                    DictateUp => {
                        let _ = a.emit("dictate", "up");
                        log::info("hotkey", "dictate up".to_string());
                    }
                    DictateCancel => {
                        let _ = a.emit("dictate", "cancel");
                        log::info("hotkey", "dictate cancelled".to_string());
                    }
                    Quickbar => {
                        log::info("hotkey", "quick bar".to_string());
                        on_main(|| show_quickbar());
                    }
                                                                                                
                                                                                         
                    DictateToggle => {
                        let _ = a.emit("dictate", "toggle");
                    }
                    Escape => {
                                                                                             
                                                                                             
                        let _ = a.emit("esc", serde_json::json!({ "over": crate::cursor::pointer_on_wren() }));
                    }
                    Trace => {
                        log::info("hook", evt.parts.join(" "));
                    }
                    Captured => {
                        if let Some(tx) = CAPTURE_TX.lock().take() {
                            let _ = tx.send(evt.parts.clone());
                        }
                        let _ = a.emit("hotkey:captured", evt.parts);
                    }
                }
            }
            log::error_log_add(
                "hotkey".into(),
                "the hotkey dispatch thread has stopped, so no hotkey will work until Wren is restarted".into(),
                None,
            );
        })
        .expect("spawn key dispatch");
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
                                                                                                
                                                                
    paths::note_start();
                                                                                            
                                                                                              
                                                                                      
    migrate::run();
                                                                                          
                                                                                     
    log::install_panic_hook();
    system::claim_app_id();
                                                                                            
                                                                                            
                                                                 
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--register-shell") {
        system::register_shell_integration();
        match system::create_start_menu_shortcut() {
            Ok(()) => {
                println!("registered: {}", system::start_menu_shortcut().display());
                std::process::exit(0);
            }
            Err(e) => {
                eprintln!("could not create the Start menu shortcut: {e}");
                std::process::exit(1);
            }
        }
    }
    if args.iter().any(|a| a == "--unregister-shell") {
        system::remove_shell_integration();
        system::clear_our_toasts();
        println!("removed the shortcut, the launch-at-login entry and the app id registration");
        std::process::exit(0);
    }
                                                                                              
                                                                                           
    if args.iter().any(|a| a == "--clear-toasts") {
        system::clear_our_toasts();
        println!("cleared every notification belonging to {}", system::AUMID);
        std::process::exit(0);
    }
                                                                                          
                           
    if let Some(i) = args.iter().position(|a| a == "--forget-secret") {
        let Some(name) = args.get(i + 1) else {
            eprintln!("usage: wren --forget-secret <name>");
            std::process::exit(2);
        };
        match secrets::set(name, Value::Null) {
            Ok(()) => {
                println!("forgot {name}; stored now: {:?}", secrets::names());
                std::process::exit(0);
            }
            Err(e) => {
                eprintln!("could not forget {name}: {e}");
                std::process::exit(1);
            }
        }
    }
                                                                                          
                                      
    if let Some(code) = bridge::try_cli() {
        std::process::exit(code);
    }
                                                                                                                                                                                                             



    wvprocs::stage("starting the app");
                                                                                            
                                                                                                
                                                                   
    if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--disable-features=SpareRendererForSitePerProcess",
        );
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, args, _cwd| {
            match args.iter().find(|a| a.starts_with("wren://")) {
                Some(url) => handle_deep_link(url),
                                                                                              
                  
                                                                                               
                                                                                                 
                                                                                                 
                                    
                  
                                                                                                  
                                                                                                 
                                                                                                
                                                                                            
                                                                                             
                                                            
                  
                                                                                             
                                                                                                  
                                                                                               
                                                                               
                  
                                                                                                  
                                                                                              
                                                                                               
                                                                                           
                  
                                                                                              
                                                                    
                None => log::info("window", "Wren was launched again while already running, so nothing was opened"),
            }
        }))
        .setup(|appx| {
            wvprocs::stage("setup began");
                                                                                                    
                                                                                              
                                                                                                       
            wvprocs::log_at_start();
            let a = appx.handle().clone();
            let _ = APP.set(a.clone());
                                                                                                 
                                                                                              
                                                                                            
                                                                                    
                                                              
            paths::sweep_stale_temps();
            build_windows(&a)?;
            build_tray(&a)?;
            apply_settings(&settings::get());
                                                                                           
                                                                                  
                                                                                            
                                                                                               
            settings::repair_hotkey_collision();
            settings::repair_voice_rate();
            settings::normalise_file();
            log::info("app", format!("Wren started, data in {}", paths::data_dir().display()));
                                                                                              
                                                                                              
                                                                                            
                                                                                             
                                                                                           
                                                          
              
                                                                                                
                                                                                  
            let want_autostart = settings::read_bool("launchAtLogin", false);
            if system::is_installed_build() {
                let present = system::autostart_entry().is_some();
                if want_autostart != present {
                    if let Err(e) = system::set_autostart(want_autostart) {
                        log::error("startup", format!("could not set launch at login to {want_autostart}: {e}"));
                    } else {
                        log::info(
                            "startup",
                            if want_autostart { "added the launch-at-login entry, because the setting asks for it" } else { "removed the launch-at-login entry, because the setting is off" },
                        );
                    }
                }
            } else if want_autostart {
                println!("development build: leaving the launch-at-login entry alone");
            }
                                                                                              
                                                                                               
                                                                                                
                                                                                              
                                                                  
            {
                a.listen("panel:mounted", move |_| page_mounted("panel".into()));
            }
                                                                                                                                                                             


            taskbar::apply(settings::read_bool("taskbarEntry", false));
            system::register_shell_integration();
            cursor::start(a.clone());
            start_key_dispatch(a.clone());
                                                                                             
                                                                                                
                                                                                            
                                                                          
            hook::configure(&settings::get());
            sessions::start_watcher(a.clone());
            reminders::start();
            if settings::read_bool("bridge.enabled", true) {
                bridge::start();
            }
                                                                                                     
            testchan::init();
            log::info("app", format!("Wren build {BUILD} ({}) running from {}", env!("CARGO_PKG_VERSION"), std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default()));
                                                                                                
                                                                                                 
                                                                                      
              
                                                                                               
                                                                                                  
                                                                                     
                                                                                                
                                                                                                  
                                                                                                 
                                          
              
                                                                                                  
                                                                                                
                                                                                               
              
                                                                                                 
                                                                                                 
                                                                                                
                                                                          
              
                                                                                        
                                                                                                  
                                                                                                  
                                                                                               
                                                                                                
            let first_run = !settings::read_bool("onboarded", false);
            if first_run {
                open_panel_on_main(Some("welcome".into()));
            }
            if let Some(url) = std::env::args().find(|x| x.starts_with("wren://")) {
                handle_deep_link(&url);
            }
                                                                                             
                                                     
            let idle_handle = a.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(4)).await;
                let _ = idle_handle.run_on_main_thread(|| {
                    webview_transparent("overlay");
                    webview_transparent("quickbar");
                    webview_memory("overlay", true);
                    webview_memory("quickbar", true);
                });
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_build,
            flight::flight_save,
            flight::flight_state,
            settings_get,
            settings_set,
            secret_set,
            secret_names,
            capture_now,
            capture_take,
            capture_window,
            capture::capture_with_stroke,
            capture::screen_detail,
            monitors,
            active_window,
            smart_context_take,
            element_at,
            click_target,
            ui_click,
            ui_click_step,
            focus_is_step,
            smart::text_under,
            privacy_check,
            hotkey_capture,
            hotkey_capture_cancel,
            latency_mark,
            open_target,
            path_kind,
            open_terminal,
            open_signin,
            projects_list,
            project_make,
            open_in_claude_app,
            media_key,
            lock_pc,
            notify,
            metrics,
            clipboard_get,
            clipboard_set,
            type_text,
            fs_read,
            task_output_read,
            fs_read_b64,
            fs_append,
            fs_write,
            fs_write_b64,
            fs_list,
            fs_remove,
            data_dir,
            home_dir,
            overlay_busy,
            overlay_hit_rects,
            overlay_hop_ready,
            overlay_watching,
            overlay_pin_monitor,
            fullscreen_app_active,
            quiet::quiet_state,
            steps::step_arm,
            steps::step_disarm,
            overlay_focus,
            quickbar_show,
            quickbar_hide,
            panel_open,
            panel_reset,
            app_quit,
            net::http_request,
            net::http_stream,
            net::http_abort,
            net::net_local_only,
            log::log_tail,
            log::log_path,
            log::log_dir,
            log::error_log_add,
            log::log_note,
            log::error_log_tail,
            log::error_log_clear,
            procs::proc_spawn,
            page_mounted,
            pagetext::foreground_text,
            pagetext::caret_context,
            lessons::lesson_save,
            lessons::lesson_list,
            lessons::lesson_get,
            lessons::lesson_delete,
            claims::routine_claim,
            claims::routine_release,
            procs::proc_write,
            procs::proc_close_stdin,
            procs::proc_kill,
            procs::proc_which,
            sessions::sessions_list,
            sessions::sessions_tail,
            claudeapp::claude_app_pane,
            claudeapp::claude_app_send,
            reminders::reminder_add,
            reminders::reminder_list,
            reminders::reminder_cancel,
            reminders::reminder_snooze,
            watch::watch_start,
            watch::watch_stop,
            watch::watch_list,
            bridge::bridge_info,
            bridge::bridge_reply,
            bridge::bridge_set_tasks,
            chatgptweb::chatgptweb_open,
            chatgptweb::chatgptweb_show,
            chatgptweb::chatgptweb_hide,
            chatgptweb::chatgptweb_close,
            chatgptweb::chatgptweb_info,
            chatgptweb::chatgptweb_call,
            chatgptweb::chatgptweb_reset,
        ])
        .on_window_event(|w, e| {
                                                                                      
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                                                                                                                                                                                                                                       












                if w.label() == "overlay" || w.label() == "quickbar" {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
                                                                                                                                                                    




            if matches!(e, tauri::WindowEvent::Destroyed) {
                forget_mount(w.label());
                log::info("window", format!("{} was destroyed, so it is no longer recorded as painted", w.label()));
                                                                                              
                                                                                                 
                                                                         
                if w.label() == "panel" && PANEL_REOPEN.swap(false, Ordering::SeqCst) {
                    log::info("window", "the panel is gone, opening the expanded notch in its place".to_string());
                    taskbar::ask_for(None, "the panel window was reset");
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Wren")
        .run(|_app, e| {
            match e {
                tauri::RunEvent::ExitRequested { api, code, .. } => {
                                                                                                    
                    if code.is_none() {
                        api.prevent_exit();
                    } else {
                        note_exit_reason(&format!("something asked the app to exit with code {code:?}"));
                    }
                }
                tauri::RunEvent::Exit => {
                                                                                                
                                                                                               
                    let why = EXIT_REASON.lock().clone();
                    match why {
                        Some(w) => log::info("app", format!("Wren is stopping: {w}")),
                        None => log::info(
                            "app",
                            "Wren is stopping, and nothing inside the app asked it to: not the tray, not a window close, not the quit command. Something outside ended it.".to_string(),
                        ),
                    }
                    shutdown();
                }
                _ => {}
            }
        });
}
