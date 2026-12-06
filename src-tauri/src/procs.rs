                                                                                               
                        
   
                                                                                              
                                                                                                
                                                                                                
                                                                          
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::System::JobObjects::*;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
                                                                                              
                                                    
const DEFAULT_JOB_MEMORY_MB: u64 = 2048;

#[derive(Deserialize)]
pub struct SpawnReq {
    pub id: String,
    pub program: String,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
                                                                                             
                                                                                
    #[serde(default)]
    pub env: Vec<(String, Option<String>)>,
    pub stdin: Option<String>,
    #[serde(default)]
    pub keep_stdin: bool,
}

#[derive(Serialize, Clone)]
#[serde(tag = "t", rename_all = "lowercase")]
pub enum ProcEvt {
    Started { pid: u32 },
    Out { line: String },
    Err { line: String },
    Exit { code: Option<i32> },
}

struct Entry {
    child: Child,
    stdin: Option<ChildStdin>,
                                                                                             
                                                                                   
    job: isize,
                                                                                            
       
                                                                                               
                                                                                       
                                                                                              
                                                                                      
    stopped_by_us: bool,
}

impl Entry {
                                                                                                                                                                                                                      








    fn close_stdin(&mut self) -> bool {
        self.stdin.take().is_some()
    }

                                                                             
    fn kill_tree(&mut self) {
        self.stopped_by_us = true;
        let _ = self.child.start_kill();
        if self.job != 0 {
            unsafe {
                let _ = CloseHandle(HANDLE(self.job as *mut _));
            }
            self.job = 0;
        }
    }
}

                                                                                              
                       
fn make_job(memory_mb: u64) -> isize {
    unsafe {
        let Ok(job) = CreateJobObjectW(None, None) else { return 0 };
        let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_JOB_MEMORY;
        info.JobMemoryLimit = (memory_mb * 1024 * 1024) as usize;
        let ok = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        )
        .is_ok();
        if !ok {
            let _ = CloseHandle(job);
            return 0;
        }
        job.0 as isize
    }
}

fn assign_to_job(job: isize, child: &Child) -> bool {
    if job == 0 {
        return false;
    }
    let Some(raw) = child.raw_handle() else { return false };
    unsafe { AssignProcessToJobObject(HANDLE(job as *mut _), HANDLE(raw as *mut _)).is_ok() }
}

static PROCS: OnceLock<Mutex<HashMap<String, Entry>>> = OnceLock::new();

fn procs() -> &'static Mutex<HashMap<String, Entry>> {
    PROCS.get_or_init(|| Mutex::new(HashMap::new()))
}

                                                                                 
   
                                                                                             
                                                                                              
                                                                                            
                                                                                             
                                                                                          
                                                                                             
                                                                            
   
                                                                                            
                                                                                         
                                            
static STARTING: OnceLock<Mutex<std::collections::HashSet<String>>> = OnceLock::new();

fn starting() -> &'static Mutex<std::collections::HashSet<String>> {
    STARTING.get_or_init(|| Mutex::new(std::collections::HashSet::new()))
}

                                                                                             
                                                                                          
const WRITE_WAIT: Duration = Duration::from_secs(5);

                                                                                       
struct Starting(String);

impl Starting {
    fn hold(id: String) -> Self {
        starting().lock().insert(id.clone());
        Self(id)
    }
}

