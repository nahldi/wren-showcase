                                                                                          
                                                                                             
                                                              
  
                                                                                          
                                                                                               
                                                                                             
                                                                                             
                                                                        

export type ShakeConfig = {
                                            
  reversals: number;
                                                                       
  windowMs: number;
                                                                 
  minSwingPx: number;
                                                                                  
  maxSwingPx: number;
                                                                                               
  minSamplesPerSwing: number;
                                                                                                 
  minSpeed: number;
                                                                              
  debounceMs: number;
                                                         
  maxGapMs: number;
                                                                       
  maxStepPx: number;
};

                                                                                     
export function configFor(sensitivity: number): ShakeConfig {
  const s = Math.min(1, Math.max(0, Number.isFinite(sensitivity) ? sensitivity : 0.5));
  return {
    reversals: s < 0.34 ? 6 : s < 0.67 ? 5 : 4,
    windowMs: s < 0.67 ? 600 : 650,
    minSwingPx: 18,
    maxSwingPx: 360,
    minSamplesPerSwing: 2,
    minSpeed: s < 0.34 ? 0.6 : s < 0.67 ? 0.45 : 0.35,
    debounceMs: 1200,
    maxGapMs: 160,
    maxStepPx: 500,
  };
}

type Axis = {
  dir: -1 | 0 | 1;
  swing: number;
  samples: number;
                                                                                                   
  pending: { dir: -1 | 1; t: number; len: number; samples: number } | null;
  reversals: number[];
};

const axis = (): Axis => ({ dir: 0, swing: 0, samples: 0, pending: null, reversals: [] });

export class ShakeDetector {
  private cfg: ShakeConfig;
  private last: { x: number; y: number; t: number } | null = null;
  private x = axis();
  private y = axis();
                                                                                             
  private path: { t: number; step: number }[] = [];
  private quietUntil = 0;

  constructor(cfg: ShakeConfig = configFor(0.5)) {
    this.cfg = cfg;
  }

  configure(cfg: ShakeConfig) {
    this.cfg = cfg;
    this.reset();
  }

                                                                                              
  reset() {
    this.last = null;
    this.x = axis();
    this.y = axis();
    this.path = [];
  }

     
                                                                                           
                                                                                             
                                          
     
  feed(x: number, y: number, t: number, buttons = 0): boolean {
    const c = this.cfg;
    if (t < this.quietUntil) {
      this.last = { x, y, t };
      return false;
    }
    if (buttons) {
      this.reset();
      this.last = { x, y, t };
      return false;
    }
    const last = this.last;
    this.last = { x, y, t };
    if (!last || t - last.t > c.maxGapMs) {
      this.x = axis();
      this.y = axis();
      this.path = [];
      return false;
    }
    const dx = x - last.x;
    const dy = y - last.y;
    const step = Math.hypot(dx, dy);
    if (step > c.maxStepPx) {
      this.x = axis();
      this.y = axis();
      this.path = [];
      return false;
    }
    this.path.push({ t, step });
    while (this.path.length && this.path[0].t < t - c.windowMs) this.path.shift();

    const hit = this.track(this.x, dx, t) || this.track(this.y, dy, t);
    if (!hit) return false;
    this.quietUntil = t + c.debounceMs;
    this.reset();
    this.last = { x, y, t };
    return true;
  }

  private track(a: Axis, d: number, t: number): boolean {
    const c = this.cfg;
    if (Math.abs(d) < 0.5) return false;
    const s: -1 | 1 = d < 0 ? -1 : 1;
    const len = Math.abs(d);
    if (a.dir === 0) {
      a.dir = s;
      a.swing = len;
      a.samples = 1;
      return false;
    }
    if (a.pending) {
      if (s === a.pending.dir) {
        a.pending.len += len;
        a.pending.samples += 1;
        if (a.pending.len < c.minSwingPx) return false;
                                                                                           
                                                                   
        const ok = a.swing >= c.minSwingPx && a.swing <= c.maxSwingPx && a.samples >= c.minSamplesPerSwing;
        if (ok) a.reversals.push(a.pending.t);
        else a.reversals = [];
        a.dir = a.pending.dir;
        a.swing = a.pending.len;
        a.samples = a.pending.samples;
        a.pending = null;
        if (!ok) return false;
        return this.decide(a, t);
      }
                                                                                    
      a.pending = null;
      a.swing += len;
      a.samples += 1;
      return false;
    }
    if (s === a.dir) {
      a.swing += len;
      a.samples += 1;
      return false;
    }
    a.pending = { dir: s, t, len, samples: 1 };
    return false;
  }

  private decide(a: Axis, t: number): boolean {
    const c = this.cfg;
    while (a.reversals.length && a.reversals[0] < t - c.windowMs) a.reversals.shift();
    if (a.reversals.length < c.reversals) return false;
    const first = a.reversals[0];
    let dist = 0;
    for (const p of this.path) if (p.t > first) dist += p.step;
    const span = Math.max(1, t - first);
    return dist / span >= c.minSpeed;
  }
}
