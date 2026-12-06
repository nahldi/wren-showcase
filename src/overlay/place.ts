                                                                                            
  
                                                                                                  
                                                                                               

                                                                                            
export const EDGE_GAP = 8;

                                                                                       
  
                                                                                                 
                                                                                              
                                                               
export function placeNotch(centre: number | null | undefined, width: number, vw: number): number {
  const mid = vw / 2;
  if (centre == null || !Number.isFinite(centre)) return mid;
  const half = width / 2 + EDGE_GAP;
  if (vw <= half * 2) return mid;
  return Math.round(Math.min(vw - half, Math.max(half, centre)));
}

                                                                          
  
                                                                                                 
                                                                                            
export function monitorKey(m: { x: number; y: number; w: number; h: number } | null | undefined): string {
  return m ? `${m.x},${m.y},${m.w}x${m.h}` : '';
}

                                                                                                
                                                                                              
                                                                                                     
export function notchFraction(x: number | null, vw: number, snap = 20): number | null {
  if (x == null || !Number.isFinite(x) || vw <= 0) return null;
  if (Math.abs(x - vw / 2) < snap) return null;
  return Math.round(Math.min(1, Math.max(0, x / vw)) * 10000) / 10000;
}

                                                                                      
export function readSpots(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) out[k] = v;
  }
  return out;
}
