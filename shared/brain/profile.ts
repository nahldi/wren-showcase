                                             
                                                                               
                                                                             
                                                                                        
                                                                                          
                                                                                 
                                                      








import { emit, ipc, listen } from '../ipc';
import { holdingBack, mayWrite, message, readForUpdate, type FileState } from './safefile';
import { looksSecret } from './memory';
import * as errlog from './errlog';
import * as store from './store';

export type Kind = 'about' | 'preference' | 'project' | 'person' | 'recurring';

export type Entry = {
  id: string;
  kind: Kind;
                                                                                            
  key: string;
  text: string;
                                         
  first: number;
  at: number;
                                         
  hits: number;
};

export const FILE = 'profile.jsonl';
export const MAX_ENTRIES = 150;
export const MAX_BYTES = 16 * 1024;
                                                                        
export const JOURNAL_MAX = 2 * MAX_BYTES;
const MAX_TEXT = 160;
const WRITE_DELAY_MS = 800;
                                                                                                  
const FRESH_MS = 30_000;
                                                                                        
const TURN_LINES = { typed: 12, voice: 6 } as const;
const TURN_CHARS = { typed: 1400, voice: 700 } as const;

let cache: Entry[] | null = null;
let loadedAt = 0;
let state: FileState = 'missing';
let stateDetail = '';
                                                                                           
let malformed = 0;
                                                                                                       
let journalBytes = 0;
                                                    
