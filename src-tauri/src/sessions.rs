                                                                                         
                                                                       
use parking_lot::Mutex;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone, Debug, Default)]
pub struct Session {
    pub kind: String,
    pub id: String,
    pub title: String,
    pub cwd: String,
    pub updated_ms: i64,
    pub last_prompt: String,
    pub path: String,
}

#[derive(Default, Clone)]
struct Scan {
    size: u64,
    title: String,
    ai_title: String,
    agent_name: String,
    cwd: String,
    last_prompt: String,
    session_id: String,
}

static CACHE: OnceLock<Mutex<HashMap<PathBuf, Scan>>> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<PathBuf, Scan>> {
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn mtime_ms(p: &Path) -> i64 {
    std::fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn str_field(line: &str, key: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(line).ok()?;
    v.get(key).and_then(|x| x.as_str()).map(String::from)
}

                                                                                          
                                        
const SCAN_HEAD_BYTES: u64 = 256 * 1024;
                                                                                                                     



const SCAN_TAIL_BYTES: u64 = 768 * 1024;

                                                                                              
                           
fn read_span(f: &mut std::fs::File, from: u64, len: u64) -> String {
    let _ = f.seek(SeekFrom::Start(from));
    let mut buf = Vec::new();
    let _ = f.take(len).read_to_end(&mut buf);
    String::from_utf8_lossy(&buf).into_owned()
}

                                                                                               
                                                             
fn absorb(s: &mut Scan, text: &str) {
    for line in text.lines() {
        if line.contains("\"customTitle\"") {
            if let Some(t) = str_field(line, "customTitle") {
                s.title = t;
            }
        } else if line.contains("\"aiTitle\"") {
            if let Some(t) = str_field(line, "aiTitle") {
                s.ai_title = t;
            }
        } else if line.contains("\"agentName\"") && line.len() < 2000 {
            if let Some(t) = str_field(line, "agentName") {
                s.agent_name = t;
            }
        } else if line.contains("\"lastPrompt\"") {
            if let Some(t) = str_field(line, "lastPrompt") {
                s.last_prompt = t.chars().take(160).collect();
            }
        }
        if s.cwd.is_empty() && line.contains("\"cwd\"") {
            if let Some(c) = str_field(line, "cwd") {
                s.cwd = c;
            }
        }
        if s.session_id.is_empty() && line.contains("\"sessionId\"") {
            if let Some(c) = str_field(line, "sessionId") {
                s.session_id = c;
            }
        }
    }
}

                                                                                                                                                                                                                                                                         







fn scan_claude(path: &Path) -> Scan {
    let size = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let mut s = cache().lock().get(path).cloned().unwrap_or_default();
    if s.size == size {
        return s;
    }
    let start = if s.size < size { s.size } else { 0 };
    if start == 0 {
        s = Scan::default();
    }
    if let Ok(mut f) = std::fs::File::open(path) {
        if start == 0 && size > SCAN_HEAD_BYTES + SCAN_TAIL_BYTES {
            absorb(&mut s, &read_span(&mut f, 0, SCAN_HEAD_BYTES));
            absorb(&mut s, &read_span(&mut f, size - SCAN_TAIL_BYTES, SCAN_TAIL_BYTES));
        } else if size - start > SCAN_HEAD_BYTES + SCAN_TAIL_BYTES {
                                                                                                
            absorb(&mut s, &read_span(&mut f, size - SCAN_TAIL_BYTES, SCAN_TAIL_BYTES));
        } else {
            absorb(&mut s, &read_span(&mut f, start, size - start));
        }
    }
    s.size = size;
    cache().lock().insert(path.to_path_buf(), s.clone());
    s
}

pub fn claude_sessions(limit: usize) -> Vec<Session> {
    let root = crate::paths::home_dir().join(".claude").join("projects");
    let mut files: Vec<(PathBuf, i64)> = Vec::new();
    if let Ok(dirs) = std::fs::read_dir(&root) {
        for d in dirs.flatten() {
            if let Ok(entries) = std::fs::read_dir(d.path()) {
                for e in entries.flatten() {
                    let p = e.path();
                    if p.extension().and_then(|x| x.to_str()) == Some("jsonl") {
                        let m = mtime_ms(&p);
                        files.push((p, m));
                    }
                }
            }
        }
    }
    files.sort_by(|a, b| b.1.cmp(&a.1));
    files
        .into_iter()
        .take(limit)
        .map(|(p, m)| {
            let s = scan_claude(&p);
            let id = if s.session_id.is_empty() {
                p.file_stem().map(|x| x.to_string_lossy().into_owned()).unwrap_or_default()
            } else {
                s.session_id.clone()
            };
            let title = [&s.title, &s.agent_name, &s.ai_title, &s.last_prompt]
                .into_iter()
                .find(|t| !t.is_empty())
                .cloned()
                .unwrap_or_else(|| "Untitled session".into());
            Session { kind: "claude".into(), id, title, cwd: s.cwd, updated_ms: m, last_prompt: s.last_prompt, path: p.to_string_lossy().into_owned() }
        })
        .collect()
}

fn codex_home() -> PathBuf {
    std::env::var_os("CODEX_HOME").map(PathBuf::from).unwrap_or_else(|| crate::paths::home_dir().join(".codex"))
}

fn find_rollout(id: &str) -> Option<PathBuf> {
    let root = codex_home().join("sessions");
    let mut stack = vec![root];
    while let Some(dir) = stack.pop() {
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    stack.push(p);
                } else if p.file_name().and_then(|n| n.to_str()).map(|n| n.ends_with(&format!("{id}.jsonl"))).unwrap_or(false) {
                    return Some(p);
                }
            }
        }
    }
    None
}

                                                                    
fn rollout_files() -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut stack = vec![codex_home().join("sessions")];
    while let Some(dir) = stack.pop() {
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    stack.push(p);
                } else {
                    found.push(p);
                }
            }
        }
    }
    found
}

                                                                                               
                                              
