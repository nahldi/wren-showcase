                                                                                                                     
                                                                                                                       
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ipc, listen, type Session, type UnlistenFn } from '../../shared/ipc';

export type { Session };

                                                                                                                      
export const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export class NotConnected extends Error {
  constructor(what = 'Wren core') {
    super(`Not connected to ${what}. Open this page from the Wren app (npm run dev) to see live data.`);
    this.name = 'NotConnected';
  }
}

                                    

export type Effort = 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'ultra';
export type RoleChoice = { provider: string; model: string; effort?: Effort;                                                            fast?: boolean;                                                                     fastFor?: string };
export type Role = 'chat' | 'fast' | 'vision' | 'agent' | 'voice' | 'draw';
   
                                                                                                                    
                                                                                                     
  
                                                                                                                   
                                                                                                                    
                                                                                                                
                   
   
export type Hotkeys = {
  talk: string[];
  dictate: string[];
  panel: string[];
  clear: string[];
                                                                                                  
  quickbarKey: string;
  quickbarTapKey: string;
  quickbarTaps: number;
                                                                                                       
  dictateToggle: string[];
  dictateToggleTaps: number;
  dictateToggleGapMs: number;
                                                                                    
  minHoldMs: number;
};

                                                                                                             
export type HotkeyRepairNotice = { from: string; to: string; at: string; why: string };

   
                                                                                                            
  
                                                                                                                   
                                                                                                                     
                                               
   
export type Notices = { hotkeyRepair?: HotkeyRepairNotice | null };
export type Settings = {
  version: number;
  onboarded: boolean;
  hotkeys: Hotkeys;
  companion: {
    color: string;
    size: number;
    followCursor: boolean;
    hideInFullscreen: boolean;
    style: 'orb' | 'dot' | 'ring';
                                                          
    docked: boolean;
                                                                                                  
    shakeToDetach: boolean;
                                                                                                                  
    shakeSensitivity: number;
                                                                                                                                  
    highlightWhileTalking: boolean;
  };
                                                                                                
                                                                                             
                                                                                               
                   
  privacy: { showInRecordings: boolean; keepScreensInHistory: boolean; markCursor: boolean; allMonitors: boolean; history: boolean; localOnly?: boolean };
  voice: {
    speak: boolean;
    speakTyped: boolean;
    tts: 'edge' | 'system' | 'off';
    voice: string;
    rate: number;
    stt: string;
    whisperModel: string;
    language: string;
    captions: boolean;
                                                                                                            
    localQuality: 'best' | 'balanced' | 'small' | 'legacy';
                                                                                         
    micDeviceId: string;
                                                                                               
                                                                                                       
                                       
    outputDeviceId: string;
                                                                                                  
    localGpu?: boolean;
                                                                                    
                                                                                        
    autoFetch?: boolean;
                                                                                          
                                                                                                      
    localUnsound?: string[];
    localUnsoundStamp?: string;
  };
  models: {
    chat: RoleChoice;
    fast: RoleChoice;
                                                                                            
    voice?: RoleChoice;
    draw?: RoleChoice;
    vision: RoleChoice;
    agent: { runner: 'claude' | 'codex'; model: string; provider?: string; effort?: Effort };
                                                                                       
                                           
    project?: { claude?: string; codex?: string };
  };
                                                                                               
    
                                                                                               
                                                                                                  
                                                                                                
                                                                                           
                                                                                                 
                                                                                               
                                                                                            
    
                                                                                                 
                        
  localOnly: boolean;
  providers: Record<string, { baseUrl?: string; model?: string }>;
  sounds: { enabled: boolean; volume: number };
  launchAtLogin: boolean;
     
                                                                                                                                                  
     
  taskbarEntry: boolean;
  smartContext: { ocr: boolean; uia: boolean; activeWindow: boolean };
                                                                                                  
  picker?: { shown?: string[] };
                                                                                                                    
                                                                                                                      
                                                                       
  lessons: { save: boolean; maxCount: number; maxBytes: number };
                                                                                               
                                                                                                 
                                                                                              
  sessions: { claudeEnabled: boolean; codexEnabled: boolean; speakFinished: boolean; announceFinished?: boolean };
                                                                                      
                                                                          
  tasks: { speakAlerts: boolean;                                                                                              projectsRoot?: string };
                                                                                                
                                                                                                  
  notifications: { toasts: boolean };
                                                                                               
  actions: { permission: 'ask' | 'allow' | 'auto'; planRuns?: boolean };
                                                                                        
  answer: { maxTokens: number };
                                                                                            
                                                        
  routing?: { on?: boolean; soft?: number; hard?: number };
                                                                                               
                                                                                       
                                                                               
  notch?: { positions?: Record<string, number> | null };
                                                                                               
                                                                                                  
  diagnostics?: { notchTrace?: boolean; selfTest?: boolean };
  appearance: { theme: 'system' | 'light' | 'dark' };
  notices: Notices;
};

                                                                                                                          
export const defaultSettings: Settings = {
  version: 1,
  onboarded: false,
                                                                                                                     
                                                            
  hotkeys: {
    talk: ['ctrl', 'alt'],
    dictate: ['ctrl', 'alt', 'shift'],
    panel: ['ctrl', 'alt', 'h'],
    clear: ['esc'],
    quickbarKey: 'space',
    quickbarTapKey: 'ctrl',
    quickbarTaps: 2,
    dictateToggle: ['ctrl', 'win'],
    dictateToggleTaps: 2,
    dictateToggleGapMs: 400,
    minHoldMs: 300,
  },
  companion: { color: '#7C9CFF', size: 1, followCursor: true, hideInFullscreen: true, style: 'orb', docked: false, shakeToDetach: true, shakeSensitivity: 0.5, highlightWhileTalking: true },
                                                                                                                                                                                              





  privacy: { showInRecordings: true, keepScreensInHistory: false, markCursor: true, allMonitors: false, history: true },
  diagnostics: { notchTrace: false, selfTest: false },
                                                                                               
                                                                                                    
                                                                                                
  voice: { speak: true, speakTyped: false, tts: 'system', voice: '', rate: 0, stt: 'whisper-local', whisperModel: 'onnx-community/whisper-base', language: 'auto', captions: false, localQuality: 'balanced', micDeviceId: '', outputDeviceId: '' },
  models: { chat: { provider: '', model: '' }, fast: { provider: '', model: '' }, voice: { provider: '', model: '' }, draw: { provider: '', model: '' }, vision: { provider: '', model: '' }, agent: { runner: 'claude', model: '' } },
  localOnly: false,
  providers: {},
  sounds: { enabled: true, volume: 0.5 },
                                                                                                                                         









  launchAtLogin: false,
  taskbarEntry: false,
  smartContext: { ocr: true, uia: true, activeWindow: true },
  lessons: { save: false, maxCount: 50, maxBytes: 8 * 1024 * 1024 },
                                                          

  sessions: { claudeEnabled: true, codexEnabled: true, speakFinished: false },
  tasks: { speakAlerts: true },
  notifications: { toasts: true },
  actions: { permission: 'ask' },
  answer: { maxTokens: 1400 },
  appearance: { theme: 'system' },
  notices: {},
};

