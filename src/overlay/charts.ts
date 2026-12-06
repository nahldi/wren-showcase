                                                                                            
                                                                                             
                                                                                          
                                                                                               
                                                                           

export type Box = { x: number; y: number; w: number; h: number };
export type GraphPoint = { label: string; value: number };
export type TimelineEvent = { when: string; text: string };

                                                                                           
export const MAX_POINTS = 8;
                                                                    
export const TITLE_H = 18;
                                                       
export const LABEL_H = 16;
                                                         
export const VALUE_H = 14;

                                                                      
export function fmtValue(v: number): string {
  if (!Number.isFinite(v)) return '';
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (a >= 1e6) return `${sign}${trim(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}${trim(a / 1e3)}k`;
  return `${sign}${trim(a)}`;
}
function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
}

                                                                             
export function cut(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, Math.max(1, n - 1)).trimEnd()}…` : t;
}

export type Bar = { x: number; y: number; w: number; h: number; label: string; value: string };
export type BarLayout = { bars: Bar[]; baseline: number; labelY: number; titleY: number };

                                                                                           
                                                                                          
                                                       
export function barLayout(points: GraphPoint[], box: Box, hasTitle: boolean): BarLayout {
  const pts = points.slice(0, MAX_POINTS);
  const top = box.y + (hasTitle ? TITLE_H : 0);
  const baseline = box.y + box.h - LABEL_H;
  const chartH = Math.max(8, baseline - top - VALUE_H);
  const max = Math.max(1e-9, ...pts.map((p) => Math.max(0, p.value)));
  const n = Math.max(1, pts.length);
  const slot = box.w / n;
  const bw = Math.max(6, Math.round(slot * 0.62));
  const bars = pts.map((p, i) => {
    const h = Math.round((Math.max(0, p.value) / max) * chartH);
    const x = Math.round(box.x + slot * i + (slot - bw) / 2);
    return { x, y: baseline - h, w: bw, h, label: cut(p.label, slot < 48 ? 5 : slot < 80 ? 8 : 12), value: fmtValue(p.value) };
  });
  return { bars, baseline, labelY: baseline + 12, titleY: box.y + 12 };
}

export type LinePt = { x: number; y: number; label: string; value: string };
export type LineLayout = { pts: LinePt[]; path: string; len: number; baseline: number; labelY: number; titleY: number };

                                                                                            
                                                                                                 
export function lineLayout(points: GraphPoint[], box: Box, hasTitle: boolean): LineLayout {
  const pts = points.slice(0, MAX_POINTS);
  const top = box.y + (hasTitle ? TITLE_H : 0) + VALUE_H;
  const baseline = box.y + box.h - LABEL_H;
  const vals = pts.map((p) => p.value);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(lo + 1e-9, ...vals);
  const n = Math.max(1, pts.length);
  const slot = box.w / n;
  const span = Math.max(8, baseline - top);
  const out = pts.map((p, i) => ({
    x: Math.round((box.x + slot * (i + 0.5)) * 10) / 10,
    y: Math.round((baseline - ((p.value - lo) / (hi - lo)) * span) * 10) / 10,
    label: cut(p.label, slot < 48 ? 5 : slot < 80 ? 8 : 12),
    value: fmtValue(p.value),
  }));
  let len = 0;
  for (let i = 1; i < out.length; i++) len += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
  const path = out.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ');
  return { pts: out, path, len, baseline, labelY: baseline + 12, titleY: box.y + 12 };
}

export type TimelineDot = { x: number; when: string; text: string; above: boolean };
export type TimelineLayout = { y: number; x1: number; x2: number; dots: TimelineDot[]; titleY: number };

                                                                                              
                                                                                       
export function timelineLayout(events: TimelineEvent[], box: Box, hasTitle: boolean): TimelineLayout {
  const evs = events.slice(0, MAX_POINTS);
  const top = box.y + (hasTitle ? TITLE_H : 0);
  const y = Math.round(top + (box.y + box.h - top) / 2);
  const inset = Math.round(box.w * 0.08);
  const x1 = box.x + inset;
  const x2 = box.x + box.w - inset;
  const n = evs.length;
  const alternate = n > 4;
  const slot = n > 1 ? (x2 - x1) / (n - 1) : 0;
  const dots = evs.map((e, i) => ({
    x: Math.round((n > 1 ? x1 + slot * i : (x1 + x2) / 2) * 10) / 10,
    when: cut(e.when, 10),
    text: cut(e.text, alternate ? 14 : slot < 90 ? 10 : 18),
    above: alternate ? i % 2 === 0 : true,
  }));
  return { y, x1, x2, dots, titleY: box.y + 12 };
}