fn rollout_among(files: &[PathBuf], id: &str) -> Option<PathBuf> {
    let end = format!("{id}.jsonl");
    files.iter().find(|p| p.file_name().and_then(|n| n.to_str()).map(|n| n.ends_with(&end)).unwrap_or(false)).cloned()
}

static CODEX_PATHS: OnceLock<Mutex<HashMap<String, (PathBuf, String)>>> = OnceLock::new();

pub fn codex_sessions(limit: usize) -> Vec<Session> {
    let idx = codex_home().join("session_index.jsonl");
    let text = std::fs::read_to_string(&idx).unwrap_or_default();
    let mut latest: HashMap<String, (String, String)> = HashMap::new();
    for line in text.lines() {
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
            let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
            if id.is_empty() {
                continue;
            }
            let name = v.get("thread_name").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let at = v.get("updated_at").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let e = latest.entry(id).or_default();
            if at >= e.1 {
                *e = (name, at);
            }
        }
    }
    let mut rows: Vec<(String, String, String)> = latest.into_iter().map(|(id, (n, at))| (id, n, at)).collect();
    rows.sort_by(|a, b| b.2.cmp(&a.2));
    let paths = CODEX_PATHS.get_or_init(|| Mutex::new(HashMap::new()));
                                                                                                                                                                                     



    let mut walked: Option<Vec<PathBuf>> = None;
    rows.into_iter()
        .take(limit)
        .map(|(id, name, _)| {
            let known = paths.lock().get(&id).cloned();
            let (path, cwd) = match known {
                Some(k) => k,
                None => {
                    let p = rollout_among(walked.get_or_insert_with(rollout_files), &id).unwrap_or_default();
                    let mut cwd = String::new();
                    if let Ok(f) = std::fs::File::open(&p) {
                        let mut first = String::new();
                        let _ = std::io::BufRead::read_line(&mut std::io::BufReader::new(f), &mut first);
                        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&first) {
                            cwd = v.pointer("/payload/cwd").and_then(|x| x.as_str()).unwrap_or("").to_string();
                        }
                    }
                    paths.lock().insert(id.clone(), (p.clone(), cwd.clone()));
                    (p, cwd)
                }
            };
            Session {
                kind: "codex".into(),
                id,
                title: if name.is_empty() { "Untitled thread".into() } else { name },
                cwd,
                updated_ms: mtime_ms(&path),
                last_prompt: String::new(),
                path: path.to_string_lossy().into_owned(),
            }
        })
        .collect()
}

                                                     
   
                                                                                       
                                                                                            
                                                                                             
          
   
                                                                                              
                                                                                           
                                 
#[tauri::command(async)]
pub fn sessions_list(limit: Option<usize>) -> Result<Vec<Session>, String> {
    let limit = limit.unwrap_or(40);
    let mut all = Vec::new();
    if crate::settings::read_bool("sessions.claudeEnabled", true) {
        let root = crate::paths::home_dir().join(".claude").join("projects");
        match std::fs::metadata(&root) {
            Ok(_) => all.extend(claude_sessions(limit)),
            Err(e) if crate::paths::is_absent(&e) => {}
            Err(e) => return Err(format!("could not read {}: {e}", root.display())),
        }
    }
    if crate::settings::read_bool("sessions.codexEnabled", true) {
        let root = codex_home();
        match std::fs::metadata(&root) {
            Ok(_) => all.extend(codex_sessions(limit)),
            Err(e) if crate::paths::is_absent(&e) => {}
            Err(e) => return Err(format!("could not read {}: {e}", root.display())),
        }
    }
    all.sort_by(|a, b| b.updated_ms.cmp(&a.updated_ms));
    all.truncate(limit);
    Ok(all)
}

                                                                                     
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct SessionMsg {
    pub role: String,
    pub text: String,
    pub at_ms: i64,
}

                                                                                                
                                                                                              
                                      
const TAIL_BYTES: u64 = 4 * 1024 * 1024;
                                                                               
