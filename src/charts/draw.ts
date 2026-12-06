                                                                                    
                                                                                       
                                                                                               
                           
  
                                                                                                           
                                                                                                
                                                                                                    
                                                                                                   
                                                                                                 
                                                                                                 
                                                                                     

import type { Chart, HeatmapChart, BarsChart, LineChart, Theme } from './chart';
import { rampFor, levelsOf, daysToGrid, flatValues, isDiverging, divergingSide, divergingOf, divergingRamp } from './chart';

                                                                                                   
                                         
export type Face = 'sans' | 'mono';

export type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill: string; stroke?: string; sw?: number; level?: number }
  | { t: 'text'; x: number; y: number; text: string; size: number; fill: string; anchor?: 'start' | 'middle' | 'end'; weight?: number; face?: Face }
  | { t: 'path'; d: string; stroke: string; sw: number; fill?: string; dash?: string }
  | { t: 'circle'; cx: number; cy: number; r: number; fill: string; stroke?: string; sw?: number };

export interface Drawn {
  width: number;
  height: number;
  shapes: Shape[];
                                                        
  grid?: { rows: number; cols: number; cell: number; pitch: number; x0: number; y0: number; levels: (number | null)[] };
}

export interface DrawOptions {
  theme?: Theme;
                                                                                
  maxWidth?: number;
  font?: string;
}

                                                                                               
                                                                                                   
                                                                    
export const INK: Record<Theme, { ink: string; ink2: string; ink3: string; accent: string; quiet: string; grid: string; edge: string }> = {
  paper: { ink: '#1a1a18', ink2: '#54524d', ink3: '#6b6963', accent: '#735700', quiet: '#6b6963', grid: '#1a1a181f', edge: '#86847e' },
  dark: { ink: '#f1efea', ink2: '#b5b3ac', ink3: '#918f88', accent: '#ffd426', quiet: '#918f88', grid: '#f1efea1a', edge: '#76746e' },
};

                                                                                                   
                                                                                                
                                                                                             
                             
export const SERIES_QUIET: Record<Theme, { stroke: string; dash?: string }[]> = {
  paper: [{ stroke: '#6b6963' }, { stroke: '#54524d', dash: '6 4' }, { stroke: '#6b6963', dash: '1.5 4' }],
  dark: [{ stroke: '#918f88' }, { stroke: '#b5b3ac', dash: '6 4' }, { stroke: '#918f88', dash: '1.5 4' }],
};

                                                                                           
                                                                        
export const FACES: Record<Face, string> = {
  sans: "'Atkinson Hyperlegible Next', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
  mono: "'Atkinson Hyperlegible Mono', 'Cascadia Mono', Consolas, monospace",
};

                                                                                    
const TITLE = 16;
const TITLE_LINE = 22;
const SMALL = 13;
const SMALL_LINE = 18;
const META = 11;
const LABEL = 12;

