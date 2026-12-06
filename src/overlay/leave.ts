                                                                                       
                                                                                             
                                                                                               
                          
  
                                                                                                  
                                                                                                
                                                                                                 
                                                                                                    
                                                                                                 
                                                            

export type Pt = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number };

                                                                                     
export const FOLD_MS = 450;

                                                                                               
const MIN_MOVE = 2;

function distTo(p: Pt, r: Rect): number {
  const dx = p.x < r.left ? r.left - p.x : p.x > r.right ? p.x - r.right : 0;
  const dy = p.y < r.top ? r.top - p.y : p.y > r.bottom ? p.y - r.bottom : 0;
  return Math.hypot(dx, dy);
}

                                                                                                  
                                                              
export function headingBack(from: Pt, to: Pt, r: Rect): boolean {
  const mx = to.x - from.x;
  const my = to.y - from.y;
  if (Math.hypot(mx, my) < MIN_MOVE) return false;
  if (distTo(to, r) >= distTo(from, r)) return false;
                                                                                                
                                                                                           
  const cx = (r.left + r.right) / 2 - from.x;
  const cy = (r.top + r.bottom) / 2 - from.y;
  const base = Math.atan2(cy, cx);
  const rel = (x: number, y: number) => {
    let a = Math.atan2(y, x) - base;
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const corners = [
    [r.left, r.top],
    [r.right, r.top],
    [r.left, r.bottom],
    [r.right, r.bottom],
  ].map(([x, y]) => rel(x - from.x, y - from.y));
  const lo = Math.min(...corners);
  const hi = Math.max(...corners);
  const heading = rel(mx, my);
  return heading >= lo && heading <= hi;
}

                                                                                  
export class LeaveIntent {
                                                                                                 
  private since: number | null = null;
  private prev: Pt | null = null;
  private readonly foldMs: number;

  constructor(foldMs = FOLD_MS) {
    this.foldMs = foldMs;
  }

                                                           
  inside() {
    this.since = null;
    this.prev = null;
  }

                                                                                              
  outside(p: Pt, now: number, r: Rect): number {
    if (this.since === null || (this.prev && headingBack(this.prev, p, r))) this.since = now;
    this.prev = p;
    return this.since + this.foldMs;
  }

                                                                                
  due(now: number): boolean {
    return this.since !== null && now >= this.since + this.foldMs;
  }
}
