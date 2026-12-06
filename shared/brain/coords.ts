                                                               
  
                                                                                              
                   
                                                                                     
                                                                                             
                                                                    
                                                                                              
                                                                           
import { ipc, type Element, type Monitor, type Shot } from '../ipc';
import type { Directive, RectTarget, Target } from './directives';
import type { RefItem } from './prompt';

export type Phys = { x: number; y: number; monitor: Monitor };
export type PhysRect = { x: number; y: number; w: number; h: number; monitor: Monitor };

                                                                                            
function shotFor(shots: Shot[], screen?: number): Shot | undefined {
  if (screen === undefined) return shots[0];
  return Number.isInteger(screen) && screen >= 1 && screen <= shots.length ? shots[screen - 1] : undefined;
}

function clampToMonitor(x: number, y: number, m: Monitor): { x: number; y: number } {
  return {
    x: Math.min(m.x + m.w - 1, Math.max(m.x, Math.round(x))),
    y: Math.min(m.y + m.h - 1, Math.max(m.y, Math.round(y))),
  };
}

                                              
   
                                                                                       
  
                                                                                                 
                                                                                                
                                                                                         
                                                                                               
                                                                                             
                              
   
const EDGE_SLACK = 0.04;

export function pointToPhysical(x: number, y: number, shot: Shot, coords: 'pixels' | 'norm1000'): Phys | null {
  const m = shot.monitor;
  const fx = coords === 'norm1000' ? x / 1000 : x / Math.max(1, shot.width);
  const fy = coords === 'norm1000' ? y / 1000 : y / Math.max(1, shot.height);
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  if (fx < -EDGE_SLACK || fx > 1 + EDGE_SLACK || fy < -EDGE_SLACK || fy > 1 + EDGE_SLACK) return null;
  const p = clampToMonitor((shot.src_x ?? m.x) + fx * (shot.src_w ?? m.w), (shot.src_y ?? m.y) + fy * (shot.src_h ?? m.h), m);
  return { x: p.x, y: p.y, monitor: m };
}

                                                                
export function rectToPhysical(x1: number, y1: number, x2: number, y2: number, shot: Shot, coords: 'pixels' | 'norm1000'): PhysRect | null {
  const a = pointToPhysical(Math.min(x1, x2), Math.min(y1, y2), shot, coords);
  const b = pointToPhysical(Math.max(x1, x2), Math.max(y1, y2), shot, coords);
                                                                                         
  if (!a || !b) return null;
  return { x: a.x, y: a.y, w: Math.max(1, b.x - a.x), h: Math.max(1, b.y - a.y), monitor: a.monitor };
}

                                                                                  
export function toOverlay(x: number, y: number, m: Monitor): { x: number; y: number } {
  const s = m.scale || 1;
  return { x: (x - m.x) / s, y: (y - m.y) / s };
}

   
                                                               
  
                                                                                               
                                                                                               
                                                                                               
                                                                                      
   
export function widthToOverlay(w: number, shot: Shot, coords: 'pixels' | 'norm1000'): number {
  const m = shot.monitor;
  const sourceWidth = shot.src_w ?? m.w;
  const perModel = coords === 'norm1000' ? sourceWidth / 1000 : sourceWidth / Math.max(1, shot.width);
  return (w * perModel) / (m.scale || 1);
}