function heatmap(c: HeatmapChart, o: Required<Pick<DrawOptions, 'theme'>> & DrawOptions): Drawn {
  const theme = o.theme;
  const k = INK[theme];
  let rows: number;
  let values: (number | null)[];
  let colLabels: { at: number; text: string }[];
  if (c.days) {
    const g = daysToGrid(c.days.start, c.days.values);
    rows = g.rows;
    values = g.values;
    colLabels = g.colLabels;
  } else {
    rows = c.rows ?? 7;
    values = flatValues(c.values, rows);
    colLabels = c.colLabels ?? [];
  }
  const cols = c.cols ?? Math.ceil(values.length / rows);
  while (values.length < cols * rows) values.push(null);
                                                                                                   
                                                                                              
  const diverging = isDiverging(values);
                                                                                                 
                                                   
  const side = c.levels ? divergingSide(c.levels) : 4;
  const ramp = diverging ? divergingRamp(c, theme, side) : rampFor(c, theme);
  const levels = diverging ? ramp.length : c.levels ?? 5;
  const steps = diverging ? divergingOf(values, side).map((s) => (s === null ? null : s + side)) : levelsOf(values, levels, c.scale ?? 'rank');
  const range = diverging ? Math.max(...values.map((v) => (v === null ? 0 : Math.abs(v)))) : 0;
  const rowLab = c.rowLabels ?? [];
  const left = rowLab.some((l) => l) ? Math.max(30, Math.ceil(Math.max(...rowLab.map((l) => textW(l ?? '', 10, 'mono')))) + 6) : 0;
  let pitch = 14;
  let cell = 12;
  if (o.maxWidth && left + cols * pitch - 2 > o.maxWidth) {
    pitch = Math.max(7, Math.floor((o.maxWidth - left + 2) / cols));
    cell = Math.max(6, pitch - 2);
  }
  const shapes: Shape[] = [];
  const x0 = left;
  const gridRight = x0 + cols * pitch - (pitch - cell);
                                                                                                   
  const lessText = diverging ? fmt(-range) : 'Less';
  const moreText = diverging ? fmt(range) : 'More';
  const lessW = Math.max(30, Math.ceil(textW(lessText, META, 'mono')) + 6);
  const legendW = lessW + levels * pitch + 4 + Math.max(30, Math.ceil(textW(moreText, META, 'mono')));
                                                                                                
                                                                                                 
                                 
  const width = Math.max(1, gridRight, c.legend ? legendW : 0, Math.min(o.maxWidth ?? 760, Math.max(textW(c.title ?? '', TITLE, 'title'), textW(c.caption ?? '', SMALL))));
  const y0 = title(shapes, c.title, width, k.ink);
  for (let col = 0; col < cols; col++) {
    for (let r = 0; r < rows; r++) {
      const s = steps[col * rows + r];
      if (s === null) continue;
      shapes.push({ t: 'rect', x: x0 + col * pitch, y: y0 + r * pitch, w: cell, h: cell, r: 2, fill: ramp[s], level: s });
    }
  }
  rowLab.forEach((l, r) => {
    if (l) shapes.push({ t: 'text', x: left - 6, y: y0 + r * pitch + cell - 2, text: l, size: 10, fill: k.ink3, anchor: 'end', face: 'mono' });
  });
  const gridBottom = y0 + rows * pitch - (pitch - cell);
  const labelY = gridBottom + 6 + LABEL;
                                                                                                   
                                                                             
                                                                                                   
                                      
                                                                                                
                                                           
  const placed: { start: number; end: number; shape: Shape }[] = [];
  const inGrid = [...colLabels].filter((l) => l.at < cols).sort((a, b) => a.at - b.at);
  inGrid.forEach((l, i) => {
    const x = x0 + l.at * pitch;
    const w = textW(l.text, META, 'mono');
    const past = x + w > gridRight;
    const start = past ? gridRight - w : x;
    const prev = placed[placed.length - 1];
    if (prev && start < prev.end + 4) {
      if (i !== inGrid.length - 1) return;
      placed.pop();
    }
    placed.push({ start, end: start + w, shape: { t: 'text', x: past ? gridRight : x, y: labelY, text: l.text, size: META, fill: k.ink3, anchor: past ? 'end' : 'start', face: 'mono' } });
  });
  for (const p of placed) shapes.push(p.shape);
  let bottom = colLabels.length ? labelY + 4 : gridBottom;
  if (c.legend) {
    const ly = bottom + 10;
    const lx = Math.max(0, gridRight - legendW);
    shapes.push({ t: 'text', x: lx, y: ly + cell - 1, text: lessText, size: META, fill: k.ink3, face: 'mono' });
    ramp.forEach((col, i) => shapes.push({ t: 'rect', x: lx + lessW + i * pitch, y: ly, w: cell, h: cell, r: 2, fill: col, level: i }));
    shapes.push({ t: 'text', x: lx + lessW + levels * pitch + 4, y: ly + cell - 1, text: moreText, size: META, fill: k.ink3, face: 'mono' });
    bottom = ly + cell;
  }
  if (c.caption) bottom = caption(shapes, c.caption, width, bottom, k.ink2);
  return { width, height: bottom, shapes, grid: { rows, cols, cell, pitch, x0, y0, levels: steps } };
}

                                                                                                
                       
