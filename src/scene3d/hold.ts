                                                                                          
                                                                                              
                                                                                               
                                                                                                
                                                                    

export type Pt = { x: number; y: number };
export type HeldOut = { pill: { x: number; y: number; w: number; h: number }; from: Pt; to: Pt; side: 'top' | 'bottom' };
export type Held<O extends HeldOut> = { key: string; outs: (O | null)[] } | null;

export function holdLayout<O extends HeldOut>(held: Held<O>, key: string, fresh: (O | null)[], reach: number): { held: Held<O>; outs: (O | null)[] } {
  const same =
    held !== null &&
    held.key === key &&
    held.outs.length === fresh.length &&
    fresh.every((o, i) => {
      const h = held.outs[i];
      if (!o || !h) return !o && !h;
      const cx = h.pill.x + h.pill.w / 2;
      const cy = h.pill.y + h.pill.h / 2;
      return Math.hypot(o.to.x - cx, o.to.y - cy) <= reach;
    });
  if (!same) return { held: { key, outs: fresh }, outs: fresh };
  return { held, outs: fresh.map((o, i) => (o && held.outs[i] ? { ...o, pill: held.outs[i]!.pill, from: held.outs[i]!.from, side: held.outs[i]!.side } : o)) };
}
