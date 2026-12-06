                                                                                             
                                                                                              
                                              
import { ipc } from '../ipc';
import { holdingBack, mayWrite, message, readJsonForUpdate, type FileState } from './safefile';
import * as errlog from './errlog';

export type Fact = { id: string; text: string; at: number; source: 'you' | 'them' };

const FILE = 'memory.json';
const MAX = 200;
export const MAX_LEN = 240;

let cache: Fact[] | null = null;
let writing: Promise<void> = Promise.resolve();

                                                                        
const SECRETISH = /\b(password|passphrase|passcode|api[ -]?key|secret key|secret|token|2fa|one[- ]time code|otp|cvv|card number|credit card|ssn|social security|seed phrase|private key|pin\b)/i;
const LOOKS_LIKE_KEY = /\b(sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,})\b/;
const DIGIT_RUN = /\b\d{9,}\b/;

export function looksSecret(text: string): boolean {
  return SECRETISH.test(text) || LOOKS_LIKE_KEY.test(text) || DIGIT_RUN.test(text);
}

   
                                                                                           
                                                                                             
                                                                                          
   
let state: FileState = 'missing';
let stateDetail = '';

async function load(): Promise<Fact[]> {
  if (cache) return cache;
  const r = await readJsonForUpdate<{ facts?: unknown }>(FILE);
  state = r.state;
  stateDetail = r.detail ?? '';
  if (r.state === 'ok') {
    const facts = (r.value as any)?.facts;
    cache = Array.isArray(facts) ? facts.filter((f: any) => typeof f?.text === 'string') : [];
    return cache;
  }
  if (r.state === 'missing') {
    cache = [];
    return cache;
  }
                                                                                               
                                                                            
  cache = [];
  return cache;
}

                                                                   
export function problem(): string {
  return mayWrite(state) ? '' : holdingBack(FILE, state, stateDetail);
}

async function save(): Promise<boolean> {
  if (!mayWrite(state)) {
                                                                                
    errlog.fail({ kind: 'memory', what: 'save memory.json', reason: state, stderr: stateDetail });
    return false;
  }
  const snapshot = { v: 1, facts: cache ?? [] };
  const done = writing.then(async () => {
    await ipc.fsWrite(FILE, JSON.stringify(snapshot, null, 2));
                                                                          
    state = 'ok';
    return true;
  });
  writing = done.then(
    () => undefined,
    () => undefined,
  );
  try {
    return await done;
  } catch (e) {
    errlog.fail({ kind: 'memory', what: 'save memory.json', reason: 'write-failed', stderr: message(e) });
    return false;
  }
}

export async function list(): Promise<Fact[]> {
  return (await load()).slice().sort((a, b) => b.at - a.at);
}

   
                                                                                            
  
                                                                                                
                                                                                           
                                                                                      
   
export const PROMPT_BUDGET = 40;

export async function lines(limit = PROMPT_BUDGET): Promise<string[]> {
  return (await list()).slice(0, limit).map((f) => f.text);
}

                                                                                     
export async function withActive(): Promise<(Fact & { active: boolean })[]> {
  const all = await list();
  return all.map((f, i) => ({ ...f, active: i < PROMPT_BUDGET }));
}

export type AddResult = { ok: boolean; reason?: string; fact?: Fact };

export async function add(text: string, source: Fact['source'] = 'them'): Promise<AddResult> {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  if (clean.length < 3) return { ok: false, reason: 'That was too short to remember.' };
  if (looksSecret(clean)) {
    return { ok: false, reason: 'That looked like a password, a key or a card number, so I did not save it. Memory never holds secrets.' };
  }
  const facts = await load();
  const dup = facts.find((f) => f.text.toLowerCase() === clean.toLowerCase());
  if (dup) return { ok: true, fact: dup };
  const held = problem();
  if (held) return { ok: false, reason: `I could not save that. ${held}` };
  const fact: Fact = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: clean, at: Date.now(), source };
  facts.unshift(fact);
  if (facts.length > MAX) facts.length = MAX;
  if (!(await save())) {
                                                                         
    facts.shift();
    return { ok: false, reason: `I could not save that. ${problem() || 'Writing to the data folder failed.'}` };
  }
  return { ok: true, fact };
}

                                                                 
export async function forget(match: string): Promise<Fact[]> {
  const m = String(match ?? '').trim().toLowerCase();
  if (!m) return [];
  const facts = await load();
  const gone = facts.filter((f) => f.text.toLowerCase().includes(m) || f.id === match);
  if (!gone.length) return [];
  if (problem()) return [];
  const before = facts;
  cache = facts.filter((f) => !gone.includes(f));
  if (!(await save())) {
    cache = before;                                                  
    return [];
  }
  return gone;
}

export async function edit(id: string, text: string): Promise<AddResult> {
  const facts = await load();
  const f = facts.find((x) => x.id === id);
  if (!f) return { ok: false, reason: 'That memory is already gone.' };
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  if (looksSecret(clean)) return { ok: false, reason: 'That looked like a secret, so I did not save it.' };
  const held = problem();
  if (held) return { ok: false, reason: `I could not change that. ${held}` };
  const was = { text: f.text, at: f.at };
  f.text = clean;
  f.at = Date.now();
  if (!(await save())) {
    f.text = was.text;
    f.at = was.at;
    return { ok: false, reason: `I could not change that. ${problem() || 'Writing to the data folder failed.'}` };
  }
  return { ok: true, fact: f };
}

                                                                                                
                                                                              
export async function clear(): Promise<{ ok: boolean; reason?: string }> {
  const held = problem();
  if (held) return { ok: false, reason: held };
  cache = [];
  return (await save()) ? { ok: true } : { ok: false, reason: problem() || 'Writing to the data folder failed.' };
}

                                                                  
export function invalidate() {
  cache = null;
}