function deepMerge<T>(base: T, patch: any): T {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return (patch ?? base) as T;
  const out: any = { ...(base as any) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;
type Patch = DeepPartial<Settings> & Record<string, unknown>;

let current: Settings = defaultSettings;
let loaded = false;
let loadError: unknown = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((s) => s());

                                                                                    
  
                                                                                              
                                                                                              
                                               
function adopt(raw: unknown): Settings {
  const s = deepMerge(defaultSettings, raw);
  return { ...s, localOnly: s.privacy?.localOnly ?? false };
}

async function loadSettings() {
  if (!inTauri) {
    loaded = true;
    loadError = new NotConnected();
    notify();
    return;
  }
  try {
    const s = await ipc.settingsGet();
    current = adopt(s);
    loadError = null;
  } catch (e) {
    loadError = e;
  }
  loaded = true;
  notify();
}

let unlistenSettings: UnlistenFn | null = null;
if (inTauri) {
  loadSettings();
  listen<any>('settings', (e) => {
    current = adopt(e.payload);
    notify();
  }).then((u) => (unlistenSettings = u));
  window.addEventListener('beforeunload', () => unlistenSettings?.());
} else {
  loadSettings();
}

                                                                                                                     
export async function patchSettings(patch: Patch): Promise<void> {
  current = deepMerge(current, patch);
  notify();
  if (!inTauri) return;
  await ipc.settingsSet(patch);
}

                                                                                                                         
export function useSettings(): { s: Settings; patch: typeof patchSettings; ready: boolean; error: unknown } {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
  const st = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => `${loaded}:${loadError ? 1 : 0}`,
  );
  return { s, patch: patchSettings, ready: st.startsWith('true'), error: loadError };
}

export function settingsSnapshot(): Settings {
  return current;
}

                                          

export type AuthKind = 'claude-cli' | 'codex-cli' | 'claude-sub' | 'chatgpt-sub' | 'key' | 'none' | (string & {});
export type ProviderInfo = {
  id: string;
  label: string;
  blurb?: string;
  auth: AuthKind;
  transport?: 'http' | 'cli';
  free?: boolean;
  local?: boolean;
  secret?: string;
  keyUrl?: string;
  baseUrl?: string;
  defaultModel?: string;
                                                                              
  efforts?: string[];
                                                                             
  program?: string;
  install?: string;
  oneShot?: boolean;
};
export type HealthState = 'ready' | 'needs-key' | 'not-installed' | 'not-signed-in' | 'no-models' | 'offline' | 'blocked-local-only' | 'error' | (string & {});
                                                                                                                     
export type PlanUsage = { window: string; usedPct: number; resetsAt?: number }[];
export type Health = { ok: boolean; detail: string; state?: HealthState; fix?: string; plan?: string; usage?: PlanUsage; ms?: number; signedIn?: boolean; models?: number };
export type ModelInfo = { id: string; label?: string; vision?: boolean; free?: boolean; note?: string; efforts?: string[] };
                                                                                                                
export type Voice = { id: string; name: string; engine?: string; locale?: string; gender?: string; local?: boolean; realistic?: boolean; note?: string; needs?: string };
export type TaskStatus = 'starting' | 'queued' | 'running' | 'needs-you' | 'done' | 'failed' | 'cancelled' | 'stopped' | 'timed-out';
export type Task = { id: string; title: string; status: TaskStatus; brief?: string; runner?: string; cwd?: string; line?: string; lines: string[]; question?: string; summary?: string; result?: string; error?: string; startedAt?: number; endedAt?: number; sessionId?: string; project?: boolean };
export type Ok ={ ok: boolean; error?: string; detail?: string; id?: string; say?: string };
export type CreateSpec = { app: 'claude-code' | 'codex' | 'claude-web' | 'chatgpt-web'; prompt?: string; cwd?: string; visible?: boolean };
export type Proof = { on: boolean; passed: boolean; lines: { label: string; ok: boolean; detail: string }[]; attempted: number; blocked: number };
export type Fact = { id: string; text: string; at?: number };
export type ProfileEntry = { id: string; kind: 'about' | 'preference' | 'project' | 'person' | 'recurring'; text: string; at: number; first: number; hits: number };
export type HistoryItem = { id: string; at: number;                                                                                        threadId?: string; kind?: 'voice' | 'typed' | 'woken'; question: string; answer: string; provider?: string; model?: string; timings?: Record<string, number | undefined>; screen?: string; shot?: string; app?: string; pointed?: number; error?: string; plan?: PlanUsage; truncated?: boolean; timedOut?: boolean; usage?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number };                                                            visual?: import('./visual').StoredVisual };
                                                                                                
                                                                                                
export type TurnInput = { kind: 'voice' | 'typed'; text?: string; signal?: AbortSignal; role?: 'chat' | 'fast' | 'vision'; suggested?: boolean };
export type TurnResult = { id?: string; answer: string; directives?: unknown[]; usage?: unknown; provider: string; model: string; timings: Record<string, number | undefined>; error?: string; plan?: PlanUsage; truncated?: boolean; timedOut?: boolean };
                                                                                                           
                                                                                       
export type DownloadProgress = { status?: string; file?: string; loaded?: number; total?: number; pct?: number; progress?: number };
                                                                                                                   
                                                   
export type Brain = {
  runTurn(input: TurnInput): Promise<TurnResult>;
  providers: {
    list(): Promise<ProviderInfo[]> | ProviderInfo[];
    health(id: string, force?: boolean): Promise<Health>;
    cachedHealth?(id: string): Health | null;
    models(id: string): Promise<ModelInfo[]>;
    efforts(id: string, model?: string): Promise<{ list: string[]; def?: string }>;
                                                                                            
    shown?(): string[] | null;
    pick(role: Role): Promise<RoleChoice | null> | RoleChoice | null;
                                                                                   
                                                                                                   
    visionNote?(role: Role): string;
                                                                             
    choose(role: Role, provider: string, model?: string, effort?: string | null): Promise<unknown>;
                                                                                              
    usage(id: string): Promise<PlanUsage | null>;
  };
  voices: {
    list(): Promise<any[]>;
                                                                                  
    automatic(): Promise<string>;
    preview(id: string, line?: string): Promise<void>;
    choose(id: string): Promise<unknown>;
                                                             
    available(): Promise<boolean>;
                                                                                                      
                            
    download(onProgress?: (p: DownloadProgress) => void): Promise<unknown>;
    onProgress(fn: (p: DownloadProgress) => void): () => void;
    cacheSize(): Promise<number>;
    cacheWhere?(): Promise<string> | string;
    clearCache(): Promise<unknown>;
                                                                      
    rescan(): Promise<any[]>;
    openNaturalSettings?(): Promise<unknown> | unknown;
  };
                                                                                             
  speech: {
    download(onProgress?: (p: DownloadProgress) => void): Promise<unknown>;
    onProgress(fn: (p: DownloadProgress) => void): () => void;
    ready(): Promise<boolean>;
    cacheSize(): Promise<number>;
    cacheWhere?(): Promise<string> | string;
    clearCache(): Promise<unknown>;
    note: string;
  };
  speak(text: string, cfg?: unknown): Promise<void>;
  tasks: { start(spec: { title: string; brief: string; runner: 'claude' | 'codex'; cwd?: string }): Promise<Ok | Task | string>; list(): Task[] | Promise<Task[]>; stop(id: string): unknown; reply(id: string, text: string): Promise<Ok | void>; onUpdate(fn: (t: Task) => void): () => void; forget(id: string): void };
                                                                                              
                                                                                                
                                                                             
  sessions: { list(limit?: number): Promise<Session[]>; problem?(): string; send(nameOrId: string, message: string): Promise<Ok | void>; create(spec: CreateSpec): Promise<Ok | unknown> };
  memory: { list(): Promise<Array<Fact | string>>; problem?(): string; add(fact: string, source?: string): Promise<void | { ok: boolean; reason?: string }>; forget(match: string): Promise<unknown>; edit(id: string, text: string): Promise<{ ok: boolean; reason?: string }> };
                                                                                        
                                                                          
  profile?: {
    list(): Promise<ProfileEntry[]>;
    problem(): string;
    unreadableLines(): number;
    size(): Promise<{ bytes: number; entries: number; maxBytes: number; maxEntries: number; fileBytes: number }>;
    forget(id: string): Promise<boolean>;
    edit(id: string, text: string): Promise<{ ok: boolean; reason?: string }>;
    clear(): Promise<{ ok: boolean; reason?: string }>;
    invalidate(): Promise<void>;
  };
  history: { list(limit?: number): Promise<any[]>; problem?(): string; get(id: string): Promise<any>; remove(id: string): Promise<unknown>; clear(): Promise<unknown> };
  reminders: { list(includeDone?: boolean): Promise<Reminder[]>; add(text: string, when: { in?: string; at?: string }): Promise<Reminder | null>; remove(id: string): Promise<unknown> };
  localOnly: { get(): boolean; set(on: boolean): Promise<unknown>; proof(): Promise<Proof>; willChange(): Promise<string[]> };
                                                                                             
                                                                                                    
  openMicSettings?(): Promise<void>;
};

                                                                                               
                                                                     
  
                                                                                                
                                                                                               
                                                                                              
                                                                                                
                                                  
  
                                                                                                
                                                                                                
                                                                                                  
                                                                                             
  
                                                                                     
                                                                                               
                                                                                            
                        