impl Drop for Starting {
    fn drop(&mut self) {
        starting().lock().remove(&self.0);
    }
}

                                                                                      
pub fn which(program: &str) -> Option<PathBuf> {
    let p = PathBuf::from(program);
    if p.is_absolute() && p.exists() {
        return Some(p);
    }
    let path = std::env::var_os("PATH")?;
    let mut extra: Vec<PathBuf> = std::env::split_paths(&path).collect();
    let home = crate::paths::home_dir();
    extra.push(home.join(".local").join("bin"));
    extra.push(home.join("AppData").join("Roaming").join("npm"));
    for dir in extra {
        for ext in ["exe", "cmd", "bat"] {
            let cand = dir.join(format!("{program}.{ext}"));
            if cand.exists() {
                return Some(cand);
            }
        }
    }
    None
}

                                                                                 
const CMD_METACHARACTERS: [char; 9] = ['&', '|', '<', '>', '^', '(', ')', '%', '!'];

                                                                     
   
                                                                                                
                                                                                               
                                                                                              
                                                                                               
                                                     
fn unwrap_shim(script: &std::path::Path) -> Option<(PathBuf, Vec<String>)> {
    let text = std::fs::read_to_string(script).ok()?;
    let dir = script.parent()?;
                                                                                                  
    let mut best: Option<PathBuf> = None;
    for raw in text.split('"') {
        let lower = raw.to_ascii_lowercase();
        if !(lower.ends_with(".js") || lower.ends_with(".exe")) {
            continue;
        }
        let rel = raw
            .trim()
            .trim_start_matches("%~dp0")
            .trim_start_matches("%dp0%")
            .trim_start_matches(['\\', '/']);
        if rel.is_empty() || rel.contains('%') {
            continue;
        }
        let candidate = dir.join(rel);
        if candidate.exists() {
            best = Some(candidate);
        }
    }
    let target = best?;
    match target.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("exe") => Some((target, Vec::new())),
        Some("js") => {
            let node = which("node")?;
                                                                                                    
            if node.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("exe")) != Some(true) {
                return None;
            }
            Some((node, vec![target.to_string_lossy().into_owned()]))
        }
        _ => None,
    }
}

                                                                         
   
                                                                                                
                                                                                           
                                                                                             
                                                                                                
                                                                                                
                                                                                       
   
                                                                                            
                                                                      
                                                                                 
                                                                                              
                                                                                                
                                                                                         
fn command_for(program: &str, args: &[String]) -> Result<(Command, String), String> {
    let exe = which(program).ok_or_else(|| format!("{program} was not found on PATH"))?;
    let ext = exe.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    let is_script = ext == "cmd" || ext == "bat";

    if is_script {
        if let Some((real, prefix)) = unwrap_shim(&exe) {
            let shown = real.display().to_string();
            let mut c = Command::new(real);
            c.args(prefix);
            c.args(args);
            c.creation_flags(CREATE_NO_WINDOW);
            c.kill_on_drop(true);
            return Ok((c, shown));
        }
        if let Some(bad) = args.iter().find(|a| a.contains(CMD_METACHARACTERS)) {
            let shown: String = bad.chars().take(60).collect();
            return Err(format!(
                "{program} resolves to a {ext} script, which Windows runs through cmd.exe, and an argument contains a character cmd.exe would act on: {shown}. Send that text on stdin instead of in an argument."
            ));
        }
        let mut c = Command::new("cmd");
        c.arg("/d").arg("/s").arg("/c").arg(&exe);
        c.args(args);
        c.creation_flags(CREATE_NO_WINDOW);
        c.kill_on_drop(true);
        return Ok((c, format!("cmd.exe /c {}", exe.display())));
    }

    let mut cmd = Command::new(&exe);
    cmd.args(args);
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.kill_on_drop(true);
    let shown = exe.display().to_string();
    Ok((cmd, shown))
}

                                                        
   
                                                                                                 
                                                                                                 
                                                                                              
                                                                                              
                                                                                             
                                                                       
