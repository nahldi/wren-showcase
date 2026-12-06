                                                                                              
        
  
                     
  
                                                                                             
                                                                                                  
                                                                                            
                                                                                                  
                                                                      
  
                                                                                                 
                                                                                                 
                                                                                              
                                                                                               
                                                                                                 
                                                                                 
  
                              
  
                                                                                                
                                                                                                   
                                                                                                  
                                                                                          
                          

export type Box = { x: number; y: number; w: number; h: number };
export type TagSide = 'above' | 'below' | 'right' | 'left';

                                                                 
  
                                                                                               
                                                                                                 
                                                                                               
                                                                                            
  
                                                                                                
                                                                                           
export const TAG_H = 22;
export const TAG_GAP = 6;
                                                                                  
const MARGIN = 6;
                                                                                     
const MAX_STEPS = 4;

export type TagAsk = {
  id: string;
                                                                           
  box: Box;
                                         
  w: number;
                                  
  prefer: TagSide[];
};

export type TagSpot = { x: number; y: number; side: TagSide };


                                            
  
                                                                                                   
                                                                                            
                                                                                                  
                                                             
export function preferFor(kind: string): TagSide[] {
  switch (kind) {
    case 'underline':
    case 'strike':
      return ['right', 'above', 'below', 'left'];
    case 'arrow':
      return ['below', 'right', 'above', 'left'];
    case 'frame':
    case 'ring':
    case 'spotlight':
      return ['above', 'below', 'right', 'left'];
    default:
      return ['above', 'right', 'below', 'left'];
  }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlapArea(a: Box, b: Box): number {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

function candidate(side: TagSide, box: Box, w: number, vw: number, vh: number, tagH: number): Box {
  let x: number;
  let y: number;
  switch (side) {
    case 'above':
      x = box.x + box.w / 2 - w / 2;
      y = box.y - TAG_GAP - tagH;
      break;
    case 'below':
      x = box.x + box.w / 2 - w / 2;
      y = box.y + box.h + TAG_GAP;
      break;
    case 'right':
      x = box.x + box.w + TAG_GAP;
      y = box.y + box.h / 2 - tagH / 2;
      break;
    default:
      x = box.x - TAG_GAP - w;
      y = box.y + box.h / 2 - tagH / 2;
      break;
  }
  return {
    x: Math.max(MARGIN, Math.min(vw - w - MARGIN, x)),
    y: Math.max(MARGIN, Math.min(vh - tagH - MARGIN, y)),
    w,
    h: tagH,
  };
}

                                   
  
                                                                                               
                                                                                                 
                                                                        
  
                                                                                             
             
export function placeTags(asks: TagAsk[], obstacles: Box[], vw: number, vh: number, tagH: number = TAG_H): Map<string, TagSpot> {
  const out = new Map<string, TagSpot>();
  const placed: Box[] = [];

  for (const ask of asks) {
    let best: { rect: Box; side: TagSide; cost: number } | null = null;

    for (const side of ask.prefer) {
      let rect = candidate(side, ask.box, ask.w, vw, vh, tagH);

                                                                                               
                                                                                               
      for (let step = 0; step < MAX_STEPS; step++) {
        const hit = placed.find((p) => overlaps(rect, inflate(p, TAG_GAP)));
        if (!hit) break;
        const down = hit.y + hit.h + TAG_GAP;
        const up = hit.y - TAG_GAP - tagH;
                                                                                               
                                                                                     
        const next = side === 'above' || side === 'left' ? up : down;
        if (next < MARGIN || next > vh - tagH - MARGIN) {
          rect = { ...rect, y: next < MARGIN ? MARGIN : vh - tagH - MARGIN };
          break;
        }
        rect = { ...rect, y: next };
      }

      if (placed.some((p) => overlaps(rect, inflate(p, TAG_GAP)))) continue;                
      if (overlaps(rect, ask.box)) continue;                                  

                                                                                                
      let cost = 0;
      for (const o of obstacles) {
        if (o === ask.box) continue;
        cost += overlapArea(rect, o);
      }
                                                                                                
                                                                           
      cost += ask.prefer.indexOf(side) * 0.5;

      if (!best || cost < best.cost) best = { rect, side, cost };
      if (cost === 0) break;                            
    }

    if (!best) continue;                             
    placed.push(best.rect);
    out.set(ask.id, { x: best.rect.x, y: best.rect.y, side: best.side });
  }

  return out;
}

function inflate(b: Box, by: number): Box {
  return { x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 };
}