export async function chooseRole(role: Role, provider: string, model: string, effort?: Effort): Promise<void> {
  const b = await brain();
  await b.providers.choose(role, provider, model, effort);
  await patchSettings({ models: { [role]: { provider, model, effort } } } as Patch);
}

                                                                                    
export async function setRoleFast(role: Role, on: boolean, route: string): Promise<void> {
                                                                                           
  await patchSettings({ models: { [role]: { fast: on, fastFor: route } } } as Patch);
}

                                                                           
  
                                                                                                 
                                                                                                 
                                                                                                 
                                                                                            
                                                                                              
                      
export async function setRoleModel(role: Exclude<Role, 'agent'>, pick: { provider: string; model: string; effort: Effort | null }): Promise<void> {
  const b = await brain();
  await b.providers.choose(role, pick.provider, pick.model, pick.effort);
  await patchSettings({ models: { [role]: { provider: pick.provider, model: pick.model, effort: pick.effort } } } as unknown as Patch);
}

                                                                                           
export async function setLocalOnly(on: boolean): Promise<void> {
  const b = await brain();
  await b.localOnly.set(on);
                                                                                              
                                                                                            
                                                   
  current = deepMerge(current, { localOnly: on, privacy: { localOnly: on } });
  notify();
}

                                                                                                     
export function must<T extends Ok | void | unknown>(r: T, fallback = 'That did not work.'): T {
  if (r && typeof r === 'object' && 'ok' in (r as any) && !(r as any).ok) throw new Error((r as any).error ?? (r as any).detail ?? fallback);
  return r;
}
export type Reminder = { id: string; text: string; at: number; done?: boolean };