export function rectToOverlay(r: PhysRect, m: Monitor): { x: number; y: number; w: number; h: number } {
  const s = m.scale || 1;
  return { x: (r.x - m.x) / s, y: (r.y - m.y) / s, w: r.w / s, h: r.h / s };
}

                                                                                                
export function refToPhysical(ref: string, refs: RefItem[], shots: Shot[], coords: 'pixels' | 'norm1000'): PhysRect | null {
  const item = refs.find((r) => r.id === ref || r.id === ref.replace(/^#/, ''));
  if (!item) return null;
  const shot = shotFor(shots, item.screen);
  if (!shot) return null;
  return rectToPhysical(item.x, item.y, item.x + item.w, item.y + item.h, shot, coords);
}

export type Resolved = {
                                                   
  point: Phys;
                                                
  rect?: PhysRect;
                                                                    
  snapped: boolean;
                                                                            
  element?: Element;
  label: string;
};

const SNAP_BUDGET_MS = 300;

                                                                      
function agrees(el: Element, want: PhysRect | null, p: Phys): boolean {
  if (el.w <= 0 || el.h <= 0) return false;
                                                                                       
  if (el.w * el.h > 0.33 * p.monitor.w * p.monitor.h) return false;
  if (!want) return true;
  const ix = Math.max(0, Math.min(el.x + el.w, want.x + want.w) - Math.max(el.x, want.x));
  const iy = Math.max(0, Math.min(el.y + el.h, want.y + want.h) - Math.max(el.y, want.y));
  const inter = ix * iy;
  const union = el.w * el.h + want.w * want.h - inter;
  if (union <= 0) return false;
                                                                         
  return inter / union > 0.2 || inter / Math.max(1, want.w * want.h) > 0.6;
}

                                                                                        
export async function snapToControl(p: Phys, want: PhysRect | null): Promise<{ element?: Element; rect?: PhysRect }> {
  const race = Promise.race([
    ipc.elementAt(p.x, p.y).catch(() => null),
    new Promise<null>((r) => window.setTimeout(() => r(null), SNAP_BUDGET_MS)),
  ]);
  const el = await race;
  if (!el || !agrees(el, want, p)) return { rect: want ?? undefined };
  return { element: el, rect: { x: el.x, y: el.y, w: el.w, h: el.h, monitor: p.monitor } };
}

                                                       
export async function resolve(
  dir: Extract<Directive, { type: 'point' | 'box' }>,
  shots: Shot[],
  refs: RefItem[],
  coords: 'pixels' | 'norm1000',
  snap = true,
): Promise<Resolved | null> {
  return resolvePlace(dir.target, shots, refs, coords, snap, dir.label);
}

   
                                                            
  
                                                                                               
                                                                                             
                                                                                       
   
export async function resolvePlace(
  target: RectTarget,
  shots: Shot[],
  refs: RefItem[],
  coords: 'pixels' | 'norm1000',
  snap = true,
  label = '',
): Promise<Resolved | null> {
  const t = target as Target | { kind: 'rect'; x1: number; y1: number; x2: number; y2: number; screen?: number };
  let rect: PhysRect | null = null;
  let point: Phys | null = null;

  if (t.kind === 'ref') {
    rect = refToPhysical(t.ref, refs, shots, coords);
    if (!rect) return null;
    point = { x: Math.round(rect.x + rect.w / 2), y: Math.round(rect.y + rect.h / 2), monitor: rect.monitor };
  } else if (t.kind === 'rect') {
    const shot = shotFor(shots, t.screen);
    if (!shot) return null;
    rect = rectToPhysical(t.x1, t.y1, t.x2, t.y2, shot, coords);
    if (!rect) return null;                                                            
    point = { x: Math.round(rect.x + rect.w / 2), y: Math.round(rect.y + rect.h / 2), monitor: rect.monitor };
  } else {
    const shot = shotFor(shots, t.screen);
    if (!shot) return null;
    point = pointToPhysical(t.x, t.y, shot, coords);
  }
  if (!point) return null;

  let snapped = false;
  let element: Element | undefined;
  if (snap) {
    const s = await snapToControl(point, rect);
    if (s.element) {
      snapped = true;
      element = s.element;
      rect = s.rect ?? rect;
      point = { x: Math.round(rect!.x + rect!.w / 2), y: Math.round(rect!.y + rect!.h / 2), monitor: point.monitor };
    }
  }
  return { point, rect: rect ?? undefined, snapped, element, label: label || element?.name || '' };
}

                                                                                     
export function sameMonitor(a: Monitor, b: Monitor) {
  return a.id === b.id;
}

   
                                                                                                
                                                                                              
                                                                                              
                                                           
   
export function physicalRectToModel(
  rect: { x: number; y: number; w: number; h: number },
  shots: Shot[],
  coords: 'pixels' | 'norm1000',
  monitorId?: number | null,
): { x: number; y: number; w: number; h: number; screen: number } | null {
                                                                                      
  let idx = monitorId != null ? shots.findIndex((s) => s.monitor.id === monitorId) : -1;
  if (idx < 0) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    idx = shots.findIndex((s) => cx >= s.monitor.x && cx < s.monitor.x + s.monitor.w && cy >= s.monitor.y && cy < s.monitor.y + s.monitor.h);
  }
  if (idx < 0) idx = 0;
  const shot = shots[idx];
  if (!shot) return null;
  const sx = coords === 'norm1000' ? 1000 / Math.max(1, shot.src_w ?? shot.monitor.w) : shot.width / Math.max(1, shot.src_w ?? shot.monitor.w);
  const sy = coords === 'norm1000' ? 1000 / Math.max(1, shot.src_h ?? shot.monitor.h) : shot.height / Math.max(1, shot.src_h ?? shot.monitor.h);
  const x = Math.round((rect.x - (shot.src_x ?? shot.monitor.x)) * sx);
  const y = Math.round((rect.y - (shot.src_y ?? shot.monitor.y)) * sy);
  return { x, y, w: Math.max(1, Math.round(rect.w * sx)), h: Math.max(1, Math.round(rect.h * sy)), screen: idx + 1 };
}

                                                                              
export function insideMarked(item: { x: number; y: number; w: number; h: number; screen: number }, marked: { x: number; y: number; w: number; h: number; screen: number }): boolean {
  if (item.screen !== marked.screen) return false;
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
                                                                                           
                                                               
  return cx >= marked.x && cx <= marked.x + marked.w && cy >= marked.y && cy <= marked.y + marked.h;
}