const MSG_CHARS: usize = 2000;

                                                                                                                                 










#[tauri::command(async)]
pub fn sessions_tail(kind: String, id: String, turns: Option<usize>) -> Result<Vec<SessionMsg>, String> {
    let turns = turns.unwrap_or(6).clamp(1, 20);
    let Some(path) = transcript_path(&kind, &id) else { return Ok(Vec::new()) };
    let text = match read_tail(&path, TAIL_BYTES) {
        Ok(t) => t,
        Err(e) if crate::paths::is_absent(&e) => return Ok(Vec::new()),
        Err(e) => return Err(format!("could not read {}: {e}", path.display())),
    };
    let msgs = if kind == "codex" { codex_messages(&text) } else { claude_messages(&text) };
    Ok(last_exchanges(msgs, turns))
}

                                                                                           
                                                                         
fn transcript_path(kind: &str, id: &str) -> Option<PathBuf> {
    if id.is_empty() || id.contains(['/', '\\']) || id.contains("..") {
        return None;
    }
    if kind == "codex" {
        if let Some((p, _)) = CODEX_PATHS.get().and_then(|m| m.lock().get(id).cloned()) {
            if p.is_file() {
                return Some(p);
            }
        }
        return find_rollout(id);
    }
    let root = crate::paths::home_dir().join(".claude").join("projects");
    if let Ok(dirs) = std::fs::read_dir(&root) {
        for d in dirs.flatten() {
            let p = d.path().join(format!("{id}.jsonl"));
            if p.is_file() {
                return Some(p);
            }
        }
    }
    claude_sessions(400).into_iter().find(|s| s.id == id).map(|s| PathBuf::from(s.path)).filter(|p| p.is_file())
}

                                                                    
fn read_tail(path: &Path, bytes: u64) -> std::io::Result<String> {
    let mut f = std::fs::File::open(path)?;
    let len = f.metadata()?.len();
    let start = len.saturating_sub(bytes);
    f.seek(SeekFrom::Start(start))?;
    let mut buf = Vec::new();
    f.take(bytes).read_to_end(&mut buf)?;
    let text = String::from_utf8_lossy(&buf).into_owned();
                                                                                 
    Ok(if start > 0 { text.split_once('\n').map(|(_, rest)| rest.to_string()).unwrap_or_default() } else { text })
}

                                                                                            
                                                                 
fn is_injected(t: &str) -> bool {
    let t = t.trim_start();
    t.starts_with('<') && t[1..].chars().next().is_some_and(|c| c.is_ascii_alphabetic())
}

fn clip(t: &str) -> String {
    let t = t.trim();
    if t.chars().count() <= MSG_CHARS {
        return t.to_string();
    }
    let mut s: String = t.chars().take(MSG_CHARS).collect();
    s.push('\u{2026}');
    s
}

                                                                                             
                                                                                             
                                                                           
                                                             
fn clip_tail(t: &str) -> String {
    let t = t.trim();
    let n = t.chars().count();
    if n <= MSG_CHARS {
        return t.to_string();
    }
    let tail: String = t.chars().skip(n - MSG_CHARS).collect();
    let window: String = tail.chars().take(400).collect();
    let start = [window.find('\n').map(|i| i + 1), window.find(". ").map(|i| i + 2), window.find("? ").map(|i| i + 2), window.find("! ").map(|i| i + 2)]
        .into_iter()
        .flatten()
        .min()
        .unwrap_or(0);
    let mut s = String::from('\u{2026}');
    s.push_str(tail[start..].trim_start());
    s
}

                                                                                             
                                                                                            
                                                                                                
                                                                         
fn push_msg(out: &mut Vec<SessionMsg>, role: &str, text: &str, at_ms: i64) {
    let text = text.trim();
    if text.is_empty() || is_injected(text) {
        return;
    }
    if let Some(last) = out.last_mut() {
        if last.role == role && role == "assistant" {
            last.text.push_str("\n\n");
            last.text.push_str(text);
            last.at_ms = last.at_ms.max(at_ms);
            return;
        }
    }
    out.push(SessionMsg { role: role.to_string(), text: text.to_string(), at_ms });
}

                                                                                               
fn clipped(out: Vec<SessionMsg>) -> Vec<SessionMsg> {
    out.into_iter()
        .map(|mut m| {
            m.text = if m.role == "assistant" { clip_tail(&m.text) } else { clip(&m.text) };
            m
        })
        .collect()
}

