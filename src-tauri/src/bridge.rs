                                                                                           
                                                                           
   
                                                                                          
                                                                                                
                                                           
use parking_lot::Mutex;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Emitter;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

                                                                  
const CONN_TIMEOUT: Duration = Duration::from_secs(90);
const MAX_BODY: usize = 256 * 1024;

static TOKEN: OnceLock<String> = OnceLock::new();
static PORT: OnceLock<u16> = OnceLock::new();
static ASKS: OnceLock<Mutex<HashMap<String, tokio::sync::oneshot::Sender<String>>>> = OnceLock::new();
static TASKS: Mutex<Option<Value>> = Mutex::new(None);

fn asks() -> &'static Mutex<HashMap<String, tokio::sync::oneshot::Sender<String>>> {
    ASKS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn info_path() -> std::path::PathBuf {
    crate::paths::data_dir().join("bridge.json")
}

#[derive(Serialize, Clone)]
pub struct BridgeInfo {
    pub port: u16,
    pub token: String,
    pub url: String,
}

                                                                        
#[tauri::command]
pub fn bridge_info() -> Option<BridgeInfo> {
    let (p, t) = (PORT.get()?, TOKEN.get()?);
    Some(BridgeInfo { port: *p, token: t.clone(), url: format!("http://127.0.0.1:{p}") })
}

                                       
#[tauri::command]
pub fn bridge_reply(id: String, text: String) -> bool {
    match asks().lock().remove(&id) {
        Some(tx) => tx.send(text).is_ok(),
        None => false,
    }
}

                                                                                                
#[tauri::command]
pub fn bridge_set_tasks(tasks: Value) {
    *TASKS.lock() = Some(tasks);
}

fn emit(event: &str, payload: Value) {
    if let Some(a) = crate::app_opt() {
        let _ = a.emit(event, payload);
    }
}

fn reply(status: &str, body: Value) -> Vec<u8> {
    let text = body.to_string();
    format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{text}",
        text.len()
    )
    .into_bytes()
}

