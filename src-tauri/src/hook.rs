                                                                                     
   
                                                                                               
                                                                               
   
                                                                                                
                                                                                             
                                                                                                
                                                                                        
                                                                                 
                                          
                                                                                             
                                                                                      
                                                                                             
                                              
                                                                                             
                                               
use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::OnceLock;
use std::time::Instant;
use windows::Win32::Foundation::{LPARAM, LRESULT, WAIT_TIMEOUT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Kind {
    TalkDown,
    TalkUp,
    TalkCancel,
    DictateDown,
    DictateUp,
    DictateCancel,
    Quickbar,
                                                                         


    DictateToggle,
    Escape,
    Captured,
                                                                 
    Trace,
}

#[derive(Debug, Clone)]
pub struct KeyEvt {
    pub kind: Kind,
                                                                               
    pub at: Instant,
                                                                        
    pub parts: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Part {
    Ctrl,
    Alt,
    Shift,
    Win,
    Vk(u16),
}

#[derive(Clone, Copy, PartialEq)]
enum Which {
    Talk,
    Dictate,
}

struct Active {
    which: Which,
    started: Instant,
}

                                       
   
                                                                                                
                                                                                                 
                                                                                             
                                                                                                
                                                                                                
             
#[derive(Default)]
struct Taps {
                                                
    needed: u8,
    start: Option<Instant>,
    clean: bool,
    count: u8,
    last_end: Option<Instant>,
}

                                                                                         
   
                                                                                               
                                                                                              
                                                                              
#[allow(clippy::too_many_arguments)]
fn observe_tap(t: &mut Taps, covered: bool, is_down: bool, satisfied: bool, extra: bool, still_down: bool, now: Instant, max_ms: u128, gap_ms: u128, busy: bool) -> bool {
    if t.needed < 2 {
        return false;
    }
    if is_down {
                                                                                          
                                                                                             
                                                                                             
                                                                                    
        if covered && satisfied && !extra {
            if t.start.is_none() {
                t.start = Some(now);
                t.clean = true;
            }
        } else if !covered || extra {
            t.clean = false;
            t.count = 0;
            t.start = None;
        }
        return false;
    }
                                                                                         
    if !covered || still_down {
        return false;
    }
    let held = t.start.map(|s| now.duration_since(s).as_millis()).unwrap_or(u128::MAX);
    let mut fired = false;
    if t.clean && held <= max_ms && !busy {
        let gap = t.last_end.map(|e| now.duration_since(e).as_millis()).unwrap_or(u128::MAX);
        t.count = if gap <= gap_ms { t.count + 1 } else { 1 };
        t.last_end = Some(now);
        if t.count >= t.needed {
            t.count = 0;
            fired = true;
        }
    } else {
        t.count = 0;
    }
    t.start = None;
    fired
}

struct State {
    down: [bool; 256],
    talk: Vec<Part>,
    dictate: Vec<Part>,
                                                                          
    quick_mod: Option<Part>,
    quick: Taps,
                                                                                            
    dict_chord: Vec<Part>,
                                                                        
    dict_gap_ms: u128,
    dict: Taps,
                                                                                                
    quick_vk: u16,
    min_hold_ms: u128,
    tap_max_ms: u128,
    tap_gap_ms: u128,
    active: Option<Active>,
    poisoned: bool,
    paused: bool,
    capturing: bool,
    trace: bool,
}

                                                                                             
                                                                                             
                                                                                
impl Default for State {
    fn default() -> Self {
        State {
            down: [false; 256],
            talk: Vec::new(),
            dictate: Vec::new(),
            quick_mod: None,
            quick: Taps::default(),
            dict_chord: Vec::new(),
            dict_gap_ms: 0,
            dict: Taps::default(),
            quick_vk: 0,
            min_hold_ms: 0,
            tap_max_ms: 0,
            tap_gap_ms: 0,
            active: None,
            poisoned: false,
            paused: false,
            capturing: false,
            trace: false,
        }
    }
}

static TX: OnceLock<Sender<KeyEvt>> = OnceLock::new();
static STATE: OnceLock<Mutex<State>> = OnceLock::new();

                                                                                       
   
                                                                                               
                                                                                              
                                                                                          
                                                                                                
                                                                                               
static SEEN_INPUT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
                                                                                 
   
                                                                                              
                                                                                           
                                                                                      
                                                                                     
static KEY_EVENTS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static TOLD_SEEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn parse_part(s: &str) -> Option<Part> {
    Some(match s.to_ascii_lowercase().as_str() {
        "ctrl" | "control" => Part::Ctrl,
        "alt" => Part::Alt,
        "shift" => Part::Shift,
        "win" | "meta" => Part::Win,
        "rctrl" => Part::Vk(VK_RCONTROL.0),
        "lctrl" => Part::Vk(VK_LCONTROL.0),
        "ralt" => Part::Vk(VK_RMENU.0),
        "lalt" => Part::Vk(VK_LMENU.0),
        "rshift" => Part::Vk(VK_RSHIFT.0),
        "capslock" => Part::Vk(VK_CAPITAL.0),
        "space" => Part::Vk(VK_SPACE.0),
        "tab" => Part::Vk(VK_TAB.0),
        "f13" => Part::Vk(VK_F13.0),
        "f14" => Part::Vk(VK_F14.0),
        "f15" => Part::Vk(VK_F15.0),
        "f16" => Part::Vk(VK_F16.0),
        "f17" => Part::Vk(VK_F17.0),
        "f18" => Part::Vk(VK_F18.0),
        "f19" => Part::Vk(VK_F19.0),
        other if other.len() == 1 => Part::Vk(other.as_bytes()[0].to_ascii_uppercase() as u16),
        other if other.starts_with('f') => Part::Vk(other[1..].parse::<u16>().ok().filter(|n| (1..=24).contains(n)).map(|n| VK_F1.0 + n - 1)?),
        _ => return None,
    })
}

                                                                                       
fn vk_name(vk: u16) -> String {
    let v = VIRTUAL_KEY(vk);
    match v {
        VK_LCONTROL | VK_RCONTROL | VK_CONTROL => "ctrl".into(),
        VK_LMENU | VK_RMENU | VK_MENU => "alt".into(),
        VK_LSHIFT | VK_RSHIFT | VK_SHIFT => "shift".into(),
        VK_LWIN | VK_RWIN => "win".into(),
        VK_SPACE => "space".into(),
        VK_TAB => "tab".into(),
        VK_CAPITAL => "capslock".into(),
        _ => {
            if (VK_F1.0..=VK_F24.0).contains(&vk) {
                format!("f{}", vk - VK_F1.0 + 1)
            } else if (0x30..=0x5A).contains(&vk) {
                ((vk as u8) as char).to_ascii_lowercase().to_string()
            } else {
                format!("vk{vk}")
            }
        }
    }
}

pub fn vk_for(name: &str) -> u16 {
    match parse_part(name) {
        Some(Part::Vk(v)) => v,
        _ => VK_SPACE.0,
    }
}

fn is_mod_vk(vk: u16) -> bool {
    matches!(
        VIRTUAL_KEY(vk),
        VK_LCONTROL | VK_RCONTROL | VK_CONTROL | VK_LMENU | VK_RMENU | VK_MENU | VK_LSHIFT | VK_RSHIFT | VK_SHIFT | VK_LWIN | VK_RWIN
    )
}

                                           
   
                                                                                               
                                                                                            
                                                                                                
                                                                                              
                                                                                             
                                                                                            
                                                                                         
                                                            
fn part_down(st: &State, p: Part) -> bool {
    let d = |v: VIRTUAL_KEY| st.down[v.0 as usize];
    match p {
        Part::Ctrl => d(VK_LCONTROL) || d(VK_RCONTROL) || d(VK_CONTROL),
        Part::Alt => d(VK_LMENU) || d(VK_RMENU) || d(VK_MENU),
        Part::Shift => d(VK_LSHIFT) || d(VK_RSHIFT) || d(VK_SHIFT),
        Part::Win => d(VK_LWIN) || d(VK_RWIN),
        Part::Vk(v) => st.down[v as usize],
    }
}

fn part_covers(p: Part, vk: u16) -> bool {
    let v = VIRTUAL_KEY(vk);
    match p {
        Part::Ctrl => matches!(v, VK_LCONTROL | VK_RCONTROL | VK_CONTROL),
        Part::Alt => matches!(v, VK_LMENU | VK_RMENU | VK_MENU),
        Part::Shift => matches!(v, VK_LSHIFT | VK_RSHIFT | VK_SHIFT),
        Part::Win => matches!(v, VK_LWIN | VK_RWIN),
        Part::Vk(x) => x == vk,
    }
}

fn chord_satisfied(st: &State, chord: &[Part]) -> bool {
    !chord.is_empty() && chord.iter().all(|p| part_down(st, *p))
}

                                                                                            
                                                                        
fn has_extra_key(st: &State, chord: &[Part]) -> bool {
    (0..256u16).any(|k| st.down[k as usize] && !chord.iter().any(|p| part_covers(*p, k)) && !is_mod_vk(k))
}

fn send(kind: Kind, at: Instant) {
    if let Some(tx) = TX.get() {
        let _ = tx.send(KeyEvt { kind, at, parts: Vec::new() });
    }
}

                                                                                            
pub fn configure(settings: &serde_json::Value) {
    HIGHLIGHT.store(settings.pointer("/companion/highlightWhileTalking").and_then(|v| v.as_bool()).unwrap_or(true), Ordering::Relaxed);
    let list = |key: &str, fallback: &[&str]| -> Vec<Part> {
        let parts: Vec<Part> = settings
            .pointer(key)
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|v| v.as_str()).filter_map(parse_part).collect())
            .unwrap_or_default();
        if parts.is_empty() {
            fallback.iter().filter_map(|s| parse_part(s)).collect()
        } else {
            parts
        }
    };
    let talk = list("/hotkeys/talk", &["ctrl", "alt"]);
                                                                                              
                                                     
    let dictate = list("/hotkeys/dictate", &["ctrl", "alt", "shift"]);
    let quick_mod = settings
        .pointer("/hotkeys/quickbarTapKey")
        .and_then(|v| v.as_str())
        .and_then(parse_part)
        .or(Some(Part::Ctrl));
    let quick_taps = settings.pointer("/hotkeys/quickbarTaps").and_then(|v| v.as_u64()).unwrap_or(2).clamp(0, 4) as u8;
                                                                                                                                                                                                                                                                                     









    let dict_chord: Vec<Part> = match settings.pointer("/hotkeys/dictateToggle") {
        Some(v) if v.is_array() => v
            .as_array()
            .map(|a| a.iter().filter_map(|x| x.as_str()).filter_map(parse_part).collect())
            .unwrap_or_default(),
        _ => vec![Part::Ctrl, Part::Win],
    };
    let dict_taps = settings.pointer("/hotkeys/dictateToggleTaps").and_then(|v| v.as_u64()).unwrap_or(2).clamp(0, 4) as u8;
                                                                                           
                                                        
    let dict_gap = settings.pointer("/hotkeys/dictateToggleGapMs").and_then(|v| v.as_u64()).unwrap_or(400).clamp(120, 1000) as u128;
    let quick_vk = vk_for(settings.pointer("/hotkeys/quickbarKey").and_then(|v| v.as_str()).unwrap_or("space"));
    let min_hold = settings.pointer("/hotkeys/minHoldMs").and_then(|v| v.as_u64()).unwrap_or(300).clamp(0, 3000) as u128;
    if let Some(st) = STATE.get() {
        let mut st = st.lock();
        if let Some(kind) = rechord(&mut st, talk, dictate) {
            send(kind, Instant::now());
        }
        st.quick_mod = quick_mod;
        st.quick.needed = quick_taps;
        st.quick.count = 0;
        st.dict_chord = dict_chord;
        st.dict_gap_ms = dict_gap;
        st.dict.needed = dict_taps;
        st.dict.count = 0;
        st.quick_vk = quick_vk;
        st.min_hold_ms = min_hold;
        st.trace = settings.pointer("/diagnostics/notchTrace").and_then(|v| v.as_bool()).unwrap_or(false);
    }
}

                                                                                                                                                                                                                                                       











