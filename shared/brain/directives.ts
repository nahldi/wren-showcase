                                                                             
                                                                    
                                             
                             
                               
                                                                     
                                                                    
                                                                               
                                                      
                                                                                        
                                                                           
                                                           
                                                                                              
                                                                                    
                                               
                                                                                               
                                                                                              
  
                                                                                             
                                                                                          

export type Target = { kind: 'xy'; x: number; y: number; screen?: number } | { kind: 'ref'; ref: string };

                                                
export type RectTarget = Target | { kind: 'rect'; x1: number; y1: number; x2: number; y2: number; screen?: number };

export type Directive =
  | { type: 'point'; target: Target; label: string }
  | { type: 'box'; target: RectTarget; label: string }
  | { type: 'step'; n: number; label: string }
                                                                           
  | { type: 'next'; text: string }
                                                                                           
                                                                               
  | { type: 'thread'; text: string }
                                                                                       
  | { type: 'num'; target: Target; n: number }
                                                                              
  | { type: 'frame'; target: RectTarget; label: string }
                                                                                    
  | { type: 'arrow'; from: Target; to: Target; label: string }
                                                                                
  | { type: 'underline'; target: Target; w: number; label: string }
                                                                 
  | { type: 'note'; target: Target; text: string }
     
                                                                                                                                                                                                                                                                                
     




  | { type: 'callout'; target: Target; label: string }
                                                                               
  | { type: 'spotlight'; target: RectTarget }
  | { type: 'check'; target: Target }
  | { type: 'cross'; target: Target }
                                                                        
  | { type: 'strike'; target: Target; w: number }
     
                                                                                  
    
                                                                                              
                                                                                               
                                                                       
     
  | { type: 'sheet'; w: number; h: number; title: string; layout?: 'auto' }
  | { type: 'sheetClose' }
     
                                                                                            
                                                                                              
     
  | { type: 'visual'; brief: string }
     
                                                                                               
                                                                                           
                                                                                              
                                                  
     
  | { type: 'node'; nodeId: string; label: string }
  | { type: 'edge'; from: string; to: string; label: string; arrow: boolean }
  | { type: 'group'; groupId: string; label: string; members: string[] }
  | { type: 'caption'; nodeId: string; text: string }
                                                                                                 
                                                                                                
                                                                              
  | { type: 'shape'; shape: 'rect' | 'ellipse' | 'diamond'; x: number; y: number; w: number; h: number; label: string; round?: true }
                                                                                               
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; label: string; arrow: boolean }
                                          
  | { type: 'text'; x: number; y: number; text: string }
                                                                       
  | { type: 'dot'; x: number; y: number; label: string }
     
                                                                                                                                                                                                                                           
     





  | { type: 'sheetCallout'; x: number; y: number; label: string }
     
                                                                                             
                                                                                              
                                                                                           
              
     
  | { type: 'graph'; style: 'bar' | 'line'; x: number; y: number; w: number; h: number; title: string; points: { label: string; value: number }[] }
                                                                                               
  | { type: 'timeline'; x: number; y: number; w: number; h: number; title: string; events: { when: string; text: string }[] }
                          
  | { type: 'clear' }
                                                                                             
                                                                               
  | { type: 'act'; name: string; args: Record<string, any>; raw: string };

                                                                                         
export const MARK_TYPES = [
  'point',
  'box',
  'num',
  'frame',
  'arrow',
  'underline',
  'note',
  'callout',
  'spotlight',
  'check',
  'cross',
  'strike',
  'sheet',
  'shape',
  'line',
  'text',
  'dot',
  'graph',
  'timeline',
  'sheetCallout',
  'node',
  'edge',
  'group',
  'caption',
] as const;

                                                         
export const PLACED_TYPES = ['shape', 'line', 'text', 'dot', 'graph', 'timeline', 'sheetCallout'] as const;
                                                                                 
export const AUTO_TYPES = ['node', 'edge', 'group', 'caption'] as const;
                                                                          
export const SHEET_TYPES = [...PLACED_TYPES, ...AUTO_TYPES] as const;