export class BrainMissing extends Error {
  constructor(detail?: string) {
    super(`The brain module could not be loaded${detail ? `: ${detail}` : ''}. Check the dev server log.`);
    this.name = 'BrainMissing';
  }
}

let brainPromise: Promise<Brain> | null = null;

                                                                                             
export function brain(): Promise<Brain> {
  if (!brainPromise) {
    brainPromise = (import('../../shared/brain/index') as Promise<unknown> as Promise<Brain>).catch((e) => {
      throw new BrainMissing((e as Error).message);
    });
    brainPromise.catch(() => (brainPromise = null));
  }
  return brainPromise;
}

                                                                                        

export type Problem = { id: string; where: string; message: string; at: number; retry?: () => void };
let problems: Problem[] = [];
const problemSubs = new Set<() => void>();
const notifyProblems = () => problemSubs.forEach((f) => f());

                                                                                                              
export function reportProblem(id: string, where: string, message: string, retry?: () => void) {
  problems = [...problems.filter((p) => p.id !== id), { id, where, message, at: Date.now(), retry }].slice(-30);
  notifyProblems();
}

export function clearProblem(id: string) {
  if (!problems.some((p) => p.id === id)) return;
  problems = problems.filter((p) => p.id !== id);
  notifyProblems();
}

                                             
export function useProblems(): Problem[] {
  return useSyncExternalStore(
    (cb) => {
      problemSubs.add(cb);
      return () => problemSubs.delete(cb);
    },
    () => problems,
  );
}

