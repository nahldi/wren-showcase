                                                                                           
                                                                                          
                                                                                            
                                                                                            
                                                                                         
import type { Ink } from '@shared/brain';

                                                            
export const SHEET_KINDS = new Set(['shape', 'line', 'text', 'dot', 'graph', 'timeline', 'node', 'edge', 'group', 'caption', 'sheetCallout']);

                                                                                  
                                                                                                  
                                                                                 
                                                                                               
                                                                                             
                                                                                                 
                                            
export type SheetCalloutMark = {
  kind: 'sheetCallout';
  id: string;
  x: number;
  y: number;
  label: string;
  step?: number;
};

                                                                                              
                                                                                                  
                                                                                                  
                                               
export type GraphMark = {
  kind: 'graph';
  id: string;
  style: 'bar' | 'line';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  points: { label: string; value: number }[];
};
                                                                                             
                                                              
export type TimelineMark = {
  kind: 'timeline';
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  events: { when: string; text: string }[];
};

                                                                                            
                                                                                           
export type Mark = (
  | Exclude<Ink, { kind: 'sheet' }>
                                                                                              
                                                                                          
                                                                                                    
                                                                                   
  | (Extract<Ink, { kind: 'sheet' }> & { box?: Box; avoid?: Box[]; closed?: boolean })
  | GraphMark
  | TimelineMark
  | SheetCalloutMark
) & {
                                                                                            
                                                                                            
  monitor?: number | null;
};

export type Box = { x: number; y: number; w: number; h: number };

   
                                                                                         
  
                                                                                              
                                                                                                 
                                                                                            
                                                                             
   
                                                                                 
  
                                                                                          
                                                                                             
                                                                                               
                                                                                             
                                                                           
  
                                                                                                 
                                                                                                
                                                                                           
                                                     
export function isCardMark(m: Mark): boolean {
  return m.kind === 'sheet' || m.kind === 'sheetClose' || SHEET_KINDS.has(m.kind);
}

export function onThisMonitor(markMonitor: number | null | undefined, here: number | null | undefined): boolean {
  if (typeof markMonitor !== 'number' || typeof here !== 'number') return true;
  return markMonitor === here;
}

                                                                                       
export function markAnchor(m: Mark): { x: number; y: number } | null {
  switch (m.kind) {
    case 'point':
    case 'callout':
    case 'num':
    case 'check':
    case 'cross':
      return { x: m.x, y: m.y };
    case 'ring':
    case 'frame':
    case 'spotlight':
                                                                  
      return { x: m.x + m.w + 10, y: m.y + m.h + 8 };
    case 'underline':
    case 'strike':
      return { x: m.x + m.w + 10, y: m.y + 6 };
    case 'arrow':
      return { x: m.x2 + 10, y: m.y2 + 8 };
    case 'sheet':
      return m.box ? { x: m.box.x + m.box.w + 10, y: m.box.y + m.box.h + 8 } : null;
    default:
      return null;
  }
}

                                                                                                    
const SHEET_PAD = 14;
const SHEET_TITLE = 30;

                                                                                                
                                                                                                  
                                                                                               
export function sheetRoom(m: { title?: string }, vw: number, vh: number): { w: number; h: number } {
  return { w: Math.round(vw * 0.8) - SHEET_PAD * 2, h: Math.round(vh * 0.6) - SHEET_PAD * 2 - (m.title ? SHEET_TITLE : 0) };
}

                                                                                              
                                                                                                
export function sheetSize(
  m: { w: number; h: number; title?: string },
  vw: number,
  vh: number,
                                                                         
    
                                                                                          
                                                                                                
                                                                                                
                                                                                               
                                                                                           
                                                                                            
                                                  
  need?: { w: number; h: number },
): { w: number; h: number; pad: number; title: number; draw: number } {
  const pad = SHEET_PAD;
  const title = m.title ? SHEET_TITLE : 0;
  const aspect = Math.max(20, m.h) / Math.max(20, m.w);
  if (need && need.w > 0 && need.h > 0) {
                                                                                                 
                                                                                                 
                          
    const w2 = Math.max(320, Math.min(Math.round(vw * 0.8), need.w + pad * 2));
    const draw2 = Math.max(44, Math.min(Math.round(vh * 0.6) - pad * 2 - title, need.h));
    return { w: w2, h: draw2 + pad * 2 + title, pad, title, draw: draw2 };
  }
  let w = Math.max(320, Math.min(560, Math.round(vw * 0.4)));
  let draw = Math.round((w - pad * 2) * aspect);
  const maxDraw = Math.round(vh * 0.6) - pad * 2 - title;
  if (draw > maxDraw) {
                                                                     
    draw = Math.max(160, maxDraw);
    w = Math.max(240, Math.round(draw / aspect) + pad * 2);
  }
  return { w, h: draw + pad * 2 + title, pad, title, draw };
}

                                                                                                                                                                                                                  



























