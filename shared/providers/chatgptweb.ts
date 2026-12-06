                                                                                                                                                                                                                                                                                                                                        

















import { invoke } from '@tauri-apps/api/core';
import { isLocalOnly } from '../brain/net';
import { UnsupportedSetting } from './types';
import type { Effort, Health, ModelInfo, Msg, Provider, ProviderDef, StreamOpts, StreamResult } from './types';

                                                                                            
                                                                   
export const CURRENT_MODEL = 'current';

const POLL_MS = 80;
const CALL_MS = 20_000;
const LOAD_MS = 60_000;
const TURN_MS = 180_000;
const JOB_MS = 90_000;
                                                                                             
const MAX_PAGE_TURNS = 8;
                                                                                                 
const CHUNK = 48 * 1024;

export class WebRouteError extends Error {
  constructor(message: string, public fix?: string) {
    super(message);
    this.name = 'WebRouteError';
  }
}

                                                                                            

export type WindowInfo = { open: boolean; visible: boolean; url: string | null; idleMs: number; idleCloseMs: number; script: number };

                                                                                    
export function openWindow(show = false): Promise<{ created: boolean; visible: boolean }> {
  return invoke('chatgptweb_open', { show });
}

                                                                
export function showWindow(): Promise<void> {
  return invoke('chatgptweb_show');
}

export function hideWindow(): Promise<void> {
  return invoke('chatgptweb_hide');
}

                                                                  
export function closeWindow(): Promise<boolean> {
  return invoke('chatgptweb_close');
}

export function windowInfo(): Promise<WindowInfo> {
  return invoke('chatgptweb_info');
}

                                                   
export function resetThread(): Promise<void> {
  return invoke('chatgptweb_reset');
}

export type PageWalls = {
  dialogs: string[];
  challenge: boolean;
  verifyFailed: boolean;
  rateLimited: boolean;
  usageLimit: boolean;
  sessionExpired: boolean;
  somethingWrong: boolean;
};

export type PageState = {
  v: string;
  url: string;
  ready: string;
  online: boolean;
  hidden: boolean;
  signedIn: boolean | null;
  loginVisible: boolean;
  appShell: boolean;
  composers: number;
  send: boolean;
  generating: boolean;
  attachments: number;
  answers: number;
  userTurns: number;
  picker: string;
  temporary: boolean;
  wall: string;
  walls: PageWalls;
  jobs: number;
};

type CallResult<T> = { ok: boolean; value?: T; detail?: string; missing?: boolean };

async function call<T>(method: string, args: unknown[] = [], timeoutMs = CALL_MS): Promise<CallResult<T>> {
  try {
    return await invoke<CallResult<T>>('chatgptweb_call', { method, args, timeoutMs });
  } catch (e: any) {
    return { ok: false, detail: String(e?.message ?? e).slice(0, 200) };
  }
}

async function pageState(timeoutMs = 8_000): Promise<PageState | null> {
  const r = await call<PageState>('state', [], timeoutMs);
  return r.ok && r.value ? r.value : null;
}

                                                                        

type JobTick<T> = {
  state: 'running' | 'done' | 'error' | 'missing';
  rev: number;
  reset: boolean;
  delta: string;
  len: number;
  status: string;
  hint: string;
  walls: PageWalls | null;
  ms: number;
  result?: T;
  error?: string;
};

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function aborted() {
  return new DOMException('aborted', 'AbortError');
}

   
                                                                                             
                                                                                           
                                                                                              
   
async function runJob<T>(
  name: string,
  args: Record<string, unknown>,
  opts: { timeoutMs?: number; signal?: AbortSignal; onDelta?: (t: string) => void; onReset?: () => void; onStatus?: (s: string) => void } = {},
): Promise<T> {
  const started = await call<{ id?: string; error?: string }>('run', [name, args]);
  if (!started.ok) throw new WebRouteError(started.detail || 'the ChatGPT window would not take the request');
  const id = started.value?.id;
  if (!id) {
    const why = started.value?.error === 'busy' ? 'the ChatGPT window is still finishing the last question' : started.value?.error || 'the ChatGPT window would not start the request';
    throw new WebRouteError(why);
  }

  const deadline = Date.now() + (opts.timeoutMs ?? JOB_MS);
  let rev = 1;
  let off = 0;
  let lastStatus = '';
  let settled = false;
  try {
    while (true) {
      if (opts.signal?.aborted) throw aborted();
      if (Date.now() > deadline) throw new WebRouteError('the ChatGPT window did not finish in time');
      const r = await call<JobTick<T>>('job', [id, rev, off], CALL_MS);
      if (!r.ok) throw new WebRouteError(r.detail || 'lost contact with the ChatGPT window');
      const t = r.value;
      if (!t || t.state === 'missing') throw new WebRouteError('the ChatGPT page reloaded in the middle of the request');
      if (t.reset) {
        rev = t.rev;
        off = 0;
        opts.onReset?.();
      }
      if (t.delta) {
        off = t.len;
        opts.onDelta?.(t.delta);
      }
      if (t.status && t.status !== lastStatus) {
        lastStatus = t.status;
        opts.onStatus?.(t.status);
      }
      if (t.state === 'done') {
        settled = true;
        return t.result as T;
      }
      if (t.state === 'error') {
        settled = true;
        const detail = t.hint ? `${t.error} (${t.hint})` : String(t.error);
        if (t.error === 'cancelled') throw aborted();
        throw new WebRouteError(detail, t.walls && (t.walls.challenge || t.walls.usageLimit || t.walls.sessionExpired) ? 'Open the ChatGPT window' : undefined);
      }
      await sleep(POLL_MS);
    }
  } finally {
                                                                                            
                                                                     
    if (!settled) await call('cancel', [], 5_000);
  }
}

                                                                             

