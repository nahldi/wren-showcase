                                                                         
import { invoke, Channel } from '@tauri-apps/api/core';
import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';
import { withPlanSignIn } from './plansignin';

export type Monitor = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
     
                                                                                    
    
                                                                                       
                                                                                       
                                                       
     
  hz: number;
};
export type Shot = {
  jpeg_b64: string;
  width: number;
  height: number;
  monitor: Monitor;
     
                                                                                               
                                                                                                 
                                        
     
  src_x: number;
  src_y: number;
  src_w: number;
  src_h: number;
     
                                                                                                                                                                                                                         
     







  read_ms: number;
  mark_ms: number;
  encode_ms: number;
  b64_ms: number;
  cursor: [number, number] | null;
  kind: 'monitor' | 'window';
                                             
  label: string;
  ms: number;
};
export type ActiveWindow = { title: string; process: string; exe: string; hwnd: number };
export type SmartContext = {
  window: ActiveWindow;
  monitor: Monitor;
  cursor: { x: number; y: number };
  ocr: { t: string; x: number; y: number; w: number; h: number }[];
                                                                                       
  elements: { n: string; k: string; x: number; y: number; w: number; h: number }[];
                                                                                              
  cached: boolean;
  ms: number;
} | null;
export type Element = {
  name: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
                                                                                        
  distance: number;
  clickable: boolean;
};
                                                                                      
export type StepClick = { ok: boolean; how: 'focus' | 'invoke' | 'toggle' | 'select' | 'expand' | 'default action'; name: string; x: number; y: number; w: number; h: number };
export type Session = { kind: 'claude' | 'codex'; id: string; title: string; cwd: string; updated_ms: number; last_prompt: string; path: string };
                                                                            
export type SessionMsg = { role: string; text: string; at_ms: number };
export type Reminder = {
  id: number;
  text: string;
  due_ms: number;
  repeat_min: number;
  created_ms: number;
  fired_ms: number | null;
  kind: string;
};
export type WatchInfo = { id: string; what: string; monitor: number; started_ms: number; expires_ms: number; hits: number };
   
                                                                                        
                                                                                        
   
export type CursorEvent = { x: number; y: number; buttons: number };
export type BridgeInfo = { port: number; token: string; url: string };
                                                                                           
export type LogEntry = { at: string; level: 'info' | 'error'; area: string; message: string };
export type ChatGptWebOpen = { created: boolean; visible: boolean; ownProfile: boolean };
export type ChatGptWebInfo = {
  open: boolean;
  visible: boolean;
  url: string | null;
  idleMs: number;
  idleCloseMs: number;
  ownProfile: boolean;
  script: number;
};
                                                                                     
export type ChatGptWebResult = { ok: true; value: unknown } | { ok: false; missing?: boolean; detail?: string };
export type PrivacyCheck = {
  windows: Record<string, { value: number; state: string; hidden: boolean }>;
  localOnly: boolean;
};
export type Metrics = {
     
                                                                                                
                                                                                               
                                                                      
     
  privateWorkingSetMB: number;
  commitMB: number;
  workingSetMB: number;
  processes: number;
  threads: number;
  captureMs: number;
  contextMs: number;
  watches: number;
};

type HttpEvt =
  | { t: 'status'; status: number; headers: [string, string][] }
  | { t: 'chunk'; data: string }
  | { t: 'done' }
  | { t: 'error'; message: string };

export type LessonMeta = {
  id: string;
  title: string;
  created_at: string;
  duration_ms: number;
  process: string;
  window_title: string;
  marks: number;
  narration: number;
  bytes: number;
};

export type HttpReq = {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  body_b64?: string;
  timeout_ms?: number;
                                                                                               
                                                                                        
  binary?: boolean;
};

let seq = 0;
const nextId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;
const pairs = (h?: Record<string, string>) => Object.entries(h ?? {});

   
                                                                    
  
                                                                                           
                                                                              
                                                                                              
                                                                                       
                                                                                               
                                                                                
   