function title(shapes: Shape[], text: string | undefined, width: number, fill: string, gap = 12): number {
  if (!text) return 0;
  const lines = wrap(text, TITLE, width, 'title');
  lines.forEach((ln, i) => shapes.push({ t: 'text', x: 0, y: TITLE + i * TITLE_LINE, text: ln, size: TITLE, fill, weight: 500, face: 'sans' }));
  return TITLE + (lines.length - 1) * TITLE_LINE + gap;
}

                                                                                                  
                                                                                               
function textW(s: string, size: number, kind: 'sans' | 'title' | 'mono' = 'sans'): number {
  return [...s].length * size * (kind === 'mono' ? 0.6 : kind === 'title' ? 0.57 : 0.55);
}

                                                                                                     
function wrap(s: string, size: number, width: number, kind: 'sans' | 'title' | 'mono' = 'sans'): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(next, size, kind) > width) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

                                                                                            
                              
function caption(shapes: Shape[], text: string, width: number, bottom: number, fill: string): number {
  const lines = wrap(text, SMALL, width);
  lines.forEach((ln, i) => shapes.push({ t: 'text', x: 0, y: bottom + 20 + i * SMALL_LINE, text: ln, size: SMALL, fill, face: 'sans' }));
  return bottom + 26 + (lines.length - 1) * SMALL_LINE;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function fmt(v: number, unit?: string): string {
  const s = Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Math.round(v * 10) / 10);
  return unit ? `${s} ${unit}` : s;
}

                                                                                                   
                                                   
export function leadBar(c: BarsChart): number {
  if (c.highlight !== undefined) return c.highlight;
  let at = 0;
  c.bars.forEach((b, i) => {
    if (Math.abs(b.value) > Math.abs(c.bars[at].value)) at = i;
  });
  return at;
}

function bars(c: BarsChart, o: Required<Pick<DrawOptions, 'theme'>> & DrawOptions): Drawn {
  const k = INK[o.theme];
  const width = Math.min(o.maxWidth ?? 520, 520);
  const shapes: Shape[] = [];
  const y = title(shapes, c.title, width, k.ink, 16);
  const plotH = 160;
                                                                                                    
                                                                                    
                                                                                             
  const above = Math.max(0, ...c.bars.map((b) => b.value));
  const below = Math.max(0, ...c.bars.map((b) => -b.value));
  const hi = below > 0 && above === 0 ? 0 : niceMax(above);
  const lo = below > 0 ? niceMax(below) : 0;
  const span = hi + lo;
  const n = c.bars.length;
  const slot = width / n;
  const bw = Math.max(6, Math.min(44, slot * 0.62));
                                                                                                    
                                                                                               
  const unitOnce = !!c.unit && c.bars.some((b) => textW(fmt(b.value, c.unit), META, 'mono') > slot - 4);
  if (unitOnce) shapes.push({ t: 'text', x: 0, y: y + 8, text: c.unit!, size: META, fill: k.ink3, face: 'mono' });
  const valueText = (v: number) => (unitOnce ? fmt(v) : fmt(v, c.unit));
                                                                                                
  const top = y + 16 + (unitOnce ? 14 : 0);
  const valueRoom = lo > 0 ? 18 : 0;
  const zero = top + (plotH * hi) / span;
  const base = top + plotH + valueRoom;
                                                                                                   
                                       
  shapes.push({ t: 'path', d: `M0 ${zero.toFixed(1)} H${width}`, stroke: lo > 0 ? k.edge : k.grid, sw: 1 });
                                                                                     
  const stagger = c.bars.some((b) => textW(b.label, LABEL) > slot - 6);
  const lead = leadBar(c);
  c.bars.forEach((b, i) => {
    const h = (Math.abs(b.value) / span) * plotH;
    const x = i * slot + (slot - bw) / 2;
    const on = i === lead;
    const neg = b.value < 0;
    shapes.push({ t: 'rect', x, y: neg ? zero : zero - h, w: bw, h: Math.max(h, 1), r: 3, fill: on ? k.accent : k.quiet });
    shapes.push({ t: 'text', x: x + bw / 2, y: neg ? zero + h + 14 : zero - h - 6, text: valueText(b.value), size: META, fill: on ? k.ink : k.ink2, anchor: 'middle', weight: on ? 500 : undefined, face: 'mono' });
    shapes.push({ t: 'text', x: x + bw / 2, y: base + 18 + (stagger && i % 2 ? 15 : 0), text: b.label, size: LABEL, fill: on ? k.ink : k.ink2, anchor: 'middle', weight: on ? 500 : undefined, face: 'sans' });
  });
  let bottom = base + 24 + (stagger ? 15 : 0);
  if (c.caption) bottom = caption(shapes, c.caption, width, bottom - 4, k.ink2);
  return { width, height: bottom, shapes };
}