fn claude_messages(text: &str) -> Vec<SessionMsg> {
    let mut out = Vec::new();
    for line in text.lines() {
                                                                                    
        if !(line.contains("\"type\":\"user\"") || line.contains("\"type\":\"assistant\"")) {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else { continue };
        let kind = v.get("type").and_then(|x| x.as_str()).unwrap_or("");
        if kind != "user" && kind != "assistant" {
            continue;
        }
        if v.get("isSidechain").and_then(|x| x.as_bool()).unwrap_or(false) || v.get("isMeta").and_then(|x| x.as_bool()).unwrap_or(false) {
            continue;
        }
        let at = v.get("timestamp").and_then(|x| x.as_str()).map(iso_ms).unwrap_or(0);
        let Some(content) = v.pointer("/message/content") else { continue };
        let mut parts: Vec<&str> = Vec::new();
        match content {
            serde_json::Value::String(s) => parts.push(s),
            serde_json::Value::Array(a) => {
                for p in a {
                    if p.get("type").and_then(|x| x.as_str()) == Some("text") {
                        if let Some(t) = p.get("text").and_then(|x| x.as_str()) {
                            parts.push(t);
                        }
                    }
                }
            }
            _ => {}
        }
        for t in parts {
            push_msg(&mut out, kind, t, at);
        }
    }
    clipped(out)
}

fn codex_messages(text: &str) -> Vec<SessionMsg> {
    let mut out = Vec::new();
    for line in text.lines() {
                                                                                                                               




        if line.contains("\"turn_aborted\"") {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                if v.pointer("/payload/type").and_then(|x| x.as_str()) == Some("turn_aborted") {
                    let at = v.get("timestamp").and_then(|x| x.as_str()).map(iso_ms).unwrap_or(0);
                    let reason = v.pointer("/payload/reason").and_then(|x| x.as_str()).unwrap_or("no reason given");
                    let said = if reason == "interrupted" {
                        "Stopped before it finished.".to_string()
                    } else {
                        format!("Error: the turn ended early ({reason}).")
                    };
                                                                                                
                                   
                    push_msg(&mut out, "assistant", &said, at);
                }
            }
            continue;
        }
        if !line.contains("\"response_item\"") || !line.contains("\"message\"") {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else { continue };
        if v.get("type").and_then(|x| x.as_str()) != Some("response_item") || v.pointer("/payload/type").and_then(|x| x.as_str()) != Some("message") {
            continue;
        }
                                                                                               
        let role = v.pointer("/payload/role").and_then(|x| x.as_str()).unwrap_or("");
        if role != "user" && role != "assistant" {
            continue;
        }
        let at = v.get("timestamp").and_then(|x| x.as_str()).map(iso_ms).unwrap_or(0);
        if let Some(a) = v.pointer("/payload/content").and_then(|x| x.as_array()) {
            for p in a {
                if let Some(t) = p.get("text").and_then(|x| x.as_str()) {
                    push_msg(&mut out, role, t, at);
                }
            }
        }
    }
    clipped(out)
}

                                                                                             
                                     
fn last_exchanges(msgs: Vec<SessionMsg>, turns: usize) -> Vec<SessionMsg> {
    let mut seen = 0;
    let mut from = 0;
    for (i, m) in msgs.iter().enumerate().rev() {
        if m.role == "user" {
            seen += 1;
            from = i;
            if seen == turns {
                break;
            }
        }
    }
    if seen == 0 {
                                                                                  
        let n = msgs.len();
        return msgs.into_iter().skip(n.saturating_sub(turns)).collect();
    }
    msgs.into_iter().skip(from).collect()
}

                                                                                      
                                                       
fn iso_ms(s: &str) -> i64 {
    let b = s.as_bytes();
    if b.len() < 19 || b[4] != b'-' || b[7] != b'-' || (b[10] != b'T' && b[10] != b' ') || b[13] != b':' || b[16] != b':' {
        return 0;
    }
    let n = |r: std::ops::Range<usize>| s.get(r).and_then(|x| x.parse::<i64>().ok());
    let (Some(y), Some(mo), Some(d), Some(h), Some(mi), Some(se)) = (n(0..4), n(5..7), n(8..10), n(11..13), n(14..16), n(17..19)) else { return 0 };
    let mut rest = &s[19..];
    let mut ms = 0i64;
    if let Some(frac) = rest.strip_prefix('.') {
        let digits: String = frac.chars().take_while(|c| c.is_ascii_digit()).collect();
        rest = &frac[digits.len()..];
        ms = format!("{:0<3}", &digits[..digits.len().min(3)]).parse().unwrap_or(0);
    }
    let offset_min = match rest.as_bytes().first() {
        Some(b'+') | Some(b'-') if rest.len() >= 6 => {
            let sign = if rest.starts_with('-') { -1 } else { 1 };
            sign * (rest[1..3].parse::<i64>().unwrap_or(0) * 60 + rest[4..6].parse::<i64>().unwrap_or(0))
        }
        _ => 0,
    };
                                                            
    let yy = if mo <= 2 { y - 1 } else { y };
    let era = yy.div_euclid(400);
    let yoe = yy - era * 400;
    let mp = (mo + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    ((days * 86400 + h * 3600 + mi * 60 + se - offset_min * 60) * 1000) + ms
}

#[cfg(test)]
mod tail_tests {
    use super::*;

    #[test]
    fn iso_times_read_as_epoch_milliseconds() {
        assert_eq!(iso_ms("1970-01-01T00:00:00Z"), 0);
        assert_eq!(iso_ms("2026-10-31T23:01:02.123Z"), 1_793_487_662_123);
        assert_eq!(iso_ms("2026-10-31T18:01:02.123-05:00"), 1_793_487_662_123);
        assert_eq!(iso_ms("not a time"), 0);
    }

    #[test]
    fn a_claude_transcript_keeps_only_the_conversation() {
        let text = [
            r#"{"type":"user","message":{"role":"user","content":"Fix the notch"},"timestamp":"2026-10-31T23:00:00Z"}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"thinking","thinking":""},{"type":"text","text":"Looking at it."}]},"timestamp":"2026-10-31T23:00:01Z"}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"Read","input":{}}]},"timestamp":"2026-10-31T23:00:02Z"}"#,
            r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","content":"file text"}]},"timestamp":"2026-10-31T23:00:03Z"}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Done."}]},"timestamp":"2026-10-31T23:00:04Z"}"#,
            r#"{"type":"user","message":{"role":"user","content":"<command-name>/clear</command-name>"},"timestamp":"2026-10-31T23:00:05Z"}"#,
            r#"{"type":"user","isSidechain":true,"message":{"role":"user","content":"a subagent's brief"},"timestamp":"2026-10-31T23:00:06Z"}"#,
            r#"{"type":"last-prompt","lastPrompt":"Fix the notch"}"#,
        ]
        .join("\n");
        let m = claude_messages(&text);
        assert_eq!(m.len(), 2, "{m:?}");
        assert_eq!((m[0].role.as_str(), m[0].text.as_str()), ("user", "Fix the notch"));
                                                                                             
        assert_eq!((m[1].role.as_str(), m[1].text.as_str()), ("assistant", "Looking at it.\n\nDone."));
    }

    #[test]
    fn a_codex_rollout_keeps_only_the_conversation() {
        let text = [
            r#"{"timestamp":"2026-10-28T15:06:14Z","type":"response_item","payload":{"type":"message","role":"developer","content":[{"type":"input_text","text":"harness rules"}]}}"#,
            r#"{"timestamp":"2026-10-28T15:06:15Z","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"<environment_context>cwd</environment_context>"}]}}"#,
            r#"{"timestamp":"2026-10-28T15:06:16Z","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"Improve the card"}]}}"#,
            r#"{"timestamp":"2026-10-28T15:06:17Z","type":"response_item","payload":{"type":"reasoning"}}"#,
            r#"{"timestamp":"2026-10-28T15:06:18Z","type":"event_msg","payload":{"type":"agent_message","message":"Improved it."}}"#,
            r#"{"timestamp":"2026-10-28T15:06:19Z","type":"response_item","payload":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Improved it."}]}}"#,
        ]
        .join("\n");
        let m = codex_messages(&text);
        assert_eq!(m.iter().map(|x| (x.role.as_str(), x.text.as_str())).collect::<Vec<_>>(), vec![("user", "Improve the card"), ("assistant", "Improved it.")]);
    }

    #[test]
    fn the_last_exchanges_start_at_a_question() {
        let mk = |r: &str, t: &str| SessionMsg { role: r.into(), text: t.into(), at_ms: 0 };
        let all = vec![mk("user", "a"), mk("assistant", "1"), mk("user", "b"), mk("assistant", "2"), mk("user", "c"), mk("assistant", "3")];
        let two = last_exchanges(all.clone(), 2);
        assert_eq!(two.iter().map(|m| m.text.as_str()).collect::<Vec<_>>(), vec!["b", "2", "c", "3"]);
        assert_eq!(last_exchanges(all.clone(), 10).len(), 6);
        assert_eq!(last_exchanges(vec![mk("assistant", "x"), mk("assistant", "y")], 1).len(), 1);
    }

    #[test]
    fn a_long_message_is_cut_on_a_character() {
        let long = "\u{e9}".repeat(MSG_CHARS + 50);
        let c = clip(&long);
        assert_eq!(c.chars().count(), MSG_CHARS + 1);
        assert!(c.ends_with('\u{2026}'));
    }

                                                                               
    #[test]
    fn a_long_reply_keeps_its_final_answer() {
        let narration = "Reading the file. ".repeat(200);
        let line = |t: &str| format!(r#"{{"type":"assistant","message":{{"role":"assistant","content":[{{"type":"text","text":"{t}"}}]}},"timestamp":"2026-11-12T23:00:00Z"}}"#);
        let text = [
            r#"{"type":"user","message":{"role":"user","content":"Why is it slow?"},"timestamp":"2026-11-12T22:59:00Z"}"#.to_string(),
            line(&narration),
            line("The answer: the cache was cold."),
        ]
        .join("\n");
        let m = claude_messages(&text);
        assert_eq!(m.len(), 2, "{m:?}");
        assert!(m[1].text.ends_with("The answer: the cache was cold."), "the final answer was dropped");
                                                                                           
        assert!(m[1].text.starts_with("\u{2026}Reading the file."), "{}", &m[1].text[..60]);
        assert!(m[1].text.chars().count() <= MSG_CHARS + 1);
                                                 
        assert_eq!(m[0].text, "Why is it slow?");
    }

                                                                               
    #[test]
    fn a_codex_turn_that_ended_early_says_so() {
        let text = [
            r#"{"timestamp":"2026-11-05T03:57:50Z","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"Build it"}]}}"#,
            r#"{"timestamp":"2026-11-05T03:57:55Z","type":"response_item","payload":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Building."}]}}"#,
            r#"{"timestamp":"2026-11-05T03:58:04.978Z","type":"event_msg","payload":{"type":"turn_aborted","turn_id":"t1","reason":"interrupted","duration_ms":14530}}"#,
            r#"{"timestamp":"2026-11-05T03:59:00Z","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"Again"}]}}"#,
            r#"{"timestamp":"2026-11-05T03:59:09Z","type":"event_msg","payload":{"type":"turn_aborted","turn_id":"t2","reason":"model_error"}}"#,
        ]
        .join("\n");
        let m = codex_messages(&text);
        let got: Vec<_> = m.iter().map(|x| (x.role.as_str(), x.text.as_str())).collect();
        assert_eq!(
            got,
            vec![
                ("user", "Build it"),
                ("assistant", "Building.\n\nStopped before it finished."),
                ("user", "Again"),
                ("assistant", "Error: the turn ended early (model_error)."),
            ]
        );
    }

    #[test]
    fn an_id_cannot_walk_out_of_the_transcript_folders() {
        assert!(transcript_path("claude", "../../secrets").is_none());
        assert!(transcript_path("claude", "a\\b").is_none());
        assert!(transcript_path("codex", "").is_none());
    }
}