fn rechord(st: &mut State, talk: Vec<Part>, dictate: Vec<Part>) -> Option<Kind> {
    let same = st.talk == talk && st.dictate == dictate;
    st.talk = talk;
    st.dictate = dictate;
    if same {
        return None;
    }
    st.poisoned = false;
    st.active.take().map(|a| if a.which == Which::Talk { Kind::TalkCancel } else { Kind::DictateCancel })
}

pub fn set_paused(p: bool) {
    if let Some(st) = STATE.get() {
        let mut st = st.lock();
        st.paused = p;
        if p {
            if let Some(a) = st.active.take() {
                send(if a.which == Which::Talk { Kind::TalkCancel } else { Kind::DictateCancel }, Instant::now());
            }
        }
    }
}

                                                                                                  
pub fn start_capture() {
    if let Some(st) = STATE.get() {
        let mut st = st.lock();
        st.capturing = true;
        if let Some(a) = st.active.take() {
            send(if a.which == Which::Talk { Kind::TalkCancel } else { Kind::DictateCancel }, Instant::now());
        }
    }
}

pub fn cancel_capture() {
    if let Some(st) = STATE.get() {
        st.lock().capturing = false;
    }
}

#[allow(dead_code)]
pub fn is_capturing() -> bool {
    STATE.get().map(|s| s.lock().capturing).unwrap_or(false)
}

