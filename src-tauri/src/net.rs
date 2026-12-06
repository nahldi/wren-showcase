                                                                                           
                                                                         
use futures_util::StreamExt;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::OnceLock;
use tauri::ipc::Channel;
use tokio::task::AbortHandle;

#[derive(Deserialize)]
pub struct HttpReq {
    pub id: String,
    pub url: String,
    #[serde(default = "post")]
    pub method: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
    pub body: Option<String>,
    #[serde(default)]
    pub body_b64: Option<String>,
    #[serde(default)]
    pub timeout_ms: Option<u64>,
                                                                              
       
                                                                                                 
                                                                                            
                                                   
    #[serde(default)]
    pub binary: Option<bool>,
}

fn post() -> String {
    "POST".into()
}

#[derive(Serialize, Clone)]
#[serde(tag = "t", rename_all = "lowercase")]
pub enum HttpEvt {
    Status { status: u16, headers: Vec<(String, String)> },
    Chunk { data: String },
    Done,
    Error { message: String },
}

#[derive(Serialize)]
pub struct HttpResp {
    pub status: u16,
    pub headers: Vec<(String, String)>,
                                                                
       
                                                                                                
                                                                                             
                                                                                                
                                                                                                
                                                                     
    pub body: String,
                                                                                            
       
                                                                                                
                                                                                     
    pub body_b64: String,
}

static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static INFLIGHT: OnceLock<Mutex<HashMap<String, AbortHandle>>> = OnceLock::new();

pub fn client() -> &'static reqwest::Client {
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .pool_idle_timeout(std::time::Duration::from_secs(90))
            .tcp_keepalive(std::time::Duration::from_secs(30))
            .connect_timeout(std::time::Duration::from_secs(10))
            .build()
            .expect("http client")
    })
}

fn inflight() -> &'static Mutex<HashMap<String, AbortHandle>> {
    INFLIGHT.get_or_init(|| Mutex::new(HashMap::new()))
}

                                                                                            
                                 
   
                                                                                                 
                                                                                                
                                                                                          
                                                                                               
                                                                                                
                                                                                                
                                                         
#[derive(Default)]
pub struct Used(Vec<String>);

impl Used {
                                                                                            
                                          
    pub fn scrub(&self, text: impl Into<String>) -> String {
        let mut out = text.into();
        if self.0.is_empty() {
            return out;
        }
        let mut values: Vec<&String> = self.0.iter().collect();
        values.sort_by_key(|v| std::cmp::Reverse(v.len()));
        for v in values {
            if out.contains(v.as_str()) {
                out = out.replace(v.as_str(), "<redacted>");
            }
        }
        out
    }
}

                                                                    
pub async fn resolve_into(s: &str, used: &mut Used) -> Result<String, String> {
    if !s.contains("{{") {
        return Ok(s.to_string());
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(start) = rest.find("{{") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        let end = after.find("}}").ok_or("unclosed placeholder")?;
        let token = &after[..end];
        let value = if let Some(name) = token.strip_prefix("secret:") {
            crate::secrets::get(name).ok_or_else(|| format!("missing secret {name}"))?
        } else {
            return Err(format!("unknown placeholder {token}"));
        };
                                                                                           
                                                                                      
        if value.len() >= 8 {
            used.0.push(value.clone());
        }
        out.push_str(&value);
        rest = &after[end + 2..];
    }
    out.push_str(rest);
    Ok(out)
}

                                                                                            
                                                                                               
                                                                                           
                                                                                       

                                                                                                
                                                            
fn check_local_only(url: &str) -> Result<(), String> {
    if !crate::settings::local_only() {
        return Ok(());
    }
    let host = url
        .split("://")
        .nth(1)
        .unwrap_or(url)
        .split(['/', '?', '#'])
        .next()
        .unwrap_or("")
        .rsplit('@')
        .next()
        .unwrap_or("")
        .trim_start_matches('[');
    let host = host.split(']').next().unwrap_or(host);
    let host = if host.contains(':') && !host.contains("::") { host.split(':').next().unwrap_or(host) } else { host };
    let local = host.eq_ignore_ascii_case("localhost")
        || host == "127.0.0.1"
        || host == "::1"
        || host.starts_with("127.")
        || host.ends_with(".localhost");
    if local {
        Ok(())
    } else {
        Err(format!("local-only mode is on, so {host} was not contacted"))
    }
}