fn tail(path: &Path, bytes: u64) -> String {
    let Ok(mut f) = std::fs::File::open(path) else { return String::new() };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let _ = f.seek(SeekFrom::Start(len.saturating_sub(bytes)));
    let mut buf = Vec::new();
    let _ = f.read_to_end(&mut buf);
    String::from_utf8_lossy(&buf).into_owned()
}

fn turn_finished(kind: &str, path: &Path) -> bool {
    let t = tail(path, 24 * 1024);
    let lines: Vec<&str> = t.lines().filter(|l| l.starts_with('{')).collect();
    match kind {
        "claude" => lines
            .iter()
            .rev()
            .take(8)
            .find(|l| l.contains("\"type\":\"assistant\""))
            .map(|l| l.contains("\"stop_reason\":\"end_turn\""))
            .unwrap_or(false),
        _ => lines.iter().rev().take(10).any(|l| l.contains("\"task_complete\"") || l.contains("\"turn_complete\"")),
    }
}

#[derive(Serialize, Clone)]
struct Finished {
    kind: String,
    id: String,
    title: String,
    cwd: String,
}

                                                                                                                                                                                                                  







const AT_WORK_MS: i64 = 3 * 60_000;

                                                                                                 
                                                                                                
                                  
pub fn newly_at_work(before: &HashSet<String>, now: &HashSet<String>) -> bool {
    now.iter().any(|k| !before.contains(k))
}