fn held_names(down: &[bool; 256]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for vk in 0..256u16 {
        if down[vk as usize] {
            let n = vk_name(vk);
            if !out.contains(&n) {
                out.push(n);
            }
        }
    }
                                                                                    
    let rank = |s: &String| match s.as_str() {
        "ctrl" => 0,
        "alt" => 1,
        "shift" => 2,
        "win" => 3,
        _ => 4,
    };
    out.sort_by_key(rank);
    out
}

unsafe extern "system" fn proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code < 0 {
        return CallNextHookEx(None, code, wparam, lparam);
    }
    let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
                                                         
    if kb.dwExtraInfo == crate::system::INJECT_TAG {
        return CallNextHookEx(None, code, wparam, lparam);
    }
    let msg = wparam.0 as u32;
    let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
    let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
    if !(is_down || is_up) {
        return CallNextHookEx(None, code, wparam, lparam);
    }
    SEEN_INPUT.store(true, Ordering::Relaxed);
    KEY_EVENTS.fetch_add(1, Ordering::Relaxed);
    let vk = (kb.vkCode & 0xFF) as u16;
    let now = Instant::now();
                                                                                          
      
                                                                                                  
                                                                                               
                                                                                               
                                                                                                 
                                                                                               
                                                                                                
                                                                                          
      
                                                                                              
                                                              
    #[cfg(debug_assertions)]
    if is_down && STATE.get().map(|m| m.lock().trace).unwrap_or(false) {
        if let Some(tx) = TX.get() {
            let _ = tx.send(KeyEvt { kind: Kind::Trace, at: now, parts: vec![format!("saw key down vk={vk}")] });
        }
    }
    let mut swallow = false;
    if let Some(m) = STATE.get() {
        let mut st = m.lock();
        let was_down = st.down[vk as usize];

                                                                                     
        if st.capturing {
            st.down[vk as usize] = is_down;
            if is_up {
                                                                              
                let mut before = st.down;
                before[vk as usize] = true;
                let parts = held_names(&before);
                st.capturing = false;
                st.down = [false; 256];
                if let Some(tx) = TX.get() {
                    let _ = tx.send(KeyEvt { kind: Kind::Captured, at: now, parts });
                }
            }
            return LRESULT(1);
        }

        st.down[vk as usize] = is_down;
        if !st.paused {
            let in_talk = st.talk.iter().any(|p| part_covers(*p, vk));
            let in_dictate = st.dictate.iter().any(|p| part_covers(*p, vk));

            if is_down && !was_down && vk == VK_ESCAPE.0 {
                if let Some(a) = st.active.take() {
                    send(if a.which == Which::Talk { Kind::TalkCancel } else { Kind::DictateCancel }, now);
                    st.poisoned = true;
                }
                send(Kind::Escape, now);
            }

                                                                                     
                                                                                               
                                                                                              
                                                                                              
              
                                                                                               
                                                                                            
                                                                                                 
                                                                                               
                                                                                         
            let busy = st.active.is_some();

            if let Some(qm) = st.quick_mod {
                let one = [qm];
                let covered = part_covers(qm, vk);
                let satisfied = chord_satisfied(&st, &one);
                let extra = has_extra_key(&st, &one);
                let still = part_down(&st, qm);
                let (max_ms, gap_ms) = (st.tap_max_ms, st.tap_gap_ms);
                if observe_tap(&mut st.quick, covered, is_down, satisfied, extra, still, now, max_ms, gap_ms, busy) {
                    send(Kind::Quickbar, now);
                }
            }
            if !st.dict_chord.is_empty() {
                let chord = st.dict_chord.clone();
                let covered = chord.iter().any(|p| part_covers(*p, vk));
                let satisfied = chord_satisfied(&st, &chord);
                let extra = has_extra_key(&st, &chord);
                                                                                         
                                                                                         
                let still = chord.iter().any(|p| part_down(&st, *p));
                let (max_ms, gap_ms) = (st.tap_max_ms, st.dict_gap_ms);
                if observe_tap(&mut st.dict, covered, is_down, satisfied, extra, still, now, max_ms, gap_ms, busy) {
                    send(Kind::DictateToggle, now);
                                                                                             
                                                              
                    if chord.contains(&Part::Win) {
                        crate::system::mask_start_menu();
                    }
                }
            }

            match st.active.take() {
                Some(a) => {
                    let chord: Vec<Part> = if a.which == Which::Talk { st.talk.clone() } else { st.dictate.clone() };
                    let in_chord = if a.which == Which::Talk { in_talk } else { in_dictate };
                    if is_down && !in_chord {
                                                                                            
                        send(if a.which == Which::Talk { Kind::TalkCancel } else { Kind::DictateCancel }, now);
                        st.poisoned = true;
                        if a.which == Which::Talk && vk == st.quick_vk {
                            send(Kind::Quickbar, now);
                            swallow = true;
                        }
                    } else if !chord_satisfied(&st, &chord) {
                        let short = now.duration_since(a.started).as_millis() < st.min_hold_ms;
                        let kind = match (a.which, short) {
                            (Which::Talk, false) => Kind::TalkUp,
                            (Which::Talk, true) => Kind::TalkCancel,
                            (Which::Dictate, false) => Kind::DictateUp,
                            (Which::Dictate, true) => Kind::DictateCancel,
                        };
                        send(kind, now);
                        if chord.contains(&Part::Win) {
                            crate::system::mask_start_menu();
                        }
                    } else {
                        st.active = Some(a);
                    }
                }
                None => {
                    if is_down && st.trace && (in_talk || in_dictate) {
                        let talk_sat = chord_satisfied(&st, &st.talk.clone());
                        let extra = has_extra_key(&st, &st.talk.clone());
                                                                                               
                                                                                                
                                                                                               
                                                                          
                        let held = st.down.iter().filter(|d| **d).count();
                        if let Some(tx) = TX.get() {
                            let _ = tx.send(KeyEvt {
                                kind: Kind::Trace,
                                at: now,
                                parts: vec![format!(
                                    "a key belonging to a chord went down: in_talk={in_talk} satisfied={talk_sat} extra={extra} poisoned={} keys_down={held}",
                                    st.poisoned
                                )],
                            });
                        }
                        #[cfg(debug_assertions)]
                        if let Some(tx) = TX.get() {
                            let _ = tx.send(KeyEvt { kind: Kind::Trace, at: now, parts: vec![format!("(debug) vk={vk} held={:?}", held_names(&st.down))] });
                        }
                    }
                    if is_down && !st.poisoned {
                                                                                                     
                        let talk_ok = in_talk && chord_satisfied(&st, &st.talk.clone()) && !has_extra_key(&st, &st.talk.clone());
                        let dict_ok = in_dictate && chord_satisfied(&st, &st.dictate.clone()) && !has_extra_key(&st, &st.dictate.clone());
                        let pick = if dict_ok && (!talk_ok || st.dictate.len() >= st.talk.len()) {
                            Some(Which::Dictate)
                        } else if talk_ok {
                            Some(Which::Talk)
                        } else {
                            None
                        };
                        if let Some(which) = pick {
                            let chord = if which == Which::Talk { st.talk.clone() } else { st.dictate.clone() };
                            st.active = Some(Active { which, started: now });
                                                                                           
                            st.quick.clean = false;
                            st.quick.count = 0;
                            st.dict.clean = false;
                            st.dict.count = 0;
                            send(if which == Which::Talk { Kind::TalkDown } else { Kind::DictateDown }, now);
                            if chord.contains(&Part::Win) {
                                crate::system::mask_start_menu();
                            }
                        }
                    }
                }
            }

                                                                            
            if st.poisoned && !st.talk.iter().any(|p| part_down(&st, *p)) && !st.dictate.iter().any(|p| part_down(&st, *p)) {
                st.poisoned = false;
            }
        }
    }
    if swallow {
        return LRESULT(1);
    }
    CallNextHookEx(None, code, wparam, lparam)
}

                                                                                         
   
                                                                                                
                                                                                               
                                                                                           
                                                                                        
                                                       
   
                                                                                            
                                       
