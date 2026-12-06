                                                                                             
                                                                                            
                                                                                         
                                                                                                

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
export type MonitorInfo = { id: number; x: number; y: number; w: number; h: number; scale: number };

                                                                                          
export const PEN = 8;
                                                                                         
export const MIN_STEP = 4;
                                                                            
export const MAX_POINTS = 2000;

export class Stroke {
  readonly points: Pt[] = [];
  private len = 0;

                                                                
  add(x: number, y: number): boolean {
    const last = this.points[this.points.length - 1];
    if (last) {
      const d = Math.hypot(x - last.x, y - last.y);
      if (d < MIN_STEP) return false;
      this.len += d;
    }
    this.points.push({ x, y });
    if (this.points.length > MAX_POINTS) this.points.shift();
    return true;
  }

                                     
  length(): number {
    return this.len;
  }

                                                                                             
  meaningful(): boolean {
    return this.points.length >= 2 && this.len >= 12;
  }

                                                                 
  box(): Box | null {
    if (!this.points.length) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of this.points) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
    const pad = PEN / 2;
    return { x: Math.round(x0 - pad), y: Math.round(y0 - pad), w: Math.round(x1 - x0 + PEN), h: Math.round(y1 - y0 + PEN) };
  }

                                                                                             
  path(): string {
    const p = this.points;
    if (!p.length) return '';
    if (p.length === 1) return `M${p[0].x} ${p[0].y}`;
    let d = `M${p[0].x} ${p[0].y}`;
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i].x + p[i + 1].x) / 2;
      const my = (p[i].y + p[i + 1].y) / 2;
      d += ` Q${p[i].x} ${p[i].y} ${mx} ${my}`;
    }
    const last = p[p.length - 1];
    d += ` L${last.x} ${last.y}`;
    return d;
  }
}

                                                                                                    
                                                                                          
export const DRAW_BUTTON = 8;

                                                                                           




export class Pen {
  readonly strokes: Stroke[] = [];
  private live: Stroke | null = null;

                                                              
  feed(x: number, y: number, buttons: number): boolean {
    if (!(buttons & DRAW_BUTTON)) {
      this.live = null;
      return false;
    }
    if (!this.live) {
      this.live = new Stroke();
      this.strokes.push(this.live);
    }
    return this.live.add(x, y);
  }

                                                                                      
  path(): string {
    return this.strokes.map((s) => s.path()).filter(Boolean).join(' ');
  }

  meaningful(): boolean {
    return this.strokes.some((s) => s.meaningful());
  }

                                                                                          
  merged(): Stroke {
    const all = new Stroke();
    for (const s of this.strokes) if (s.meaningful()) for (const p of s.points) all.add(p.x, p.y);
    return all;
  }
}

                                                                                      
export function toPhysical(points: Pt[], m: MonitorInfo | null): [number, number][] {
  if (!m) return points.map((p) => [Math.round(p.x), Math.round(p.y)]);
  return points.map((p) => [Math.round(m.x + p.x * m.scale), Math.round(m.y + p.y * m.scale)]);
}

                                                                                              
export type MarkedRegion = { points: [number, number][]; box: Box; monitor: number | null };

export function markedRegion(stroke: Stroke, m: MonitorInfo | null): MarkedRegion | null {
  const b = stroke.box();
  if (!b || !stroke.meaningful()) return null;
  const s = m?.scale ?? 1;
  const box = m ? { x: Math.round(m.x + b.x * s), y: Math.round(m.y + b.y * s), w: Math.round(b.w * s), h: Math.round(b.h * s) } : b;
  return { points: toPhysical(stroke.points, m), box, monitor: m?.id ?? null };
}
