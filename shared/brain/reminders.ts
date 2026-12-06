                                       
  
                                                                                               
                                                                                              
                                                                                             
                                                                                                
                                                                                    
  
                                                                                            
                                                                   
import { ipc, listen, type Reminder, type UnlistenFn } from '../ipc';

export type { Reminder };

                                                            
export function parseIn(s: string): number | null {
  const text = String(s ?? '').toLowerCase().trim();
  if (!text) return null;
  const re = /(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)\b/g;
  let total = 0;
  let found = false;
  for (const m of text.matchAll(re)) {
    const n = Number(m[1]);
    const unit = m[2];
    const mult = /^(s|sec)/.test(unit) ? 1000 : /^(m|min)/.test(unit) ? 60_000 : /^(h|hr|hour)/.test(unit) ? 3_600_000 : /^d/.test(unit) ? 86_400_000 : 604_800_000;
    total += n * mult;
    found = true;
  }
  if (!found) {
    const bare = text.match(/^(\d+)$/);
    return bare ? Number(bare[1]) * 60_000 : null;                               
  }
  return total;
}

                                                        
export function parseAt(s: string): number | null {
  const text = String(s ?? '').trim();
  if (!text) return null;
                                                                                       
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
    return Number.isFinite(d.getTime()) ? d.getTime() : null;
  }
  const hm = text.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (hm) {
    let h = Number(hm[1]);
    if (hm[3]?.toLowerCase() === 'pm' && h < 12) h += 12;
    if (hm[3]?.toLowerCase() === 'am' && h === 12) h = 0;
    const d = new Date();
    d.setHours(h, Number(hm[2]), 0, 0);
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  const t = Date.parse(text);
  return Number.isFinite(t) ? t : null;
}

export type When = { in?: string; at?: string; repeatMin?: number; kind?: string };

                                                                                                   
export async function add(text: string, when: When): Promise<Reminder | null> {
  const clean = String(text ?? '').trim().slice(0, 200);
  if (!clean) return null;

  let inMinutes: number | undefined;
  let dueMs: number | undefined;
  if (when.in) {
    const ms = parseIn(when.in);
    if (ms != null) inMinutes = ms / 60_000;
  }
  if (inMinutes == null && when.at) {
    const at = parseAt(when.at);
    if (at != null) dueMs = at;
  }
  if (inMinutes == null && dueMs == null) return null;

  try {
    return await ipc.reminderAdd(clean, { inMinutes, dueMs, repeatMin: when.repeatMin, kind: when.kind });
  } catch {
    return null;
  }
}

export async function list(includeDone = false): Promise<Reminder[]> {
  try {
    const all = await ipc.reminderList(includeDone);
    return all.slice().sort((a, b) => a.due_ms - b.due_ms);
  } catch {
    return [];
  }
}

                                    
export async function upcoming(n = 6): Promise<{ text: string; at: string }[]> {
  return (await list()).slice(0, n).map((r) => ({ text: r.text, at: new Date(r.due_ms).toLocaleString() }));
}

export async function remove(id: number): Promise<boolean> {
  try {
    return await ipc.reminderCancel(id);
  } catch {
    return false;
  }
}

export async function snooze(id: number, minutes = 10): Promise<boolean> {
  try {
    return await ipc.reminderSnooze(id, minutes);
  } catch {
    return false;
  }
}

   
                                                                                               
                                                                                                 
                                                                                               
                                                                                             
                                       
   
export function remindsAloud(kind: string | undefined): boolean {
  return !String(kind ?? '').startsWith('routine:');
}

                                                                                  
export async function onDue(fn: (r: { id: number; text: string; kind: string }) => void): Promise<UnlistenFn> {
  return listen<{ id: number; text: string; kind: string }>('reminder:due', (e) => {
    try {
      fn(e.payload);
    } catch {}
  });
}

                                                                                     
export async function onChanged(fn: () => void): Promise<UnlistenFn> {
  return listen('reminders:changed', () => {
    try {
      fn();
    } catch {}
  });
}

export function whenWords(at: number): string {
  const ms = at - Date.now();
  if (ms < 60_000) return 'in under a minute';
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `in ${mins} minute${mins === 1 ? '' : 's'}`;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`;
  const d = new Date(at);
  return `on ${d.toLocaleDateString(undefined, { weekday: 'long' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}