export type SheetMark = Extract<Directive, { type: (typeof SHEET_TYPES)[number] }>;
export type PlacedMark = Extract<Directive, { type: (typeof PLACED_TYPES)[number] }>;
export type AutoMark = Extract<Directive, { type: (typeof AUTO_TYPES)[number] }>;

export function isSheetMark(d: Directive): d is SheetMark {
  return (SHEET_TYPES as readonly string[]).includes(d.type);
}

export function isPlacedMark(d: Directive): d is PlacedMark {
  return (PLACED_TYPES as readonly string[]).includes(d.type);
}

export function isAutoMark(d: Directive): d is AutoMark {
  return (AUTO_TYPES as readonly string[]).includes(d.type);
}

   
                                                                                            
                                                                                             
                                                                
   
export const DRAWING_TYPES = ['sheet', 'sheetClose', 'step', ...SHEET_TYPES] as const;

export type MarkType = (typeof MARK_TYPES)[number];

export function isMark(d: Directive): boolean {
  return (MARK_TYPES as readonly string[]).includes(d.type);
}

export type Segment = { type: 'text'; text: string } | { type: 'dir'; dir: Directive };

const TAGS = [
  'POINT',
  'BOX',
  'STEP',
  'NEXT',
  'ACT',
  'NUM',
  'FRAME',
  'ARROW',
  'UNDERLINE',
  'SPOTLIGHT',
  'NOTE',
  'CALLOUT',
  'CHECK',
  'CROSS',
  'STRIKE',
  'CLEAR',
  'SHEET',
  'SHAPE',
  'LINE',
  'TEXT',
  'DOT',
  'GRAPH',
  'TIMELINE',
  'VISUAL',
  'NODE',
  'EDGE',
  'GROUP',
  'CAPTION',
  'THREAD',
] as const;

                                                                                                 
const SHAPES: Record<string, 'rect' | 'ellipse' | 'diamond'> = {
  rect: 'rect',
  rectangle: 'rect',
  box: 'rect',
  square: 'rect',
  ellipse: 'ellipse',
  circle: 'ellipse',
  oval: 'ellipse',
  diamond: 'diamond',
  rhombus: 'diamond',
};

                                                                                                
const GRAPH_STYLES: Record<string, 'bar' | 'line'> = {
  bar: 'bar',
  bars: 'bar',
  column: 'bar',
  columns: 'bar',
  line: 'line',
  lines: 'line',
  trend: 'line',
};

                                                                                               
const MIN_PAIRS = 2;
const MAX_PAIRS = 8;

                                                                                         
const HEAD = new RegExp(`^\\[(${TAGS.join('|')})\\s*[:\\]]`, 'i');
const MAX = 1200;

   
                                                                   
  
                                                                                                             
                                                                                                 
                                                                                              
                                                                                              
                                                                                              
                                                                                                
                                                                                             
                                                                                  
   
