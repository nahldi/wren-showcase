                                                                                      
                                                                                             
                                       
import { emit, ipc } from '../ipc';
import { mayWrite, message, readForUpdate } from './safefile';
import * as errlog from './errlog';
import * as store from './store';
import type { PlanUsage } from '../providers/types';
import type { HandRecord } from './hand';

   
                                                                                              
  
                                                                                  
                                                                                               
                                                                                              
                                                                                               
                                                                               
   
function keeping(): boolean {
  return store.read<boolean>('privacy.history', true) !== false;
}

                                                                                                
const MEMORY_MAX = 100;
const memory: Turn[] = [];

                                                                                       
                                                                                          
export type StoredVisual =
  | { kind: 'scene3d'; v: 1; lines: string; title: string }
  | { kind: 'chart'; v: 1; spec: unknown }
  | { kind: 'card'; v: 1; script: string };

                                                                                           
export const VISUAL_CAP = 32_000;

                                                  
export function keepVisual(v: StoredVisual | null): { visual?: StoredVisual; visualDropped?: string } {
  if (!v) return {};
  const size = v.kind === 'scene3d' ? v.lines.length : v.kind === 'card' ? v.script.length : JSON.stringify(v.spec ?? null).length;
  if (!size) return {};
  if (size > VISUAL_CAP) return { visualDropped: `${v.kind} of ${size} characters, over ${VISUAL_CAP}` };
  return { visual: v };
}

export type Turn = {
  id: string;
  at: number;
  kind: 'voice' | 'typed' | 'woken';
  question: string;
  answer: string;
  provider: string;
  model: string;
                                                                          
  timings?: Record<string, number>;
                                                                           
  usage?: { input?: number; output?: number; cachedInput?: number; cacheRead?: number; cacheWrite?: number; thinking?: number };
                                                                                        
                                                                                             
                                                                                              
  hand?: HandRecord;
                                                                                  
                                                                                              
                                                                                          
                                                                          
  visual?: StoredVisual;
  visualDropped?: string;
  app?: string;
                                                                          
  shot?: string;
                                                                            
  plan?: PlanUsage;
  error?: string;
                                                                                             
  truncated?: boolean;
                                                                                         
  timedOut?: boolean;
                                                                                        
                                                                                          
                                                     
  thread?: string;
                                                                                             
                                         
  threadId?: string;
                                                                                                
                                                                       
  interrupted?: boolean;
};

export type ThreadOpts = {
                                                              
  maxTurns: number;
                                                                                               
  maxChars: number;
                                                                                  
  idleMs: number;
  now?: number;
                                                                                                
  closedAt?: number;
};

export type ThreadTurn = { id: string; q: string; a: string; at: number; app?: string; shot?: string };

export type Thread = {
                                                                                                  
  id: string | null;
                                                                                              
  summary: string | null;
                      
  turns: ThreadTurn[];
};

                                                                                          
                                                                           
export const CARRY_Q = 300;
export const CARRY_A = 400;

   
                                                                                             
                             
  
                                                                                             
                                                                                                
                                                                                               
                                                                                             
                                                                      
   
export function threadOf(newestFirst: Turn[], opts: ThreadOpts): Thread {
  const now = opts.now ?? Date.now();
  const inWindow: Turn[] = [];
  let last = now;
  for (const t of newestFirst) {
    if (!t.answer || t.error) continue;
    if (opts.closedAt != null && t.at <= opts.closedAt) break;
    if (last - t.at > opts.idleMs) break;
    inWindow.push(t);
    last = t.at;
  }
  return carry(inWindow, opts);
}

   
                                                                                                 
                                                                                                 
                                                                                               
                                            
   