export function sheetPlace(
  m: { w: number; h: number; title?: string },
  taken: Box[],
  vw: number,
  vh: number,
  subject?: Box | null,
  room?: { w: number; h: number },
  busy?: { cols: number; rows: number; cells: number[]; front?: Box | null } | null,
): Box {
                                                                                                 
                                                                                                
                                                                                                                  
  const sz = room ? { ...sheetSize(m, vw, vh), w: Math.max(sheetSize(m, vw, vh).w, room.w), h: Math.max(sheetSize(m, vw, vh).h, room.h) } : sheetSize(m, vw, vh);
  const margin = 24;
  const top = 56;
  const xMax = Math.max(margin, vw - sz.w - margin);
                                                                                                   
                                                                                 
  const yMax = Math.max(top, vh - sz.h - margin - TASKBAR);
  const overlap = (x: number, y: number, t: Box) => Math.max(0, Math.min(x + sz.w, t.x + t.w) - Math.max(x, t.x)) * Math.max(0, Math.min(y + sz.h, t.y + t.h) - Math.max(y, t.y));
  const spots: { x: number; y: number }[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) spots.push({ x: Math.round(margin + ((xMax - margin) * i) / steps), y: Math.round(top + ((yMax - top) * j) / steps) });
                                                                                             
                                     
  spots.unshift({ x: Math.round((vw - sz.w) / 2), y: Math.round((vh - sz.h) / 2) });
  let best = spots[0];
  let bestCost = Infinity;
  for (const sp of spots) {
    const x = Math.min(xMax, Math.max(margin, sp.x));
    const y = Math.min(yMax, Math.max(top, sp.y));
    let cost = 0;
    for (const t of taken) cost += overlap(x, y, t);
    if (busy && busy.cols > 0 && busy.rows > 0 && busy.cells.length >= busy.cols * busy.rows) {
      const cw = vw / busy.cols;
      const ch = vh / busy.rows;
      const c0 = Math.max(0, Math.floor(x / cw));
      const c1 = Math.min(busy.cols - 1, Math.floor((x + sz.w) / cw));
      const r0 = Math.max(0, Math.floor(y / ch));
      const r1 = Math.min(busy.rows - 1, Math.floor((y + sz.h) / ch));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const d = Math.min(1, busy.cells[r * busy.cols + c] / BUSY_FULL);
          if (d > 0) cost += overlap(x, y, { x: c * cw, y: r * ch, w: cw, h: ch }) * d * BUSY_WEIGHT;
        }
      }
    }
    if (busy?.front) cost += overlap(x, y, busy.front) * FRONT_WEIGHT;
    if (subject) {
                                                                                              
                                                                                              
      cost += overlap(x, y, subject) * 4;
      const dx = Math.max(0, subject.x - (x + sz.w), x - (subject.x + subject.w));
      const dy = Math.max(0, subject.y - (y + sz.h), y - (subject.y + subject.h));
      cost += (dx + dy) * 40;
    } else {
                                                                                          
      cost += (Math.abs(x + sz.w / 2 - vw / 2) + Math.abs(y + sz.h / 2 - vh / 2)) * 2;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = { x, y };
    }
  }
  return { x: best.x, y: best.y, w: sz.w, h: sz.h };
}

   
                                                                                                                                                       
   


export function keepClear(box: Box, avoid: Box[] | undefined, vw: number, margin = 12): Box {
  let b = box;
  for (const a of avoid ?? []) {
    const meets = b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y;
    if (!meets) continue;
    const left = a.x - b.w - margin;
    const right = a.x + a.w + margin;
    const options = [left >= margin ? left : null, right + b.w <= vw - margin ? right : null].filter((v): v is number => v !== null);
    if (!options.length) continue;
    const x = options.reduce((p, q) => (Math.abs(q - b.x) < Math.abs(p - b.x) ? q : p));
    b = { ...b, x };
  }
  return b;
}

                                                                                             
                                                                                                
                                   
const BUSY_FULL = 24;
                                                                                  
