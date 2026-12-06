   
                                                                                                    
                                                                                          
   

                                     
export const BUBBLE_WIDTH = 420;
                                                          
const EDGE = 12;
                                                                                                 
const KEEP = 140;
                                                                                          
const TALLEST = 0.6;

export type Spot = { left: number; top?: number; bottom?: number; maxHeight: number };

                                                               
export function clampBox(left: number, top: number, w: number, h: number) {
  return { left: Math.max(EDGE, Math.min(w - BUBBLE_WIDTH - EDGE, left)), top: Math.max(EDGE, Math.min(h - KEEP, top)) };
}

                                                                                                   
export function droppedAt(left: number, top: number, w: number, h: number): Spot {
  const at = clampBox(left, top, w, h);
  return { ...at, maxHeight: Math.min(h * TALLEST, h - EDGE - at.top) };
}

                                                                                         
                              
  
                                                                                                 
                                                                                               
                                                                                              
                                                                                      
                                                                                                   
                                                                                                 
                
export function besidePointer(anchor: { x: number; y: number }, w: number, h: number): Spot {
  const left = Math.max(EDGE, Math.min(w - BUBBLE_WIDTH - EDGE, anchor.x));
  const most = h * TALLEST;
  const top = Math.max(EDGE, anchor.y);
  const below = h - EDGE - top;
  if (below >= most) return { left, top, maxHeight: most };
                                                                                                
                                                                  
  const over = Math.min(h - EDGE, anchor.y - 36);
  const above = over - EDGE;
  if (above > below) return { left, bottom: h - over, maxHeight: Math.min(most, above) };
  return { left, top, maxHeight: Math.max(KEEP, below) };
}