static PREV_FOREGROUND: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

                                                                                 
pub fn note_foreground(hwnd: isize) {
    if hwnd != 0 && !crate::system::window_is_ours(hwnd) {
        PREV_FOREGROUND.store(hwnd, Ordering::Relaxed);
    }
}

                                                                          
   
                                                                                         
                                                                                              
pub fn previous_foreground() -> Option<isize> {
    let h = PREV_FOREGROUND.load(Ordering::Relaxed);
    (h != 0 && !crate::system::window_is_ours(h)).then_some(h)
}

                                                               
   
                                                                                               
                                                                                              
                                                                                              
                                                                                               
                                                                                          
unsafe extern "system" fn foreground_event(
    _hook: windows::Win32::UI::Accessibility::HWINEVENTHOOK,
    event: u32,
    hwnd: windows::Win32::Foundation::HWND,
    _id: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    if event != EVENT_SYSTEM_FOREGROUND || hwnd.0.is_null() {
        return;
    }
                                                                                               
                                                          
    crate::foreground_changed(hwnd.0 as isize);
}

                                                                                                 
                                     
static HIGHLIGHT: AtomicBool = AtomicBool::new(true);

                                                                                                                                                                                                  




static DRAW_DOWN: AtomicBool = AtomicBool::new(false);

                                                            
pub fn drawing() -> bool {
    DRAW_DOWN.load(Ordering::Relaxed)
}

                                                                            
fn talk_held() -> bool {
    STATE.get().is_some_and(|m| {
        let st = m.lock();
        !st.capturing && st.active.as_ref().is_some_and(|a| a.which == Which::Talk)
    })
}

                                                                                  
                                                                                                  
                                                                              
pub(crate) fn pen_event(down: bool, talking: bool, highlight: bool, pen_was_down: bool) -> Option<bool> {
    match (down, pen_was_down) {
        (true, _) if talking && highlight => Some(true),
        (false, true) => Some(false),
        _ => None,
    }
}

                                                                                   
unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
                                                                                     
        let pt = (*(lparam.0 as *const MSLLHOOKSTRUCT)).pt;
        let msg = wparam.0 as u32;
        if msg == WM_LBUTTONDOWN || msg == WM_LBUTTONUP {
            let down = msg == WM_LBUTTONDOWN;
            let was = DRAW_DOWN.load(Ordering::Relaxed);
            let talking = down && talk_held();
            if let Some(pen) = pen_event(down, talking, HIGHLIGHT.load(Ordering::Relaxed), was) {
                DRAW_DOWN.store(pen, Ordering::Relaxed);
                                                                                            
                crate::cursor::wake_at(pt.x, pt.y);
                                                                                               
                return LRESULT(1);
            }
        }
        match msg {
            WM_MOUSEMOVE => {
                crate::cursor::wake_at(pt.x, pt.y);
                                                                                               
                if crate::steps::armed() {
                    crate::steps::note_pointer(pt.x, pt.y);
                }
            }
                                                                                            
                                                                                               
                                                                        
            WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN => {
                                                                                            
                                                                                           
                                                                                     
                crate::steps::note_click(pt.x, pt.y);
                                                                                               
                                                                                                
                                                               
                crate::cursor::wake_at(pt.x, pt.y);
                if let Some(fg) = crate::system::foreground_window() {
                    note_foreground(fg);
                }
            }
            _ => {}
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

                                                                                               
                                                                     
static REINSTALL: AtomicBool = AtomicBool::new(false);

                                                                        
static WANT_MOUSE: AtomicBool = AtomicBool::new(true);

                                              
   
                                                                                               
                                                                                            
                                                                                                
                                                                                               
                                                                                              
                                                                                            
                                                                                              
                                                         
   
                                                                                              
                                                            
pub fn mouse_hook(on: bool) {
    if WANT_MOUSE.swap(on, Ordering::Relaxed) == on {
        return;
    }
                                                                                              
                                                        
    if let Some(id) = HOOK_THREAD.get() {
        unsafe {
            let _ = PostThreadMessageW(*id, WM_NULL, WPARAM(0), LPARAM(0));
        }
    }
}

                                                                                                                                                                                                                                                                         













pub fn stop() {
    if let Some(id) = HOOK_THREAD.get() {
        unsafe {
            let _ = PostThreadMessageW(*id, WM_QUIT, WPARAM(0), LPARAM(0));
        }
    }
}

pub fn reinstall_soon() {
    REINSTALL.store(true, Ordering::Relaxed);
                                                                                           
    if let Some(id) = HOOK_THREAD.get() {
        unsafe {
            let _ = PostThreadMessageW(*id, WM_NULL, WPARAM(0), LPARAM(0));
        }
    }
}

static HOOK_THREAD: OnceLock<u32> = OnceLock::new();

pub fn start(tx: Sender<KeyEvt>) {
    let _ = TX.set(tx);
    let _ = STATE.set(Mutex::new(State {
        down: [false; 256],
        talk: vec![Part::Ctrl, Part::Alt],
        dictate: vec![Part::Ctrl, Part::Alt, Part::Shift],
        quick_mod: Some(Part::Ctrl),
        quick: Taps { needed: 2, ..Default::default() },
        dict_chord: vec![Part::Ctrl, Part::Win],
        dict_gap_ms: 400,
        dict: Taps { needed: 2, ..Default::default() },
        quick_vk: VK_SPACE.0,
        min_hold_ms: 300,
        tap_max_ms: 400,
        tap_gap_ms: 500,
        active: None,
        poisoned: false,
        paused: false,
        capturing: false,
        trace: false,
    }));
    std::thread::Builder::new()
        .name("dth-keyhook".into())
        .spawn(|| unsafe {
            let hmod = GetModuleHandleW(None).ok();
            let hinst = hmod.map(|h| h.into());
            let hook = match SetWindowsHookExW(WH_KEYBOARD_LL, Some(proc), hinst, 0) {
                Ok(h) => {
                    crate::log::info("hook", "keyboard hook installed");
                    h
                }
                Err(e) => {
                                                                                               
                                                                                                
                                                                                                 
                    crate::log::error_log_add(
                        "hook".into(),
                        format!("the keyboard hook could not be installed, so no hotkey will work: {e}"),
                        None,
                    );
                    return;
                }
            };
            let mut mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), hinst, 0).ok();
            let fg_hook = {
                use windows::Win32::UI::Accessibility::SetWinEventHook;
                let h = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, None, Some(foreground_event), 0, 0, WINEVENT_OUTOFCONTEXT);
                (!h.0.is_null()).then_some(h)
            };
            let _ = HOOK_THREAD.set(GetCurrentThreadId());
            let mut keyboard = hook;

                                                                                                                                                                   




            let mut msg = MSG::default();
            let mut last_count = 0u64;
            let mut last_told = std::time::Instant::now();
            loop {
                                                                                                                                                                                                                                       















                let idle_ms = if crate::cursor::FOCUS_HELD.load(Ordering::Relaxed) { 500 } else { 3000 };
                let wake = MsgWaitForMultipleObjectsEx(None, idle_ms, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
                if wake.0 == 0xFFFF_FFFF {
                    break;
                }
                let mut quit = false;
                while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                    if msg.message == WM_QUIT {
                        quit = true;
                        break;
                    }
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
                if quit {
                    break;
                }
                if SEEN_INPUT.load(Ordering::Relaxed) && !TOLD_SEEN.swap(true, Ordering::Relaxed) {
                    crate::log::info("hook", "the keyboard hook is receiving input");
                }
                                                                                               
                                                                                                
                                                                             
                  
                                                                                                  
                                                                                               
                                                                                                
                                                                                    
                if STATE.get().map(|m| m.lock().trace).unwrap_or(false) && last_told.elapsed() >= std::time::Duration::from_secs(5) {
                    let n = KEY_EVENTS.load(Ordering::Relaxed);
                    if n != last_count {
                        last_told = std::time::Instant::now();
                        crate::log::info("hook", format!("{} key events since the last check", n - last_count));
                        last_count = n;
                    }
                }
                                                                                             
                                                                                      
                let want_mouse = WANT_MOUSE.load(Ordering::Relaxed);
                if want_mouse && mouse.is_none() {
                    mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), hinst, 0).ok();
                    crate::log::info("hook", "mouse hook installed");
                } else if !want_mouse {
                    if let Some(m) = mouse.take() {
                        let _ = UnhookWindowsHookEx(m);
                        crate::log::info("hook", "mouse hook removed: a fullscreen app owns the screen");
                    }
                }

                let asked = REINSTALL.swap(false, Ordering::Relaxed);
                                                                                                
                                                                                              
                                                                                            
                                                                                            
                                                                                              
                                                                                            
                                                 
                if asked || wake == WAIT_TIMEOUT {
                    let _ = UnhookWindowsHookEx(keyboard);
                    match SetWindowsHookExW(WH_KEYBOARD_LL, Some(proc), hinst, 0) {
                        Ok(h) => keyboard = h,
                        Err(e) => {
                                                                                              
                                                                                                
                                                                                
                            crate::log::error_log_add(
                                "hook".into(),
                                format!("the keyboard hook could not be reinstalled, so hotkeys have stopped until Wren is restarted: {e}"),
                                None,
                            );
                            break;
                        }
                    }
                }
            }
            if let Some(h) = fg_hook {
                use windows::Win32::UI::Accessibility::UnhookWinEvent;
                let _ = UnhookWinEvent(h);
            }
            if let Some(m) = mouse {
                let _ = UnhookWindowsHookEx(m);
            }
            let _ = UnhookWindowsHookEx(keyboard);
        })
        .expect("spawn hook thread");
}