const BUSY_WEIGHT = 0.5;

                                                                                                
                                                                                            
                                                                                                
                                                                                                           
export function busyCost(b: Box, busy: { cols: number; rows: number; cells: number[] } | null | undefined, vw: number, vh: number): number {
  if (!busy || busy.cols <= 0 || busy.rows <= 0 || busy.cells.length < busy.cols * busy.rows) return 0;
  const cw = vw / busy.cols;
  const ch = vh / busy.rows;
  let cost = 0;
  for (let r = Math.max(0, Math.floor(b.y / ch)); r <= Math.min(busy.rows - 1, Math.floor((b.y + b.h) / ch)); r++) {
    for (let c = Math.max(0, Math.floor(b.x / cw)); c <= Math.min(busy.cols - 1, Math.floor((b.x + b.w) / cw)); c++) {
      const d = Math.min(1, busy.cells[r * busy.cols + c] / BUSY_FULL);
      if (d <= 0) continue;
      const ox = Math.max(0, Math.min(b.x + b.w, (c + 1) * cw) - Math.max(b.x, c * cw));
      const oy = Math.max(0, Math.min(b.y + b.h, (r + 1) * ch) - Math.max(b.y, r * ch));
      cost += ox * oy * d * BUSY_WEIGHT;
    }
  }
  return cost;
}
                                                                                 
const FRONT_WEIGHT = 1;

                                                                                           
export const TASKBAR = 48;

                                                                                              
export function markBox(m: Mark): Box | null {
  switch (m.kind) {
    case 'point':
    case 'callout':
    case 'num':
    case 'check':
    case 'cross':
      return { x: m.x - 18, y: m.y - 18, w: 36, h: 36 };
    case 'ring':
    case 'frame':
    case 'spotlight':
      return { x: m.x, y: m.y, w: m.w, h: m.h };
    case 'underline':
    case 'strike':
      return { x: m.x, y: m.y - 8, w: m.w, h: 16 };
    case 'arrow':
      return { x: Math.min(m.x1, m.x2), y: Math.min(m.y1, m.y2), w: Math.abs(m.x2 - m.x1), h: Math.abs(m.y2 - m.y1) };
    case 'note':
      return { x: m.x, y: m.y, w: 260, h: 80 };
    case 'sheet':
      return m.box ?? null;
    default:
      return null;
  }
}

                                                                
export function marksBox(marks: Mark[]): Box | null {
  let b: Box | null = null;
  for (const m of marks) {
    const mb = markBox(m);
    if (!mb) continue;
    if (!b) b = { ...mb };
    else {
      const x = Math.min(b.x, mb.x);
      const y = Math.min(b.y, mb.y);
      const r = Math.max(b.x + b.w, mb.x + mb.w);
      const d = Math.max(b.y + b.h, mb.y + mb.h);
      b = { x, y, w: r - x, h: d - y };
    }
  }
  return b;
}

                                                                          
export function farCorner(box: Box | null, vw: number, vh: number): { x: number; y: number } {
  const cx = box ? box.x + box.w / 2 : vw / 2;
  const cy = box ? box.y + box.h / 2 : vh / 2;
  return { x: cx < vw / 2 ? vw - 1 : 0, y: cy < vh / 2 ? vh - 1 : 0 };
}

                                                                                        
export function notePlace(m: { x: number; y: number }, taken: Box[], vw: number, vh: number, w = 260, h = 72): Box {
  const margin = 16;
  let x = Math.min(vw - w - margin, Math.max(margin, m.x + 14));
  let y = Math.min(vh - h - margin, Math.max(margin, m.y + 14));
  for (let i = 0; i < 6; i++) {
    const hit = taken.find((t) => x < t.x + t.w && x + w > t.x && y < t.y + t.h && y + h > t.y);
    if (!hit) break;
    y = hit.y + hit.h + 10;
    if (y + h > vh - margin) {
      y = Math.max(margin, hit.y - h - 10);
      break;
    }
  }
  return { x, y, w, h };
}
