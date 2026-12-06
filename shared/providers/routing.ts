                                                                     
                                                                                        
                                                                                       
                                                               
                                                                                
















import type { HealthState, PlanUsage, Role } from './types';

   
                                                                                      
  
                                                                                                 
                                                                                                
                                                                                                 
                                                                                                 
                                                                   
  
                                                                                                  
                                                                                             
  
                                                                                            
                                                                                             
                                                                                              
   
export type Policy = {
  soft: number;
  hard: number;
  back: number;
  weekAhead: number;
                                                                       
  on: boolean;
};

export const DEFAULTS: Policy = { soft: 80, hard: 95, back: 5, weekAhead: 10, on: true };

export function policy(settings: any): Policy {
  const r = settings?.routing ?? {};
  const n = (v: any, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : d);
  return {
    soft: n(r.soft, DEFAULTS.soft),
    hard: n(r.hard, DEFAULTS.hard),
    back: n(r.back, DEFAULTS.back),
    weekAhead: n(r.weekAhead, DEFAULTS.weekAhead),
    on: r.on !== false,
  };
}

export type Pressure = {
                                                               
  score: number;
  used5h?: number;
  used7d?: number;
                                                           
  worst: '5h' | '7d' | null;
                                                    
  resetsAt?: number;
};

                                                                                    
export function pressure(usage: PlanUsage | null | undefined, p: Policy = DEFAULTS): Pressure {
  const five = usage?.find((w) => w.window === '5h');
  const week = usage?.find((w) => w.window === '7d');
  const a = five ? five.usedPct : -1;
                                                                                           
  const b = week ? Math.min(100, week.usedPct + p.weekAhead) : -1;
  if (a < 0 && b < 0) return { score: 0, worst: null };
  const weekWins = b > a;
  return {
    score: Math.max(a, b, 0),
    used5h: five?.usedPct,
    used7d: week?.usedPct,
    worst: weekWins ? '7d' : '5h',
    resetsAt: weekWins ? week?.resetsAt : five?.resetsAt,
  };
}

                                                                                               
export function thresholdFor(role: Role, p: Policy): number {
                                                                                              
                                                                                             
  return role === 'fast' || role === 'vision' ? p.soft : p.hard;
}

   
                                                                                    
  
                                                                                                 
                                                                                        
   
export function shouldMove(
  role: Role,
  usage: PlanUsage | null | undefined,
  p: Policy,
  already = false,
): { move: boolean; why: string; at: Pressure } {
  const at = pressure(usage, p);
  if (!p.on || at.worst == null) return { move: false, why: '', at };
  const bar = thresholdFor(role, p) - (already ? p.back : 0);
  if (at.score < bar) return { move: false, why: '', at };
  const window = at.worst === '7d' ? 'seven day' : 'five hour';
  const pct = at.worst === '7d' ? at.used7d : at.used5h;
  return { move: true, why: `${pct} percent of its ${window} allowance is used`, at };
}

                                                                            
export function resetsIn(at: Pressure, now = Date.now()): string {
  if (!at.resetsAt) return '';
  const ms = at.resetsAt - now;
  if (ms <= 0) return '';
  const mins = Math.round(ms / 60000);
  if (mins < 90) return `It resets in about ${Math.max(1, mins)} minutes.`;
  const hours = Math.round(mins / 60);
  if (hours < 36) return `It resets in about ${hours} hours.`;
  return `It resets in about ${Math.round(hours / 24)} days.`;
}

                                                                                               

                                                                                                                                                                                                     






const STICKY: HealthState[] = ['needs-key', 'not-installed', 'not-signed-in', 'no-models', 'blocked-local-only'];

const strikes = new Map<string, { state: HealthState; n: number }>();

                                                                                            
export function noteHealth(id: string, state: HealthState, ok: boolean) {
  if (ok) {
    strikes.delete(id);
    return;
  }
  const prev = strikes.get(id);
  strikes.set(id, prev?.state === state ? { state, n: prev.n + 1 } : { state, n: 1 });
}

   
                                                                    
  
                                                                                           
                                                                                                 
                            
   
export function confirmedBad(id: string, state: HealthState): boolean {
  if (STICKY.includes(state)) return true;
  return (strikes.get(id)?.n ?? 0) >= 2;
}

                                                                               
export function forgetStrikes(id?: string) {
  if (id) strikes.delete(id);
  else strikes.clear();
}

                                                                                              

   
                                                                
  
                                                                                                 
                                                                                               
                                                                                                
                                                                                                 
                                                                                                  
                                                                                            
   
const cooling = new Map<string, { until: number; why: string }>();

                                                                                            
                                                                                               