#[cfg(test)]
mod chord_tests {
    use super::*;

                                                                                           
       
                                                                                               
                                                                                            
                                                                                             
                                                                                           
                                                                                              
    #[test]
    fn a_chord_held_with_the_generic_modifier_counts_as_held() {
        let generic: [(Part, u16); 3] = [
            (Part::Ctrl, VK_CONTROL.0),
            (Part::Alt, VK_MENU.0),
            (Part::Shift, VK_SHIFT.0),
        ];
        for (part, vk) in generic {
            let mut st = State::default();
            assert!(part_covers(part, vk), "{vk:#x} is part of this chord");
            assert!(!part_down(&st, part), "nothing is held yet");
            st.down[vk as usize] = true;
            assert!(part_down(&st, part), "{vk:#x} is held, so the chord part is held");
        }
    }

                                                                                       
    #[test]
    fn a_chord_held_with_the_sided_modifier_still_counts() {
        let sided: [(Part, u16); 4] = [
            (Part::Ctrl, VK_LCONTROL.0),
            (Part::Alt, VK_RMENU.0),
            (Part::Shift, VK_LSHIFT.0),
            (Part::Win, VK_LWIN.0),
        ];
        for (part, vk) in sided {
            let mut st = State::default();
            st.down[vk as usize] = true;
            assert!(part_down(&st, part), "{vk:#x} is held");
        }
                                                                                 
        let st = State::default();
        assert!(!part_down(&st, Part::Win));
    }

                                                                                             
                                                                                                   