function pageName(): string {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0] || 'chat';
  return h.charAt(0).toUpperCase() + h.slice(1);
}

let asyncSeq = 0;

                                              

export type Async<T> = { data: T | null; error: Error | null; loading: boolean; refreshing: boolean; reload: () => void; set: (v: T | null) => void };

                                                                                                                  
                                                                                                                 
  
                                                                                         
                                                                                               
                                                                                                 
                                                                                              
                    
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], label?: string): Async<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);
  const alive = useRef(true);
  const had = useRef(false);
  const id = useRef('');
  if (!id.current) id.current = `async-${++asyncSeq}`;
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    alive.current = true;
    if (had.current) setRefreshing(true);
    else setLoading(true);
    fn().then(
      (v) => {
        if (!alive.current) return;
        had.current = true;
        setData(v);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        clearProblem(id.current);
      },
      (e) => {
        if (!alive.current) return;
        const err = e instanceof Error ? e : new Error(String(e));
        setError(err);
        setLoading(false);
        setRefreshing(false);
        reportProblem(id.current, label ?? pageName(), err.message, reload);
      },
    );
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  useEffect(() => () => clearProblem(id.current), []);
  return { data, error, loading, refreshing, reload, set: setData };
}

                                                                      
export function useEvent<T>(name: string, handler: (payload: T) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!inTauri) return;
    let un: UnlistenFn | null = null;
    let dead = false;
    listen<T>(name, (e) => ref.current(e.payload)).then((u) => {
      if (dead) u();
      else un = u;
    });
    return () => {
      dead = true;
      un?.();
    };
  }, [name]);
}

                                                         

                                                                                                                          
export function asVoice(v: any): Voice {
  return { id: v.id, name: v.name ?? v.label ?? v.id, engine: v.engine, locale: v.locale ?? v.lang, gender: v.gender, local: v.local, realistic: v.realistic, note: v.note, needs: v.needs };
}

                                                                                                                                  
export function asHistory(t: any): HistoryItem {
  return { ...t };
}

