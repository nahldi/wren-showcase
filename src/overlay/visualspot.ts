                                                                                  
                                                                                                
                                                                                  
  
                                                                                                   
                                                                                                
                                                                                                  

export type Spot = { x: number; y: number };
export type Size = { w: number; h: number };

                                                                                             
export const KEEP_ON = 120;

   
                                                                                                   
                                                                                                 
                                                                                                  
                                           
   
export function fitSpot(at: Spot, win: Size, screen: Size, barH: number): Spot {
  const keep = Math.min(KEEP_ON, win.w);
  const x = Math.min(Math.max(at.x, keep - win.w), Math.max(keep - win.w, screen.w - keep));
  const y = Math.min(Math.max(at.y, 0), Math.max(0, screen.h - barH));
  return { x: Math.round(x), y: Math.round(y) };
}

                                                                                                
export function dragSpot(from: Spot, press: Spot, now: Spot, win: Size, screen: Size, barH: number): Spot {
  return fitSpot({ x: from.x + (now.x - press.x), y: from.y + (now.y - press.y) }, win, screen, barH);
}

                                                                                
export function readSpots(raw: unknown): Record<string, Spot> {
  const out: Record<string, Spot> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const s = v as { x?: unknown; y?: unknown } | null;
    if (s && typeof s.x === 'number' && typeof s.y === 'number' && Number.isFinite(s.x) && Number.isFinite(s.y)) out[k] = { x: s.x, y: s.y };
  }
  return out;
}

const KEY = 'wren.visual.spots';

                                                                                                   
export function loadSpot(monitor: string, store: Pick<Storage, 'getItem'> | null): Spot | null {
  if (!store || !monitor) return null;
  try {
    return readSpots(JSON.parse(store.getItem(KEY) ?? '{}'))[monitor] ?? null;
  } catch {
    return null;
  }
}

                                                                                                   
export function saveSpot(monitor: string, at: Spot | null, store: Pick<Storage, 'getItem' | 'setItem'> | null): void {
  if (!store || !monitor) return;
  try {
                                                                                          
    let had: unknown = {};
    try {
      had = JSON.parse(store.getItem(KEY) ?? '{}');
    } catch {
      had = {};
    }
    const all = readSpots(had);
    if (at) all[monitor] = { x: Math.round(at.x), y: Math.round(at.y) };
    else delete all[monitor];
    store.setItem(KEY, JSON.stringify(all));
  } catch {
                                                                          
  }
}