const COOL_MS = 70_000;

                                                                                            
                                                                 
export function coolDown(id: string, retryAfterMs?: number, why = 'it is rate limited', maxMs = 6 * 60 * 60_000) {
  const ms = retryAfterMs && retryAfterMs > 0 ? Math.min(retryAfterMs, maxMs) : COOL_MS;
  cooling.set(id, { until: Date.now() + ms, why });
}

   
                                                                                                 
                                                                                              
                                                                                           
                                                                                  
   
export function endCooling(id: string, why: string): boolean {
  const c = cooling.get(id);
  if (!c || c.why !== why) return false;
  cooling.delete(id);
  return true;
}

                                                                                                  
export const SIGNED_OUT_WHY = 'it is signed out';

export function isCooling(id: string, now = Date.now()): { cooling: boolean; why: string; until: number } {
  const c = cooling.get(id);
  if (!c || c.until <= now) {
    if (c) cooling.delete(id);
    return { cooling: false, why: '', until: 0 };
  }
  return { cooling: true, why: c.why, until: c.until };
}

                                                                               
export function rateLimited(e: any): { limited: boolean; retryMs?: number; daily: boolean } {
  const msg = String(e?.message ?? e ?? '');
  const status = Number(e?.status ?? 0);
  const limited = status === 429 || /\b429\b|rate.?limit|RESOURCE_EXHAUSTED|too many requests|quota exceeded/i.test(msg);
  if (!limited) return { limited: false, daily: false };
                                                                                                 
                                                                    
  const m = msg.match(/retry(?:Delay|-after)["':\s]*([0-9.]+)\s*(ms|s|seconds?)?/i);
  let retryMs: number | undefined;
  if (m) {
    const v = Number(m[1]);
    retryMs = /ms/i.test(m[2] ?? '') ? v : v * 1000;
  }
                                                                                                 
                         
  const daily = /per.?day|daily|requests_per_day|RPD|free_tier_requests/i.test(msg);
  if (daily && !retryMs) retryMs = 15 * 60_000;
  return { limited: true, retryMs, daily };
}

   
                                                                       
                                                                                   
                                                                                    
                           
   




export function usageLimit(e: any, now = new Date()): { limited: boolean; untilMs?: number } {
  const msg = String(e?.message ?? e ?? '');
  const status = Number(e?.status ?? 0);
  const limited =
    status === 429 ||
    /you('|’)ve hit your [\w ]{0,30}limit|usage limit|session limit|limit (reached|exceeded)|out of (credits|usage)|\b429\b|rate.?limit|too many requests|quota exceeded/i.test(msg);
  if (!limited) return { limited: false };
  const inMatch = msg.match(/try again in\s+(?:(\d+)\s*(?:hours?|hrs?|h)\b)?[\s,and]*(?:(\d+)\s*(?:minutes?|mins?|m)\b)?/i);
  if (inMatch && (inMatch[1] || inMatch[2])) {
    const ms = (Number(inMatch[1] ?? 0) * 60 + Number(inMatch[2] ?? 0)) * 60_000;
    if (ms > 0) return { limited: true, untilMs: now.getTime() + ms };
  }
  const at = msg.match(/(?:resets?|try again at)\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (at) {
    let h = Number(at[1]) % 12;
    if (/pm/i.test(at[3])) h += 12;
    const t = new Date(now);
    t.setHours(h, Number(at[2] ?? 0), 0, 0);
    if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
    return { limited: true, untilMs: t.getTime() };
  }
  return { limited: true };
}

   
                                                                                                                                                                               
   






export function signedOut(e: any): boolean {
  const msg = String(e?.message ?? e ?? '');
  const status = Number(e?.status ?? 0);
  return (
    status === 401 ||
    /failed to authenticate|login reached its time limit|cannot be renewed|not (logged|signed) in|please run \/login|(claude auth|codex) login|credentials? (not found|missing|expired)|token (has )?expired|unauthorized/i.test(msg)
  );
}

                                                                                           
                                                           
export const SIGNED_OUT_MS = 10 * 60_000;

                                                                                  
const sent = new Map<string, { day: string; n: number }>();

export function countTurn(id: string, now = new Date()) {
                                                                                   
  const day = new Date(now.getTime() - 8 * 3600_000).toISOString().slice(0, 10);
  const cur = sent.get(id);
  sent.set(id, cur && cur.day === day ? { day, n: cur.n + 1 } : { day, n: 1 });
}

export function todayCount(id: string, now = new Date()): number {
  const day = new Date(now.getTime() - 8 * 3600_000).toISOString().slice(0, 10);
  const cur = sent.get(id);
  return cur && cur.day === day ? cur.n : 0;
}