let pending: string[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<boolean> = Promise.resolve(true);

function valid(e: any): e is Entry {
  return e && typeof e.id === 'string' && typeof e.text === 'string' && typeof e.key === 'string' && typeof e.kind === 'string';
}

   
                                                                                
                                                                                                 
                                                                      
   
export function replay(text: string): { entries: Entry[]; malformed: number; badLines: string[] } {
  const byId = new Map<string, Entry>();
  let bad = 0;
  const badLines: string[] = [];
  for (const raw of String(text ?? '').replace(/^﻿/, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    let op: any;
    try {
      op = JSON.parse(line);
    } catch {
      bad++;
      badLines.push(line);
      continue;
    }
    if (op && Array.isArray(op.snap)) {
      byId.clear();
      for (const e of op.snap) if (valid(e)) byId.set(e.id, e);
    } else if (op && valid(op.put)) {
      byId.set(op.put.id, op.put);
    } else if (op && typeof op.del === 'string') {
      byId.delete(op.del);
    } else {
      bad++;
      badLines.push(line);
    }
  }
  const entries = [...byId.values()];
  enforceCap(entries);
  return { entries, malformed: bad, badLines };
}

                                                                           
const KEEP_BAD = 8;
const BAD_LINE_MAX = 2048;

async function readJournal(): Promise<{ entries: Entry[]; text: string; badLines: string[] } | null> {
  const r = await readForUpdate(FILE);
  state = r.state;
  stateDetail = r.detail ?? '';
  if (r.state === 'missing') {
    malformed = 0;
    journalBytes = 0;
    return { entries: [], text: '', badLines: [] };
  }
  if (r.state !== 'ok') return null;
  const text = r.text ?? '';
  const got = replay(text);
  malformed = got.malformed;
  journalBytes = new TextEncoder().encode(text).length;
  return { entries: got.entries, text, badLines: got.badLines };
}

                                         

                                                                                                
                                                                                            
       
const CHANGED = 'profile:changed';
let watching = false;

function watch() {
  if (watching) return;
  watching = true;
  try {
    void listen(CHANGED, () => {
      if (pending.length) return;                                                         
      cache = null;
      loadedAt = 0;
    }).catch(() => {});
  } catch {}
}

function announce() {
  try {
    void emit(CHANGED, { at: Date.now() }).catch(() => {});
  } catch {}
}

async function load(): Promise<Entry[]> {
                                                                                              
                                                                                          
  watch();
  if (cache && (pending.length || Date.now() - loadedAt < FRESH_MS)) return cache;
  const j = await readJournal();
  cache = j ? j.entries : (cache ?? []);
  loadedAt = Date.now();
  return cache;
}

                                                                        
export function unreadableLines(): number {
  return malformed;
}

                                                                        
export function problem(): string {
  return mayWrite(state) ? '' : holdingBack(FILE, state, stateDetail);
}

export function learning(): boolean {
  return store.read<boolean>('profile.learn', true) !== false;
}

                                 

const STOP = new Set(
  'a an the and or but of to in on at for with my me i im i\'m is are was be it this that these those you your we our they their them very really just so do does did not no yes about into from as by can could would should will shall have has had am also too some any all more most much'.split(' '),
);

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#.'-]*/g) ?? [])
    .map((t) => t.replace(/[.'-]+$/, ''))
                                                                                                  
                                 
    .filter((t) => (t.length > 1 || /\d/.test(t)) && !STOP.has(t));
}

function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const sa = new Set(a);
  const sb = new Set(b);
  let both = 0;
  for (const t of sa) if (sb.has(t)) both++;
  return both / Math.min(sa.size, sb.size);
}

                                                                                          
function aboutThem(s: string): string {
  return s
    .replace(/\bI am\b|\bI'm\b/gi, 'they are')
    .replace(/\bI've\b/gi, 'they have')
    .replace(/\bI\b/g, 'they')
    .replace(/\bmy\b/gi, 'their')
    .replace(/\bmine\b/gi, 'theirs')
    .replace(/\bme\b/gi, 'them')
    .replace(/\bmyself\b/gi, 'themselves');
}

function tidy(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/^[\s,:;-]+|[\s,;:.!-]+$/g, '')
    .trim();
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

                                                                          
export type Candidate = { kind: Kind; key: string; text: string };

const RELATIONS = 'wife|husband|partner|girlfriend|boyfriend|fiance|fiancee|son|daughter|kid|child|mom|mum|mother|dad|father|brother|sister|boss|manager|friend|best friend|roommate|coworker|co-worker|cofounder|co-founder|dog|cat|puppy|kitten';

type Rule = { kind: Kind; re: RegExp; make: (m: RegExpMatchArray) => { key: string; text: string } | null };

function objKey(prefix: string, obj: string): string {
                                                                                               
                                                   
  return `${prefix}:${tokens(obj).slice(0, 6).join(' ')}`;
}

   
                                                                                        
                                                                                              
                                                                                           
                                                                
   
const ANSWERS = String.raw`(?:answers?|replies|responses?|it|things|explanations?)`;
const STYLE: { key: string; re: RegExp; text: string }[] = [
  { key: 'style:length', re: new RegExp(String.raw`\b(?:keep|make|give(?: me)?)\s+(?:your |the )?${ANSWERS}\s+(?:really |very |a lot |much )?(?:short|shorter|brief|briefer|concise|quick)\b|\b(?:short|shorter|brief|briefer|concise)\s+${ANSWERS}\s+(?:please|from now on)\b|\bbe (?:more )?(?:brief|concise)\b|\bless (?:detail|talking|rambling)\b|\bstop rambling\b|\b(?:your |the )?(?:answers?|replies|responses?) (?:are|were|is|was) (?:way |a bit |kinda |too )*too long\b`, 'i'), text: 'Wants answers short' },
                                                                                                 
  { key: 'style:length', re: new RegExp(String.raw`\b(?:keep|make)\s+(?:your |the )?${ANSWERS}\s+(?:more )?(?:longer|detailed|in depth|thorough)\b|\b(?:always|from now on)\b.*\b(?:more detail|in depth|detailed)\b|\b(?:your |the )?(?:answers?|replies|responses?) (?:are|were|is|was) (?:way |a bit |kinda )*too short\b`, 'i'), text: 'Wants answers detailed' },
  { key: 'style:order', re: /\b(?:say |give (?:me )?|start with |lead with )?(?:the )?(?:yes or no|answer|bottom line|short answer|tl;?dr) (?:first|up front|at the top)\b/i, text: 'Wants the answer or yes or no first, then the reason' },
  { key: 'style:words', re: /\b(?:use |in )?(?:simpler|simple|plain|plainer|easier) (?:words|language|english|terms)\b|\bexplain (?:it )?(?:like|as if) i'?m (?:five|5|a kid|new)\b|\bless (?:jargon|technical)\b|\bno jargon\b/i, text: 'Wants plain words, no jargon' },
  { key: 'style:words', re: /\b(?:be |get )?more technical\b|\bdon'?t (?:dumb|water) (?:it )?down\b|\bskip the basics\b/i, text: 'Wants technical answers, no basics' },
                                                                                                  
  { key: 'style:shape', re: /\b(?:no|stop using|without|don'?t use) (?:bullet points|bullets|lists)\b/i, text: 'Wants answers as prose, no bullet lists' },
  { key: 'style:shape', re: /\b(?:use |in )?(?:bullet points|bullets|a list|lists)\b(?: please| from now on)?$/i, text: 'Wants answers as bullet points' },
];

                                      
const REQUEST = /\b(?:can|could|would|will) you\b|\bhelp me\b|\bplease\b|\bcan i\b/i;

const RULES: Rule[] = [
  ...STYLE.map(
    (s): Rule => ({
      kind: 'preference',
      re: s.re,
      make: () => ({ key: s.key, text: s.text }),
    }),
  ),
  {
    kind: 'about',
    re: /\b(?:[Mm]y name is|[Cc]all me|[Ii] go by|[Ii] answer to)\s+([A-Z][a-zA-Z'-]{1,30}(?:\s+[A-Z][a-zA-Z'-]{1,30})?)/,
    make: (m) => ({ key: 'about:name', text: `Goes by ${m[1]}` }),
  },
  {
    kind: 'about',
    re: /\bi(?:'m| am)? (?:work(?:ing)? as|employed as) (?:an? )?([a-z][a-z /&+-]{2,60})/i,
    make: (m) => ({ key: 'about:job', text: `Works as ${tidy(m[1])}` }),
  },
  {
    kind: 'about',
    re: /\bi(?:'m| am) an? ((?:[a-z]+ ){0,3}(?:developer|engineer|programmer|designer|artist|student|teacher|writer|gamer|streamer|founder|manager|doctor|nurse|lawyer|analyst|scientist|researcher|editor|producer|musician|photographer|modder|animator))\b/i,
    make: (m) => ({ key: 'about:job', text: `Is a ${tidy(m[1])}` }),
  },
  {
    kind: 'about',
    re: /\b(?:[Ii] live|[Ii] am based|[Ii]'m based|[Ii] am living|[Ii]'m living|[Ww]e live) in ([A-Z][a-zA-Z .'-]{2,40})/,
    make: (m) => ({ key: 'about:place', text: `Lives in ${tidy(m[1])}` }),
  },
  {
    kind: 'person',
    re: new RegExp(`\\b[Mm]y (${RELATIONS})(?:'s name is| is named| is called| named| called|,)?\\s+([A-Z][a-zA-Z'-]{1,24})\\b`),
    make: (m) => {
      const name = m[2];
                                                                       
      if (/^(Is|Was|Has|Had|And|But|The|A|An|I|Just|Also|Still|Said|Says|Told|Will|Would|Can|Could|Got|Gets|Wants|Thinks|Today|Tonight|Tomorrow|Yesterday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)$/.test(name)) return null;
      return { key: `person:${m[1].toLowerCase()}`, text: `Their ${m[1].toLowerCase()} is ${name}` };
    },
  },
  {
    kind: 'project',
    re: /\b(?:i'm|i am|we're|we are|i've been|we've been) (?:currently )?(?:working on|building|making|developing|writing|designing|coding) (.{3,100})/i,
    make: (m) => {
                                                                                                 
      if (REQUEST.test(m.input ?? '')) return null;
      const obj = tidy(aboutThem(m[1]));
      if (tokens(obj).length === 0) return null;
      return { key: objKey('project', obj), text: `Working on ${obj}` };
    },
  },
  {
    kind: 'project',
    re: /\bmy (?:project|app|game|website|site|repo|startup|company|business|mod|channel|book)(?: is called| is named| called| named| is|,)\s+(.{2,80})/i,
    make: (m) => {
      const obj = tidy(aboutThem(m[1]));
      if (tokens(obj).length === 0) return null;
      return { key: objKey('project', obj), text: `Has a project: ${obj}` };
    },
  },
  {
    kind: 'preference',
    re: /\b(?:please )?(always|never) (call|use|answer|give|show|speak|talk|reply|respond|say|explain|write|keep|make|tell|mention|bring up|read|ask|interrupt|open|start|end|include|suggest|remind)\b(.{0,100})/i,
    make: (m) => {
      const obj = tidy(aboutThem(`${m[2]}${m[3]}`));
                                                                                                
                                                  
      const toWren = /\b(?:please|you|your|wren)\b/i.test(m.input ?? '') || /\b(?:them|their|answers?|replies|responses?)\b/i.test(obj);
      if (!toWren) return null;
      return { key: objKey(`pref-${m[1].toLowerCase()}`, obj), text: `Wants Wren to ${m[1].toLowerCase()} ${obj}` };
    },
  },
  {
    kind: 'preference',
    re: /\bi (?:really |much |strongly )?(prefer|like|love|enjoy|hate|dislike|can't stand|cannot stand|don't like|do not like|would rather|'d rather)\s+(.{2,100})/i,
    make: (m) => {
      const verb = m[1].toLowerCase();
      const neg = /hate|dislike|stand|don't|do not/.test(verb);
      const obj = tidy(aboutThem(m[2]));
      if (tokens(obj).length === 0) return null;
                                                                                            
                             
      if (/^(it|that|this|them|those|these|when|how|what)\b/i.test(obj) && tokens(obj).length < 2) return null;
                                                                                              
                                 
      if (/^(?:how|what|the way)\s+(?:this|that|these|those)\b/i.test(obj)) return null;
      if (/^(?:it|that|this|them|those|these)\b/i.test(obj) && tokens(obj).length < 3) return null;
      if (/^not\b/i.test(obj)) return null;
      return { key: objKey(neg ? 'pref-no' : 'pref-yes', obj), text: `${neg ? 'Dislikes' : verb.includes('rather') || verb === 'prefer' ? 'Prefers' : 'Likes'} ${obj}` };
    },
  },
  {
    kind: 'recurring',
    re: /\b(?:i|we) (usually|always|normally|often|regularly|every (?:day|morning|evening|night|week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)) (.{3,100})/i,
    make: (m) => {
                                                                                   
      if (/^(?:would|wouldn'?t|don'?t|do not|can'?t|cannot|won'?t|not|never|forget|need|have to)\b/i.test(m[2]) || /\bbut\b/i.test(m.input ?? '')) return null;
      const obj = tidy(aboutThem(m[2]));
      if (tokens(obj).length === 0) return null;
      return { key: objKey('recurring', obj), text: `${cap(m[1].toLowerCase())} ${obj}` };
    },
  },
  {
    kind: 'recurring',
    re: /\bevery (day|morning|evening|night|week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday),? (?:i|we) (.{3,100})/i,
    make: (m) => {
      const obj = tidy(aboutThem(m[2]));
      if (tokens(obj).length === 0) return null;
      return { key: objKey('recurring', obj), text: `Every ${m[1].toLowerCase()} ${obj}` };
    },
  },
];

                                                                                       
function notTheirs(s: string): boolean {
  if (/\b(if|suppose|imagine|pretend|what if|as if|wish)\b/i.test(s)) return true;
  if (/["“”]/.test(s)) return true;
  return false;
}

                                                                                                 
function aQuestion(s: string): boolean {
  if (/\?\s*$/.test(s)) return true;
  return /^\s*(what|why|how|who|when|where|which|can|could|would|should|do|does|did|is|are|will)\b/i.test(s);
}

   
                                                                                                 
                                                                                              
                                                                                               
                                                                        
   
const NOT_THEIR_WORDS = [
  /```|`[^`]+`/,
  /["“”«»]/,
                                                                                          
  /\b(?:says|(?<!\b[Ii] )said|say that|saying|told me|tells me|telling me|according to|wrote|writes|quote|quoting|the (?:article|email|message|post|text|letter|doc|document|page|tweet|comment|review|book|story|script|lyrics?)|in the game|my character|pretend|role ?play)\b/i,
  /\b(?:translate|summari[sz]e|proofread|rewrite|rephrase|paraphrase|reword|reply to|respond to|answer this|draft|edit this|correct this|fix (?:this|the|my) (?:text|paragraph|sentence|grammar|spelling|email|message|wording)|check (?:this|my) (?:grammar|spelling|text|writing)|turn this into|make this (?:sound|more))\b/i,
];

                                                                                                   
const MAX_MESSAGE = 280;

                                                                    
const NAME_OPENS = /^\s*(?:(?:hi|hey|hello|yo|ok|okay|also|btw|oh|actually|and|so|please|just|no|well)[,!. ]+\s*)?(?:my name is|my name's|(?:you can |you could )?call me|i go by|i answer to)\b/i;

                                                                                                 
export function extract(words: string): Candidate[] {
  const out: Candidate[] = [];
  const whole = String(words ?? '');
  if (!whole.trim() || whole.length > MAX_MESSAGE) return out;
  if (NOT_THEIR_WORDS.some((re) => re.test(whole))) return out;
                                                                                           
  const text = whole.split(/:\s|\n/)[0];
  for (const raw of text.split(/(?<=[.!?])\s+|\s*;\s*/)) {
    const s = raw.trim();
    if (s.length < 6 || notTheirs(s) || looksSecret(s)) continue;
    const question = aQuestion(s);
    let styled = false;
    for (const rule of RULES) {
      const isStyle = STYLE.some((st) => st.re === rule.re);
      if (question && !isStyle) continue;
      const m = s.match(rule.re);
      if (!m) continue;
      const made = rule.make(m);
      if (!made) continue;
                                                                                          
      if (styled && /^pref-(always|never):/.test(made.key)) continue;
      if (made.key === 'about:name' && !NAME_OPENS.test(whole)) continue;
      if (isStyle) styled = true;
      const t = tidy(made.text).slice(0, MAX_TEXT);
      if (t.length < 6 || looksSecret(t)) continue;
      if (out.some((c) => c.key === made.key)) continue;
      out.push({ kind: rule.kind, key: made.key, text: t });
    }
  }
  return out;
}

                                               

const DAY = 86_400_000;

                                                                                  
export function strength(e: Entry, now = Date.now()): number {
  const ageDays = Math.max(0, (now - e.at) / DAY);
  const base = e.kind === 'about' ? 3 : e.kind === 'person' ? 2 : 1;
  return (base + Math.log2(1 + e.hits)) / (1 + ageDays / 30);
}

                                                                                                     
const FRAME = new Set('likes prefers dislikes wants wren working has project goes by is lives works as their usually always normally often regularly every never'.split(' '));

function subject(text: string): string[] {
  return tokens(text).filter((t) => !FRAME.has(t));
}

function jaccard(a: string[], b: string[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  if (!sa.size || !sb.size) return 0;
  let both = 0;
  for (const t of sa) if (sb.has(t)) both++;
  return both / (sa.size + sb.size - both);
}

function same(a: { kind: Kind; key: string; text: string }, b: Entry): boolean {
  if (a.kind !== b.kind) return false;
  if (a.key === b.key) return true;
                                                                                            
                                                                                           
  return jaccard(subject(a.text), subject(b.text)) >= 0.7;
}

function bytesOf(list: Entry[]): number {
  return new TextEncoder().encode(JSON.stringify({ v: 1, entries: list })).length;
}

                                                                               
export function enforceCap(list: Entry[], now = Date.now()): string[] {
  const gone: string[] = [];
  const order = () => list.map((e, i) => ({ i, s: strength(e, now) })).sort((x, y) => x.s - y.s);
  while (list.length > MAX_ENTRIES) {
    const w = order()[0];
    gone.push(list[w.i].id);
    list.splice(w.i, 1);
  }
  while (list.length && bytesOf(list) > MAX_BYTES) {
    const w = order()[0];
    gone.push(list[w.i].id);
    list.splice(w.i, 1);
  }
  return gone;
}

                                                                                   
export function mergeInto(list: Entry[], found: Candidate[], now = Date.now()): Entry[] {
  const touched: Entry[] = [];
  for (const c of found) {
    const hit = list.find((e) => same(c, e));
    if (hit) {
      hit.hits += 1;
      hit.at = now;
                                                                                      
      if (hit.key === c.key) hit.text = c.text;
      touched.push(hit);
      continue;
    }
    const e: Entry = { id: `p${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: c.kind, key: c.key, text: c.text, first: now, at: now, hits: 1 };
    list.push(e);
    touched.push(e);
  }
  return touched;
}

                                   

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, WRITE_DELAY_MS);
}

function put(e: Entry) {
  pending.push(JSON.stringify({ put: e }));
}

function del(id: string) {
  pending.push(JSON.stringify({ del: id }));
}

   
                                                                                                 
                                                                                                  
                                 
  
                                                                                               
                                                                                                
                                                                                        
   
async function compact(): Promise<void> {
  const j = await readJournal();
  if (!j || !mayWrite(state)) return;
                                                                                              
                                                                                    
                                                                                               
                                                                                               
  const kept = j.badLines.slice(-KEEP_BAD).map((l) => l.slice(0, BAD_LINE_MAX));
  if (j.badLines.length > kept.length) {
    errlog.fail({ kind: 'memory', what: `fold ${FILE}`, reason: 'unreadable-lines-dropped', stderr: `${j.badLines.length - kept.length} unreadable lines past the newest ${KEEP_BAD} were not kept` });
  }
  const text = `${kept.map((l) => `${l}\n`).join('')}${JSON.stringify({ snap: j.entries })}\n`;
  try {
    await ipc.fsWrite(FILE, text);
    journalBytes = new TextEncoder().encode(text).length;
    malformed = kept.length;
    cache = j.entries;
    loadedAt = Date.now();
  } catch (e) {
    errlog.fail({ kind: 'memory', what: `fold ${FILE}`, reason: 'write-failed', stderr: message(e) });
  }
}

                                                                                                  
export async function flush(): Promise<boolean> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const run = writing.then(async () => {
    if (!pending.length) return true;
    if (!mayWrite(state)) {
      errlog.fail({ kind: 'memory', what: `save ${FILE}`, reason: state, stderr: stateDetail });
      return false;
    }
    const lines = pending;
    pending = [];
    const text = `${lines.join('\n')}\n`;
    try {
      await ipc.fsAppend(FILE, text);
    } catch (e) {
                                                                                      
      pending = lines.concat(pending);
      errlog.fail({ kind: 'memory', what: `save ${FILE}`, reason: 'write-failed', stderr: message(e) });
      return false;
    }
    state = 'ok';
    journalBytes += new TextEncoder().encode(text).length;
    if (journalBytes > JOURNAL_MAX) await compact();
    announce();
    return true;
  });
  writing = run.catch(() => false);
  return run;
}

                                       

   
                                                                                               
                                                                               
   
export async function learnFrom(words: string): Promise<Entry[]> {
  if (!learning()) return [];
  const found = extract(words);
  if (!found.length) return [];
  const list = await load();
  if (problem()) return [];
  const touched = mergeInto(list, found);
  const dropped = new Set(enforceCap(list));
  for (const id of dropped) del(id);
  const kept = touched.filter((e) => !dropped.has(e.id));
  for (const e of kept) put(e);
  schedule();
  return kept;
}

   
                                                                                               
                                                                                          
                                                                        
   
export async function forTurn(question: string, kind: 'voice' | 'typed' = 'typed'): Promise<string[]> {
  return (await pickForTurn(question, kind)).map((e) => e.text);
}

   
                                                                                              
                                                                                            
                                                                                              
                                                                                                                   
                                                                               
   
export async function forTurnParts(question: string, kind: 'voice' | 'typed' = 'typed'): Promise<{ style: string[]; about: string[] }> {
  const picked = await pickForTurn(question, kind);
  return {
    style: picked.filter((e) => e.key.startsWith('style:')).map((e) => e.text),
    about: picked.filter((e) => !e.key.startsWith('style:')).map((e) => e.text),
  };
}

async function pickForTurn(question: string, kind: 'voice' | 'typed'): Promise<Entry[]> {
  const list = (await load()).slice();
  if (!list.length) return [];
  const q = tokens(question);
  const now = Date.now();
  const scored = list.map((e) => ({
    e,
                                                                                         
    s: (e.kind === 'about' || e.key.startsWith('style:') ? 100 : 0) + overlap(q, tokens(e.text)) * 10 + strength(e, now),
  }));
  scored.sort((a, b) => b.s - a.s);
  const out: Entry[] = [];
  let chars = 0;
  for (const { e } of scored) {
    if (out.length >= TURN_LINES[kind]) break;
    if (chars + e.text.length > TURN_CHARS[kind]) continue;
    out.push(e);
    chars += e.text.length;
  }
  return out;
}

export async function list(): Promise<Entry[]> {
  return (await load()).slice().sort((a, b) => b.at - a.at);
}

                                                                                           
export async function size(): Promise<{ bytes: number; entries: number; maxBytes: number; maxEntries: number; fileBytes: number }> {
  const l = await load();
  return { bytes: l.length ? bytesOf(l) : 0, entries: l.length, maxBytes: MAX_BYTES, maxEntries: MAX_ENTRIES, fileBytes: journalBytes };
}

export async function forget(id: string): Promise<boolean> {
  const l = await load();
  if (problem()) return false;
  const i = l.findIndex((e) => e.id === id);
  if (i < 0) return false;
  l.splice(i, 1);
  del(id);
  return flush();
}

export async function edit(id: string, text: string): Promise<{ ok: boolean; reason?: string }> {
  const clean = tidy(String(text ?? '')).slice(0, MAX_TEXT);
  if (clean.length < 3) return { ok: false, reason: 'That was too short to keep.' };
  if (looksSecret(clean)) return { ok: false, reason: 'That looked like a secret, so it was not saved.' };
  const l = await load();
  const held = problem();
  if (held) return { ok: false, reason: held };
  const e = l.find((x) => x.id === id);
  if (!e) return { ok: false, reason: 'That entry is already gone.' };
  e.text = clean;
  e.at = Date.now();
  put(e);
  return (await flush()) ? { ok: true } : { ok: false, reason: problem() || 'Writing to the data folder failed.' };
}

                                                                                           
export async function clear(): Promise<{ ok: boolean; reason?: string }> {
  const l = await load();
  const held = problem();
  if (held) return { ok: false, reason: held };
  l.length = 0;
  pending = [JSON.stringify({ snap: [] })];
  return (await flush()) ? { ok: true } : { ok: false, reason: problem() || 'Writing to the data folder failed.' };
}

                                                                                                   
export async function invalidate(): Promise<void> {
  if (pending.length) await flush();
  cache = null;
  loadedAt = 0;
}