export type Verdict =
  | { kind: 'ready'; state: PageState }
  | { kind: 'signin'; detail: string }
  | { kind: 'wall'; detail: string }
  | { kind: 'layout'; detail: string }
  | { kind: 'offline'; detail: string }
  | { kind: 'error'; detail: string };

                                                                                              
export async function ensureReady(signal?: AbortSignal): Promise<Verdict> {
  try {
    await openWindow(false);
  } catch (e: any) {
    return { kind: 'error', detail: `Wren could not open the ChatGPT window: ${String(e?.message ?? e).slice(0, 140)}` };
  }
  const deadline = Date.now() + LOAD_MS;
  let last: PageState | null = null;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw aborted();
    const s = await pageState();
    if (s) {
      last = s;
                                                                                              
                                                                      
      if (s.wall) return remember({ kind: 'wall', detail: sentence(s) });
                                                                                               
                                                                                      
      if (s.loginVisible) return remember({ kind: 'signin', detail: 'You are not signed in to ChatGPT yet. Open the ChatGPT window and sign in once; Wren never types a password.' });
      if (s.composers > 0) return remember({ kind: 'ready', state: s });
      if (!s.online) return remember({ kind: 'offline', detail: 'This PC is offline, so the ChatGPT website cannot be reached.' });
      if (s.appShell && s.ready === 'complete') {
        return remember({ kind: 'layout', detail: 'Wren could not find the ChatGPT message box in the window, which usually means the site changed. Open the window to look.' });
      }
    }
    await sleep(350);
  }
  if (!last) {
    return { kind: 'error', detail: 'The ChatGPT window opened but its page never answered Wren. Open the window to look.' };
  }
  if (!last.online) return { kind: 'offline', detail: 'This PC is offline, so the ChatGPT website cannot be reached.' };
  return { kind: 'signin', detail: 'The ChatGPT page did not finish loading a message box. Open the window, sign in if it asks, then try again.' };
}

function remember(v: Verdict): Verdict {
  if (v.kind === 'ready' || v.kind === 'signin' || v.kind === 'wall' || v.kind === 'layout' || v.kind === 'offline') lastLive = v.kind;
  return v;
}

                                                               
function sentence(s: PageState): string {
  const w = s.walls;
  if (w.challenge) return 'ChatGPT is asking you to confirm you are human. Open the ChatGPT window and do the check yourself; Wren will not touch it.';
  if (w.verifyFailed) return 'ChatGPT security check did not pass in this window. Open the window and retry it there yourself.';
  if (w.sessionExpired) return 'Your ChatGPT session expired. Open the ChatGPT window and sign in again.';
  if (w.usageLimit) return `ChatGPT says you have reached a usage limit${w.dialogs[0] ? `: "${w.dialogs[0].slice(0, 120)}"` : '.'} Wait for it to reset, or use another route.`;
  if (w.rateLimited) return 'ChatGPT says requests are arriving too quickly. Wait a minute, then ask again.';
  if (w.somethingWrong) return 'ChatGPT reported that something went wrong. Open the window and look, or ask again in a moment.';
  return s.wall || 'ChatGPT is not accepting questions right now.';
}

                                                                                    

                                                                                             
                                                                                  