async fn route(method: &str, path: &str, body: &str) -> (&'static str, Value) {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let f = |k: &str| v.get(k).and_then(Value::as_f64);
    match (method, path) {
        ("GET", "/health") => ("200 OK", json!({"ok": true, "app": "Wren", "version": env!("CARGO_PKG_VERSION"), "build": crate::BUILD})),
                                                                                                                                     

        ("GET", "/flight") => ("200 OK", crate::flight::state()),
        ("POST", "/flight/save") => {
            let reason = if s("reason").is_empty() { "saved from the bridge".to_string() } else { s("reason") };
            let trace = v.get("trace").map(|t| if let Some(s) = t.as_str() { s.to_string() } else { t.to_string() });
            match crate::flight::save(&reason, trace) {
                Ok(dir) => ("200 OK", json!({"ok": true, "dir": dir.display().to_string()})),
                Err(e) => ("500 Internal Server Error", json!({"error": e})),
            }
        }
        ("POST", "/say") => {
            let text = s("text");
            if text.is_empty() {
                return ("400 Bad Request", json!({"error": "text is required"}));
            }
            emit("bridge:say", json!({"text": text, "voice": v.get("voice")}));
            ("200 OK", json!({"ok": true}))
        }
        ("POST", "/notify") => {
            let (title, bodytext) = (s("title"), s("body"));
            if title.is_empty() && bodytext.is_empty() {
                return ("400 Bad Request", json!({"error": "title or body is required"}));
            }
            crate::system::toast(if title.is_empty() { "Wren" } else { &title }, &bodytext, &[]);
            emit("bridge:notify", json!({"title": title, "body": bodytext}));
            ("200 OK", json!({"ok": true}))
        }
        ("POST", "/point") => {
            let (x, y) = (f("x"), f("y"));
            match (x, y) {
                (Some(x), Some(y)) => {
                    emit("bridge:point", json!({"x": x, "y": y, "label": s("label")}));
                    ("200 OK", json!({"ok": true}))
                }
                _ => ("400 Bad Request", json!({"error": "x and y are required"})),
            }
        }
        ("POST", "/ask") => {
            let text = s("text");
            if text.is_empty() {
                return ("400 Bad Request", json!({"error": "text is required"}));
            }
            let id = uuid::Uuid::new_v4().simple().to_string();
            let (tx, rx) = tokio::sync::oneshot::channel::<String>();
            asks().lock().insert(id.clone(), tx);
                                                                                                 
                                                                                         
            let at = if s("at") == "cursor" { "cursor" } else { "notch" };
            emit("bridge:ask", json!({"id": id, "text": text, "at": at}));
            let wait = f("timeout_ms").unwrap_or(60_000.0).clamp(1000.0, 300_000.0) as u64;
            match tokio::time::timeout(Duration::from_millis(wait), rx).await {
                Ok(Ok(answer)) => ("200 OK", json!({"ok": true, "answer": answer})),
                _ => {
                    asks().lock().remove(&id);
                    ("504 Gateway Timeout", json!({"error": "no answer in time", "id": id}))
                }
            }
        }
                                                                                                 
                                                                           
        ("GET", "/hit-test") => ("200 OK", crate::cursor::hit_report()),
                                                                                          
                                                                                        
        ("GET", "/snapshot") | ("POST", "/snapshot") => {
            let window = v.get("window").and_then(Value::as_str).unwrap_or("overlay").to_string();
            let format = if s("format") == "png" { "png" } else { "jpeg" };
            let quality = f("quality").unwrap_or(70.0).clamp(1.0, 100.0) as u8;
            let scale = f("scale").unwrap_or(1.0).clamp(0.05, 1.0);
            let t0 = std::time::Instant::now();
            match crate::snapshot::capture(&window, format, quality, scale).await {
                Ok(bytes) => {
                    use base64::Engine;
                    let ms = t0.elapsed().as_millis() as u64;
                    ("200 OK", json!({"ok": true, "window": window, "format": format, "bytes": bytes.len(), "ms": ms, "data": base64::engine::general_purpose::STANDARD.encode(&bytes)}))
                }
                Err(e) => ("503 Service Unavailable", json!({"error": e})),
            }
        }
        ("GET", "/task-status") | ("POST", "/task-status") => {
            let tasks = TASKS.lock().clone().unwrap_or(json!([]));
            ("200 OK", json!({"ok": true, "tasks": tasks}))
        }
        ("POST", "/reminder") => {
            let text = s("text");
            if text.is_empty() {
                return ("400 Bad Request", json!({"error": "text is required"}));
            }
            let r = crate::reminders::reminder_add(text, None, f("in_minutes"), None, Some("reminder".into()));
            ("200 OK", json!({"ok": true, "id": r.id, "due_ms": r.due_ms}))
        }
        ("POST", "/deeplink") => {
            let url = s("url");
            crate::handle_deep_link(&url);
            ("200 OK", json!({"ok": true}))
        }
                                                                                            
                                                                      
        ("POST", "/quit") => {
            crate::note_exit_reason("the local bridge was asked to quit, so a script or the CLI stopped it");
            tauri::async_runtime::spawn(async {
                tokio::time::sleep(Duration::from_millis(120)).await;
                crate::quit_now();
            });
            ("200 OK", json!({"ok": true}))
        }
        _ => ("404 Not Found", json!({"error": "no such endpoint"})),
    }
}