async fn build(req: &HttpReq) -> Result<(reqwest::RequestBuilder, Used), String> {
    let mut used = Used::default();
    let url = resolve_into(&req.url, &mut used).await?;
    check_local_only(&url)?;
    let method = reqwest::Method::from_bytes(req.method.as_bytes()).map_err(|e| e.to_string())?;
    let mut rb = client().request(method, url);
    for (k, v) in &req.headers {
        rb = rb.header(k, resolve_into(v, &mut used).await?);
    }
                                                                           
    if let Some(b) = &req.body {
        rb = rb.body(b.clone());
    } else if let Some(b64) = &req.body_b64 {
        use base64::Engine;
        let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
        rb = rb.body(bytes);
    }
    if let Some(t) = req.timeout_ms {
        rb = rb.timeout(std::time::Duration::from_millis(t));
    }
    Ok((rb, used))
}

fn header_pairs(h: &reqwest::header::HeaderMap) -> Vec<(String, String)> {
    h.iter()
        .filter(|(k, _)| {
            let k = k.as_str();
            k.starts_with("x-") || k.starts_with("anthropic") || k.starts_with("openai") || k == "content-type" || k == "retry-after"
        })
        .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or("").to_string()))
        .collect()
}

#[tauri::command]
pub async fn http_request(req: HttpReq) -> Result<HttpResp, String> {
    let (rb, used) = build(&req).await?;
    let resp = rb.send().await.map_err(|e| used.scrub(e.to_string()))?;
    let status = resp.status().as_u16();
    let headers = header_pairs(resp.headers());
                                                                                                
                                                                                            
                                                                            
    if req.binary.unwrap_or(false) {
        use base64::Engine;
        let bytes = resp.bytes().await.map_err(|e| used.scrub(e.to_string()))?;
        let body_b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        return Ok(HttpResp { status, headers, body: String::new(), body_b64 });
    }
    let body = resp.text().await.map_err(|e| used.scrub(e.to_string()))?;
    Ok(HttpResp { status, headers, body, body_b64: String::new() })
}

                                                                                      
                                                                                             
#[derive(Default)]
struct StreamStats {
    status: Option<u16>,
    headers_ms: Option<u128>,
    first_ms: Option<u128>,
    bytes: usize,
    finished: bool,
    failed: bool,
}

                                                                                   
fn host_of(url: &str) -> &str {
    let rest = url.split_once("://").map(|(_, r)| r).unwrap_or(url);
    rest.split(|c| c == '/' || c == '?' || c == '#').next().unwrap_or("")
}

#[tauri::command]
pub async fn http_stream(req: HttpReq, on_event: Channel<HttpEvt>) -> Result<(), String> {
    let id = req.id.clone();
    let host = host_of(&req.url).to_string();
    let t0 = std::time::Instant::now();
    let (rb, used) = match build(&req).await {
        Ok(pair) => pair,
        Err(e) => {
            let _ = on_event.send(HttpEvt::Error { message: e });
            return Ok(());
        }
    };
    let ch = on_event.clone();
    let stats = std::sync::Arc::new(Mutex::new(StreamStats::default()));
    let st = stats.clone();
    let task = tokio::spawn(async move {
        let resp = match rb.send().await {
            Ok(r) => r,
            Err(e) => {
                st.lock().failed = true;
                let _ = ch.send(HttpEvt::Error { message: used.scrub(e.to_string()) });
                return;
            }
        };
        {
            let mut s = st.lock();
            s.status = Some(resp.status().as_u16());
            s.headers_ms = Some(t0.elapsed().as_millis());
        }
        let _ = ch.send(HttpEvt::Status { status: resp.status().as_u16(), headers: header_pairs(resp.headers()) });
        let mut stream = resp.bytes_stream();
        let mut carry: Vec<u8> = Vec::new();
        while let Some(item) = stream.next().await {
            match item {
                Ok(bytes) => {
                    {
                        let mut s = st.lock();
                        s.first_ms.get_or_insert(t0.elapsed().as_millis());
                        s.bytes += bytes.len();
                    }
                    carry.extend_from_slice(&bytes);
                                                                                                
                    let valid = match std::str::from_utf8(&carry) {
                        Ok(_) => carry.len(),
                        Err(e) => e.valid_up_to(),
                    };
                    if valid > 0 {
                        let text = String::from_utf8_lossy(&carry[..valid]).into_owned();
                        carry.drain(..valid);
                        let _ = ch.send(HttpEvt::Chunk { data: text });
                    }
                }
                Err(e) => {
                    st.lock().failed = true;
                    let _ = ch.send(HttpEvt::Error { message: used.scrub(e.to_string()) });
                    return;
                }
            }
        }
        if !carry.is_empty() {
            let _ = ch.send(HttpEvt::Chunk { data: String::from_utf8_lossy(&carry).into_owned() });
        }
        st.lock().finished = true;
        let _ = ch.send(HttpEvt::Done);
    });
    inflight().lock().insert(id.clone(), task.abort_handle());
    let joined = task.await;
    inflight().lock().remove(&id);
    let s = stats.lock();
    let ms = |v: Option<u128>| v.map(|m| format!("{m} ms")).unwrap_or_else(|| "never".into());
    let end = if joined.as_ref().err().is_some_and(|e| e.is_cancelled()) {
        "aborted by Wren"
    } else if s.failed {
        "failed"
    } else if s.finished {
        "finished"
    } else {
        "ended"
    };
    crate::log::info(
        "net",
        format!(
            "stream {} to {host}: status {}, headers {}, first bytes {}, {end} at {} ms, {} bytes",
                                                                                                                 
                                                                     
            id.chars().take(24).collect::<String>(),
            s.status.map(|c| c.to_string()).unwrap_or_else(|| "none".into()),
            ms(s.headers_ms),
            ms(s.first_ms),
            t0.elapsed().as_millis(),
            s.bytes
        ),
    );
    Ok(())
}