let thread = { key: '', url: '', turns: 0 };

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

                                                                                              
                                                               
function serialize(msgs: Msg[], from: number): string {
  const lines: string[] = [];
  let n = 0;
  for (let i = 0; i < msgs.length; i++) {
    for (const p of msgs[i].content) if (p.type === 'image') n++;
    if (i < from) continue;
    const who = msgs[i].role === 'user' ? 'User' : 'Assistant';
    const newest = i === msgs.length - 1;
    const parts: string[] = [];
    let here = 0;
    for (const p of msgs[i].content) {
      if (p.type === 'text') parts.push(p.text);
                                                                                             
                                                                                
      else if (newest) parts.push(`[attachment ${++here}: the screen, attached to this message]`);
      else parts.push('[a screenshot of the screen from that question, not attached again]');
    }
    lines.push(`${who}: ${parts.join('\n')}`);
  }
  return lines.join('\n\n');
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

                                                                                  
async function attachImages(msgs: Msg[], signal?: AbortSignal): Promise<{ attached: number; refused: string[] }> {
  const last = msgs[msgs.length - 1];
  const refused: string[] = [];
  let attached = 0;
  for (const p of last?.content ?? []) {
    if (p.type !== 'image') continue;
    const ext = EXT[p.mime.toLowerCase()];
    if (!ext) {
      refused.push(`${p.mime} is not an image type ChatGPT accepts`);
      continue;
    }
    if (/^data:/i.test(p.data)) {
      refused.push('a screenshot arrived as a data URL rather than raw base64');
      continue;
    }
    const key = `s${Date.now().toString(36)}${attached}`;
    for (let i = 0; i < p.data.length; i += CHUNK) {
      if (signal?.aborted) throw aborted();
      const r = await call<{ len: number }>('chunk', [key, p.data.slice(i, i + CHUNK)], CALL_MS);
      if (!r.ok) throw new WebRouteError(r.detail || 'the ChatGPT window would not take the screenshot');
    }
    await runJob<{ ok: boolean; how: string }>('attach', { key, mime: p.mime, name: `wren-screen.${ext}` }, { timeoutMs: 45_000, signal });
    attached++;
  }
  return { attached, refused };
}

                                                                                      

                                                                                          
                                                                                                
                                                                 
const EFFORT_FROM_PAGE: Record<string, Effort> = { instant: 'low', fast: 'low', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max', ultra: 'ultra' };

function pageEffortName(level: Effort, pageLevels: string[]): string | null {
  for (const name of pageLevels) if (EFFORT_FROM_PAGE[name.toLowerCase()] === level) return name;
  return null;
}

                                                                                                
let seen: { models: ModelInfo[]; efforts: Effort[]; pageLevels: string[]; at: number } = { models: [], efforts: [], pageLevels: [], at: 0 };

const CURRENT_ENTRY: ModelInfo = {
  id: CURRENT_MODEL,
  label: 'Whatever ChatGPT is set to',
  vision: true,
  note: 'Leaves the model menu alone, which is one less thing to go wrong.',
};

export function lastSeenModels(): ModelInfo[] {
  return [CURRENT_ENTRY, ...seen.models.map((m) => ({ ...m }))];
}

                                                                                

                                                                                             
                                                     
export type WebProvider = Provider & { refreshModels(): Promise<ModelInfo[]> };

export function chatgptWeb(def: ProviderDef): WebProvider {
                                                                                               
                                                                                               
                                                                               
  async function readMenu(open: boolean): Promise<{ models: ModelInfo[]; efforts: Effort[]; pageLevels: string[] } | null> {
    if (!open) {
      const info = await windowInfo().catch(() => null);
      if (!info?.open) return null;
    }
    const v = await ensureReady();
    if (v.kind !== 'ready') return null;
    const r = await runJob<{ models: { label: string; selected: boolean; locked: boolean }[]; efforts: string[]; effort: string; picker: string }>('models', {}, { timeoutMs: 60_000 });
    const pageLevels = (r.efforts ?? []).filter((n) => !!EFFORT_FROM_PAGE[n.toLowerCase()]);
    const efforts = pageLevels.map((n) => EFFORT_FROM_PAGE[n.toLowerCase()]);
    const models: ModelInfo[] = (r.models ?? []).map((m) => ({
      id: m.label,
      label: m.locked ? `${m.label} (not available on this account)` : m.label,
      vision: true,
      efforts: efforts.length ? efforts.slice() : undefined,
      defaultEffort: efforts[0],
      note: m.selected ? 'Currently selected in ChatGPT' : undefined,
    }));
    seen = { models, efforts, pageLevels, at: Date.now() };
    return { models, efforts, pageLevels };
  }

  return {
    def,

    async stream(o: StreamOpts, onDelta: (t: string) => void): Promise<StreamResult> {
                                                                                              
                                                                                                
                                                                                           
                                                                                            
                                                               
      if (isLocalOnly()) {
        throw new WebRouteError(
          'Local-only mode is on, so Wren will not open the ChatGPT website. This route answers from OpenAI over the internet, through your own browser session.',
          'Turn off local-only in Settings',
        );
      }
                                                                                               
      if (o.temperature != null) {
        throw new UnsupportedSetting('temperature', 'This route drives the ChatGPT website, which has no temperature setting. Use the OpenAI API key route if you need one.');
      }
      const v = await ensureReady(o.signal);
      if (v.kind !== 'ready') {
        throw new WebRouteError(v.detail, v.kind === 'signin' || v.kind === 'wall' || v.kind === 'layout' ? 'Open the ChatGPT window' : undefined);
      }

                                                                                               
                                                                                          
      const key = hash(o.system);
      let fresh = thread.key !== key || !thread.url || thread.url !== v.state.url || thread.turns >= MAX_PAGE_TURNS || v.state.answers === 0;
      if (fresh && v.state.answers > 0) {
        await resetThread();
        const after = await ensureReady(o.signal);
        if (after.kind !== 'ready') throw new WebRouteError(after.detail, 'Open the ChatGPT window');
        thread = { key, url: after.state.url, turns: 0 };
      } else {
        thread = { key, url: v.state.url, turns: fresh ? 0 : thread.turns };
      }

                                                                         
      await call('clearAttachments', [], 6_000);
      await call('clearComposer', [], 6_000);

                                                                                      
      const notes: string[] = [];

      const want = (o.model || def.defaultModel || CURRENT_MODEL).trim();
                                                                                             
                                                                          
      if (want && want !== CURRENT_MODEL) {
        await runJob('setModel', { label: want }, { timeoutMs: 45_000, signal: o.signal });
      }
      const effort = o.effort ?? def.defaultEffort;
      if (effort) {
                                                                                         
                                                                                           
        if (!seen.pageLevels.length) await readMenu(true).catch(() => null);
        const level = pageEffortName(effort, seen.pageLevels);
        if (level) await runJob('setEffort', { label: level }, { timeoutMs: 45_000, signal: o.signal });
        else if (seen.pageLevels.length) notes.push(`ChatGPT offers ${seen.pageLevels.join(', ')} thinking effort here, not ${effort}, so this answer used whatever it was already set to.`);
        else notes.push('Wren could not read the thinking effort control, so this answer used whatever ChatGPT was already set to.');
      }

      const images = await attachImages(o.messages, o.signal);
      const wanted = (o.messages[o.messages.length - 1]?.content ?? []).filter((p) => p.type === 'image').length;
                                                                                      
      if (wanted > 0 && images.attached === 0) {
        throw new WebRouteError(`ChatGPT would not take the screenshot (${images.refused[0] ?? 'no reason given'}), so there is nothing for it to look at.`);
      }
      if (images.refused.length) notes.push(`Wren could not attach ${images.refused.length} of ${wanted} screenshots: ${images.refused[0]}.`);
                                                                                
      const from = fresh ? 0 : Math.max(0, o.messages.length - 1);
      const body = serialize(o.messages, from);
      const prompt = fresh ? `${o.system.trim()}\n\n---\n\n${body}` : body;

                                                                                              
                                                                                             
                                                                                                
                                         
      let full = '';
      let shown = '';
      const result = await runJob<{ text: string; picker: string; url: string; answers: number; ms: number }>(
        'ask',
        { text: prompt },
        {
          timeoutMs: TURN_MS,
          signal: o.signal,
          onDelta: (d) => {
            full += d;
            if (full.length > shown.length && full.startsWith(shown)) {
              onDelta(full.slice(shown.length));
              shown = full;
            }
          },
          onReset: () => {
            full = '';
          },
        },
      );
      thread = { key, url: result.url || thread.url, turns: thread.turns + 1 };
      let final = result.text || full;
      if (!final.trim()) throw new WebRouteError('ChatGPT finished without an answer. Open the ChatGPT window to look.', 'Open the ChatGPT window');
                                                                                     
      if (final.length > shown.length && final.startsWith(shown)) {
        onDelta(final.slice(shown.length));
        shown = final;
      }
      for (const n of notes) {
                                                                                             
        const line = `\n\n(${n})`;
        onDelta(line);
        final += line;
      }
                                                                                              
                                                 
      return want && want !== CURRENT_MODEL ? { text: final, model: want } : { text: final };
    },

    async listModels(): Promise<ModelInfo[]> {
      const read = await readMenu(false);
      if (read) return [CURRENT_ENTRY, ...read.models];
      return lastSeenModels();
    },

                                                                                              
    refreshModels: async (): Promise<ModelInfo[]> => {
      const read = await readMenu(true);
      if (read) return [CURRENT_ENTRY, ...read.models];
      return lastSeenModels();
    },

       
                                                                                             
                                                                                                
                                                                                             
       
    async health(): Promise<Health> {
      const t0 = performance.now();
      const base = { id: def.id, checkedAt: Date.now() };
      const ms = () => Math.round(performance.now() - t0);
                                                                                                
                                                                                          
      if (isLocalOnly()) {
        return {
          ...base,
          state: 'blocked-local-only',
          ok: false,
          ms: ms(),
          detail: 'Local-only mode is on, so the ChatGPT website is switched off. It answers over the internet through your own browser session.',
          fix: 'Turn off local-only in Settings',
        };
      }
      let info: WindowInfo | null = null;
      try {
        info = await windowInfo();
      } catch (e: any) {
        return { ...base, state: 'error', ok: false, ms: ms(), detail: `Wren could not ask about the ChatGPT window: ${String(e?.message ?? e).slice(0, 120)}` };
      }
      if (!info.open) {
        if (lastLive === 'ready') {
          return {
            ...base,
            state: 'ready',
            ok: true,
            ms: ms(),
            detail: 'Ready through your signed-in ChatGPT window. The window is closed right now and opens again on the next question.',
            plan: 'ChatGPT chat allowance',
          };
        }
        return {
          ...base,
          state: 'not-signed-in',
          ok: false,
          ms: ms(),
          detail: 'The ChatGPT window is not open yet. Open it, sign in once by hand, and this route is ready. Wren never types a password.',
          fix: 'Open the ChatGPT window',
        };
      }
      const s = await pageState();
      if (!s) {
        return { ...base, state: 'error', ok: false, ms: ms(), detail: 'The ChatGPT window is open but its page is not answering Wren yet. Give it a moment, or open the window to look.', fix: 'Open the ChatGPT window' };
      }
      if (!s.online) {
        lastLive = 'offline';
        return { ...base, state: 'offline', ok: false, ms: ms(), detail: 'This PC is offline, so the ChatGPT website cannot be reached.' };
      }
      if (s.wall) {
        lastLive = 'wall';
        return { ...base, state: 'error', ok: false, ms: ms(), detail: sentence(s), fix: 'Open the ChatGPT window' };
      }
                                                                                        
                                            
      if (s.loginVisible) {
        lastLive = 'signin';
        return { ...base, state: 'not-signed-in', ok: false, ms: ms(), detail: 'You are not signed in to ChatGPT yet. Open the ChatGPT window and sign in once; Wren never types a password.', fix: 'Open the ChatGPT window' };
      }
      if (s.composers > 0) {
        lastLive = 'ready';
        return {
          ...base,
          state: 'ready',
          ok: true,
          ms: ms(),
          detail: `Ready through your own signed-in ChatGPT window${s.picker ? ` (${s.picker})` : ''}. It is hidden until you ask for it.`,
          plan: 'ChatGPT chat allowance',
        };
      }
      if (s.appShell) {
        lastLive = 'layout';
        return { ...base, state: 'error', ok: false, ms: ms(), detail: 'Wren could not find the ChatGPT message box in the window, which usually means the site changed. Open the window to look.', fix: 'Open the ChatGPT window' };
      }
      return { ...base, state: 'error', ok: false, ms: ms(), detail: 'The ChatGPT page is still loading. Open the window to look, then check again.', fix: 'Open the ChatGPT window' };
    },
  };
}

                                                                                               
                                                                                            
                                    
let lastLive: 'unknown' | 'ready' | 'signin' | 'wall' | 'layout' | 'offline' = 'unknown';

export function lastLiveVerdict() {
  return lastLive;
}