async fn serve(mut sock: TcpStream) {
    let mut buf = Vec::with_capacity(2048);
    let mut tmp = [0u8; 4096];
                    
    let head_end = loop {
        match sock.read(&mut tmp).await {
            Ok(0) => return,
            Ok(n) => {
                buf.extend_from_slice(&tmp[..n]);
                if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                    break i + 4;
                }
                if buf.len() > 16 * 1024 {
                    let _ = sock.write_all(&reply("431 Request Header Fields Too Large", json!({"error": "headers too large"}))).await;
                    return;
                }
            }
            Err(_) => return,
        }
    };
    let head = String::from_utf8_lossy(&buf[..head_end]).to_string();
    let mut lines = head.lines();
    let first = lines.next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("/").split('?').next().unwrap_or("/").to_string();
    let mut len = 0usize;
    let mut token = String::new();
    let mut host = String::new();
    let mut test_token = String::new();
    let mut from_a_page = false;
    for line in lines {
        let Some((k, val)) = line.split_once(':') else { continue };
        let k = k.trim().to_ascii_lowercase();
        let val = val.trim();
        match k.as_str() {
            "content-length" => len = val.parse().unwrap_or(0),
            "authorization" => token = val.strip_prefix("Bearer ").unwrap_or(val).to_string(),
            "x-wren-token" => token = val.to_string(),
            "x-wren-test-token" => test_token = val.to_string(),
            "host" => host = val.to_string(),
                                                                                             
                                                                            
            "origin" | "referer" | "sec-fetch-site" | "sec-fetch-mode" => from_a_page = true,
            _ => {}
        }
    }
    if from_a_page {
        let _ = sock
            .write_all(&reply("403 Forbidden", json!({"error": "this server does not answer web pages"})))
            .await;
        return;
    }
    if !host_is_loopback(&host) {
                                                                                                 
                                                                                                
                                                                                   
        let _ = sock
            .write_all(&reply("403 Forbidden", json!({"error": "this server answers only to 127.0.0.1"})))
            .await;
        return;
    }
    if len > MAX_BODY {
        let _ = sock.write_all(&reply("413 Payload Too Large", json!({"error": "body too large"}))).await;
        return;
    }
    while buf.len() < head_end + len {
        match sock.read(&mut tmp).await {
            Ok(0) => break,
            Ok(n) => buf.extend_from_slice(&tmp[..n]),
            Err(_) => break,
        }
    }
    let body = String::from_utf8_lossy(&buf[head_end..]).to_string();
    let good = TOKEN.get().map(|t| constant_eq(t, &token)).unwrap_or(false);
    let out = if !good {
        reply("401 Unauthorized", json!({"error": "bad or missing token"}))
    } else if path.starts_with("/test/") {
                                                                                                
                                                                                          
        if !crate::testchan::token_ok(&test_token) {
            reply("404 Not Found", json!({"error": "no such endpoint"}))
        } else {
            let (status, payload) = crate::testchan::route(&method, &path, &body).await.unwrap_or(("404 Not Found", json!({"error": "no such endpoint"})));
            reply(status, payload)
        }
    } else {
        let (status, payload) = route(&method, &path, &body).await;
        reply(status, payload)
    };
    let _ = sock.write_all(&out).await;
    let _ = sock.flush().await;
}

                                                         
   
                                                                                              
                                                                                              
                                                                                          
                                                                                                 
                                                                                         
fn host_is_loopback(host: &str) -> bool {
    if host.is_empty() {
                                                                                              
        return true;
    }
    let h = host.trim().to_ascii_lowercase();
                                                                    
    let name = if let Some(rest) = h.strip_prefix('[') {
        rest.split(']').next().unwrap_or("").to_string()
    } else {
        h.split(':').next().unwrap_or("").to_string()
    };
    name == "localhost" || name == "::1" || name == "0:0:0:0:0:0:0:1" || name.starts_with("127.")
}

fn constant_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

                                                                                              
                                  
pub fn start() {
    tauri::async_runtime::spawn(async {
        let listener = match TcpListener::bind(("127.0.0.1", 0)).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("bridge: could not bind loopback: {e}");
                return;
            }
        };
        let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);
        let token = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
        let _ = PORT.set(port);
        let _ = TOKEN.set(token.clone());
        let info = json!({"port": port, "token": token, "url": format!("http://127.0.0.1:{port}"), "pid": std::process::id()});
        let _ = crate::paths::write_atomic(&info_path(), serde_json::to_vec_pretty(&info).unwrap_or_default().as_slice());
        println!("bridge listening on http://127.0.0.1:{port}");
        loop {
            match listener.accept().await {
                Ok((sock, addr)) => {
                    if !addr.ip().is_loopback() {
                        continue;
                    }
                    tokio::spawn(async move {
                        let _ = tokio::time::timeout(CONN_TIMEOUT, serve(sock)).await;
                    });
                }
                Err(_) => tokio::time::sleep(Duration::from_millis(200)).await,
            }
        }
    });
}

pub fn shutdown() {
    let _ = std::fs::remove_file(info_path());
}

                                                           

