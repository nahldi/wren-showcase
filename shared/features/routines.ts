                                                                                                                                                                                                                                                                                                                                              

















import { ipc, listen, type UnlistenFn } from '../ipc';
import { jsonFile, newId, line, text } from './store';
import * as sounds from './sounds';
import type { VoiceCfg, SpeechOutcome } from '../brain/speech';

export type RoutineKind = 'task' | 'briefing';
export type RunOutcomeKind = 'delivered' | 'held' | 'failed' | 'stopped' | 'started';

export type Routine = {
  id: string;
  title: string;
                                                                                                
  prompt: string;
  kind: RoutineKind;
                                                             
  everyMinutes: number;
                                                                    
  at?: string;
                                                                                                
                                                                      
  weekday?: number;
                                                                                     
                                                                                             
                                                                                                
                             
  origin?: 'model';
  confirmed?: boolean;
                                                      
  agentId?: string;
  runner: 'claude' | 'codex';
  enabled: boolean;
                                         
  reminderId?: number;
  nextAt?: number;
  lastRun?: { at: number; ok: boolean; detail: string; outcome?: RunOutcomeKind };
  runs: number;
                                                                                                 
                                                  
  fails: number;
  createdAt: number;
};

type Data = { v: 1; items: Routine[]; lastClaim?: Record<string, number> };

const file = jsonFile<Data>('features/routines.json', () => ({ v: 1, items: [], lastClaim: {} }));

const MAX_FAILS = 3;
const KIND_PREFIX = 'routine:';
                                                                                               
const CLAIM_MS = 45_000;

export async function list(): Promise<Routine[]> {
  return (await file.read()).items;
}

export async function get(id: string): Promise<Routine | undefined> {
  return (await list()).find((r) => r.id === id);
}

export type NewRoutine = { title: string; prompt: string; kind?: RoutineKind; everyMinutes: number; at?: string; weekday?: number; agentId?: string; runner?: 'claude' | 'codex'; enabled?: boolean; origin?: 'model'; confirmed?: boolean };

export async function add(input: NewRoutine): Promise<Routine> {
  const r: Routine = {
    id: newId('r'),
    title: line(input.title, 80) || 'Routine',
    prompt: text(input.prompt, 2000),
    kind: input.kind ?? 'task',
    everyMinutes: clampEvery(input.everyMinutes),
    at: validTime(input.at),
    ...(validWeekday(input.weekday) != null ? { weekday: validWeekday(input.weekday) } : {}),
    ...(input.origin === 'model' ? { origin: 'model' as const, confirmed: input.confirmed === true } : {}),
    agentId: input.agentId,
    runner: input.runner ?? 'claude',
    enabled: input.enabled ?? true,
    runs: 0,
    fails: 0,
    createdAt: Date.now(),
  };
  r.nextAt = nextDue(r);
  await file.update((d) => ({ ...d, items: [...d.items, r] }));
  if (r.enabled) await arm(r.id);
  return r;
}

export async function update(id: string, patch: Partial<Routine>): Promise<Routine | undefined> {
  let next: Routine | undefined;
  await file.update((d) => ({
    ...d,
    items: d.items.map((r) => {
      if (r.id !== id) return r;
      next = { ...r, ...patch };
      if (patch.title !== undefined) next.title = line(patch.title, 80) || r.title;
      if (patch.prompt !== undefined) next.prompt = text(patch.prompt, 2000);
      if (patch.everyMinutes !== undefined) next.everyMinutes = clampEvery(patch.everyMinutes);
      if (patch.at !== undefined) next.at = validTime(patch.at);
      return next;
    }),
  }));
  if (!next) return undefined;
                                                                            
  if (patch.everyMinutes !== undefined || patch.at !== undefined || patch.enabled !== undefined) await arm(id);
  return next;
}

export async function remove(id: string): Promise<void> {
  const r = await get(id);
  if (r?.reminderId) await ipc.reminderCancel(r.reminderId).catch(() => {});
  await file.update((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));
}