function line(c: LineChart, o: Required<Pick<DrawOptions, 'theme'>> & DrawOptions): Drawn {
  const k = INK[o.theme];
                                                                                                    
                                                                   
  const quiet = SERIES_QUIET[o.theme];
  const styleOf = (si: number): { stroke: string; dash?: string } => (si === 0 ? { stroke: k.accent } : quiet[(si - 1) % quiet.length]);
  const colorOf = (si: number) => styleOf(si).stroke;
  const width = Math.min(o.maxWidth ?? 520, 520);
  const shapes: Shape[] = [];
  const y = title(shapes, c.title, width, k.ink, 16);
  const all = c.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
                                                                                             
                      
  const dataLo = Math.min(0, ...all);
  const dataHi = Math.max(...all, dataLo + 1);
  const step = niceMax((dataHi - dataLo) / 4);
  const lo = Math.floor(dataLo / step) * step;
  const hi = Math.ceil(dataHi / step) * step;
                                                                            
  let tickW = 0;
  for (let v = lo; v <= hi + step / 1000; v += step) tickW = Math.max(tickW, textW(fmt(v, c.unit), META, 'mono'));
  const left = Math.max(44, Math.ceil(tickW) + 8);
  const plotW = width - left - 8;
                                                                                                   
                                                                                    
  const axisName = c.series.length === 1 ? c.series[0].name.trim() : '';
  if (axisName) shapes.push({ t: 'text', x: 0, y: y + 12, text: axisName, size: META, fill: k.ink2, face: 'sans' });
  const top = y + 8 + (axisName ? 14 : 0);
  const plotH = 150;
  const xAt = (i: number) => left + (c.x.length > 1 ? (i / (c.x.length - 1)) * plotW : plotW / 2);
  const yAt = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  for (let v = lo; v <= hi + step / 1000; v += step) {
    shapes.push({ t: 'path', d: `M${left} ${yAt(v).toFixed(1)} H${left + plotW}`, stroke: k.grid, sw: 1 });
    shapes.push({ t: 'text', x: left - 6, y: yAt(v) + 4, text: fmt(v, c.unit), size: META, fill: k.ink3, anchor: 'end', face: 'mono' });
  }
                                                                                               
                                                                                               
  for (let si = 0; si < c.series.length; si++) {
    const s = c.series[si];
    const color = colorOf(si);
    let d = '';
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)} `;
      pen = true;
    });
    const dash = styleOf(si).dash;
    shapes.push({ t: 'path', d: d.trim(), stroke: color, sw: si === 0 ? 2.5 : 1.75, ...(dash ? { dash } : {}) });
    const lastI = s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).pop();
    if (lastI !== undefined) {
      const v = s.values[lastI] as number;
      shapes.push({ t: 'circle', cx: xAt(lastI), cy: yAt(v), r: si === 0 ? 3.5 : 3, fill: color });
    }
  }
                                                               
  const n = c.x.length;
  const every = Math.max(1, Math.ceil(n / 6));
                                                                                                  
                                                 
  const lastL = c.x[n - 1] ?? '';
  c.x.forEach((l, i) => {
    const clear = xAt(n - 1) - textW(lastL, META, 'mono') - (xAt(i) + textW(l, META, 'mono') / 2) >= 8;
    if ((i % every === 0 && clear) || i === n - 1) shapes.push({ t: 'text', x: xAt(i), y: top + plotH + 18, text: l, size: META, fill: k.ink3, anchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', face: 'mono' });
  });
  let bottom = top + plotH + 24;
  if (c.series.length > 1) {
    let lx = left;
    c.series.forEach((s, si) => {
                                                                                                    
                                                            
      const sw = styleOf(si);
      if (sw.dash) shapes.push({ t: 'path', d: `M${lx + 0.75} ${bottom + 7.5} H${lx + 12}`, stroke: sw.stroke, sw: 1.5, dash: sw.dash });
      else shapes.push({ t: 'rect', x: lx, y: bottom + 6, w: 12, h: 3, fill: sw.stroke });
      shapes.push({ t: 'text', x: lx + 16, y: bottom + 11, text: s.name, size: LABEL, fill: si === 0 ? k.ink : k.ink2, face: 'sans' });
      lx += 28 + textW(s.name, LABEL);
    });
    bottom += 20;
  }
  if (c.caption) bottom = caption(shapes, c.caption, width, bottom - 4, k.ink2);
  return { width, height: bottom, shapes };
}

                                                      
export function drawChart(chart: Chart, opts: DrawOptions = {}): Drawn {
  const o = { ...opts, theme: opts.theme ?? 'paper' };
  if (chart.kind === 'heatmap') return heatmap(chart, o);
  if (chart.kind === 'bars') return bars(chart, o);
  return line(chart, o);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

                                                                                                  
                                                
export function toSvg(d: Drawn, font = FACES.sans): string {
  const parts = d.shapes.map((s) => {
    if (s.t === 'rect') {
      return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}"${s.r ? ` rx="${n(s.r)}"` : ''} fill="${esc(s.fill)}"${s.stroke ? ` stroke="${esc(s.stroke)}" stroke-width="${n(s.sw ?? 1)}"` : ''}/>`;
    }
    if (s.t === 'text') {
      return `<text x="${n(s.x)}" y="${n(s.y)}" font-size="${n(s.size)}" fill="${esc(s.fill)}"${s.face === 'mono' ? ` font-family="${esc(FACES.mono)}"` : ''}${s.anchor && s.anchor !== 'start' ? ` text-anchor="${s.anchor}"` : ''}${s.weight ? ` font-weight="${s.weight}"` : ''}>${esc(s.text)}</text>`;
    }
    if (s.t === 'path') return `<path d="${esc(s.d)}" stroke="${esc(s.stroke)}" stroke-width="${n(s.sw)}" fill="${esc(s.fill ?? 'none')}"${s.dash ? ` stroke-dasharray="${esc(s.dash)}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
    return `<circle cx="${n(s.cx)}" cy="${n(s.cy)}" r="${n(s.r)}" fill="${esc(s.fill)}"${s.stroke ? ` stroke="${esc(s.stroke)}" stroke-width="${n(s.sw ?? 1)}"` : ''}/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(d.width)}" height="${n(d.height)}" viewBox="0 0 ${n(d.width)} ${n(d.height)}" font-family="${esc(font)}">${parts.join('')}</svg>`;
}
