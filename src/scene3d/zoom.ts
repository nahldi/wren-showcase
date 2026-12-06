                                                                                                           






export type V3 = [number, number, number];

                                                                                                        
export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 8;

                                                                                                
                                                                                    
export function wheelZoom(zoom: number, deltaY: number, pinch: boolean): number {
  const d = Number.isFinite(deltaY) ? deltaY : 0;
  const next = zoom * Math.exp(-d * (pinch ? 0.01 : 0.0015));
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
}

   
                                                                                               
                                                                                               
                                                                                             
                                                                                           
                                                               
   
export function panFor(look: V3, under: V3, before: number, after: number): V3 {
  if (!(before > 0) || !(after > 0) || before === after) return [0, 0, 0];
  const k = 1 - before / after;
  return [(under[0] - look[0]) * k, (under[1] - look[1]) * k, (under[2] - look[2]) * k];
}

                                                                                                     
export function clampPan(pan: V3, reach: number): V3 {
  const len = Math.hypot(pan[0], pan[1], pan[2]);
  if (!(reach > 0)) return [0, 0, 0];
  if (len <= reach || len === 0) return pan;
  const k = reach / len;
  return [pan[0] * k, pan[1] * k, pan[2] * k];
}

                                                                                           
                                                                                                   
export function panAfter(pan: V3, look: V3, under: V3 | null, before: number, after: number, reach: number): V3 {
  if (after <= 1) return [0, 0, 0];
  if (!under) return clampPan(pan, reach);
  const d = panFor(look, under, before, after);
  return clampPan([pan[0] + d[0], pan[1] + d[1], pan[2] + d[2]], reach);
}
