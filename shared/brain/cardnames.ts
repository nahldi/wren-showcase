                                                                                                                                                                                                                                                                                                                                                                     















import type { Directive } from './directives';
import { topicWords } from './history';

type Shape = Extract<Directive, { type: 'shape' }>;
type Line = Extract<Directive, { type: 'line' }>;
type Text = Extract<Directive, { type: 'text' }>;
type Callout = Extract<Directive, { type: 'sheetCallout' }>;

                                                                                                  
                                                                                                  
export type CardParts = { shapes: Shape[]; lines: Line[]; callouts?: Callout[] };

export function emptyParts(): { shapes: Shape[]; lines: Line[]; callouts: Callout[] } {
  return { shapes: [], lines: [], callouts: [] };
}

                                                                                                  
                                                       
const NAME_MAX = 24;

   
                                                                                         
                                                                                                  
                                                                                     
   
export function isPartName(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > NAME_MAX || !/[a-z]/i.test(t)) return false;
  if (/[.!?]$/.test(t) || /[,;]/.test(t) || /→|←|->|=>|<-/.test(t)) return false;
  const n = t.split(/\s+/).length;
  return n >= 1 && n <= 3;
}

                                                                    
function on(s: Shape, x: number, y: number, m: number): boolean {
  return x >= s.x - m && x <= s.x + s.w + m && y >= s.y - m && y <= s.y + s.h + m;
}

function smallest(shapes: Shape[]): Shape | undefined {
  let best: Shape | undefined;
  for (const s of shapes) if (!best || s.w * s.h < best.w * best.h) best = s;
  return best;
}

                                                                               
function touches(l: Line, s: Shape): boolean {
  return on(s, l.x1, l.y1, 2) || on(s, l.x2, l.y2, 2);
}

function shares(words: Set<string>, label: string): boolean {
  if (!label.trim()) return false;
  for (const w of topicWords(label)) if (words.has(w)) return true;
  return false;
}

                                                                                           
                                                                                 
function sameName(a: string, b: string): boolean {
  const x = topicWords(a);
  const y = topicWords(b);
  if (!x.size || !y.size) return false;
  return [...x].every((w) => y.has(w)) || [...y].every((w) => x.has(w));
}

                                                                    
function foot(marks: readonly Directive[]): number {
  let y = -Infinity;
  for (const d of marks) {
    if (d.type === 'shape') y = Math.max(y, d.y + d.h);
    else if (d.type === 'line') y = Math.max(y, d.y1, d.y2);
    else if (d.type === 'dot') y = Math.max(y, d.y);
    else if (d.type === 'graph' || d.type === 'timeline') y = Math.max(y, d.y + d.h);
  }
  return y;
}

export type NameFix = {
                                                                                  
  marks: Directive[];
                                                      
  moved: string[];
                                                                                     
  dropped: string[];
                                                                                          
  cleared: string[];
                                                                                                 
                                                                                              
  doubled: string[];
};

   
                                                                                                
                                                                                                
                                                                           
  
                                                                                               
              
                                                                                                  
                                                                                              
                                                                                                
                                    
                                                                                               
                                                                                                                   
                                                                                                   
                                       
                                                                                                  
                                                                                              
               
                                                                                     
  
                                                                                               
                                                                                             
                                                                                             
  
                                                                                    
                                                                                                
                                                                                                  
                                                                                                  
                                                                                                  
                                                                                                   
                                  
   
export function fitNames(line: readonly Directive[], card: CardParts, refusedShape: boolean): NameFix {
                                                                               
  const marks: Directive[] = line.map((d) => (d.type === 'shape' || d.type === 'line' ? { ...d } : d));
  const here = marks.filter((d): d is Shape => d.type === 'shape');
  const lines = marks.filter((d): d is Line => d.type === 'line');
  const gone = new Set<Directive>();
  const moved: string[] = [];
  const dropped: string[] = [];
  const cleared: string[] = [];
  const doubled: string[] = [];
  const named = new Set<Shape | Line>();
                                                                                             
  const allShapes = [...here, ...card.shapes];
  const partOf = (c: Callout) => smallest(allShapes.filter((s) => on(s, c.x, c.y, 1)));
                                                                                                  
                                                                                           
  const said = marks.filter((d): d is Callout => d.type === 'sheetCallout');
  for (const c of [...(card.callouts ?? []), ...said]) {
    const part = partOf(c);
    if (!part || !sameName(part.label, c.label)) continue;
    if (here.includes(part)) part.label = '';
    else if (said.includes(c)) gone.add(c);
    else continue;
    doubled.push(c.label);
  }
  const callouts = [...(card.callouts ?? []), ...said.filter((c) => !gone.has(c))];
  const calledOut = (s: Shape) => callouts.some((c) => partOf(c) === s);
  const saysCallout = (t: Text) => {
    const short = t.text.trim().split(/\s+/).length <= 2;
    const words = topicWords(t.text);
    return callouts.some((c) => sameName(c.label, t.text) || (short && shares(words, c.label)));
  };
  const give = (part: Shape | Line, t: Text) => {
    part.label = t.text.trim();
    named.add(part);
    gone.add(t);
    moved.push(t.text.trim());
  };
  const drop = (t: Text) => {
    gone.add(t);
    dropped.push(t.text.trim());
  };
  const bottom = Math.max(foot(marks), foot(card.shapes), foot(card.lines));

  for (const d of marks) {
    if (d.type !== 'text' || !isPartName(d.text)) continue;
    const shapes = [...here, ...card.shapes];
                                                                                                  
                                                                                                
                                                                                            
                                                                                   
    const inside = smallest(here.filter((s) => on(s, d.x, d.y, 1)));
    if (inside) {
      if (inside.label.trim() || calledOut(inside) || saysCallout(d)) drop(d);
      else give(inside, d);
      continue;
    }
    const prior = smallest(card.shapes.filter((s) => !s.label.trim() && on(s, d.x, d.y, 1)));
    if (prior) {
      if (calledOut(prior) || saysCallout(d)) drop(d);
      continue;
    }
                                                                         
    if (d.y > bottom) continue;
    const words = topicWords(d.text);
    const short = d.text.trim().split(/\s+/).length <= 2;
                                                        
    if ((short && shapes.some((s) => shares(words, s.label))) || saysCallout(d)) {
      drop(d);
      continue;
    }
                                                                                             
    const bare = here.filter((s) => !s.label.trim());
    const empty = bare.filter((s) => !calledOut(s));
    if (bare.length === 1) {
      if (empty.length) give(empty[0], d);
      else drop(d);
      continue;
    }
                                                              
    if (!here.length && lines.length === 1 && !lines[0].label.trim()) {
      give(lines[0], d);
      continue;
    }
                                                                              
    const arrow = short ? [...lines, ...card.lines].find((l) => shares(words, l.label)) : undefined;
    if (arrow) {
      const at = empty.find((s) => touches(arrow, s));
      if (at) give(at, d);
      else drop(d);
      continue;
    }
                               
    if (short && refusedShape) drop(d);
  }
                                                                                                 
                                                                                                   
                                                                            
  for (const s of here) {
    if (!named.has(s)) continue;
    const name = topicWords(s.label);
    for (const l of lines) {
      const said = topicWords(l.label);
      if (said.size && [...said].every((w) => name.has(w)) && touches(l, s)) {
        cleared.push(l.label);
        l.label = '';
      }
    }
  }
  return { marks: marks.filter((d) => !gone.has(d)), moved, dropped, cleared, doubled };
}