export const ipc = {
  settingsGet: () => invoke<any>('settings_get'),
     
                                                                                            
                                                                                               
     
  settingsSet: (patch: any) => invoke<any>('settings_set', { patch }),
     
                                                                                          
                                                                                             
                                                                         
     
  secretSet: (name: string, value: unknown) => invoke<string[]>('secret_set', { name, value }),
     
                                                                                         
                                                                                            
                                                                
     
  secretNames: () => invoke<string[]>('secret_names'),

                                           
  logTail: (limit?: number) => invoke<LogEntry[]>('log_tail', { limit }),
  logPath: () => invoke<string>('log_path'),
                                                                                               
                                                                                                  
  logNote: (area: string, message: string) => invoke<void>('log_note', { area, message }),
                                                                                                   
  appBuild: () => invoke<{ build: number; version: string }>('app_build'),
     
                                                                                                                                          
     
  flightSave: (reason: string, trace?: string) => invoke<string>('flight_save', { reason, trace: trace ?? null }),
  flightState: () => invoke<{ on: boolean; started: boolean; frames: number; bytes: number; spanMs: number; framesSeen: number; dir: string }>('flight_state'),
     
                                                                                              
                                                                                               
                                                                                               
                                                                        
     
  errorLogAdd: (area: string, message: string, detail?: unknown) => invoke<void>('error_log_add', { area, message, detail }),

                                                                            
    
                                                                                               
                                                                                                
                                                                                             
                                                                                                
                                                                                              
              
    
                                                                                               
                                                                                              
                                                       
  routineClaim: (id: string, windowMs?: number) => invoke<boolean>('routine_claim', { id, windowMs }),
  routineRelease: (id: string) => invoke<void>('routine_release', { id }),
  errorLogTail: (limit?: number) => invoke<Record<string, unknown>[]>('error_log_tail', { limit }),
  errorLogClear: () => invoke<void>('error_log_clear'),

                                                                                                  
  captureTake: () => invoke<Shot[]>('capture_take'),
  captureNow: (all?: boolean, maxEdge?: number) => invoke<Shot[]>('capture_now', { all, maxEdge }),
                                                                          
  captureWindow: (maxEdge?: number) => invoke<Shot>('capture_window', { maxEdge }),
     
                                                                                             
                                                                                          
                                                                       
     
  captureWithStroke: (points: [number, number][], monitor?: number, maxEdge?: number) =>
    invoke<Shot>('capture_with_stroke', { points, monitor, maxEdge }),
                                                                                           
                                                                                                  
                                                                            
                                                                                                      
  screenDetail: (x: number, y: number, w: number, h: number) =>
    invoke<{ cols: number; rows: number; cells: number[]; front?: [number, number, number, number] | null }>('screen_detail', { x, y, w, h }),
     
                                                                                          
                                                                                    
     
  textUnder: (points: [number, number][], budgetMs?: number) => invoke<string[]>('text_under', { points, budgetMs }),
  monitors: () => invoke<Monitor[]>('monitors'),
  activeWindow: () => invoke<ActiveWindow>('active_window'),
                                                                                           
  smartContext: (waitMs?: number) => invoke<SmartContext>('smart_context_take', { waitMs }),
  elementAt: (x: number, y: number) => invoke<Element | null>('element_at', { x, y }),
                                                                                              
  clickTarget: (x: number, y: number, radius?: number) => invoke<Element | null>('click_target', { x, y, radius }),
                                                                                    
                                                                                   
  uiClick: (x: number, y: number, pointer = false) =>
    invoke<{ ok: boolean; how: 'invoke' | 'toggle' | 'select' | 'expand' | 'default action' | 'pointer'; name: string; x: number; y: number; w: number; h: number }>('ui_click', { x: Math.round(x), y: Math.round(y), pointer }),
                                                                                     
                                                                                                
                                                                                              
  uiClickStep: (x: number, y: number, hwnd: number, name: string) =>
    invoke<StepClick>('ui_click_step', { x: Math.round(x), y: Math.round(y), hwnd, name }),
                                                                                            
                                                                                             
  focusIsStep: (hwnd: number, name: string) => invoke<boolean>('focus_is_step', { hwnd, name }),
                                                                                             
  privacyCheck: () => invoke<PrivacyCheck>('privacy_check'),
  metrics: () => invoke<Metrics>('metrics'),

                                                                                 
  hotkeyCapture: (timeoutMs?: number) => invoke<string[]>('hotkey_capture', { timeoutMs }),
  hotkeyCaptureCancel: () => invoke<void>('hotkey_capture_cancel'),

     
                                                                    
    
                                                                                                
                                                                                               
                                                                                          
                                                                                          
                                                                           
     
  open: (target: string, args?: string) => invoke<void>('open_target', { target, args }),
                                                                                                   
                                                                                              
  pathKind: (target: string) => invoke<'folder' | 'shadowed' | 'file' | 'missing' | 'other'>('path_kind', { target }),
     
                                                                                            
                            
    
                                                                                               
                                                                                         
                                                                                              
                                                                                             
                                                                             
     
  openTerminal: (program: 'claude' | 'codex', prompt?: string, cwd?: string) => invoke<void>('open_terminal', { program, prompt, cwd }),
                                                                                              
                                                                                                
                                                                                                
                        
  openSignIn: (which: 'claude-token' | 'claude' | 'codex') => invoke<void>('open_signin', { which }),
                                                                                
  projectsList: (root: string) => invoke<string[]>('projects_list', { root }),
                                                                                            
                                                                                             
                                                           
  projectMake: (root: string, name: string) => invoke<string>('project_make', { root, name }),
                                                                                               
                                                                                            
                
  openInClaudeApp: (cwd: string, session: string) => invoke<void>('open_in_claude_app', { cwd, session }),
  mediaKey: (name: string, times?: number) => invoke<void>('media_key', { name, times }),
  lockPc: () => invoke<void>('lock_pc'),
                                                               
  notify: (title: string, body?: string) => invoke<void>('notify', { title, body }),
  clipboardGet: () => invoke<string | null>('clipboard_get'),
  clipboardSet: (text: string) => invoke<void>('clipboard_set', { text }),
  typeText: (text: string) => invoke<void>('type_text', { text }),

  fsRead: (rel: string) => invoke<string>('fs_read', { rel }),
                                                                                                  
                                                                                                    
  taskOutputRead: (task: string, name: string, max?: number) => invoke<{ text: string; size: number; read: number }>('task_output_read', { task, name, max }),
                                                                                    
  fsReadB64: (rel: string) => invoke<string>('fs_read_b64', { rel }),
  fsWrite: (rel: string, text: string) => invoke<void>('fs_write', { rel, text }),
     
                                                                                          
                                                                                               
                                                                             
     
  fsAppend: (rel: string, text: string) => invoke<void>('fs_append', { rel, text }),
  fsWriteB64: (rel: string, b64: string) => invoke<string>('fs_write_b64', { rel, b64 }),
     
                                                                                            
                                                                                               
                                                                 
     
  fsList: (rel: string) => invoke<string[]>('fs_list', { rel }),
  fsRemove: (rel: string) => invoke<void>('fs_remove', { rel }),
  dataDir: () => invoke<string>('data_dir'),
  homeDir: () => invoke<string>('home_dir'),

  overlayBusy: (busy: boolean) => invoke<void>('overlay_busy', { busy }),
     
                                                             
    
                                                                                                
                                                                                     
                                                                                          
                                                                
     
  overlayFocus: (on: boolean) => invoke<void>('overlay_focus', { on }),
  overlayHitRects: (rects: [number, number, number, number][]) => invoke<void>('overlay_hit_rects', { rects }),
                                                                                                   
  overlayHopReady: () => invoke<void>('overlay_hop_ready'),
                                                                                                     
  overlayWatching: () => invoke<void>('overlay_watching'),

                                                                                        
    
                                                                                         
                                                                                              
                                                                       
    
                                                                                                
                                                                                              
                                                                                                
                                                                                       
  overlayPinMonitor: (monitor: number | null) => invoke<void>('overlay_pin_monitor', { monitor }),

                                                                               
    
                                                                                              
                                                                                             
                                                                                               
                                                                                                
                          
    
                                                                                              
                     
    
                                                                                               
                                                                                             
                                                                                                 
                                                                                                    
  foregroundText: (maxChars?: number, budgetMs?: number) =>
    invoke<{
      kind: 'page' | 'document' | 'field' | 'none';
      url?: string | null;
      title: string;
      process: string;
      text: string;
      chars: number;
      truncated: boolean;
      ms: number;
      detail?: string | null;
                                                                                                                                                                                                                                                                             















      total_chars?: number | null;
    }>('foreground_text', { maxChars, budgetMs }),
     
                                                                                            
                                                                                             
                       
    
                                                                                            
                                                                                             
                                                                                                 
                                                                                                  
                                                                                                  
                          
    
                                                                                       
                                                                                                  
                 
    
                                                                                              
                                                                                              
                                                                                            
                                                                                                
             
     
  quickbarShow: () => invoke<void>('quickbar_show'),
  quickbarHide: () => invoke<void>('quickbar_hide'),
  panelOpen: (page?: string) => invoke<void>('panel_open', { page }),
     
                                                                                                                                                                                                                                                                                                                                                                          
   















  panelReset: () => invoke<void>('panel_reset'),
  quit: () => invoke<void>('app_quit'),

     
                                                                                                
                                                         
     
  sessions: (limit?: number) => invoke<Session[]>('sessions_list', { limit }),
     
                                                                                                  
                                                                                               
                                                                                       
     
  sessionsTail: (kind: string, id: string, turns?: number) => invoke<SessionMsg[]>('sessions_tail', { kind, id, turns }),
     
                                                                                             
                                                                                                 
                                                    
     
  claudePane: (title: string) => invoke<{ panes: number; draft: boolean; detail: string }>('claude_app_pane', { title }),
     
                                                                                                 
                                                                                                
                                                            
     
  claudeSend: (title: string, text: string, busy: boolean) => invoke<{ ok: boolean; sent: boolean; queued: boolean; detail: string }>('claude_app_send', { title, text, busy }),
  which: (program: string) => invoke<string | null>('proc_which', { program }),

                                                                      
  reminderAdd: (text: string, opts?: { dueMs?: number; inMinutes?: number; repeatMin?: number; kind?: string }) =>
    invoke<Reminder>('reminder_add', {
      text,
      dueMs: opts?.dueMs,
      inMinutes: opts?.inMinutes,
      repeatMin: opts?.repeatMin,
      kind: opts?.kind,
    }),
  reminderList: (includeDone?: boolean) => invoke<Reminder[]>('reminder_list', { includeDone }),
  reminderCancel: (id: number) => invoke<boolean>('reminder_cancel', { id }),
  reminderSnooze: (id: number, minutes?: number) => invoke<boolean>('reminder_snooze', { id, minutes }),

                                                                                    
  watchStart: (what: string, minutes?: number, monitor?: number) => invoke<WatchInfo>('watch_start', { what, minutes, monitor }),
  watchStop: (id?: string) => invoke<number>('watch_stop', { id }),
  watchList: () => invoke<WatchInfo[]>('watch_list'),

     
                                                                                           
                                                                                          
                                                           
     
  netLocalOnly: (on: boolean) => invoke<{ localOnly: boolean; cancelledRequests: number }>('net_local_only', { on }),

                                                                                          
  latencyMark: (tag: string) => invoke<number>('latency_mark', { tag }),

     
                                                                                            
                                                                                     
                                                                                                
                                                   
     
  chatgptWeb: {
    open: (show?: boolean) => invoke<ChatGptWebOpen>('chatgptweb_open', { show }),
    show: () => invoke<void>('chatgptweb_show'),
    hide: () => invoke<void>('chatgptweb_hide'),
    close: () => invoke<boolean>('chatgptweb_close'),
    info: () => invoke<ChatGptWebInfo>('chatgptweb_info'),
    call: (method: string, args?: unknown[], timeoutMs?: number) =>
      invoke<ChatGptWebResult>('chatgptweb_call', { method, args, timeoutMs }),
    reset: () => invoke<void>('chatgptweb_reset'),
  },

                                                               
  bridgeInfo: () => invoke<BridgeInfo | null>('bridge_info'),
                                      
  bridgeReply: (id: string, text: string) => invoke<boolean>('bridge_reply', { id, text }),
                                                        
  bridgeSetTasks: (tasks: unknown) => invoke<void>('bridge_set_tasks', { tasks }),

     
                                                                                                                                                                                                                                                                  
     







  fullscreenAppActive: () => invoke<boolean>('fullscreen_app_active'),

                                                                     
    
                                                                                              
                                                                                             
                                                                                               
                                                                                               
                                                                                             
                
    
                                                                                             
                                                                           
    
                                                                                            
                                                                                          
                                                                                                 
                                                                                             
                                                                                      
                                                 
    
                                                                                               
                                                                                           
    
                                                                                                
                                                                               
                                                                                         
    
                                                                                               
                                                                                                
                                                                                             
                                                                   
    
                                                                                            
                                                                                           
                                                                                                
                                                                                              
                                                                                            
                                                                     
    
                                                                                                 
                                                                                       
                                                                                                
                                                                          
                                                                                         
                                                                                                
                                                                                                
                                                                                          
  lessonSave: (
    title: string,
    process: string,
    windowTitle: string,
    screen: { w: number; h: number; scale: number },
    durationMs: number,
    marks: { at_ms: number; mark: unknown }[],
    narration: { at_ms: number; text: string }[],
  ) => invoke<LessonMeta>('lesson_save', { title, process, windowTitle, screen, durationMs, marks, narration }),
                                                          
    
                                                                                                 
                                                                                               
                                                                                             
                                                                                                 
                          
  lessonList: () => invoke<{ lessons: LessonMeta[]; unreadable: number }>('lesson_list'),
                                               
  lessonGet: (id: string) =>
    invoke<{
      v: number;
      id: string;
      title: string;
      created_at: string;
      duration_ms: number;
      process: string;
      window_title: string;
      screen: { w: number; h: number; scale: number };
      marks: { at_ms: number; mark: unknown }[];
      narration: { at_ms: number; text: string }[];
    }>('lesson_get', { id }),
                                                              
  lessonDelete: (id: string) => invoke<void>('lesson_delete', { id }),

                                                                              
    
                                                                                              
                                                                                               
                                                                                            
                                                                                          
    
                                                                                                
                                                                                          
                                                                                                
                                                       
    
                                                                                               
                                                                                              
    
                                                                                                
                                                                              
    
                                                                                                 
                                                                                              
                                                                                        
                                                    
  caretContext: (around?: number) =>
    invoke<{
      found: boolean;
      kind: 'field' | 'document' | 'none';
      host?: string | null;
      title: string;
      process: string;
      before: string;
      after: string;
      selected: string;
      selection: 'text' | 'empty' | 'unavailable';
      ms: number;
      detail?: string | null;
    }>('caret_context', { around }),

                                                                                               
                                               
    
                                                                                                
                                                                                          
                                                                                   
    
                               
    
                                                                                  
    
                                                                                                 
                                                                                              
                                                                                              
                                                                                            
              
    
                                                                                           
                                                                                              
                                                                                            
                            
    
                                                                                                
                                                                                                 
                                                                                              
    
                                                                                                
                                                                                                
  stepArm: (x: number, y: number, radius?: number, timeoutMs?: number, dwellMs?: number) =>
    invoke<{ id: string; name: string; kind: string; x: number; y: number; w: number; h: number; timeout_ms: number }>('step_arm', {
      x,
      y,
      radius,
      timeoutMs,
      dwellMs,
    }),
                                                              
  stepDisarm: () => invoke<void>('step_disarm'),

  quietState: () =>
    invoke<{
      quiet: boolean;
      reasons: string[];
      unknown: string[];
      detail: string;
      fullscreen_staleness_ms: number;
    }>('quiet_state'),
};

                                                                    
  
                                                                                              
                                                                                           
                                                                                               
                                
  
                                                                                           
                                                                                               
                                                                        
  
                                                                                           
                                                                                                
                                                                                                 
                   
export async function http(req: HttpReq): Promise<{ status: number; headers: [string, string][]; body: string; body_b64: string }> {
  return invoke('http_request', {
    req: {
      id: nextId(),
      method: req.method ?? 'POST',
      url: req.url,
      headers: pairs(req.headers),
      body: req.body,
      body_b64: req.body_b64,
      timeout_ms: req.timeout_ms,
      binary: req.binary ?? false,
    },
  });
}

                                                                                                 
export function httpStream(req: HttpReq, onText: (s: string) => void, signal?: AbortSignal): Promise<{ status: number; headers: [string, string][] }> {
  const id = nextId();
  return new Promise((resolve, reject) => {
    let status = 0;
    let headers: [string, string][] = [];
    let errBody = '';
    let body = '';
    const ch = new Channel<HttpEvt>();
    const onAbort = () => {
      invoke('http_abort', { id }).catch(() => {});
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    ch.onmessage = (e) => {
      if (e.t === 'status') {
        status = e.status;
        headers = e.headers;
      } else if (e.t === 'chunk') {
        if (status >= 400) errBody += e.data;
        else {
          if (body.length < SCRIPT_NOTE_MAX) body += e.data;
          onText(e.data);
        }
      } else if (e.t === 'done') {
        signal?.removeEventListener('abort', onAbort);
        if (status >= 400) reject(new HttpError(status, errBody));
        else {
          resolve({ status, headers });
          if (body.length < SCRIPT_NOTE_MAX) noteDrawingScript(body);
        }
      } else if (e.t === 'error') {
        signal?.removeEventListener('abort', onAbort);
        reject(new Error(e.message));
      }
    };
    invoke('http_stream', {
      req: { id, method: req.method ?? 'POST', url: req.url, headers: pairs(req.headers), body: req.body, body_b64: req.body_b64, timeout_ms: req.timeout_ms },
      onEvent: ch,
    }).catch(reject);
  });
}

                                                                                             
const SCRIPT_NOTE_MAX = 1_000_000;

                                                                                                
                                                                                                  
                                   
export function streamedText(raw: string): string {
  let text = '';
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') continue;
    try {
      const j = JSON.parse(data);
      const d = j?.delta;
      if (d && typeof d === 'object' && d.type === 'text_delta' && typeof d.text === 'string') text += d.text;
      else if (typeof d === 'string' && typeof j?.type === 'string' && j.type.endsWith('output_text.delta')) text += d;
      else if (typeof j?.choices?.[0]?.delta?.content === 'string') text += j.choices[0].delta.content;
    } catch {
                                             
    }
  }
  return text;
}

                                                                                            
                                          