#[cfg(test)]
mod at_work_tests {
    use super::newly_at_work;
    use std::collections::HashSet;

    fn set(keys: &[&str]) -> HashSet<String> {
        keys.iter().map(|k| k.to_string()).collect()
    }

    #[test]
    fn only_a_session_that_was_not_at_work_before_is_news() {
        assert!(newly_at_work(&set(&["claude:a"]), &set(&["claude:a", "codex:b"])));
        assert!(newly_at_work(&set(&[]), &set(&["claude:a"])));
                                                                       
        assert!(!newly_at_work(&set(&["claude:a", "codex:b"]), &set(&["claude:a", "codex:b"])));
        assert!(!newly_at_work(&set(&["claude:a", "codex:b"]), &set(&["codex:b"])));
        assert!(!newly_at_work(&set(&["claude:a"]), &set(&[])));
                                                                
        assert!(newly_at_work(&set(&["claude:a"]), &set(&["claude:c"])));
                                                                   
        assert!(newly_at_work(&set(&["claude:a"]), &set(&["codex:a"])));
    }
}

pub fn start_watcher(app: AppHandle) {
    const FAST: Duration = Duration::from_secs(4);
    const SLOW: Duration = Duration::from_secs(30);
                                                                                               
                                                                                       
    const REFRESH: Duration = Duration::from_secs(15);

    std::thread::Builder::new()
        .name("dth-sessions".into())
        .spawn(move || {
            let mut tracked: Vec<Session> = Vec::new();
            let mut last_refresh = Instant::now() - REFRESH;
            let mut seen: HashMap<String, (i64, u64)> = HashMap::new();
            let mut announced: HashMap<String, i64> = HashMap::new();
                                                                                      
            let mut checked: HashMap<String, (i64, u64)> = HashMap::new();
                                                                                   
            let mut was_at_work: Option<HashSet<String>> = None;
            let mut nap = FAST;
            loop {
                std::thread::sleep(nap);
                if crate::stopping() {
                    return;
                }
                                                                                                
                                                                                        
                let announce = crate::settings::read_bool("sessions.announceFinished", true);
                let now =SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
                if last_refresh.elapsed() >= REFRESH {
                    last_refresh = Instant::now();
                    let mut all = claude_sessions(10);
                    all.extend(codex_sessions(10));
                                                                                       
                    tracked = all.into_iter().filter(|s| now - s.updated_ms < 30 * 60_000 && !s.path.is_empty()).collect();
                                                                                                                                                                                                                      






                    let at_work: HashSet<String> =
                        tracked.iter().filter(|s| now - s.updated_ms < AT_WORK_MS).map(|s| format!("{}:{}", s.kind, s.id)).collect();
                    if let Some(before) = &was_at_work {
                        if newly_at_work(before, &at_work) {
                            let _ = app.emit("sessions:changed", ());
                            crate::log::info("sessions", "a session newly at work: the page is told to read its list");
                        }
                    }
                    was_at_work = Some(at_work);
                }
                if !announce {
                    nap = SLOW;
                    continue;
                }
                let mut active = false;
                for s in tracked.iter() {
                    let p = PathBuf::from(&s.path);
                    let Ok(meta) = std::fs::metadata(&p) else { continue };
                    let size = meta.len();
                    let updated = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0);
                    let key = format!("{}:{}", s.kind, s.id);
                    let prev = seen.insert(key.clone(), (updated, size));
                    let quiet_ms = now - updated;
                    if quiet_ms < 3 * 60_000 {
                        active = true;
                    }
                    match prev {
                        Some((prev_updated, prev_size)) => {
                            let grew = size > prev_size || updated > prev_updated;
                            let fresh = announced.get(&key).map(|a| updated > *a).unwrap_or(true);
                                                                                               
                                                                                             
                                                                                             
                                                                            
                            let unchanged_since_check = checked.get(&key) == Some(&(updated, size));
                            if !grew && fresh && !unchanged_since_check && (6_000..10 * 60_000).contains(&quiet_ms) {
                                checked.insert(key.clone(), (updated, size));
                                if turn_finished(&s.kind, &p) {
                                    announced.insert(key.clone(), updated);
                                    let _ = app.emit(
                                        "sessions:finished",
                                        Finished { kind: s.kind.clone(), id: s.id.clone(), title: s.title.clone(), cwd: s.cwd.clone() },
                                    );
                                                                                                 
                                                                                             
                                                                                              
                                                                                                
                                                                                                
                                                                                      
                                    crate::log::info("sessions", format!("a session finished and Wren is announcing it: {} {}", s.kind, s.title));
                                }
                            }
                        }
                                                                                                
                        None => {
                            announced.insert(key, updated);
                        }
                    }
                }
                nap = if active { FAST } else { SLOW };
            }
        })
        .expect("spawn sessions watcher");
}

