                                
  
                                                                                              
                                                                                                 
                                                                                                               
                                                                                             
                                                                                              
                                                            
  
                                                                                                 
                                                                                              
                                                                                               
                                                                                                
                                                                                                 
                                                                                              
                           
  
                                                                                               
                                                                                     

export type Screen = { w: number; h: number; scale: number };
export type View = { w: number; h: number; dpr: number };

                                                                                                
                                                                                        
export function laidOutFor(v: View, m: Screen): boolean {
  if (!(m.scale > 0)) return false;
  return Math.abs(v.dpr - m.scale) < 0.01 && Math.abs(v.w - m.w / m.scale) <= 1 && Math.abs(v.h - m.h / m.scale) <= 1;
}

export interface HopVeil {
                                                                                        
  hide(): Promise<void>;
                                     
  target(m: Screen): void;
                                                                                                
  check(v: View): void;
  readonly hidden: boolean;
}

export function hopVeil(d: {
  setHidden: (on: boolean) => void;
  frame: () => Promise<void>;
  later: (fn: () => void, ms: number) => () => void;
  limitMs?: number;
}): HopVeil {
  const limit = d.limitMs ?? 400;
  let hidden = false;
  let seq = 0;
  let goal: Screen | null = null;
  let pending = false;
  let cancelLimit: () => void = () => {};
  const lift = (n: number) => {
    if (!hidden || n !== seq) return;
    hidden = false;
    pending = false;
    goal = null;
    cancelLimit();
    d.setHidden(false);
  };
  return {
    get hidden() {
      return hidden;
    },
    async hide() {
      const n = ++seq;
      goal = null;
      pending = false;
      cancelLimit();
      cancelLimit = d.later(() => lift(n), limit);
      if (!hidden) {
        hidden = true;
        d.setHidden(true);
      }
      await d.frame();
      await d.frame();
    },
    target(m) {
      goal = m;
    },
    check(v) {
      if (!hidden || pending || !goal || !laidOutFor(v, goal)) return;
      pending = true;
      const n = seq;
                                                                                               
                                
      void d.frame().then(() => lift(n));
    },
  };
}