pub fn check_spawn_cwd(cwd: &str) -> Result<std::path::PathBuf, String> {
    let c = cwd.trim();
    if c.is_empty() {
        return Err("that folder name was empty".into());
    }
    if c.contains('\0') || c.contains('\n') || c.contains('\r') {
        return Err("that folder name contains a control character".into());
    }
    let p = std::path::PathBuf::from(c);
    if !p.is_absolute() {
        return Err(format!("{c} is not an absolute path, so nothing was started there"));
    }
                                                                                               
                                                                                             
                                                                                                  
              
    let b = c.as_bytes();
    let looks_local = b.len() > 2 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/');
    if !looks_local {
        return Err(format!("{c} is not a folder on a local drive, so nothing was started there"));
    }
    if p.is_dir() {
        return Ok(p);
    }
                                                                                              
                                                                                             
                                                                                          
    let root = std::fs::canonicalize(crate::paths::data_dir()).ok();
    let mut existing = p.parent();
    while let Some(dir) = existing {
        if dir.is_dir() {
            break;
        }
        existing = dir.parent();
    }
    let under_data = root
        .as_ref()
        .zip(existing.and_then(|dir| std::fs::canonicalize(dir).ok()))
        .is_some_and(|(root, dir)| dir.starts_with(root));
    if under_data {
        std::fs::create_dir_all(&p).map_err(|e| format!("could not make {c}: {e}"))?;
        return Ok(p);
    }
    Err(format!("{c} is not a folder that exists, so nothing was started there"))
}

                                                                                               
                                                                                                  
                                                                                        
pub fn secret_env_name(value: &str) -> Option<&str> {
    let name = value.strip_prefix("{{secret:")?.strip_suffix("}}")?;
    (!name.is_empty() && name.len() <= 64 && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')).then_some(name)
}

                                                                                                 
                                                                                                  
                                                                     
                                                                     
pub fn scrub_secrets(line: String, secrets: &[String]) -> String {
    let mut out = line;
    for s in secrets {
        if s.len() >= 8 && out.contains(s.as_str()) {
            out = out.replace(s.as_str(), "[stored key]");
        }
    }
    out
}

                                                                                              
                                                                                                 
                                                                                                 
                                                                                               
                                                                                            
                                                                 
pub fn env_secret_goes(program_is_claude: bool, var: &str, secret: &str) -> bool {
    program_is_claude && var == "CLAUDE_CODE_OAUTH_TOKEN" && secret == "claude_plan_token"
}

                                                                                             
                                                                                  
fn is_the_claude_cli(program: &str) -> bool {
    match (which(program), which("claude")) {
        (Some(a), Some(b)) => a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase(),
        _ => false,
    }
}

#[cfg(test)]
mod secret_env_tests {
    use super::{env_secret_goes, scrub_secrets, secret_env_name};

    #[test]
    fn a_stored_key_a_child_prints_does_not_reach_the_page() {
        let key = "sk-ant-oat01-abcdefgh".to_string();
        let keys = vec![key.clone()];
        assert_eq!(scrub_secrets(format!("auth header: Bearer {key} was refused; {key}"), &keys), "auth header: Bearer [stored key] was refused; [stored key]");
                                                                                                 
        assert_eq!(scrub_secrets("{\"type\":\"result\"}".into(), &keys), "{\"type\":\"result\"}");
        assert_eq!(scrub_secrets(format!("x {key}"), &[]), format!("x {key}"));
                                                                
        assert_eq!(scrub_secrets("the token is abc".into(), &["abc".to_string()]), "the token is abc");
    }

    #[test]
    fn one_secret_goes_to_one_variable_of_one_program() {
        assert!(env_secret_goes(true, "CLAUDE_CODE_OAUTH_TOKEN", "claude_plan_token"));
                                                              
        assert!(!env_secret_goes(false, "CLAUDE_CODE_OAUTH_TOKEN", "claude_plan_token"));
                                                                                   
        for (var, secret) in [
            ("CLAUDE_CODE_OAUTH_TOKEN", "anthropic"),
            ("CLAUDE_CODE_OAUTH_TOKEN", "openai"),
            ("ANTHROPIC_API_KEY", "anthropic"),
            ("X", "claude_plan_token"),
            ("claude_code_oauth_token", "claude_plan_token"),
            ("CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_PLAN_TOKEN"),
            ("", ""),
        ] {
            assert!(!env_secret_goes(true, var, secret), "{var}={{{{secret:{secret}}}}} was filled");
        }
    }

    #[test]
    fn only_a_whole_placeholder_names_a_secret() {
        assert_eq!(secret_env_name("{{secret:claude_plan_token}}"), Some("claude_plan_token"));
        assert_eq!(secret_env_name("{{secret:a-b_9}}"), Some("a-b_9"));
        for plain in ["", "value", "{{secret:}}", "x{{secret:a}}", "{{secret:a}}x", "{{secret:a b}}", "{{secret:a}}{{secret:b}}", "{{secret:../x}}", "{{ secret:a }}"] {
            assert_eq!(secret_env_name(plain), None, "{plain:?} was read as a secret");
        }
        assert_eq!(secret_env_name(&format!("{{{{secret:{}}}}}", "n".repeat(65))), None);
    }
}

#[tauri::command]
pub async fn proc_spawn(req: SpawnReq, on_event: Channel<ProcEvt>) -> Result<(), String> {
                                                                                            
                                                           
    let _reserved = Starting::hold(req.id.clone());
    let (mut cmd, target) = command_for(&req.program, &req.args)?;
    if let Some(cwd) = &req.cwd {
        cmd.current_dir(check_spawn_cwd(cwd)?);
    }
    let to_claude = is_the_claude_cli(&req.program);
                                                                                                  
                                      
    let mut given: Vec<String> = Vec::new();
    for (k, v) in &req.env {
        match v {
                                                                                                 
                                                                                        
                                                                                           
                                                                                              
                                                                                            
                                                                                                 
                                   
            Some(val) => match secret_env_name(val) {
                Some(name) if env_secret_goes(to_claude, k, name) => match crate::secrets::get(name) {
                    Some(secret) if !secret.trim().is_empty() => {
                        given.push(secret.trim().to_string());
                        cmd.env(k, secret.trim())
                    }
                    _ => &mut cmd,
                },
                Some(_) => {
                    crate::log::error("spawn", "a stored key was asked for in the environment of a program or variable it does not go to, and was not given");
                    &mut cmd
                }
                None => cmd.env(k, val),
            },
                                                                                                
            None => cmd.env_remove(k),
        };
    }
    cmd.stdin(std::process::Stdio::piped());
    cmd.stdout(std::process::Stdio::piped());
    cmd.stderr(std::process::Stdio::piped());
    let cap = crate::settings::read_u64("tasks.memoryCapMB", DEFAULT_JOB_MEMORY_MB).clamp(128, 16384);
    let job = make_job(cap);
    let mut child = cmd.spawn().map_err(|e| format!("spawn {}: {e}", req.program))?;
    if job != 0 && !assign_to_job(job, &child) {
        eprintln!("could not put {} in a job object; its grandchildren are not contained", req.program);
    }
    let pid = child.id().unwrap_or(0);
                                                                                                                                                                                                                             




    crate::log::info(
        "spawn",
        format!("{} started as pid {pid}: {target} ({} arguments)", req.program, req.args.len()),
    );
    let started_at = std::time::Instant::now();
    let mut stdin = child.stdin.take();
    if let (Some(s), Some(text)) = (stdin.as_mut(), &req.stdin) {
        let _ = s.write_all(text.as_bytes()).await;
        let _ = s.flush().await;
    }
    if !req.keep_stdin {
        stdin = None;
    }
    let out = child.stdout.take();
    let err = child.stderr.take();
    procs().lock().insert(req.id.clone(), Entry { child, stdin, job, stopped_by_us: false });
                                                                                                 
                                                                                                   
                                                                                 
    let _ = on_event.send(ProcEvt::Started { pid });

    let ch_out = on_event.clone();
    let given_out = given.clone();
    let t_out = tokio::spawn(async move {
        if let Some(o) = out {
            let mut lines = BufReader::new(o).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = ch_out.send(ProcEvt::Out { line: scrub_secrets(line, &given_out) });
            }
        }
    });
    let ch_err = on_event.clone();
    let t_err = tokio::spawn(async move {
        if let Some(e) = err {
            let mut lines = BufReader::new(e).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = ch_err.send(ProcEvt::Err { line: scrub_secrets(line, &given) });
            }
        }
    });
    let _ = t_out.await;
    let _ = t_err.await;
                                                                                            
                                              
    let entry = procs().lock().remove(&req.id);
    let (code, stopped_by_us) = match entry {
        Some(mut e) => {
            let code = e.child.wait().await.ok().and_then(|s| s.code());
            if e.job != 0 {
                unsafe {
                    let _ = CloseHandle(HANDLE(e.job as *mut _));
                }
                e.job = 0;
            }
            (code, e.stopped_by_us)
        }
        None => (None, false),
    };
                                                                                             
                                                                                              
    crate::log::info(
        "spawn",
        if stopped_by_us {
            format!("{} (pid {pid}) was stopped on purpose after {:.1}s", req.program, started_at.elapsed().as_secs_f64())
        } else {
            format!(
                "{} (pid {pid}) exited with {} after {:.1}s",
                req.program,
                code.map(|c| c.to_string()).unwrap_or_else(|| "no exit code".into()),
                started_at.elapsed().as_secs_f64()
            )
        },
    );
    let _ = on_event.send(ProcEvt::Exit { code });
    Ok(())
}