#[cfg(test)]
mod scan_tests {
    use super::*;
    use std::io::Write;

                                                                                        
    fn transcript(name: &str, head: &str, middle_mb: usize, tail: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("wren-scan-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("t.jsonl");
        let mut f = std::fs::File::create(&p).unwrap();
        f.write_all(head.as_bytes()).unwrap();
        let filler = format!("{{\"type\":\"assistant\",\"text\":\"{}\"}}\n", "x".repeat(1000));
        for _ in 0..(middle_mb * 1024) {
            f.write_all(filler.as_bytes()).unwrap();
        }
        f.write_all(tail.as_bytes()).unwrap();
        p
    }

    fn remove(p: &Path) {
        let _ = std::fs::remove_file(p);
        if let Some(d) = p.parent() {
            let _ = std::fs::remove_dir(d);
        }
    }

    const HEAD: &str = "{\"type\":\"user\",\"cwd\":\"C:\\\\work\\\\site\",\"sessionId\":\"abc-1\"}\n{\"type\":\"custom-title\",\"customTitle\":\"First name\"}\n";

    #[test]
    fn a_large_transcript_seen_for_the_first_time_is_read_at_its_two_ends() {
                                                                             
        let p = transcript("ends", HEAD, 6, "{\"type\":\"custom-title\",\"customTitle\":\"Newest name\"}\n{\"type\":\"last-prompt\",\"lastPrompt\":\"the last thing asked\"}\n");
        let s = scan_claude(&p);
        assert_eq!(s.cwd, "C:\\work\\site");
        assert_eq!(s.session_id, "abc-1");
        assert_eq!(s.title, "Newest name", "the end of the transcript was not read");
        assert_eq!(s.last_prompt, "the last thing asked");
        assert_eq!(s.size, std::fs::metadata(&p).unwrap().len());
        remove(&p);
    }

    #[test]
    fn what_is_only_in_the_middle_of_a_large_transcript_is_not_read() {
                                                                                             
                                                                                    
        let dir = std::env::temp_dir().join(format!("wren-scan-{}-middle", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("t.jsonl");
        let mut f = std::fs::File::create(&p).unwrap();
        let filler = format!("{{\"type\":\"assistant\",\"text\":\"{}\"}}\n", "x".repeat(1000));
        f.write_all(b"{\"type\":\"user\",\"cwd\":\"C:\\\\work\",\"sessionId\":\"abc-2\"}\n").unwrap();
        for _ in 0..3000 {
            f.write_all(filler.as_bytes()).unwrap();
        }
        f.write_all(b"{\"type\":\"custom-title\",\"customTitle\":\"Only in the middle\"}\n").unwrap();
        for _ in 0..3000 {
            f.write_all(filler.as_bytes()).unwrap();
        }
        f.write_all(b"{\"type\":\"last-prompt\",\"lastPrompt\":\"asked at the end\"}\n").unwrap();
        drop(f);
        let s = scan_claude(&p);
        assert_eq!(s.title, "");
        assert_eq!(s.last_prompt, "asked at the end");
        assert_eq!(s.cwd, "C:\\work");
        remove(&p);
    }

    #[test]
    fn a_small_transcript_is_read_whole_and_what_is_appended_is_read_after() {
        let p = transcript("small", HEAD, 0, "{\"type\":\"last-prompt\",\"lastPrompt\":\"one\"}\n");
        let first = scan_claude(&p);
        assert_eq!((first.title.as_str(), first.last_prompt.as_str(), first.cwd.as_str()), ("First name", "one", "C:\\work\\site"));
        let mut f = std::fs::OpenOptions::new().append(true).open(&p).unwrap();
        f.write_all(b"{\"type\":\"custom-title\",\"customTitle\":\"Renamed\"}\n{\"type\":\"last-prompt\",\"lastPrompt\":\"two\"}\n").unwrap();
        drop(f);
        let second = scan_claude(&p);
        assert_eq!((second.title.as_str(), second.last_prompt.as_str()), ("Renamed", "two"));
                                                               
        assert_eq!((second.cwd.as_str(), second.session_id.as_str()), ("C:\\work\\site", "abc-1"));
        remove(&p);
    }

    #[test]
    fn a_thread_is_placed_among_listed_files_by_the_end_of_the_file_name() {
        let files = vec![
            PathBuf::from("C:\\codex\\sessions\\2026\\11\\14\\rollout-2026-11-14T10-00-00-aaaa-1111.jsonl"),
            PathBuf::from("C:\\codex\\sessions\\2026\\11\\13\\rollout-2026-11-13T09-00-00-bbbb-2222.jsonl"),
            PathBuf::from("C:\\codex\\sessions\\2026\\11\\13\\notes-bbbb-2222.txt"),
        ];
        assert_eq!(rollout_among(&files, "bbbb-2222"), Some(files[1].clone()));
        assert_eq!(rollout_among(&files, "aaaa-1111"), Some(files[0].clone()));
        assert_eq!(rollout_among(&files, "cccc-3333"), None);
        assert_eq!(rollout_among(&[], "aaaa-1111"), None);
    }

    #[test]
    fn a_record_cut_at_the_edge_of_a_span_is_skipped_not_misread() {
        let mut s = Scan::default();
        absorb(&mut s, "omTitle\":\"half a record\"}\n{\"type\":\"custom-title\",\"customTitle\":\"Whole\"}\n{\"type\":\"last-prompt\",\"lastPrompt\":\"cut he");
        assert_eq!(s.title, "Whole");
        assert_eq!(s.last_prompt, "");
    }
}