fn read_info() -> Option<(u16, String)> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(info_path()).ok()?).ok()?;
    Some((v.get("port")?.as_u64()? as u16, v.get("token")?.as_str()?.to_string()))
}

fn post(port: u16, token: &str, method: &str, path: &str, body: &str) -> std::io::Result<(u16, String)> {
    use std::io::{Read, Write};
    let mut s = std::net::TcpStream::connect(("127.0.0.1", port))?;
    s.set_read_timeout(Some(Duration::from_secs(120)))?;
    let req = format!(
        "{method} {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    s.write_all(req.as_bytes())?;
    s.flush()?;
    let mut text = String::new();
    s.read_to_string(&mut text)?;
    let status = text
        .split_whitespace()
        .nth(1)
        .and_then(|c| c.parse::<u16>().ok())
        .unwrap_or(0);
    let body = text.split_once("\r\n\r\n").map(|(_, b)| b.to_string()).unwrap_or_default();
    Ok((status, body))
}

const USAGE: &str = "Wren CLI (talks to the running app over its local bridge)\n\
  wren say <text>\n\
  wren notify <title> [body]\n\
  wren point <x> <y> [label]\n\
  wren ask <question>              answered in the notch\n\
  wren ask --cursor <question>     answered in the bubble by the pointer\n\
  (pipe the output, for example `| Out-String`, to see the reply: Wren has no console)\n\
  wren remind <minutes> <text>\n\
  wren task-status\n\
  wren hit-test                    the overlay's clickable regions, read-only\n\
  wren snapshot <file> [--png] [--scale 0.5] [--quality 70] [--window overlay|quickbar|panel]\n\
                                   a picture of Wren's own layer, never the screen behind it\n\
  wren film <dir> [--every 250] [--for 45000] [--scale 0.5] [--png]\n\
                                   pictures at a fixed interval, named by their time in ms\n\
  wren bridge-info\n\
  wren quit\n\
\n\
Links, which anything on this machine can also hand to Windows:\n\
  wren wren://open                 Wren, where you left it\n\
  wren wren://settings             Wren, on settings\n\
  wren wren://panel/<page>         Wren, on a named page\n\
  wren wren://ask?q=<question>     the quick bar, with the question typed in\n\
  wren wren://chatgpt              the ChatGPT window, the one you sign into yourself\n\
  wren wren://panel/reset          throw the panel window away and build a fresh one\n\
\n\
The last one is the way out of a window that is up but shows nothing and will not close.\n\
The tray menu has it too, as \"Fix the frozen window\", for when a terminal is not to hand.\n";

                                                                                             
pub fn try_cli() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cmd = args.first()?.as_str();
    if cmd == "--help" || cmd == "-h" || cmd == "help" {
        println!("{USAGE}");
        return Some(0);
    }
                                                                                        
    if cmd.starts_with("wren://") {
        let (port, token) = read_info()?;
        let body = json!({"url": cmd}).to_string();
        return match post(port, &token, "POST", "/deeplink", &body) {
            Ok((200, _)) => Some(0),
                                                                                          
            _ => None,
        };
    }
    if !matches!(cmd, "say" | "notify" | "point" | "ask" | "remind" | "task-status" | "hit-test" | "bridge-info" | "quit" | "snapshot" | "film") {
        return None;
    }
    let Some((port, token)) = read_info() else {
        eprintln!("Wren is not running (no bridge.json in %APPDATA%\\Wren)");
        return Some(2);
    };
    if cmd == "snapshot" || cmd == "film" {
        return Some(picture_cli(cmd, &args[1..], port, &token));
    }
    if cmd == "bridge-info" {
        println!("{}", json!({"port": port, "token": token, "url": format!("http://127.0.0.1:{port}")}));
        return Some(0);
    }
    let rest: Vec<&str> = args[1..].iter().map(|s| s.as_str()).collect();
    let (method, path, body) = match cmd {
        "say" => ("POST", "/say", json!({"text": rest.join(" ")})),
        "notify" => ("POST", "/notify", json!({"title": rest.first().copied().unwrap_or("Wren"), "body": rest.get(1..).map(|r| r.join(" ")).unwrap_or_default()})),
        "point" => (
            "POST",
            "/point",
            json!({
                "x": rest.first().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0),
                "y": rest.get(1).and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0),
                "label": rest.get(2..).map(|r| r.join(" ")).unwrap_or_default()
            }),
        ),
        "ask" => match rest.first() {
            Some(&"--cursor") => ("POST", "/ask", json!({"text": rest[1..].join(" "), "timeout_ms": 120000, "at": "cursor"})),
            _ => ("POST", "/ask", json!({"text": rest.join(" "), "timeout_ms": 120000})),
        },
        "quit" => ("POST", "/quit", json!({})),
        "hit-test" => ("GET", "/hit-test", Value::Null),
        "remind" => (
            "POST",
            "/reminder",
            json!({"in_minutes": rest.first().and_then(|v| v.parse::<f64>().ok()).unwrap_or(5.0), "text": rest.get(1..).map(|r| r.join(" ")).unwrap_or_default()}),
        ),
        _ => ("GET", "/task-status", Value::Null),
    };
    let payload = if body.is_null() { String::new() } else { body.to_string() };
    match post(port, &token, method, path, &payload) {
        Ok((status, text)) => {
            println!("{text}");
            Some(if status == 200 { 0 } else { 1 })
        }
        Err(e) => {
            eprintln!("bridge call failed: {e}");
            Some(2)
        }
    }
}

                                                                    
#[derive(Debug, PartialEq)]
struct PictureArgs {
    path: String,
    png: bool,
    scale: f64,
    quality: u8,
    window: String,
    every_ms: u64,
    for_ms: u64,
}