export async function setEnabled(id: string, enabled: boolean): Promise<void> {
  await update(id, { enabled, ...(enabled ? { fails: 0 } : {}) });
}

function clampEvery(n: unknown): number {
  const v = Math.round(Number(n) || 0);
                                                                                              
                                         
  return Math.max(15, Math.min(60 * 24 * 30, v || 1440));
}

function validTime(at?: string): string | undefined {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(at ?? '').trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

function validWeekday(day: unknown): number | undefined {
  return typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6 ? day : undefined;
}

                                                                                    
export function nextDue(r: Routine, from = Date.now()): number {
  if (r.at && r.everyMinutes % 1440 === 0) {
    const [h, mi] = r.at.split(':').map(Number) as [number, number];
    const d = new Date(from);
    d.setHours(h, mi, 0, 0);
    const days = Math.max(1, Math.round(r.everyMinutes / 1440));
                                                                                                
                                            
    const day = validWeekday(r.weekday);
    if (day != null && days % 7 === 0) {
      while (d.getTime() <= from || d.getDay() !== day) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    while (d.getTime() <= from) d.setDate(d.getDate() + days);
    return d.getTime();
  }
  return from + r.everyMinutes * 60_000;
}

                                                                                 

   
                                                                                                 
                                                                                                 
                                                                            
   
export function stepPast(prev: number, everyMinutes: number, now = Date.now()): number {
  if (prev > now) return prev;
  const step = everyMinutes * 60_000;
  return prev + (Math.floor((now - prev) / step) + 1) * step;
}

   
                                                                                             
                                                                                             
                                                                                                
                                                                        
                                                                                                
                                                                                             
   
export function onItsTime(r: Pick<Routine, 'at' | 'everyMinutes'>, t: number, now = Date.now()): number {
  if (!r.at || r.everyMinutes % 1440 !== 0) return t;
  const [h, mi] = r.at.split(':').map(Number) as [number, number];
  let best = t;
  let gap = Infinity;
  for (const shift of [-1, 0, 1]) {
    const d = new Date(t);
    d.setDate(d.getDate() + shift);
    d.setHours(h, mi, 0, 0);
    const off = Math.abs(d.getTime() - t);
    if (off < gap) {
      gap = off;
      best = d.getTime();
    }
  }
                                                                                               
                                                                               
  if (gap > 3 * 3_600_000) return t;
  return best > now ? best : t;
}

                                                                                                
               
function keptSlot(r: Routine): number | undefined {
  return typeof r.nextAt === 'number' && Number.isFinite(r.nextAt) && r.nextAt >= r.createdAt ? r.nextAt : undefined;
}

   
                                                                              
  
                                                                                            
                                                                                                
                                                                                                
                                                                                              
       
   
async function arm(id: string, keep = false): Promise<void> {
  const r = await get(id);
  if (!r) return;
  if (r.reminderId) await ipc.reminderCancel(r.reminderId).catch(() => {});
  if (!r.enabled) {
    await patchQuiet(id, { reminderId: undefined, nextAt: undefined });
    return;
  }
  const slot = keep ? keptSlot(r) : undefined;
  const due = slot != null ? onItsTime(r, stepPast(slot, r.everyMinutes)) : nextDue(r);
  try {
    const added = await ipc.reminderAdd(`Routine: ${r.title}`, { dueMs: due, repeatMin: r.everyMinutes, kind: `${KIND_PREFIX}${r.id}` });
    await patchQuiet(id, { reminderId: added?.id, nextAt: due });
  } catch {
    await patchQuiet(id, { nextAt: due });
  }
}

                                                                 
async function patchQuiet(id: string, patch: Partial<Routine>): Promise<void> {
  await file.update((d) => ({ ...d, items: d.items.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
}

                                                                                                
                                                                                     
export async function resync(): Promise<void> {
  for (const r of await list()) {
    if (r.enabled) await arm(r.id, true);
    else if (r.reminderId) await ipc.reminderCancel(r.reminderId).catch(() => {});
  }
}

let stop: UnlistenFn | null = null;
let attached = false;
                                                                                               
                                                                                          
                                                                                         
                                                            
let holders = 0;

function hold(): () => void {
  holders++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    if (holders === 0) detach();
  };
}

   
                                                                                                
                                                                         
  
                                                                                                  
                                                                                            
   
export async function attach(): Promise<() => void> {
                                                                                            
                                                                                       
                                                                                              
                                                                                         
      
  const release = hold();
  setup ??= begin();
  if (await setup) return release;
  release();
  return () => {};
}

                                                                             
let setup: Promise<boolean> | null = null;
                                                                                          
let setupNo = 0;

function begin(): Promise<boolean> {
  const mine = ++setupNo;
  return (async () => {
    try {
      await resync();
      const un = await listen<{ id: number; text: string; kind: string }>('reminder:due', (e) => {
        const kind = e.payload?.kind ?? '';
        if (!kind.startsWith(KIND_PREFIX)) return;
        void runFromSchedule(kind.slice(KIND_PREFIX.length));
      });
                                                                                      
      if (setupNo !== mine) {
        try {
          un();
        } catch {}
        return false;
      }
      stop = un;
      attached = true;
      return true;
    } catch {
                                                                                                
                                                                                                  
      if (setupNo === mine) setup = null;
      return false;
    }
  })();
}

                                                                                              
                                          
export function detach(): void {
  try {
    stop?.();
  } catch {}
  stop = null;
  attached = false;
  holders = 0;
                                                                              
  setup = null;
  setupNo++;
}

export function isAttached(): boolean {
  return attached;
}

                                  
   
                                                                                                 
                                                                                                 
                                                                                                
                                                                                                
                                                                         
async function claim(id: string): Promise<boolean> {
  return ipc.routineClaim(id, CLAIM_MS).catch(() => false);
}

async function runFromSchedule(id: string): Promise<void> {
                                                          
  if (!(await claim(id))) return;
  const r = await get(id);
  if (!r || !r.enabled) {
                                                                                       
                                              
    await ipc.routineRelease(id).catch(() => {});
    return;
  }
                                                                                              
                                                                                                 
                           
  const slot = keptSlot(r);
  const stepped = slot != null ? stepPast(slot, r.everyMinutes) : nextDue(r);
  const next = onItsTime(r, stepped);
  await patchQuiet(id, { nextAt: next });
                                                                                               
                                                                                                
                                                                         
  if (next !== stepped) await arm(id, true);
  await run(id, 'schedule');
}

                                                                              

export type RunOutcome = { ok: boolean; outcome: RunOutcomeKind; detail: string; taskId?: string };

                                                                               
export async function run(id: string, why: 'schedule' | 'now' = 'now'): Promise<RunOutcome> {
  const r = await get(id);
  if (!r) return { ok: false, outcome: 'failed', detail: 'That routine is gone.' };
  let outcome: RunOutcome;
  try {
    outcome = r.kind === 'briefing' ? await runBriefing(r, why) : await runTask(r);
  } catch (e: any) {
    outcome = { ok: false, outcome: 'failed', detail: String(e?.message ?? e).slice(0, 200) };
  }
  const fails = outcome.ok ? 0 : (r.fails ?? 0) + 1;
  const pausing = fails >= MAX_FAILS;
  await patchQuiet(id, {
    runs: (r.runs ?? 0) + 1,
    fails,
    enabled: pausing ? false : r.enabled,
    lastRun: { at: Date.now(), ok: outcome.ok, outcome: outcome.outcome, detail: outcome.detail.slice(0, 300) },
  });
  if (pausing) {
    if (r.reminderId) await ipc.reminderCancel(r.reminderId).catch(() => {});
    await patchQuiet(id, { reminderId: undefined, nextAt: undefined });
    await ipc.notify('Wren paused a routine', `${r.title} failed ${MAX_FAILS} times in a row. ${outcome.detail}`.slice(0, 200)).catch(() => {});
  }
  return outcome;
}

async function runTask(r: Routine): Promise<RunOutcome> {
  const brief = [r.prompt, '', `This is a routine Wren runs every ${describeEvery(r.everyMinutes)}. Run number ${(r.runs ?? 0) + 1}. If you have run before, report what is new rather than repeating the whole thing.`].join('\n');
  if (r.agentId) {
    const agents = await import('./agents');
    const started = await agents.start(r.agentId, brief);
    if (!started.ok) return { ok: false, outcome: 'failed', detail: started.error ?? 'The task did not start.' };
    sounds.play('send');
    return { ok: true, outcome: 'started', detail: 'Started as a background task.', taskId: started.id };
  }
  const { tasks } = await import('../brain/index');
  const started = (await tasks.start({ title: r.title, brief, runner: r.runner, ...(r.origin === 'model' ? { origin: 'model' as const, confirmed: r.confirmed === true } : {}) })) as { ok?: boolean; id?: string; error?: string };
  if (started?.ok === false) return { ok: false, outcome: 'failed', detail: started.error ?? 'The task did not start.' };
  sounds.play('send');
  return { ok: true, outcome: 'started', detail: 'Started as a background task.', taskId: started?.id };
}

                                                                             

export type Briefing = { lines: string[]; spoken: string };

   
                                                                                               
                                                                                    
   
export async function briefing(): Promise<Briefing> {
  const bits: string[] = [];
  const spoken: string[] = [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const calendar = await import('./calendar');
  const cal = await calendar.upcoming(4).catch(() => ({ meetings: [], skipped: 0, errors: ['The calendar feed could not be read.'] }));
  if (cal.meetings.length) {
    const first = cal.meetings[0]!;
    spoken.push(`${greeting}. Your next thing is ${first.title}, ${calendar.sayWhen(first.start, first.allDay)}.`);
    bits.push(...cal.meetings.map((m) => `${new Date(m.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}  ${m.title}${m.location ? `  (${m.location})` : ''}`));
    if (cal.meetings.length > 1) spoken.push(`Then ${cal.meetings.length - 1} more today and tomorrow.`);
  } else {
    spoken.push(`${greeting}.`);
    bits.push(cal.errors[0] ?? 'Nothing on the calendar feed.');
  }

  const dayEnd = new Date();
  dayEnd.setHours(23, 59, 59, 999);
  const reminders = await ipc.reminderList(false).catch(() => []);
                                                                                             
  const today = reminders.filter((x) => x.due_ms <= dayEnd.getTime() && !x.kind.startsWith(KIND_PREFIX));
  if (today.length) {
    spoken.push(`${today.length} reminder${today.length === 1 ? '' : 's'} today, starting with ${today[0]!.text}.`);
    bits.push(...today.slice(0, 5).map((x) => `${new Date(x.due_ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}  ${x.text}`));
  }

  try {
    const { tasks } = await import('../brain/index');
    const all = await tasks.list();
    const live = all.filter((t) => t.status === 'running' || t.status === 'needs-you' || t.status === 'starting');
    const needsYou = all.filter((t) => t.status === 'needs-you');
    const finished = all.filter((t) => t.status === 'done' && (t.endedAt ?? 0) > Date.now() - 24 * 3600 * 1000);
    if (needsYou.length) spoken.push(`${needsYou.length} task${needsYou.length === 1 ? '' : 's'} need you.`);
    else if (live.length) spoken.push(`${live.length} task${live.length === 1 ? ' is' : 's are'} still running.`);
    if (finished.length) bits.push(`${finished.length} task${finished.length === 1 ? '' : 's'} finished since yesterday.`);
    for (const t of live) bits.push(`running  ${t.title}${t.line ? `  ${t.line}` : ''}`);
  } catch {
                                                                        
  }

                                                                                              
                                                                                              
                                           
  try {
    const sessions = await ipc.sessions(6);
    const moved = sessions.filter((s) => (s.updated_ms ?? 0) > Date.now() - 24 * 3600 * 1000);
    if (moved.length) bits.push(`${moved.length} coding session${moved.length === 1 ? '' : 's'} moved in the last day: ${moved.slice(0, 3).map((s) => s.title || s.id).join(', ')}`);
  } catch (e) {
    bits.push(`Your coding sessions could not be read, so this briefing leaves them out: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
  }

  if (spoken.length === 1 && bits.length === 0) spoken.push('Nothing on today that Wren knows about.');
  if (bits.length === 0) bits.push('Nothing to show. Add a calendar feed on the Routines page and Wren can read your day.');
  return { lines: bits, spoken: spoken.join(' ') };
}

export async function runBriefing(
  r: Routine,
  why: 'schedule' | 'now',
  ports: {
    read?: () => Promise<Briefing>;
    notify?: (title: string, detail: string) => Promise<void>;
    speak?: (text: string, cfg: Partial<VoiceCfg>) => Promise<boolean>;
    sound?: () => void;
  } = {},
): Promise<RunOutcome> {
  const b = await (ports.read ?? briefing)();
  const extra = r.prompt.trim() ? ` ${r.prompt.trim()}` : '';
  const say = `${b.spoken}${extra}`;
  (ports.sound ?? (() => sounds.play('receive')))();
  let notified = false;
  if (why === 'schedule') {
    try {
      await (ports.notify ?? ipc.notify)(r.title, b.lines.slice(0, 3).join('  |  ').slice(0, 220));
      notified = true;
    } catch {}
  }
  try {
    const speak = ports.speak ?? (await import('../brain/index')).speak;
    let speechResult: SpeechOutcome | null = null;
    const handled = await speak(say, { volunteered: true, onResult: (result) => { speechResult = result; } });
    const status = (speechResult as SpeechOutcome | null)?.status ?? (handled ? 'spoken' : 'held');
    if (status === 'held') return { ok: true, outcome: 'held', detail: 'Briefing is queued and will be read when quiet clears or on your next turn.' };
    if (status === 'stopped') return { ok: true, outcome: 'stopped', detail: 'Briefing speech was deliberately stopped; it was not queued.' };
    if (status === 'failed') return { ok: false, outcome: 'failed', detail: notified ? 'Voice failed; the briefing was still shown as a notification.' : 'Voice failed and no notification was shown; open Routines to try again.' };
    return { ok: true, outcome: 'delivered', detail: b.lines[0] ?? say.slice(0, 120) };
  } catch {
    return { ok: false, outcome: 'failed', detail: notified ? 'Voice failed; the briefing was still shown as a notification.' : 'Voice failed and no notification was shown; open Routines to try again.' };
  }
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

                                                                                         
export function dayName(r: Pick<Routine, 'weekday' | 'everyMinutes' | 'at'>): string {
  const day = validWeekday(r.weekday);
  return day != null && r.at && r.everyMinutes % 10080 === 0 ? DAY_NAMES[day] : '';
}

export function describeEvery(minutes: number): string {
  if (minutes % 10080 === 0) return minutes === 10080 ? 'week' : `${minutes / 10080} weeks`;
  if (minutes % 1440 === 0) return minutes === 1440 ? 'day' : `${minutes / 1440} days`;
  if (minutes % 60 === 0) return minutes === 60 ? 'hour' : `${minutes / 60} hours`;
  return `${minutes} minutes`;
}

                                                                                          
                                           
export const presets: NewRoutine[] = [
  { title: 'Morning briefing', prompt: '', kind: 'briefing', everyMinutes: 1440, at: '08:00' },
  { title: 'Evening wrap up', prompt: '', kind: 'briefing', everyMinutes: 1440, at: '18:00' },
  { title: 'Inbox sweep', prompt: 'Look through my mail for anything that needs an answer today and write me a short list. Draft nothing and send nothing.', kind: 'task', everyMinutes: 1440, at: '09:00' },
  { title: 'Weekly tidy up', prompt: 'Go through the notes in this folder, fold loose thoughts into the right files, and list what you changed.', kind: 'task', everyMinutes: 10080, at: '17:00' },
];