    #[test]
    fn a_settings_write_mid_hold_keeps_the_hold_or_cancels_it() {
        let talk = vec![Part::Ctrl, Part::Alt];
        let dictate = vec![Part::Ctrl, Part::Alt, Part::Shift];
        let mut st = State::default();
        assert_eq!(rechord(&mut st, talk.clone(), dictate.clone()), None, "the first configure has no hold to end");
        st.active = Some(Active { which: Which::Talk, started: Instant::now() });
        st.poisoned = true;

                                                                                        
        assert_eq!(rechord(&mut st, talk.clone(), dictate.clone()), None, "nothing is sent");
        assert!(st.active.is_some(), "the hold carries on, so its release still sends talk up");
        assert!(st.poisoned, "and a poisoned chord stays poisoned until its keys are up");

                                                                                      
        assert_eq!(rechord(&mut st, vec![Part::Ctrl, Part::Win], dictate.clone()), Some(Kind::TalkCancel));
        assert!(st.active.is_none() && !st.poisoned);
        assert_eq!(st.talk, vec![Part::Ctrl, Part::Win]);

        st.active = Some(Active { which: Which::Dictate, started: Instant::now() });
        assert_eq!(rechord(&mut st, talk, vec![Part::Ctrl, Part::Shift]), Some(Kind::DictateCancel));
    }
}