fn picture_args(rest: &[String]) -> Result<PictureArgs, String> {
    let mut a = PictureArgs { path: String::new(), png: false, scale: 1.0, quality: 70, window: "overlay".into(), every_ms: 250, for_ms: 45_000 };
    let mut i = 0;
    while i < rest.len() {
        let flag = rest[i].as_str();
        let mut value = || -> Result<String, String> {
            i += 1;
            rest.get(i).cloned().ok_or_else(|| format!("{flag} needs a value"))
        };
        match flag {
            "--png" => a.png = true,
            "--scale" => a.scale = value()?.parse::<f64>().map_err(|_| "--scale takes a number from 0.05 to 1".to_string())?.clamp(0.05, 1.0),
            "--quality" => a.quality = value()?.parse::<u8>().map_err(|_| "--quality takes 1 to 100".to_string())?.clamp(1, 100),
            "--window" => a.window = value()?,
            "--every" => a.every_ms = value()?.parse::<u64>().map_err(|_| "--every takes milliseconds".to_string())?.clamp(50, 60_000),
            "--for" => a.for_ms = value()?.parse::<u64>().map_err(|_| "--for takes milliseconds".to_string())?.min(10 * 60_000),
            f if f.starts_with("--") => return Err(format!("unknown flag {f}")),
            p if a.path.is_empty() => a.path = p.to_string(),
            extra => return Err(format!("one path only, and {extra} is a second one")),
        }
        i += 1;
    }
    if a.path.is_empty() {
        return Err("say where to write it".into());
    }
    Ok(a)
}

                                                                                                  
                                                                                      
                                   
fn picture_cli(cmd: &str, rest: &[String], port: u16, token: &str) -> i32 {
    let a = match picture_args(rest) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("{e}");
            println!("{}", json!({"ok": false, "error": e}));
            return 1;
        }
    };
    let ask = json!({"window": a.window, "format": if a.png { "png" } else { "jpeg" }, "quality": a.quality, "scale": a.scale}).to_string();
    let one = || -> Result<(Vec<u8>, u64), String> {
        use base64::Engine;
        let (status, text) = post(port, token, "POST", "/snapshot", &ask).map_err(|e| format!("bridge call failed: {e}"))?;
        let v: Value = serde_json::from_str(&text).map_err(|_| format!("the app answered {status} with no JSON"))?;
        if status != 200 {
            return Err(v.get("error").and_then(Value::as_str).unwrap_or("no picture").to_string());
        }
        let data = v.get("data").and_then(Value::as_str).unwrap_or("");
        let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| format!("the picture did not decode: {e}"))?;
        Ok((bytes, v.get("ms").and_then(Value::as_u64).unwrap_or(0)))
    };
    if cmd == "snapshot" {
        return match one().and_then(|(b, ms)| std::fs::write(&a.path, &b).map(|_| (b.len(), ms)).map_err(|e| format!("could not write {}: {e}", a.path))) {
            Ok((n, ms)) => {
                println!("{}", json!({"ok": true, "path": a.path, "bytes": n, "ms": ms}));
                0
            }
            Err(e) => {
                println!("{}", json!({"ok": false, "error": e}));
                1
            }
        };
    }
    let dir = std::path::PathBuf::from(&a.path);
    if let Err(e) = std::fs::create_dir_all(&dir) {
        println!("{}", json!({"ok": false, "error": format!("could not make {}: {e}", a.path)}));
        return 1;
    }
    let ext = if a.png { "png" } else { "jpg" };
    let start = std::time::Instant::now();
    let (mut frames, mut failed, mut last_error) = (0u32, 0u32, String::new());
    let mut n = 0u64;
    loop {
        let due = Duration::from_millis(n * a.every_ms);
        if due.as_millis() as u64 > a.for_ms {
            break;
        }
        if let Some(wait) = due.checked_sub(start.elapsed()) {
            std::thread::sleep(wait);
        }
        let at = start.elapsed().as_millis();
        match one() {
            Ok((b, _)) => match std::fs::write(dir.join(format!("f{n:04}-{at:06}.{ext}")), &b) {
                Ok(()) => frames += 1,
                Err(e) => {
                    failed += 1;
                    last_error = e.to_string();
                }
            },
            Err(e) => {
                failed += 1;
                last_error = e;
            }
        }
        n += 1;
    }
    println!("{}", json!({"ok": frames > 0, "dir": a.path, "frames": frames, "failed": failed, "last_error": last_error, "every_ms": a.every_ms, "for_ms": a.for_ms, "took_ms": start.elapsed().as_millis() as u64}));
    if frames > 0 { 0 } else { 1 }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strs(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn picture_flags_read_as_written_and_refuse_what_they_cannot_mean() {
        let a = picture_args(&strs(&["C:\\x\\film", "--every", "200", "--for", "30000", "--scale", "0.5", "--png"])).unwrap();
        assert_eq!(a, PictureArgs { path: "C:\\x\\film".into(), png: true, scale: 0.5, quality: 70, window: "overlay".into(), every_ms: 200, for_ms: 30_000 });
        assert_eq!(picture_args(&strs(&["a.jpg", "--every", "1"])).unwrap().every_ms, 50, "no faster than 20 a second");
        assert!(picture_args(&strs(&[])).unwrap_err().contains("where to write"));
        assert!(picture_args(&strs(&["a.jpg", "b.jpg"])).unwrap_err().contains("second"));
        assert!(picture_args(&strs(&["a.jpg", "--scale"])).unwrap_err().contains("needs a value"));
        assert!(picture_args(&strs(&["a.jpg", "--fast"])).unwrap_err().contains("unknown flag"));
    }

                                                                                                
                                                                         
    #[test]
    fn the_token_is_long_random_hex_and_compared_whole() {
        let a = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
        let b = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
        assert_eq!(a.len(), 64, "two v4 uuids in hex is 64 characters");
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b, "two tokens in a row must not match");
        assert!(constant_eq(&a, &a));
        assert!(!constant_eq(&a, &b));
                                                                                                
        let mut near = a.clone();
        near.pop();
        near.push(if a.ends_with('0') { '1' } else { '0' });
        assert!(!constant_eq(&a, &near));
        assert!(!constant_eq(&a, ""));
        assert!(!constant_eq("", &a));
    }

                                                                                                
                                                                                   
    #[test]
    fn only_loopback_host_names_are_answered() {
        for good in ["", "127.0.0.1", "127.0.0.1:49152", "localhost", "LOCALHOST:8080", "[::1]:5000", "127.9.9.9"] {
            assert!(host_is_loopback(good), "{good:?} should be answered");
        }
        for bad in ["rebind.attacker.example", "wren.local", "attacker.example:49152", "0.0.0.0", "[::ffff:127.0.0.1]", "localhost.attacker.example"] {
            assert!(!host_is_loopback(bad), "{bad:?} must be refused");
        }
    }
}