const shotCache = new Map<string, Promise<string | null>>();
const SHOT_CACHE_MAX = 60;

                                                                                                    
                                                        
export function loadShot(rel: string): Promise<string | null> {
  if (!inTauri) return Promise.resolve(null);
  let p = shotCache.get(rel);
  if (!p) {
    p = ipc
      .fsReadB64(rel)
      .then((b64) => (b64 ? `data:image/jpeg;base64,${b64.replace(/^data:[^,]*,/, '')}` : null))
      .catch(() => null);
    if (shotCache.size >= SHOT_CACHE_MAX) shotCache.delete(shotCache.keys().next().value!);
    shotCache.set(rel, p);
  }
  return p;
}

                                                                                         
export function useShot(item: { screen?: string; shot?: string }): string | null {
  const [url, setUrl] = useState<string | null>(item.screen ?? null);
  useEffect(() => {
    if (item.screen) {
      setUrl(item.screen);
      return;
    }
    if (!item.shot) {
      setUrl(null);
      return;
    }
    let alive = true;
    loadShot(item.shot).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [item.screen, item.shot]);
  return url;
}

                                      

export function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtDay(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, now)) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (same(d, y)) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function fmtAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function fmtMs(ms: number | undefined): string {
  if (ms === undefined || Number.isNaN(ms)) return '';
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function fmtDuration(from?: number, to?: number): string {
  if (!from) return '';
  const s = Math.max(0, Math.floor(((to ?? Date.now()) - from) / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
}

export { ipc };
