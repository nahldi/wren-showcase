   
                                                                                      
                               
   

                                                                                                   
export type Box = { x: number; y: number; w: number; h: number; round?: boolean };

                                                                                                       
                                                                                                     
                                                                                                                
                                                                          
export function ellipseLen(a: number, b: number): number {
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) * 1.02;
}

                                                                                               
                                                                                                
                                                                                                 
                                                                                             
                                                                                                
                                                                                   
  
                                                                                                                 
                                                                                               
                                                                                                   
                                                                                              
                                                                                              
  
                                                                                                  
                                                                                                            
                                                                                                  
                                                                                                  
                                                                                                      
export function lineLabelAt(x1: number, y1: number, x2: number, y2: number, w: number, boxes: Box[]): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } {
  const steep = Math.abs(y2 - y1) > Math.abs(x2 - x1);
  const at = (t: number, far: boolean) => {
    const mx = x1 + (x2 - x1) * t;
    const my = y1 + (y2 - y1) * t;
    const spot = steep ? (far ? { x: mx - 8, y: my + 4, anchor: 'end' as const } : { x: mx + 8, y: my + 4, anchor: 'start' as const }) : far ? { x: mx, y: my + 19, anchor: 'middle' as const } : { x: mx, y: my - 8, anchor: 'middle' as const };
    return { ...spot, box: lineLabelBox(spot, w) };
  };
  const holds = (o: Box) => [[x1, y1], [x2, y2]].every(([x, y]) => x >= o.x - 1 && x <= o.x + o.w + 1 && y >= o.y - 1 && y <= o.y + o.h + 1);
  const room = boxes.filter(holds);
  const others = boxes.filter((o) => !holds(o));
  const within = (b: Box, o: Box) => {
    if (!o.round) return b.x >= o.x + 2 && b.x + b.w <= o.x + o.w - 2 && b.y >= o.y + 2 && b.y + b.h <= o.y + o.h - 2;
    const rx = o.w / 2 - 2;
    const ry = o.h / 2 - 2;
    if (rx <= 0 || ry <= 0) return false;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    return [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].every(([x, y]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
  };
                                                                                                 
                                         
  const covered = (b: Box, air: number) => {
    let s = 0;
    for (const o of others) {
      const ix = Math.min(b.x + b.w, o.x + o.w + air) - Math.max(b.x, o.x - air);
      const iy = Math.min(b.y + b.h, o.y + o.h + air) - Math.max(b.y, o.y - air);
      if (ix > 0 && iy > 0) s += ix * iy;
    }
    for (const o of room) if (!within(b, o)) s += b.w * b.h;
    return s;
  };
  let best = at(0.5, false);
  let bestCost = Infinity;
  for (const air of LABEL_AIR) {
    for (const far of [false, true]) {
      for (const t of LABEL_SPOTS) {
        const c = at(t, far);
        const cost = covered(c.box, air);
        if (cost === 0) return { x: c.x, y: c.y, anchor: c.anchor };
                                                                            
        if (air === LABEL_AIR[LABEL_AIR.length - 1] && cost < bestCost) {
          best = c;
          bestCost = cost;
        }
      }
    }
  }
  return { x: best.x, y: best.y, anchor: best.anchor };
}

                                                                                                
const LABEL_AIR = [6, 2];

                                                                                           
const LABEL_SPOTS = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8, 0.15, 0.85, 0.1, 0.9];

   
                                                                                                                                                              
   

export function lineLabelBox(at: { x: number; y: number; anchor: 'start' | 'middle' | 'end' }, w: number): Box {
  return { x: at.anchor === 'start' ? at.x : at.anchor === 'end' ? at.x - w : at.x - w / 2, y: at.y - 12, w, h: 15 };
}

                                                                                                               
                                                                                                    
                                                                                                
                                                                                                
                                                                               
export function clearEnd(x: number, y: number, ox: number, oy: number, grown: Array<{ g: Box; o: Box }>): [number, number] {
  for (const { g, o } of grown) {
    const inGrown = x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h;
    const inDrawn = x > o.x + 2 && x < o.x + o.w - 2 && y > o.y + 2 && y < o.y + o.h - 2;
    if (!inGrown || inDrawn) continue;
    const dx = ox - x;
    const dy = oy - y;
    const tx = dx > 0 ? (g.x + g.w - x) / dx : dx < 0 ? (g.x - x) / dx : Infinity;
    const ty = dy > 0 ? (g.y + g.h - y) / dy : dy < 0 ? (g.y - y) / dy : Infinity;
    const t = Math.min(tx, ty) + 2 / (Math.hypot(dx, dy) || 1);
    if (!(t > 0 && t < 0.9)) continue;
    return [x + dx * t, y + dy * t];
  }
  return [x, y];
}