#[cfg(test)]
mod pen_tests {
    use super::pen_event;

                                                                                      
                                                                                                 
                                                    
    #[test]
    fn the_pen_is_down_only_for_a_press_inside_a_talk_hold() {
                                                                                                  
        assert_eq!(pen_event(true, true, true, false), Some(true));
        assert_eq!(pen_event(false, false, true, true), Some(false));
                                                                           
        assert_eq!(pen_event(false, false, false, true), Some(false));
                                                                   
        assert_eq!(pen_event(true, false, true, false), None);
        assert_eq!(pen_event(true, true, false, false), None);
        assert_eq!(pen_event(false, false, true, false), None);
                                                           
        assert_eq!(pen_event(true, true, true, false), Some(true));
    }
}

#[cfg(test)]
mod tap_tests {
    use super::*;
    use std::time::Duration;

    fn taps(needed: u8) -> Taps {
        Taps { needed, ..Default::default() }
    }

                                                         
       
                                                                                              
                                                                                               
                                                                         
    #[test]
    fn a_clean_double_tap_fires_and_a_dirty_one_does_not() {
        let t0 = Instant::now();
        let (max, gap) = (400u128, 500u128);
        let mut t = taps(2);

                                                                              
        let down = |t: &mut Taps, at| observe_tap(t, true, true, true, false, true, at, max, gap, false);
        let up = |t: &mut Taps, at| observe_tap(t, true, false, false, false, false, at, max, gap, false);
        assert!(!down(&mut t, t0), "a press alone is not a tap");
        assert!(!up(&mut t, t0), "one tap is not two");
        assert!(!down(&mut t, t0));
        assert!(up(&mut t, t0), "the second clean tap fires");
        assert_eq!(t.count, 0, "firing resets the count so three taps are not two gestures");

                                                                                            
                                                                                                
        let mut t = taps(2);
        assert!(!observe_tap(&mut t, true, true, true, false, true, t0, max, gap, false));
        assert!(!observe_tap(&mut t, false, true, true, true, true, t0, max, gap, false), "an extra key arrives");
        assert!(!observe_tap(&mut t, true, false, false, true, false, t0, max, gap, false), "so the release is not a tap");

                                                                     
        let mut t = taps(2);
        down(&mut t, t0);
        up(&mut t, t0);
        assert!(!observe_tap(&mut t, false, true, false, false, false, t0, max, gap, false), "another key is not our gesture");
        assert!(!down(&mut t, t0));
        assert!(!up(&mut t, t0), "the run was broken, so this is tap one again");

                                              
        let mut t = taps(2);
        down(&mut t, t0);
        let late = t0 + Duration::from_millis(max as u64 + 50);
        assert!(!up(&mut t, late), "a long press is a hold");

                                                                                                
                                                                                        
        let mut t = taps(2);
        down(&mut t, t0);
        up(&mut t, t0);
        let slow = t0 + Duration::from_millis(gap as u64 + 50);
        down(&mut t, slow);
        assert!(!up(&mut t, slow), "too slow to be a double tap");

                                                                                             
                                                                           
        let mut t = taps(2);
        assert!(!observe_tap(&mut t, true, true, false, false, true, t0, max, gap, false), "half a chord is not the gesture");
        assert!(t.start.is_none(), "the clock must not start on half a chord");

                                                                   
        let mut t = taps(1);
        assert!(!down(&mut t, t0));
        assert!(!up(&mut t, t0), "fewer than two taps means off");

                                                                                            
        let mut t = taps(2);
        observe_tap(&mut t, true, true, true, false, true, t0, max, gap, true);
        assert!(!observe_tap(&mut t, true, false, false, false, false, t0, max, gap, true), "busy means this is part of a turn");
        assert_eq!(t.count, 0, "and it abandons the run rather than leaving half a gesture behind");
    }
}