#[tauri::command]
pub async fn proc_write(id: String, data: String) -> Result<(), String> {
    write_waiting(&id, data.as_bytes(), WRITE_WAIT).await
}

async fn write_waiting(id: &str, data: &[u8], wait: Duration) -> Result<(), String> {
    let id = id.to_string();
    let deadline = Instant::now() + wait;
    let mut stdin = loop {
        {
            let mut m = procs().lock();
            if let Some(e) = m.get_mut(&id) {
                match e.stdin.take() {
                    Some(s) => break Some(s),
                    None => return Err("that child was started without a stdin to write to".into()),
                }
            }
        }
                                                                                            
        if !starting().lock().contains(&id) {
            return Err("no child with that id is running, so nothing was written".into());
        }
        if Instant::now() >= deadline {
            return Err("the child did not finish starting in time, so nothing was written".into());
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    };
    let res = match stdin.as_mut() {
        Some(s) => s.write_all(data).await.map_err(|e| e.to_string()),
        None => Err("process has no open stdin".into()),
    };
    if let Some(s) = stdin {
        if let Some(e) = procs().lock().get_mut(&id) {
            e.stdin = Some(s);
        }
    }
    res
}

                                              
                                                                                         
   
                                                                                                
                                                                                               
                                                                                              
                                                  
#[tauri::command]
pub fn proc_close_stdin(id: String) -> bool {
    match procs().lock().get_mut(&id) {
        Some(e) => e.close_stdin(),
        None => false,
    }
}

#[tauri::command]
pub fn proc_kill(id: String) {
    if let Some(e) = procs().lock().get_mut(&id) {
        e.kill_tree();
    }
}

                                                           
pub fn kill_all() {
    for (_, e) in procs().lock().iter_mut() {
        e.kill_tree();
    }
}

#[tauri::command(async)]
pub fn proc_which(program: String) -> Option<String> {
    which(&program).map(|p| p.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    fn children_of(pid: u32) -> Vec<u32> {
        use windows::Win32::System::Diagnostics::ToolHelp::*;
        let mut out = Vec::new();
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return out };
            let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
            if Process32FirstW(snap, &mut e).is_ok() {
                loop {
                    if e.th32ParentProcessID == pid {
                        out.push(e.th32ProcessID);
                    }
                    if Process32NextW(snap, &mut e).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
        }
        out
    }

    fn alive(pid: u32) -> bool {
        use windows::Win32::System::Threading::{GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        unsafe {
            let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return false };
            let mut code = 0u32;
            let ok = GetExitCodeProcess(h, &mut code).is_ok();
            let _ = CloseHandle(h);
                                   
            ok && code == 259
        }
    }

                                                                                    
       
                                                                                             
                                                                                             
                                                                                               
                                                               
    #[test]
    fn shell_characters_in_an_argument_reach_the_child_untouched() {
        let dir = std::env::temp_dir().join(format!("wren-argv-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("temp dir");
                                                                                    
        let js = dir.join("echoargs.js");
        std::fs::write(&js, "process.argv.slice(2).forEach(a => process.stdout.write(a + '\\n'));").expect("write js");
        let shim = dir.join("echoargs.cmd");
        let shim_text = "@ECHO off\r\n\"node\"  \"%~dp0\\echoargs.js\" %*\r\n";
        std::fs::write(&shim, shim_text).expect("write shim");

        let nasty = vec![
            r#"pipes|like|this"#.to_string(),
            "amp & ersand".to_string(),
            "caret^here".to_string(),
            r#"quote"inside"#.to_string(),
            "%PATH%".to_string(),
            r#"{"key":"play_pause"|"next"}"#.to_string(),
        ];

                                                                   
        let (target, prefix) = unwrap_shim(&shim).expect("the shim should resolve to node plus the script");
        let out = std::process::Command::new(target)
            .args(prefix)
            .args(&nasty)
            .output()
            .expect("run the echo script");
        assert!(out.status.success(), "child failed: {}", String::from_utf8_lossy(&out.stderr));
        let got: Vec<String> = String::from_utf8_lossy(&out.stdout).lines().map(|l| l.to_string()).collect();
        assert_eq!(got, nasty, "every argument must arrive byte for byte");

                                                                                      
        let plain = dir.join("plain.cmd");
        std::fs::write(&plain, "@ECHO off
ECHO hello
").expect("write plain");
        assert!(unwrap_shim(&plain).is_none(), "a batch file with no target should not unwrap");

        for f in [js, shim, plain] {
            let _ = std::fs::remove_file(f);
        }
        let _ = std::fs::remove_dir(&dir);
    }

                                                                                                                                






    #[test]
    fn the_resolved_target_is_reported_for_the_log() {
        let dir = std::env::temp_dir().join(format!("wren-target-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("temp dir");
        let js = dir.join("shimmed.js");
        std::fs::write(&js, "process.exit(0);").expect("write js");
        let shim = dir.join("shimmed.cmd");
        let shim_text = "@ECHO off\r\n\"node\"  \"%~dp0\\shimmed.js\" %*\r\n";
        std::fs::write(&shim, shim_text).expect("write shim");

        let (_, target) = {
            let (real, prefix) = unwrap_shim(&shim).expect("the shim should resolve");
            assert!(prefix.iter().any(|a| a.ends_with("shimmed.js")), "the script should be in the prefix");
            (prefix, real.display().to_string())
        };
        assert!(
            target.to_ascii_lowercase().ends_with("node.exe") || target.to_ascii_lowercase().ends_with("node"),
            "a shim should report the real interpreter, got {target}"
        );
        assert!(!target.to_ascii_lowercase().contains("cmd.exe"), "cmd.exe must not be what we report running");

                                                                                         
        let (_cmd, direct) = command_for("cmd", &[]).expect("cmd is on PATH");
        assert!(direct.to_ascii_lowercase().ends_with("cmd.exe"), "expected a resolved path, got {direct}");
        assert!(std::path::Path::new(&direct).is_absolute(), "the log should carry an absolute path");

        for f in [js, shim] {
            let _ = std::fs::remove_file(f);
        }
        let _ = std::fs::remove_dir(&dir);
    }

                                                                                             
                                                                                           
                                                             
    #[test]
    fn closing_the_job_kills_the_grandchild() {
        let job = make_job(512);
        assert_ne!(job, 0, "could not create a job object");

                                                              
        let mut child = std::process::Command::new("cmd.exe")
            .args(["/d", "/c", "ping -n 60 127.0.0.1 > nul"])
            .spawn()
            .expect("spawn cmd");
        let child_pid = child.id();
        unsafe {
            let raw = std::os::windows::io::AsRawHandle::as_raw_handle(&child);
            AssignProcessToJobObject(HANDLE(job as *mut _), HANDLE(raw as *mut _)).expect("assign to job");
        }

                                             
        let deadline = Instant::now() + Duration::from_secs(10);
        let mut grandchild = 0u32;
        while Instant::now() < deadline && grandchild == 0 {
            if let Some(p) = children_of(child_pid).first() {
                grandchild = *p;
            } else {
                std::thread::sleep(Duration::from_millis(100));
            }
        }
        assert_ne!(grandchild, 0, "the test child never started a grandchild");
        assert!(alive(grandchild), "grandchild should be running before the job closes");

        unsafe {
            CloseHandle(HANDLE(job as *mut _)).expect("close job");
        }

        let deadline = Instant::now() + Duration::from_secs(10);
        while Instant::now() < deadline && (alive(child_pid) || alive(grandchild)) {
            std::thread::sleep(Duration::from_millis(100));
        }
        assert!(!alive(child_pid), "child {child_pid} outlived its job");
        assert!(!alive(grandchild), "grandchild {grandchild} outlived its job");
        let _ = child.try_wait();
    }
}

#[cfg(test)]
mod cwd_tests {
    use super::*;

                                                                                           
                                                                                  
    #[test]
    fn a_child_only_starts_in_a_folder_that_exists_or_one_of_ours() {
        let real = std::env::temp_dir();
        assert!(check_spawn_cwd(&real.to_string_lossy()).is_ok(), "an existing folder should be allowed");

        for bad in [
            r"C:\Users\someone\invented-by-a-model-12345",
            r"C:\Windows\System32\drivers\etc\invented",
            "relative\\path",
            "",
            "   ",
        ] {
            assert!(check_spawn_cwd(bad).is_err(), "{bad:?} must be refused");
            assert!(!std::path::Path::new(bad.trim()).exists(), "{bad:?} must not have been created");
        }

                                                                                              
                                                                                             
                                                                                        
        let parent = crate::paths::data_dir().join("tasks");
        let parent_existed = parent.is_dir();
        let ours = parent.join("cwd-selftest-12345");
        let _ = std::fs::remove_dir(&ours);
        assert!(check_spawn_cwd(&ours.to_string_lossy()).is_ok(), "a tasks folder under the data dir should be made");
        assert!(ours.is_dir());
                                                                                               
                                                                                         
        let _ = std::fs::remove_dir(&ours);
        if !parent_existed {
            let _ = std::fs::remove_dir(&parent);
        }
    }

                                                                                       
    #[test]
    fn a_control_character_in_a_folder_name_is_refused() {
        assert!(check_spawn_cwd("C:\\x\nC:\\y").is_err());
        assert!(check_spawn_cwd("C:\\x\0").is_err());
    }

                                                                                          
                                                                                                
    #[test]
    fn a_share_or_a_device_is_never_a_folder_to_start_in() {
        for bad in [
            r"\\localhost\C$\Windows",
            r"\\127.0.0.1\C$\Windows",
            r"\\198.51.100.7\share\proj",
            r"//localhost/C$/Windows",
            r"\\.\C:\Windows",
            r"\\?\C:\Windows",
            r"\\.\pipe\x",
        ] {
            let e = check_spawn_cwd(bad).expect_err(bad);
            assert!(e.contains("local drive"), "{bad:?} was refused for another reason: {e}");
        }
        assert!(check_spawn_cwd(r"C:\Windows").is_ok());
        assert!(check_spawn_cwd("C:/Windows").is_ok());
    }

                                                                                             
                                                                       
       
                                                                                          
                                                                                             
                                                                         
    #[tokio::test]
    async fn a_write_waits_for_a_starting_child_and_refuses_an_unknown_one() {
        let unknown = proc_write("proc-write-selftest-absent".into(), "x".into()).await;
        assert!(unknown.is_err(), "an unknown id must be refused");
        assert!(
            unknown.unwrap_err().contains("no child with that id"),
            "the refusal must say the child is not there, not that it has no stdin"
        );

                                                                                             
                                                                        
        let id = "proc-write-selftest-starting".to_string();
        let held = Starting::hold(id.clone());
        let began = Instant::now();
        let waited = write_waiting(&id, b"x", Duration::from_millis(300)).await;
        let took = began.elapsed();
        drop(held);
        assert!(waited.is_err());
        assert!(waited.unwrap_err().contains("did not finish starting"), "a reserved id must time out with its own reason");
        assert!(took >= Duration::from_millis(250), "it must actually wait for the child, waited {took:?}");

                                                                                 
        let after = write_waiting(&id, b"x", Duration::from_millis(300)).await;
        assert!(after.is_err() && after.unwrap_err().contains("no child with that id"));
    }
}
