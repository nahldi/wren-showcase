   
                                                                     
  
                                                                                                 
                                                                                               
                                                                                              
                                                                        
  
                                                                                                  
                                                                                                 
                                                                                              
                                                                                               
                                              
  
                                                                                                
                                                               
  
                                                                                                    
                                                                                                
                                                                                               
                                                                                             
                                                                                
  
                                                                                               
                                                                                              
                                                                                                                
                                                                                          
   
export const STEP_GAP = 500;

                                                                                                 
                                         
export const DECIDE_MS = 1500;
const DECIDE_POLL = 120;

   
                                                                                                                                                                                                 
   













export const QUIET_MS = 1200;
export const HOLD_MS = 3000;

                                                                                         
                                                                                                    
                                                                      
                                                                                                  
                                                                                                    
                                                                                  
export const CALLOUT_QUIET = 400;

                                                            
type Placed = { x: number; y: number; w: number; h: number };

                                                                                            
                                                                              
export type FirstBoxWhy = 'closed' | 'quiet' | 'hold' | 'free';
export type FirstBox = { card: number; ms: number; why: FirstBoxWhy; closedMs: number | null; lastMs: number };

                                                                                             
                                                                                   
const REACH = 6;

   
                                                                                                                                                                                                                                      
   




function needs(m: { kind: string }, ends?: WeakMap<object, string[]>): string[] | null {
  const x = m as { kind: string; from?: string; to?: string; nodeId?: string; members?: string[] };
  if (x.kind === 'edge' && x.from && x.to) return [x.from, x.to];
  if (x.kind === 'caption' && x.nodeId) return [x.nodeId];
  if (x.kind === 'group' && Array.isArray(x.members)) return x.members;
  if (x.kind === 'line') return ends?.get(m) ?? null;
  return null;
}

                                                                                
function lineEnds(m: { kind: string }, boxes: Map<string, Placed>): string[] | null {
  const l = m as { x1?: number; y1?: number; x2?: number; y2?: number };
  if (![l.x1, l.y1, l.x2, l.y2].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const nearest = (px: number, py: number): string | null => {
    let best: string | null = null;
    let d = Infinity;
    for (const [id, b] of boxes) {
      const k = Math.hypot(Math.max(b.x - px, 0, px - (b.x + b.w)), Math.max(b.y - py, 0, py - (b.y + b.h)));
      if (k < d) {
        d = k;
        best = id;
      }
    }
    return d <= REACH ? best : null;
  };
  const a = nearest(l.x1 as number, l.y1 as number);
  const b = nearest(l.x2 as number, l.y2 as number);
  return a && b && a !== b ? [a, b] : null;
}

                                                                                               
                                                                                                   
                                             
function stepOf(m: { kind: string }): boolean {
  if (m.kind === 'text') {
    const t = (m as { text?: string }).text ?? '';
    return t.trim().split(/\s+/).length >= 3;
  }
  return isStep(m.kind);
}

                                                                    
const JOINS = new Set(['edge', 'line', 'text', 'caption', 'group', 'num', 'sheetClose', 'miss']);

                                                                                                 
const MAX_WAITING = 80;

export function isStep(kind: string): boolean {
  return kind !== 'clear' && !JOINS.has(kind);
}

                                                                                                
                                                                                                 
export class Pacer<T extends { kind: string }> {
  private queue: T[] = [];
  private lastStep = -Infinity;
  private timer: unknown = null;
  private idle: (() => void)[] = [];
                                                                                
  private landed = new Set<string>();
                                                                                               
  private boxes = new Map<string, Placed>();
                                                                                
  private ends = new WeakMap<object, string[]>();
                                                                                              
                                                            
  private card = Pacer.fresh(0, -Infinity);
  private boxCard = new WeakMap<object, number>();
                                                      
  private callCard = new WeakMap<object, number>();
                                                                                           
  onChange: (() => void) | null = null;
                                                                                                 
                                                                                              
                                                                           
  onFirstBox: ((r: FirstBox) => void) | null = null;
  private readonly release: (m: T) => void;
  private readonly now: () => number;
  private readonly later: (fn: () => void, ms: number) => unknown;
  private readonly cancel: (t: unknown) => void;
  private readonly gap: number;

  constructor(release: (m: T) => void, now: () => number, later: (fn: () => void, ms: number) => unknown, cancel: (t: unknown) => void, gap = STEP_GAP) {
    this.release = release;
    this.now = now;
    this.later = later;
    this.cancel = cancel;
    this.gap = gap;
  }

                                    
  get waiting(): number {
    return this.queue.length;
  }

                                           
  peek(): T[] {
    return this.queue.slice();
  }

  push(m: T): void {
    if (m.kind === 'clear') {
      this.flush();
      this.send(m);
      return;
    }
                                                                                               
    if (m.kind === 'sheet') {
      this.boxes.clear();
      this.card = Pacer.fresh(this.card.no + 1, this.now());
    } else if (this.card.no > 0) {
      this.card.last = this.now();
      if (m.kind !== 'sheetClose') this.card.mark = this.card.last;
    }
    if (m.kind === 'shape') {
      const s = m as unknown as { id?: string } & Partial<Placed>;
      if (s.id && [s.x, s.y, s.w, s.h].every((v) => typeof v === 'number')) this.boxes.set(s.id, { x: s.x!, y: s.y!, w: s.w!, h: s.h! });
      this.boxCard.set(m, this.card.no);
    } else if (m.kind === 'node') {
      this.boxCard.set(m, this.card.no);
    } else if (m.kind === 'sheetCallout') {
      this.callCard.set(m, this.card.no);
    } else if (m.kind === 'line') {
      const e = lineEnds(m, this.boxes);
      if (e) this.ends.set(m, e);
      this.card.lines++;
    } else if (m.kind === 'sheetClose' && !this.card.closed) {
      this.card.closed = true;
      this.card.closedAt = this.now();
    }
    this.queue.push(m);
    while (this.queue.length > MAX_WAITING) this.send(this.queue.shift() as T);
                                                                                            
                                                                                  
    if (m.kind === 'sheetClose' && this.timer !== null) {
      this.cancel(this.timer);
      this.timer = null;
    }
    this.pump();
    this.onChange?.();
  }

                                                                                          
  flush(): void {
    const had = this.queue.length > 0;
    this.queue = [];
    if (this.timer !== null) {
      this.cancel(this.timer);
      this.timer = null;
    }
    this.lastStep = -Infinity;
    this.landed.clear();
    this.boxes.clear();
    if (had) this.onChange?.();
    this.drained();
  }

  private send(m: T): void {
    if (m.kind === 'sheet') this.landed.clear();
    const x = m as { kind: string; nodeId?: string; id?: string };
    if (x.kind === 'node' && x.nodeId) this.landed.add(x.nodeId);
    if (x.kind === 'shape' && x.id) this.landed.add(x.id);
    if ((x.kind === 'shape' || x.kind === 'node') && this.boxCard.get(m) === this.card.no && !this.card.drawn) {
      this.card.drawn = true;
      this.firstBox();
    }
    this.release(m);
  }

                                                                                             
                                                                                               
                                                                                         
  private static fresh(no: number, at: number) {
    return { no, at, lines: 0, closed: false, closedAt: -Infinity, last: at, mark: at, drawn: false, held: false };
  }

                                                                     
  private firstBox(): void {
    if (!this.onFirstBox) return;
    const c = this.card;
    const t = this.now();
    const why: FirstBoxWhy = !c.held ? 'free' : c.closed ? 'closed' : t - c.at >= HOLD_MS ? 'hold' : 'quiet';
    const ms = (v: number) => Math.round(v - c.at);
    try {
      this.onFirstBox({ card: c.no, ms: ms(t), why, closedMs: c.closed ? ms(c.closedAt) : null, lastMs: ms(c.mark) });
    } catch {
                                                        
    }
  }

                                                                                                 
  private sendReady(): void {
    for (let i = 0; i < this.queue.length; i++) {
      const m = this.queue[i];
      if (m.kind === 'sheet') return;
      const n = needs(m, this.ends);
      if (!n || !n.every((id) => this.landed.has(id))) continue;
      this.queue.splice(i, 1);
      i--;
      this.send(m);
    }
  }

                                                                                 
  whenIdle(fn: () => void): void {
    if (this.queue.length === 0) fn();
    else this.idle.push(fn);
  }

  private pump(): void {
    while (this.timer === null && this.queue.length > 0) {
      const m = this.queue[0];
      if (stepOf(m)) {
        const t = this.now();
                                                                                     
                                                                                              
        if (m.kind === 'sheetCallout' && this.callCard.get(m) === this.card.no && !this.card.closed && t - this.card.last < CALLOUT_QUIET) {
          this.timer = this.later(() => {
            this.timer = null;
            this.pump();
            this.onChange?.();
          }, Math.max(1, CALLOUT_QUIET - (t - this.card.last)));
          return;
        }
                                                                                                                                                                                                                                              








        const own = (m.kind === 'shape' || m.kind === 'node') && this.boxCard.get(m) === this.card.no && !this.card.closed;
        const forLine = own && m.kind === 'shape' && this.card.lines === 0 && t - this.card.at < DECIDE_MS;
        const forQuiet = own && !this.card.drawn && t - this.card.last < QUIET_MS && t - this.card.at < HOLD_MS;
        if (forLine || forQuiet) {
          this.card.held = true;
          const left = Math.max(forLine ? DECIDE_MS - (t - this.card.at) : 0, forQuiet ? Math.min(QUIET_MS - (t - this.card.last), HOLD_MS - (t - this.card.at)) : 0);
          this.timer = this.later(() => {
            this.timer = null;
            this.pump();
            this.onChange?.();
          }, Math.max(1, Math.min(DECIDE_POLL, left)));
          return;
        }
        const wait = this.lastStep + this.gap - t;
        if (wait > 0) {
          this.sendReady();
          this.timer = this.later(() => {
            this.timer = null;
            this.pump();
            this.onChange?.();
          }, wait);
          return;
        }
        this.lastStep = t;
      }
      this.queue.shift();
      this.send(m);
    }
    if (this.queue.length === 0) this.drained();
  }

  private drained(): void {
    const fns = this.idle;
    this.idle = [];
    for (const fn of fns) fn();
  }
}