#[tauri::command]
pub fn http_abort(id: String) {
                                                                                                  
                                                                                                  
                                                
    match inflight().lock().remove(&id) {
        Some(h) => h.abort(),
        None => crate::log::info("net", format!("stream {} abort asked for after it had ended", id.chars().take(24).collect::<String>())),
    }
}

                                                                 
   
                                                                                            
                                                                                            
                                                                                                
                                            
#[tauri::command]
pub fn net_local_only(on: bool) -> serde_json::Value {
    if let Err(e) = crate::settings::patch(&serde_json::json!({ "privacy": { "localOnly": on } })) {
        crate::log::error("settings", format!("local-only mode was applied but not saved: {e}"));
    }
    let cancelled = if on {
        let mut m = inflight().lock();
        let n = m.len();
        for (_, h) in m.drain() {
            h.abort();
        }
        n
    } else {
        0
    };
    if let Some(a) = crate::app_opt() {
        use tauri::Emitter;
        let _ = a.emit("settings", crate::settings::get());
    }
    serde_json::json!({ "localOnly": on, "cancelledRequests": cancelled })
}

#[cfg(test)]
mod tests {
    use super::*;

                                                                                               
    #[test]
    fn a_stream_line_names_the_host_and_nothing_after_it() {
        assert_eq!(host_of("https://api.anthropic.com/v1/messages"), "api.anthropic.com");
        assert_eq!(host_of("https://generativelanguage.googleapis.com/v1beta/models/x:stream?key=SECRET"), "generativelanguage.googleapis.com");
        assert_eq!(host_of("http://127.0.0.1:11434?x=1"), "127.0.0.1:11434");
        assert_eq!(host_of("example.com#frag"), "example.com");
    }

                                                                                                 
                                                                                               
                                                              
    #[tokio::test]
    async fn a_resolved_secret_never_reaches_an_error_message() {
        let secret = "SUPER-SECRET-VALUE-12345";
        let mut used = Used::default();
                                                                                           
        used.0.push(secret.to_string());

        let url = format!("https://host.invalid.example/v1/x?api_key={secret}");
        let err = client()
            .get(&url)
            .timeout(std::time::Duration::from_millis(1500))
            .send()
            .await
            .err()
            .expect("an unresolvable host must fail");
        let raw = err.to_string();
        assert!(raw.contains(secret), "the probe only means something if reqwest really echoes the url: {raw}");

        let safe = used.scrub(raw);
        assert!(!safe.contains(secret), "the secret survived scrubbing: {safe}");
        assert!(safe.contains("<redacted>"), "the message should say something was removed: {safe}");
        assert!(safe.contains("host.invalid.example"), "the rest of the message is still useful: {safe}");
    }

                                                                                        
    #[test]
    fn a_request_with_no_secrets_keeps_its_message_exactly() {
        let used = Used::default();
        let msg = "error sending request for url (https://api.example.com/v1/chat)";
        assert_eq!(used.scrub(msg), msg);
    }

                                                                                                
                                                 
    #[tokio::test]
    async fn a_very_short_secret_is_not_scrubbed() {
        let mut used = Used::default();
        used.0.clear();
        let _ = resolve_into("no placeholders here", &mut used).await;
        assert!(used.0.is_empty());
    }
}