const CARD_WORKING: RegExp[] = [
  /\bnodes?\b/i,
  /\bedges?\b/i,
  /\bmarks\b/i,
  /\bcaptions?\b/i,
  /\btakeaways?\b/i,
  /\blayouts?\b/i,
  /\blabels?\b/i,
  /\btitles?\b/i,
  /\bsheets?\b/i,
  /\bgrid\b/i,
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|sixteen|twenty)\s+(?:characters|words|marks|boxes)\b/i,
];

                                                                                        
export function cardWorking(line: string): boolean {
  let n = 0;
  for (const re of CARD_WORKING) if (re.test(line) && ++n >= 2) return true;
  return false;
}

   
                                                                                               
                                                                                        
                                                                                                   
                                                                                                   
                                                                                                  
                                                                                                    
                                                                                               
                                                                                
   
export function carriedAnswer(t: Pick<Turn, 'answer' | 'timings'>): string {
  if (t.timings?.visual == null) return t.answer;
  const kept = t.answer
    .split('\n')
    .filter((line) => !cardWorking(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
                                                                                                  
  return kept || '(Wren drew a card here.)';
}

                                                                          
function carry(inWindow: Turn[], opts: Pick<ThreadOpts, 'maxTurns' | 'maxChars'>): Thread {
  if (!inWindow.length) return { id: null, summary: null, turns: [] };
  const summary = inWindow.find((t) => t.thread && t.thread.trim())?.thread?.trim() ?? null;
  const carried: ThreadTurn[] = [];
  let chars = 0;
  for (const t of inWindow) {
    if (carried.length >= opts.maxTurns) break;
    const q = t.question.slice(0, CARRY_Q);
    const said = carriedAnswer(t);
                                                                                                
    const a = t.interrupted ? `${said.slice(0, CARRY_A)} (they spoke again here, so this answer stopped)` : said.slice(0, CARRY_A);
    if (chars + q.length + a.length > opts.maxChars && carried.length) break;
    chars += q.length + a.length;
    carried.push({ id: t.id, q, a, at: t.at, app: t.app, shot: t.shot });
  }
  const newest = inWindow[0];
  return { id: newest.threadId ?? newest.id, summary, turns: carried.reverse() };
}

                                                       
export async function thread(opts: ThreadOpts): Promise<Thread> {
  return threadOf(await list(Math.max(20, opts.maxTurns * 4)), opts);
}

                                                                                            
const STOP = new Set(
  'the and for are but not you your yours with this that these those there their them they then than what when where which who whom why how does did doing done have has had was were will would could should can cant dont its into onto from about over under just also only very really some any all more most much many like make made get got give take want need know think tell show help please okay yeah thing things stuff one two way out off again still here now today wren'.split(' '),
);

   
                                                                                  
                                                                                             
                                                                                                 
                                                                                               
                                                                                                   
                                                                                                 
                                                                                                 
                                            
   
const FORM = new Set(
  (
    'word words sentence sentences line lines paragraph paragraphs list lists bullet bullets ' +
    'short shorter shortest brief briefly quick quickly simple simply simpler easy plain detail detailed exact exactly long longer ' +
    'few fewer less least max maximum min minimum ' +
    'draw draws drawing drawn drew diagram diagrams sketch chart charts picture image visual ' +
    'explain explanation describe description summary summarize summarise overview write writes writing written wrote say said count ' +
    'answer answers answered question questions ask asks asking asked reply standalone general ' +
    'three four five six seven eight nine ten eleven twelve twenty thirty forty fifty sixty seventy eighty ninety hundred hundreds thousand ' +
    'example examples thank thanks'
  )
    .split(' ')
    .map(stem),
);

   
                                                                                  
                                                                                              
                                                                                              
                                                                                        
   
const VAGUE = new Set(
  (
    'work works worked working use uses used using run runs ran running go goes went going ' +
    'look looks looked looking see sees saw seeing find finds found finding try tries tried trying ' +
    'happen happens happened happening mean means meant meaning put puts let lets come comes came coming ' +
    'right real kind kinda sort sorta little bit lot lots actually maybe probably basically'
  )
    .split(' ')
    .map(stem),
);

   
                                                                                                  
                                                                                       
                                                                                                
                                                                                                 
                                     
   
const AMBIENT = new Set(
  'claude code codex chatgpt gpt openai anthropic gemini copilot windows microsoft computer pc laptop app apps screen'
    .split(' ')
    .map(stem),
);

                                                                                   
function quiet(raw: string): boolean {
  if (raw.length < 3 || STOP.has(raw)) return true;
  const s = stem(raw);
  return STOP.has(s) || FORM.has(s) || VAGUE.has(s);
}

                                                                                                 
                                                                                                 
                                                          
export function topicWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*[a-z0-9+#]|[a-z0-9]/g) ?? []) {
    if (quiet(raw)) continue;
    if (raw.includes('-') && raw.split('-').every((p) => !p || quiet(p))) continue;
    out.add(stem(raw));
  }
  return out;
}

                                                                                       
function stem(w: string): string {
  let s = w;
  if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  if (s.length > 3 && s.endsWith('e')) s = s.slice(0, -1);
  return s;
}

                                                                                                                                                                                                                          







const OFTEN = new Set(
  (
    'every each always never often sometimes usually ' +
                                                                                     
                                                                     
    'daily weekly monthly hourly yearly today tonight tomorrow yesterday morning afternoon evening ' +
    'new time good first last'
  )
    .split(' ')
    .map(stem),
);

                                                                                             
                  
export type ThreadMatch = { thread: Thread; score: number; shared: string[]; shape: FollowUpShape | 'topic' };

   
                                                                            
  
                                                                                                   
                                                                                               
                                                                                                  
                                                                                               
                                                                                    
   
export type FollowUpShape = 'strong' | 'weak';

const STRONG_BACK = /\b(go(ing)? back to|back to (the|that|what|my|our)|from earlier|earlier (chat|question|answer|one)|you (just )?(said|mentioned|told me|showed|drew|explained|wrote|gave|sent|made|suggested|recommended)|last time|from before|the (previous|last) (one|chart|answer|list|question|card|map|graph|picture|recipe))\b/;
const WEAK_BACK = [
  /^\s*(and|but|so|also|then|or|plus|ok(ay)? so)\b/,
  /\b(what|how) about\b/,
  /\b(the same|instead|as well|again|tell me more|more about (it|that|them))\b/,
  /\b(that|those|these) (chart|graph|map|list|table|grid|card|picture|diagram|answer|recipe|one|ones|number|numbers|figure|figures)\b/,
];
                                                                                       
const PRONOUN_BACK = /\b(they|them|their|theirs|those|these|he|him|his|she|her|hers)\b/g;
const PLURAL_PRONOUN = new Set(['they', 'them', 'their', 'theirs', 'those', 'these']);

   
                                                                                                
                                                                                               
                                                                                                                   
                                                                                               
                                                                                
   
function pointsBack(q: string): boolean {
  for (const m of q.matchAll(PRONOUN_BACK)) {
    if (!PLURAL_PRONOUN.has(m[1])) return true;
    if (!namesPlural(q.slice(0, m.index))) return true;
  }
  return false;
}

                                                                                                
                                                                                      
function namesPlural(text: string): boolean {
  return (text.match(/[a-z]{4,}/g) ?? []).some(isPlural);
}

function isPlural(w: string): boolean {
  return w.endsWith('s') && !/(ss|us|is|ays)$/.test(w) && !quiet(w) && !OFTEN.has(stem(w));
}

   
                                                                                                 
                                                                                               
                                                                                                 
                                                                                                   
                                                          
   
function ownPlurals(q: string): Set<string> {
  const out = new Set<string>();
  for (const m of q.matchAll(PRONOUN_BACK)) {
    if (!PLURAL_PRONOUN.has(m[1])) continue;
    for (const w of q.slice(0, m.index).match(/[a-z]{4,}/g) ?? []) if (isPlural(w)) out.add(stem(w));
  }
  return out;
}
                                                                                                   
                                                                               
                                          
const DUMMY_IT = /\b(?:(?:is|was|isn't|wasn't|will|would|could|can|does|did) it (?:cost|take|rain|snow|matter|make sense|true|possible|worth|okay|ok)|(?:is|was|isn't|wasn't) it (?:\w+ ){1,2}to\b|it(?:'s| is| was| will be| would be) (?:\w+ ){1,2}to\b|it(?:'s| is| was)? (?:costs?|takes?|took|seems?|seemed|rains?|rained|raining|snows?|snowing|matters?|depends|possible|true|worth|okay|ok)\b)/g;

   
                                                                                               
                                                                                                     
                                                                                               
                                                                                                   
                                                                       
   
const CONTINUING = [
  /^\s*(and|but)\b/,
  /\b(what|how) about\b/,
  /\b(the same|instead|as well|again|tell me more|more about (it|that|them))\b/,
  /\b(that|those|these) (chart|graph|map|list|table|grid|card|picture|diagram|answer|recipe|one|ones|number|numbers|figure|figures)\b/,
];
   
                                                                                                
                                                                                        
                                                                                                  
                                    
   
const LOOSE_OPENER = /^\s*(also|then|or|plus)\b/;

export function continuesChat(question: string): boolean {
  const q = question.toLowerCase().replace(/[‘’]/g, "'");
  if (CONTINUING.some((r) => r.test(q))) return true;
  return LOOSE_OPENER.test(q) && topicWords(question).size <= 1;
}

export function followUpShape(question: string): FollowUpShape | null {
  const q = question.toLowerCase().replace(/[‘’]/g, "'");
  if (STRONG_BACK.test(q)) return 'strong';
  if (WEAK_BACK.some((r) => r.test(q))) return 'weak';
  if (pointsBack(q)) return 'weak';
  if (/\bits?\b/.test(q.replace(DUMMY_IT, ' '))) return 'weak';
  return null;
}

   
                                                                                                  
                                                                                             
                                              
   
export const FOLLOW_MS = 60 * 60_000;

   
                                                                                                                                                                                                                      
   



export const TOPIC_MS = 30 * 60_000;

   
                                                                                                                                                                                                                                                                                                                                                                                                                                                                
   



















export function matchThreadOf(newestFirst: Turn[], question: string, opts: Pick<ThreadOpts, 'maxTurns' | 'maxChars'> & { withinMs: number; followMs?: number; topicMs?: number; now?: number }): ThreadMatch | null {
  const now = opts.now ?? Date.now();
  const shape = followUpShape(question);
  const reach = shape === 'strong' ? opts.withinMs : Math.min(opts.withinMs, shape ? (opts.followMs ?? FOLLOW_MS) : (opts.topicMs ?? TOPIC_MS));
  const q = new Set([...topicWords(question)].filter((w) => !OFTEN.has(w)));
  if (!shape && q.size < 2) return null;
  const byThread = new Map<string, Turn[]>();
  for (const t of newestFirst) {
    if (!t.answer || t.error) continue;
    if (now - t.at > reach) break;
    const id = t.threadId ?? t.id;
    const list = byThread.get(id) ?? [];
    list.push(t);
    byThread.set(id, list);
  }
                                                                                            
  const theirs = shape ? null : ownPlurals(question.toLowerCase().replace(/[‘’]/g, "'"));
  let best: { id: string; turns: Turn[]; score: number; shared: string[]; at: number; leans: boolean } | null = null;
  for (const [id, turns] of byThread) {
    if (!q.size) break;
    const words = topicWords(turns.map((t) => `${t.question} ${t.thread ?? ''}`).join(' '));
    const shared = [...q].filter((w) => words.has(w) && !(shape && AMBIENT.has(w)));
    const score = shared.length / q.size;
                                                                                     
    const leans = !!theirs && shared.some((w) => theirs.has(w) && !AMBIENT.has(w));
                                                                                               
                                                                                    
    if (shape || leans ? !shared.length : shared.length < 2 || score < 1 / 3) continue;
    if (shared.every((w) => AMBIENT.has(w))) continue;
    if (!best || score > best.score || (score === best.score && turns[0].at > best.at)) best = { id, turns, score, shared, at: turns[0].at, leans };
  }
  if (!best && ((shape === 'weak' && continuesChat(question)) || (shape === 'strong' && !q.size))) {
                                                                           
    const first = byThread.entries().next();
    if (!first.done) best = { id: first.value[0], turns: first.value[1], score: 0, shared: [], at: first.value[1][0].at, leans: false };
  }
  if (!best) return null;
                                                                                              
                                                                                                    
  const id = best.id;
  const own = newestFirst.filter((t) => t.answer && !t.error && now - t.at <= opts.withinMs && (t.threadId ?? t.id) === id);
  const t = carry(own, opts);
  return { thread: { ...t, id }, score: best.score, shared: best.shared, shape: shape ?? (best.leans ? 'weak' : 'topic') };
}

export type Conversation = { thread: Thread; resumed: ThreadMatch | null };

   
                                                                                 
  
                                                                                                
                                                                                                
                                                                              
                                                                                              
                                 
   
export function conversationOf(newestFirst: Turn[], question: string, opts: ThreadOpts & { withinMs: number }): Conversation {
  const live = threadOf(newestFirst, opts);
  if (live.id) {
    const now = opts.now ?? Date.now();
    const own = newestFirst.filter((t) => t.answer && !t.error && now - t.at <= opts.withinMs && (t.threadId ?? t.id) === live.id);
    const whole = carry(own, opts);
                                                                                            
    return { thread: whole.turns.length >= live.turns.length ? { ...whole, id: live.id, summary: whole.summary ?? live.summary } : live, resumed: null };
  }
  const m = matchThreadOf(newestFirst, question, opts);
  return m ? { thread: m.thread, resumed: m } : { thread: live, resumed: null };
}

                                                                           
export async function conversation(question: string, opts: ThreadOpts & { withinMs: number }): Promise<Conversation> {
  return conversationOf(await list(Math.max(80, opts.maxTurns * 4)), question, opts);
}

                                                                                       
export async function shotB64(turn: { shot?: string }): Promise<string | null> {
  if (!turn.shot) return null;
  try {
    return (await ipc.fsReadB64(turn.shot)) || null;
  } catch {
    return null;
  }
}

const dayFile = (at = Date.now()) => {
                                                                      
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `history/${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.jsonl`;
};

export function newId() {
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

                                                                                 
                                           
export async function append(turn: Turn, shotB64?: string) {
  if (!keeping()) {
    memory.push(turn);
    if (memory.length > MEMORY_MAX) memory.splice(0, memory.length - MEMORY_MAX);
    announce(turn);
    return;
  }
  try {
    const file = dayFile(turn.at);
    if (shotB64) {
      const rel = `history/shots/${turn.id}.jpg`;
      try {
        await ipc.fsWriteB64(rel, shotB64);
        turn.shot = rel;
      } catch {}
    }
                                                                                           
                                                                                        
    const r = await readForUpdate(file);
    if (!mayWrite(r.state)) {
      errlog.fail({ kind: 'history', what: `append a turn to ${file}`, reason: r.state, stderr: r.detail ?? '' });
      announce(turn);
      return;
    }
    await ipc.fsWrite(file, (r.text ?? '') + JSON.stringify(turn) + '\n');
  } catch (e) {
    errlog.fail({ kind: 'history', what: 'append a turn', reason: 'write-failed', stderr: message(e) });
  }
  announce(turn);
}

                                                        
function announce(turn: Turn) {
  const payload = { id: turn.id, at: turn.at, kind: turn.kind, question: turn.question, provider: turn.provider, model: turn.model, plan: turn.plan, error: turn.error };
  void emit('turn:done', payload).catch(() => {});
  void emit('history:changed', payload).catch(() => {});
}

                                                                                                 
export function changed() {
  void emit('history:changed', { id: '', at: Date.now(), kind: 'voice' as const, question: '', provider: '', model: '' }).catch(() => {});
}

                                                                                   
   
                                                                                                
                                                                                                
                                                                                             
                                                
   
let readProblem = '';

export function problem(): string {
  return readProblem;
}

export async function list(limit = 50): Promise<Turn[]> {
  const disk = await listDisk(limit);
  if (!memory.length) return disk;
                                                                                           
  return [...memory]
    .reverse()
    .concat(disk)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}

async function listDisk(limit: number): Promise<Turn[]> {
  const out: Turn[] = [];
  let files: string[] = [];
  readProblem = '';
  try {
    files = (await ipc.fsList('history')).filter((f) => f.endsWith('.jsonl')).sort().reverse();
  } catch (e) {
    readProblem = `Wren could not read its history folder, so this list is not your history: ${message(e)}`;
    return out;
  }
  let unreadable = 0;
  for (const f of files) {
    if (out.length >= limit) break;
    let text = '';
    try {
      text = await ipc.fsRead(f.includes('/') ? f : `history/${f}`);
    } catch {
                                                                                         
      unreadable++;
      continue;
    }
    const rows = text.split('\n').filter(Boolean).reverse();
    for (const r of rows) {
      if (out.length >= limit) break;
      try {
        out.push(JSON.parse(r));
      } catch {
                                                                                                
        unreadable++;
      }
    }
  }
  if (unreadable) {
    readProblem = `${unreadable} ${unreadable === 1 ? 'entry or day' : 'entries or days'} of your history could not be read, so this list is incomplete. Nothing has been changed or deleted.`;
  }
  return out;
}

export async function get(id: string): Promise<Turn | null> {
  const all = await list(400);
  return all.find((t) => t.id === id) ?? null;
}

                                                                       
export async function recent(n = 3): Promise<{ q: string; a: string }[]> {
  const turns = await list(n);
  return turns
    .filter((t) => t.answer && !t.error)
    .slice(0, n)
    .reverse()
    .map((t) => ({ q: t.question, a: t.answer }));
}

                                         
export async function remove(id: string) {
  const held = memory.findIndex((t) => t.id === id);
  if (held >= 0) {
    memory.splice(held, 1);
    changed();
    return;
  }
  const all = await list(400);
  const turn = all.find((t) => t.id === id);
  if (!turn) return;
  if (turn.shot) await ipc.fsRemove(turn.shot).catch(() => {});
  const file = dayFile(turn.at);
                                                                                        
  const r = await readForUpdate(file);
  if (r.state !== 'ok') {
    errlog.fail({ kind: 'history', what: `delete one turn from ${file}`, reason: r.state, stderr: r.detail ?? '' });
    return;
  }
  try {
    const kept = (r.text ?? '')
      .split('\n')
      .filter(Boolean)
      .filter((l) => {
        try {
          return JSON.parse(l).id !== id;
        } catch {
          return true;                                                             
        }
      });
    await ipc.fsWrite(file, kept.length ? kept.join('\n') + '\n' : '');
  } catch (e) {
    errlog.fail({ kind: 'history', what: `delete one turn from ${file}`, reason: 'write-failed', stderr: message(e) });
    return;
  }
  changed();
}

                                                                                          
                                                                                               
                                                                                                   
export async function clear() {
  memory.length = 0;
  let files: string[] = [];
  try {
    files = await ipc.fsList('history');
  } catch (e) {
    throw new Error(`Wren could not read its history folder, so nothing has been deleted: ${message(e)}`);
  }
  for (const f of files) {
    const rel = f.includes('/') ? f : `history/${f}`;
    if (rel.endsWith('.jsonl')) await ipc.fsRemove(rel).catch(() => {});
  }
  let shots: string[] = [];
  try {
    shots = await ipc.fsList('history/shots');
  } catch (e) {
    changed();
    throw new Error(`The conversations were deleted, but Wren could not read the screenshots folder, so the pictures are still there: ${message(e)}`);
  }
  for (const s of shots) {
    const rel = s.includes('/') ? s : `history/shots/${s}`;
    await ipc.fsRemove(rel).catch(() => {});
  }
  changed();
}