export function scriptCards(text: string): { opened: number; closed: number } {
  return {
    opened: (text.match(/\[\s*SHEET\s*:(?!\s*close\b)/gi) ?? []).length,
    closed: (text.match(/\[\s*SHEET\s*:\s*close\b/gi) ?? []).length,
  };
}

                                                                                                   
                                                                                             
                                                                                              
                                                                                       
function noteDrawingScript(raw: string): void {
  const text = streamedText(raw);
  const { opened, closed } = scriptCards(text);
  if (!opened) return;
  invoke('log_note', {
    area: 'card',
    message: `drawing script ended: ${text.length} chars, ${opened} card${opened === 1 ? '' : 's'} opened, ${closed} closed by the script${closed < opened ? ', so the brain closes it' : ''}`,
  }).catch(() => {});
}

export class HttpError extends Error {
  constructor(public status: number, public body: string) {
    super(friendlyHttp(status, body));
  }
}

function friendlyHttp(status: number, body: string): string {
  let msg = body;
  try {
    const j = JSON.parse(body);
    msg = j?.error?.message ?? j?.error?.code ?? j?.detail ?? j?.message ?? (typeof j?.error === 'string' ? j.error : body);
  } catch {}
  msg = String(msg).slice(0, 240);
  if (status === 401 || status === 403) return `Sign-in problem (${status}): ${msg}`;
  if (status === 429) return `Rate limited (429): ${msg}`;
  return `HTTP ${status}: ${msg}`;
}

type ProcEvt = { t: 'started'; pid: number } | { t: 'out'; line: string } | { t: 'err'; line: string } | { t: 'exit'; code: number | null };

export type ProcHandle = {
  id: string;
  done: Promise<number | null>;
  kill: () => void;
  write: (s: string) => Promise<void>;
                                                                                                                                                                                                                                                                 










  closeStdin: () => Promise<boolean>;
};

   
                                                                                            
                                                            
  
                                                                                              
                                                                                               
  
                                                                                          
                                                                                            
                                                                                            
                                                                                            
                                                                                               
                                                                                                
                                                                                               
                                                                                             
                              
   
                                                                                               
                                                                                                 
const START_WAIT_MS = 10_000;

export function spawn(
  program: string,
  args: string[],
  opts: {
    cwd?: string;
    env?: Record<string, string | null>;
    stdin?: string;
    keepStdin?: boolean;
    onOut?: (l: string) => void;
    onErr?: (l: string) => void;
  },
): ProcHandle {
  const id = nextId();
  const ch = new Channel<ProcEvt>();
  let resolveDone!: (c: number | null) => void;
  const done = new Promise<number | null>((r) => (resolveDone = r));
                                                                                                   
                                                                                              
                                                                                                 
                                                                                           
                                                                                                  
                                                                           
  let resolveStarted!: () => void;
  const started = new Promise<void>((r) => (resolveStarted = r));
  ch.onmessage = (e) => {
    if (e.t === 'started') resolveStarted();
    else if (e.t === 'out') opts.onOut?.(e.line);
    else if (e.t === 'err') opts.onErr?.(e.line);
    else if (e.t === 'exit') {
      resolveStarted();
      resolveDone(e.code);
    }
  };
  invoke('proc_spawn', {
                                                                                                     
    req: { id, program, args, cwd: opts.cwd, env: Object.entries(withPlanSignIn(program, opts.env)), stdin: opts.stdin, keep_stdin: !!opts.keepStdin },
    onEvent: ch,
  }).catch((err) => {
    opts.onErr?.(String(err));
    resolveStarted();
    resolveDone(-1);
  });
  return {
    id,
    done,
                                                                                             
                                                                                                
                                                                 
    kill: () => {
      void invoke('proc_kill', { id }).catch(() => {});
      void started.then(() => invoke('proc_kill', { id })).catch(() => {});
    },
    write: (s: string) => {
      let timer = 0;
      return Promise.race([
        started,
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(`${program} did not report that it started within ${START_WAIT_MS / 1000} s, so nothing was written`)), START_WAIT_MS);
        }),
      ])
        .finally(() => window.clearTimeout(timer))
        .then(() => invoke('proc_write', { id, data: s }));
    },
    closeStdin: () => invoke<boolean>('proc_close_stdin', { id }).catch(() => false),
  };
}

export { emit, listen };
export type { UnlistenFn };