const UNKNOWN_HEAD = /^\[[A-Z][A-Z_]+:/;
const UNKNOWN_TAG_RE = /^\[([A-Z][A-Z_]+):(?=[^\s\]])[^\]\n]*[a-z0-9][^\]\n]*\]$/;
                                                                                              
                                                             
const UNKNOWN_MAX = 80;
                                                                                               
                                                               
export const UNKNOWN_TAG = 'unknown tag';

                                                                       
export function isUnknownTag(raw: string): boolean {
  return raw.length <= UNKNOWN_MAX && !HEAD.test(raw) && UNKNOWN_TAG_RE.test(raw);
}

                                                                                 
function couldBeDirective(buf: string): boolean {
  if (HEAD.test(buf)) return true;
  if (buf[0] !== '[') return false;
                                                                             
  if (UNKNOWN_HEAD.test(buf) || /^\[[A-Z][A-Z_]*$/.test(buf)) return true;
  const bare = buf.slice(1).toUpperCase().replace(/[\s:]+$/, '');
  return TAGS.some((t) => t.startsWith(bare));
}

   
                                                                                                
  
                                                                                             
                                                                                                 
                                                
   
function splitBody(body: string): { where: string; rest: string; screen?: number } {
  let s = body;
  let screen: number | undefined;
  const tail = s.match(/:\s*screen\s*(\d+)\s*$/i);
  if (tail && tail.index != null) {
    screen = Number(tail[1]);
    s = s.slice(0, tail.index);
  }
  const c = s.indexOf(':');
  return { where: (c < 0 ? s : s.slice(0, c)).trim(), rest: c < 0 ? '' : s.slice(c + 1).trim(), screen };
}

   
                                                                                                                                                                                                                        
   






function cleanWhere(s: string): string {
  return s
    .trim()
    .replace(/[()[\]{}]/g, ' ')                                                      
    .replace(/\b[xywh]\s*=\s*/gi, '')               
    .replace(/(\d)\s*px\b/gi, '$1')         
    .replace(/\s*(?:->|=>|→|>)\s*/g, '>')                                          
    .replace(/[;|]/g, ',')           
    .replace(/\s+(?=[\d#-])/g, ',')                                                
    .replace(/,+/g, ',')
    .replace(/^,|,$|,(?=>)|(?<=>),/g, '')
    .trim();
}

function nums(s: string): number[] {
  const out = s.split(',').map((n) => Number(n.trim()));
  return out.some((n) => !Number.isFinite(n)) ? [] : out;
}

   
                                                                                                                                                                                                                                
   






function numsLead(s: string): { n: number[]; tail: string } {
  const parts = s.split(',');
  const n: number[] = [];
  let i = 0;
  for (; i < parts.length; i++) {
    const v = Number(parts[i].trim());
    if (!Number.isFinite(v) || parts[i].trim() === '') break;
    n.push(v);
  }
  return { n, tail: parts.slice(i).join(',').trim() };
}

                                                                                                
                                                                                              
function xy(x: number, y: number, screen?: number): Target {
  return screen == null ? { kind: 'xy', x, y } : { kind: 'xy', x, y, screen };
}

function rect(x1: number, y1: number, x2: number, y2: number, screen?: number): RectTarget {
  return screen == null ? { kind: 'rect', x1, y1, x2, y2 } : { kind: 'rect', x1, y1, x2, y2, screen };
}

                                      
function place(where: string, screen?: number): Target | null {
  const w = cleanWhere(where);
  if (w.startsWith('#')) {
    const ref = w.slice(1).trim();
    return ref ? { kind: 'ref', ref } : null;
  }
  const n = numsLead(w).n;
  return n.length >= 2 ? xy(n[0], n[1], screen) : null;
}

                                                             
function area(where: string, screen?: number): RectTarget | null {
                                                                                      
  const w = cleanWhere(where).replace('>', ',');
  if (w.startsWith('#')) return place(w, screen);
  const n = numsLead(w).n;
  if (n.length >= 4) return rect(n[0], n[1], n[2], n[3], screen);
  return n.length >= 2 ? xy(n[0], n[1], screen) : null;
}

                                                                              
function span(where: string, screen?: number): { target: Target; w: number } | null {
  const t = place(where, screen);
  if (!t) return null;
  if (t.kind === 'ref') return { target: t, w: 0 };                                
  const n = nums(where);
  return n.length >= 3 ? { target: t, w: Math.abs(n[2]) } : null;
}

export function parseDirective(raw: string): Directive | null {
  const inner = raw.slice(1, -1);
  const colon = inner.indexOf(':');
  const tag = (colon < 0 ? inner : inner.slice(0, colon)).trim().toUpperCase();
  const body = colon < 0 ? '' : inner.slice(colon + 1).trim();
  if (tag === 'NEXT') {
    const checked = validateNext(colon < 0 ? '' : inner.slice(colon + 1));
    return checked.text !== undefined ? { type: 'next', text: checked.text } : null;
  }
  if (tag === 'THREAD') {
    const checked = validateThread(colon < 0 ? '' : inner.slice(colon + 1));
    return checked.text !== undefined ? { type: 'thread', text: checked.text } : null;
  }
  if (tag === 'CLEAR') return { type: 'clear' };
  if (tag === 'VISUAL' || tag === 'NODE' || tag === 'EDGE' || tag === 'GROUP' || tag === 'CAPTION') {
    return validateCard(tag, colon < 0 ? '' : inner.slice(colon + 1)).dir ?? null;
  }
  if (tag === 'ACT') {
    const sp = body.search(/[\s{]/);
    const name = (sp < 0 ? body : body.slice(0, sp)).trim().toLowerCase();
    const rest = sp < 0 ? '' : body.slice(sp).trim();
    let args: Record<string, any> = {};
    if (rest) {
      try {
        args = JSON.parse(rest);
      } catch {
        args = { text: rest };
      }
    }
    return name ? { type: 'act', name, args, raw } : null;
  }
  if (tag === 'STEP') {
    const { where, rest } = splitBody(body);
    const n = Number(where);
    if (!Number.isFinite(n)) return null;
    return { type: 'step', n, label: rest };
  }

  const { where, rest, screen } = splitBody(body);

                                                             
  if (tag === 'SHEET') {
    if (/^close\b/i.test(body.trim())) return { type: 'sheetClose' };
                                                                                              
                                                                            
    const auto = body.match(/^\s*auto\s*(?::(.*))?$/i);
    if (auto) return { type: 'sheet', w: 100, h: 60, title: (auto[1] ?? '').trim(), layout: 'auto' };
    const { where, rest } = splitBody(body);
    const n = nums(cleanWhere(where));
    if (n.length < 2) return null;
                                                                                              
                                                                       
    const w = Math.min(100, Math.max(20, n[0]));
    const h = Math.min(200, Math.max(20, n[1]));
    return { type: 'sheet', w, h, title: rest };
  }
  if (tag === 'SHAPE') {
                                 
    const first = body.indexOf(':');
    if (first < 0) return null;
    const word = body.slice(0, first).trim().toLowerCase();
    const shape = SHAPES[word];
    if (!shape) return null;
    const { where, rest } = splitBody(body.slice(first + 1));
                                                                                                  
                                                                                                 
                                                                         
    const { n, tail } = numsLead(cleanWhere(where));
    const label = rest || tail;
    if (n.length === 3 && word === 'circle') n.push(n[2]);
    if (n.length < 4) return null;
    const d: Directive = { type: 'shape', shape, x: n[0], y: n[1], w: Math.abs(n[2]), h: Math.abs(n[3]), label };
    return word === 'circle' ? { ...d, round: true } : d;
  }
  if (tag === 'GRAPH' || tag === 'TIMELINE') {
                                                                                             
                                                                                               
                                                                                          
    return validateChart(tag, body).dir ?? null;
  }
  if (tag === 'LINE' || tag === 'DOT' || tag === 'TEXT') {
    const { where, rest } = splitBody(body);
    const n = nums(cleanWhere(where).replace('>', ','));
    if (tag === 'LINE') {
      if (cleanWhere(where).indexOf('>') < 0 || n.length < 4) return null;
                                                                                               
                                                        
      const plain = rest.startsWith('-');
      return { type: 'line', x1: n[0], y1: n[1], x2: n[2], y2: n[3], label: plain ? rest.slice(1).trim() : rest, arrow: !plain };
    }
    if (n.length < 2) return null;
    if (tag === 'TEXT') return rest ? { type: 'text', x: n[0], y: n[1], text: rest } : null;
    return { type: 'dot', x: n[0], y: n[1], label: rest };
  }

  if (tag === 'ARROW') {
                                                                                                
                                                                                     
    const ends = cleanWhere(where);
    const gt = ends.indexOf('>');
    if (gt < 0) return null;
    const from = place(ends.slice(0, gt), screen);
    const to = place(ends.slice(gt + 1), screen);
    return from && to ? { type: 'arrow', from, to, label: rest } : null;
  }

  if (tag === 'FRAME' || tag === 'SPOTLIGHT' || tag === 'BOX') {
    const t = area(where, screen);
    if (!t) return null;
    if (tag === 'SPOTLIGHT') return { type: 'spotlight', target: t };
    return tag === 'FRAME' ? { type: 'frame', target: t, label: rest } : { type: 'box', target: t, label: rest };
  }

  if (tag === 'UNDERLINE' || tag === 'STRIKE') {
    const s = span(where, screen);
    if (!s) return null;
    return tag === 'UNDERLINE' ? { type: 'underline', target: s.target, w: s.w, label: rest } : { type: 'strike', target: s.target, w: s.w };
  }

  const t = place(where, screen);
  if (!t) return null;
                                                                                      
  const spill = where.trim().startsWith('#') ? '' : numsLead(cleanWhere(where)).tail;
  const text = rest || spill;
  switch (tag) {
    case 'POINT':
      return { type: 'point', target: t, label: text };
    case 'NUM': {
                                                                                                
                                                                                            
      const extra = numsLead(cleanWhere(where)).n[2];
      const n = rest ? Number(rest) : (extra ?? NaN);
      return Number.isFinite(n) ? { type: 'num', target: t, n } : null;
    }
    case 'NOTE':
      return text ? { type: 'note', target: t, text } : null;
    case 'CALLOUT': {
      const label = calloutLabel(text);
      return label ? { type: 'callout', target: t, label } : null;
    }
    case 'CHECK':
      return { type: 'check', target: t };
    case 'CROSS':
      return { type: 'cross', target: t };
    default:
      return null;
  }
}

                                                                           
export function validateNext(body: string): { text?: string; reason?: string } {
  if (/[\r\n]/.test(body)) return { reason: 'multiline' };
  if (/[\[\]]/.test(body)) return { reason: 'brackets' };
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length === 0) return { reason: 'empty' };
  if (text.length < 2) return { reason: 'too-short' };
  if (text.length > 80) return { reason: 'too-long' };
  return { text };
}

                                                                                              
export function validateThread(body: string): { text?: string; reason?: string } {
  if (/[\r\n]/.test(body)) return { reason: 'multiline' };
  if (/[\[\]]/.test(body)) return { reason: 'brackets' };
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length < 10) return { reason: text.length ? 'too-short' : 'empty' };
  if (text.length > 240) return { reason: 'too-long' };
  return { text };
}

                                                                                 
export const CALLOUT_MAX = 24;

   
                                                                                                  
                                                                                                  
                                                  
   
export function calloutLabel(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (s.length <= CALLOUT_MAX) return s;
  const cut = s.slice(0, CALLOUT_MAX + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp >= 4 ? cut.slice(0, sp) : s.slice(0, CALLOUT_MAX)).replace(/[\s,;:.-]+$/, '');
}

                                                                                                      
export const CALLOUT_OFF_CARD = 'with its point off the card';

   
                                                                                       
                                                                                                     
                                                                                            
                                                                                                 
                                              
   
export function cardCallout(d: Directive): Directive | null {
  if (d.type !== 'callout') return d;
  const t = d.target;
  if (t.kind !== 'xy' || t.screen != null) return null;
  if (t.x < 0 || t.x > 100 || t.y < 0 || t.y > 100) return null;
  return { type: 'sheetCallout', x: t.x, y: t.y, label: d.label };
}

                                                                                                   
export function nodeId(raw: string): string | null {
  const id = raw.trim().toLowerCase().replace(/\s+/g, '_');
  return /^[a-z0-9_-]{1,24}$/.test(id) ? id : null;
}

   
                                                                                              
                                                                       
  
                                                                                               
                                                                                                
                                                     
   
   
                                                                                                                                                                                
   





export const VISUAL_BRIEF_MAX = 1000;

export function validateCard(tag: 'VISUAL' | 'NODE' | 'EDGE' | 'GROUP' | 'CAPTION', body: string): { dir?: Directive; reason?: string } {
  const s = body.trim();
  if (tag === 'VISUAL') {
    const brief = s.replace(/\s+/g, ' ');
    if (brief.length < 3) return { reason: 'with no brief' };
    return { dir: { type: 'visual', brief: brief.slice(0, VISUAL_BRIEF_MAX) } };
  }
  const colon = s.indexOf(':');
  const head = colon < 0 ? s : s.slice(0, colon);
  const rest = colon < 0 ? '' : s.slice(colon + 1).trim();
  if (tag === 'EDGE') {
    const ends = head.replace(/\s*(?:->|=>|→|>)\s*/g, '>');
    const gt = ends.indexOf('>');
    if (gt < 0) return { reason: 'with no > between its two ends' };
    const from = nodeId(ends.slice(0, gt));
    const to = nodeId(ends.slice(gt + 1));
    if (!from || !to) return { reason: 'with an end that is not a node id' };
    const plain = rest.startsWith('-');
    return { dir: { type: 'edge', from, to, label: plain ? rest.slice(1).trim() : rest, arrow: !plain } };
  }
  const id = nodeId(head);
  if (!id) return { reason: head.trim() ? 'with an id that is not a word' : 'with no id' };
  if (tag === 'NODE') {
    if (!rest) return { reason: 'with no label' };
    return { dir: { type: 'node', nodeId: id, label: rest } };
  }
  if (tag === 'CAPTION') {
    if (!rest) return { reason: 'with no text' };
    return { dir: { type: 'caption', nodeId: id, text: rest } };
  }
                                                                                          
  const last = rest.lastIndexOf(':');
  const label = last < 0 ? '' : rest.slice(0, last).trim();
  const list = last < 0 ? rest : rest.slice(last + 1);
  const members = list.split(',').map((m) => nodeId(m)).filter((m): m is string => !!m);
  if (!members.length) return { reason: 'with no members' };
  return { dir: { type: 'group', groupId: id, label, members: [...new Set(members)] } };
}

   
                                                       
  
                                                                                              
                                                                                            
                                                                                          
                                                
  
                                                                                             
                                                                                             
                                                                                             
   
export function validateChart(tag: 'GRAPH' | 'TIMELINE', body: string): { dir?: Directive; reason?: string } {
  let s = body.trim();
  let style: 'bar' | 'line' = 'bar';
  if (tag === 'GRAPH') {
    const first = s.indexOf(':');
    if (first < 0) return { reason: 'with no box' };
    const found = GRAPH_STYLES[s.slice(0, first).trim().toLowerCase()];
    if (!found) return { reason: 'with an unknown style' };
    style = found;
    s = s.slice(first + 1);
  }
  const { where, rest } = splitBody(s);
  const n = nums(cleanWhere(where));
  if (n.length < 4) return { reason: 'with no box' };
  const colon = rest.indexOf(':');
  const title = colon < 0 ? (rest.includes('=') ? '' : rest) : rest.slice(0, colon).trim();
  const list = colon < 0 ? (rest.includes('=') ? rest : '') : rest.slice(colon + 1);
  const items = list.split(',').map((p) => p.trim()).filter(Boolean);
  const pairs: { k: string; v: string }[] = [];
  for (const it of items) {
    const eq = it.indexOf('=');
    const k = eq < 0 ? '' : it.slice(0, eq).trim();
    const v = eq < 0 ? '' : it.slice(eq + 1).trim();
    if (!k || !v) return { reason: 'with a pair missing its = sign or one of its sides' };
    pairs.push({ k, v });
  }
  if (pairs.length < MIN_PAIRS) return { reason: `with fewer than ${MIN_PAIRS} pairs` };
  if (pairs.length > MAX_PAIRS) return { reason: `with more than ${MAX_PAIRS} pairs` };
  const box = { x: n[0], y: n[1], w: Math.abs(n[2]), h: Math.abs(n[3]) };
  if (tag === 'TIMELINE') {
    return { dir: { type: 'timeline', ...box, title, events: pairs.map((p) => ({ when: p.k, text: p.v })) } };
  }
  const points: { label: string; value: number }[] = [];
  for (const p of pairs) {
                                                                                              
                                                                                             
                                
    const value = Number(p.v.replace(/^[$£€]/, '').replace(/%$/, '').trim());
    if (!Number.isFinite(value)) return { reason: 'with a value that is not a number' };
    points.push({ label: p.k, value });
  }
  return { dir: { type: 'graph', style, ...box, title, points } };
}

                                                                                   
function closeIndex(buf: string): number {
                                                                                                    
                                                        
  const isAct = /^\[ACT\s*[:\]]/i.test(buf);
  const isNext = /^\[NEXT\s*[:\]]/i.test(buf);
  let depth = 0;
  let inStr = false;
  for (let i = 1; i < buf.length; i++) {
    const c = buf[i];
    if (isAct) {
      if (inStr) {
        if (c === '\\') i++;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === ']' && depth <= 0) return i;
    } else if (isNext) {
      if (c === '[') depth++;
      else if (c === ']') {
        if (depth === 0) return i;
        depth--;
      }
    } else if (c === ']') return i;
    else if (c === '\n') return -2;
  }
  return -1;
}

   
                                                                                           
                                      
  
                                                                                              
                                                                                             
                                                                                               
                                                                                               
                                                                                                
                                                 
   
class Quoting {
                                                                                                  
  private fence: string | null = null;
                                           
  private tick = false;
                                                                 
  private quoted = false;
                                                 
  private fresh = true;
                                                                    
  private run = '';

  get inside(): boolean {
    return this.fence !== null || this.tick || this.quoted;
  }

                                                    
  feed(text: string) {
    for (const c of text) {
      if (c === '\n') {
        this.closeRun();
        this.tick = false;
        this.quoted = false;
        this.fresh = true;
        this.run = '';
        continue;
      }
      if (c === '`' || c === '~') {
                                                                                             
                                               
        if (this.fresh || this.run) {
          this.run += c;
          continue;
        }
        if (c === '`' && this.fence === null) this.tick = !this.tick;
        continue;
      }
      this.closeRun();
      if (this.fresh && c === '>') {
        this.quoted = true;
      }
      if (!/\s/.test(c)) this.fresh = false;
    }
  }

                                                                                       
  private closeRun() {
    const run = this.run;
    this.run = '';
    if (!run) return;
    if (run.length >= 3) {
      if (this.fence === null) {
        this.fence = run[0]!.repeat(3);
        this.tick = false;
      } else if (run[0] === this.fence[0]) {
        this.fence = null;
      }
      this.fresh = false;
      return;
    }
                                                                            
    if (this.fence === null && run[0] === '`') {
      for (let i = 0; i < run.length; i++) this.tick = !this.tick;
    }
    this.fresh = false;
  }
}

export class DirectiveStream {
  private buf = '';
  private quoting = new Quoting();
                                                                                                
  private readonly allowed: ReadonlySet<string> | null;
  constructor(
    private emit: (s: Segment) => void,
                                                                                   
    private rejected?: (tag: string, reason: string, raw?: string) => void,
    opts?: { mode?: 'answer' | 'drawing' },
  ) {
    this.allowed = opts?.mode === 'drawing' ? new Set<string>(DRAWING_TYPES) : null;
  }

                                                                                               
                                                                                   
                                                              
  private held = '';
                                                                                           
  private cut = false;
                                                       
  private unknownSeen = new Set<string>();

  private say(text: string) {
    if (!text) return;
    let out = text;
    if (this.held) {
      if (!(this.cut && /^[.,;:!?)]/.test(out))) out = this.held + out;
      this.held = '';
    }
    this.cut = false;
    this.quoting.feed(out);
    this.emit({ type: 'text', text: out });
  }

                                                                                               
                                                                                                 
                                                                  
  private sayHolding(text: string) {
    const sp = /[ \t]+$/.exec(text)?.[0] ?? '';
    if (!sp || /[.!?;:]$/.test(text.slice(0, text.length - sp.length))) {
      this.say(text);
      return;
    }
    this.say(text.slice(0, text.length - sp.length));
    this.held += sp;
  }

  push(chunk: string) {
    this.buf += chunk;
    this.drain(false);
  }

  end() {
    this.drain(true);
    if (this.buf) this.say(this.buf);
    this.buf = '';
                                                                                    
    this.held = '';
  }

  private drain(final: boolean) {
    for (;;) {
      const open = this.buf.indexOf('[');
      if (open < 0) {
        if (this.buf) this.sayHolding(this.buf);
        this.buf = '';
        return;
      }
      if (open > 0) {
        this.sayHolding(this.buf.slice(0, open));
        this.buf = this.buf.slice(open);
      }
                                                                     
      if (!couldBeDirective(this.buf)) {
        this.say('[');
        this.buf = this.buf.slice(1);
        continue;
      }
      const known = HEAD.test(this.buf);
      if (!known && !UNKNOWN_HEAD.test(this.buf)) {
        if (final) {
          if (/^\[NEXT/i.test(this.buf)) this.rejected?.('next', 'unclosed');
          else this.say(this.buf);
          this.buf = '';
        }
        return;                      
      }
      const end = closeIndex(this.buf);
      if (!known && (end === -1 ? this.buf.length > UNKNOWN_MAX : end >= 0 && !isUnknownTag(this.buf.slice(0, end + 1)))) {
                                                                                            
                                                                                     
        this.say('[');
        this.buf = this.buf.slice(1);
        continue;
      }
      if (end === -1) {
        if (this.buf.length > MAX || final) {
          if (/^\[NEXT\s*:/i.test(this.buf)) this.rejected?.('next', 'unclosed');
          else this.say(this.buf);
          this.buf = '';
        }
        return;
      }
      if (end === -2) {
                                                 
        this.say('[');
        this.buf = this.buf.slice(1);
        continue;
      }
      const raw = this.buf.slice(0, end + 1);
                                                                                              
                                                                                             
      if (this.quoting.inside) {
        this.say(raw);
        this.buf = this.buf.slice(end + 1);
        continue;
      }
      this.buf = this.buf.slice(end + 1);
      if (!known) {
                                                                                    
                                                                                             
        const tag = raw.slice(1, raw.indexOf(':')).toLowerCase();
        if (!this.unknownSeen.has(tag)) {
          this.unknownSeen.add(tag);
          this.rejected?.(tag, UNKNOWN_TAG, raw);
        }
        this.quoting.feed(raw);
        this.cut = true;
        continue;
      }
      const parsed = parseDirective(raw);
                                                                                            
      const d = parsed && this.allowed ? cardCallout(parsed) : parsed;
      if (parsed && !d) {
        this.rejected?.('callout', CALLOUT_OFF_CARD, raw);
        this.quoting.feed(raw);
        this.cut = true;
      } else if (d && this.allowed && !this.allowed.has(d.type)) {
                                                                                              
                                                                               
        this.rejected?.(d.type, 'not allowed in a drawing', raw);
        this.quoting.feed(raw);
        this.cut = true;
      } else if (d) {
        this.emit({ type: 'dir', dir: d });
        this.cut = true;
      } else {
        const tag = raw.slice(1).split(/[:\]]/, 1)[0].trim().toLowerCase();
        const inner = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1, -1) : '';
        const upper = tag.toUpperCase();
        const reason =
          tag === 'next'
            ? validateNext(inner).reason ?? 'invalid'
            : tag === 'thread'
              ? validateThread(inner).reason ?? 'invalid'
              : tag === 'graph' || tag === 'timeline'
              ? validateChart(upper as 'GRAPH' | 'TIMELINE', inner).reason ?? 'invalid arguments'
              : tag === 'visual' || tag === 'node' || tag === 'edge' || tag === 'group' || tag === 'caption'
                ? validateCard(upper as 'VISUAL' | 'NODE' | 'EDGE' | 'GROUP' | 'CAPTION', inner).reason ?? 'invalid arguments'
                : 'invalid arguments';
        this.rejected?.(tag, reason, raw);
        this.quoting.feed(raw);
        this.cut = true;
      }
    }
  }
}

                                                                                   
export function stripDirectives(text: string): string {
  let out = '';
  const ds = new DirectiveStream((s) => {
    if (s.type === 'text') out += s.text;
  });
  ds.push(text);
  ds.end();
  return out.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}
