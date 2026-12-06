                                                                                                                                                                                                                                                                                         
  
                                                                                                                            







export type Ramp = 'accent' | 'violet' | 'green' | 'blue' | 'orange';
export type Theme = 'paper' | 'dark';

export interface HeatmapChart {
  kind: 'heatmap';
  title?: string;
                                                                                             
                                
  rows?: number;
  cols?: number;
                                                                                                  
                                                                                               
                                                                                  
  values?: (number | null)[] | (number | null)[][];
  colLabels?: { at: number; text: string }[];
  rowLabels?: string[];
                                                                                           
  days?: { start: string; values: (number | null)[] };
                                                         
  levels?: number;
  ramp?: Ramp | string[];
                                                                                          
                                                                                           
  scale?: 'linear' | 'rank';
  caption?: string;
  legend?: boolean;
}

export interface BarsChart {
  kind: 'bars';
  title?: string;
  bars: { label: string; value: number }[];
  unit?: string;
                                                                                  
  highlight?: number;
  caption?: string;
}

export interface LineChart {
  kind: 'line';
  title?: string;
  x: string[];
  series: { name: string; values: (number | null)[] }[];
  unit?: string;
  caption?: string;
}

export type Chart = HeatmapChart | BarsChart | LineChart;

export interface Reason {
  path: string;
  message: string;
}
export type Checked = { ok: true; chart: Chart } | { ok: false; count: number; reasons: Reason[] };

export const CHART_LIMITS = { cells: 1200, rows: 14, cols: 80, bars: 24, points: 120, series: 4, text: 48, title: 80, days: 800 } as const;

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// eslint-disable-next-line no-control-regex
const BAD_TEXT = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;
const KEYS: Record<Chart['kind'], Set<string>> = {
  heatmap: new Set(['kind', 'title', 'rows', 'cols', 'values', 'colLabels', 'rowLabels', 'days', 'levels', 'ramp', 'scale', 'caption', 'legend']),
  bars: new Set(['kind', 'title', 'bars', 'unit', 'highlight', 'caption']),
  line: new Set(['kind', 'title', 'x', 'series', 'unit', 'caption']),
};

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function validateChart(input: unknown): Checked {
  const reasons: Reason[] = [];
  const bad = (path: string, message: string) => reasons.push({ path, message });
  const text = (v: unknown, path: string, max: number) => {
    if (typeof v !== 'string') bad(path, 'must be text');
    else if ([...v].length > max) bad(path, `over ${max} characters`);
    else if (BAD_TEXT.test(v)) bad(path, 'holds a control character');
  };
  if (!isObj(input)) return { ok: false, count: 1, reasons: [{ path: 'chart', message: 'a chart must be an object' }] };
  const kind = input.kind;
  if (kind !== 'heatmap' && kind !== 'bars' && kind !== 'line') {
    return { ok: false, count: 1, reasons: [{ path: 'chart.kind', message: 'kind must be heatmap, bars or line' }] };
  }
  for (const k of Object.keys(input)) if (!KEYS[kind].has(k)) bad(`chart.${k}`, `unknown field "${k}"`);
  if ('title' in input) text(input.title, 'chart.title', CHART_LIMITS.title);
  if ('caption' in input) text(input.caption, 'chart.caption', CHART_LIMITS.title);

  if (kind === 'heatmap') {
    const hasGrid = 'values' in input;
    const hasDays = 'days' in input;
    if (hasGrid === hasDays) bad('chart', 'a heatmap gives either values (with rows) or days');
    if (hasGrid) {
      const rows = input.rows;
      if (!isNum(rows) || !Number.isInteger(rows) || rows < 1 || rows > CHART_LIMITS.rows) bad('chart.rows', `rows must be 1 to ${CHART_LIMITS.rows}`);
      const raw = input.values;
      const nested = Array.isArray(raw) && raw.length > 0 && raw.every((c) => Array.isArray(c));
      if (nested) {
        if (raw.length > CHART_LIMITS.cols) bad('chart.values', `more than ${CHART_LIMITS.cols} columns`);
        (raw as unknown[][]).forEach((col, i) => {
          if (isNum(rows) && col.length > rows) bad(`chart.values[${i}]`, `a column holds at most rows (${rows}) cells, this one has ${col.length}`);
        });
        if ('cols' in input && (!isNum(input.cols) || input.cols !== raw.length)) bad('chart.cols', 'cols must be the number of columns given');
      }
      const vals = nested ? (raw as unknown[][]).flat() : raw;
                                                                                             
                                                                                                           
                                                          
      if (!Array.isArray(vals) || vals.length === 0 || vals.length > CHART_LIMITS.cells) bad('chart.values', `values must be 1 to ${CHART_LIMITS.cells} numbers`);
      else if (nested) {
        vals.forEach((v, i) => {
          if (v !== null && !isNum(v)) bad(`chart.values[${i}]`, 'must be a number or null');
        });
      } else {
        vals.forEach((v, i) => {
          if (v !== null && !isNum(v)) bad(`chart.values[${i}]`, 'must be a number or null');
        });
        if (isNum(rows) && rows >= 1 && Math.ceil(vals.length / rows) > CHART_LIMITS.cols) bad('chart.values', `more than ${CHART_LIMITS.cols} columns`);
        if ('cols' in input && (!isNum(input.cols) || !isNum(rows) || input.cols * rows < vals.length)) bad('chart.cols', 'cols times rows must hold every value');
      }
      if ('colLabels' in input) {
        const cl = input.colLabels;
        if (!Array.isArray(cl) || cl.length > CHART_LIMITS.cols) bad('chart.colLabels', 'must be a list of { at, text }');
        else cl.forEach((l, i) => {
          if (!isObj(l) || !isNum(l.at) || !Number.isInteger(l.at) || l.at < 0) bad(`chart.colLabels[${i}]`, 'needs a whole column number at');
          else text(l.text, `chart.colLabels[${i}].text`, CHART_LIMITS.text);
        });
      }
      if ('rowLabels' in input) {
        const rl = input.rowLabels;
        if (!Array.isArray(rl) || (isNum(rows) && rl.length > rows)) bad('chart.rowLabels', 'one label a row at most');
        else rl.forEach((l, i) => text(l, `chart.rowLabels[${i}]`, CHART_LIMITS.text));
      }
    }
    if (hasDays) {
      const d = input.days;
      if (!isObj(d)) bad('chart.days', 'days must be { start, values }');
      else {
        const m = typeof d.start === 'string' ? DATE.exec(d.start) : null;
        const ok = m && !Number.isNaN(Date.UTC(+m[1], +m[2] - 1, +m[3])) && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31;
        if (!ok) bad('chart.days.start', 'start must be a date, YYYY-MM-DD');
        const vals = d.values;
        if (!Array.isArray(vals) || vals.length === 0 || vals.length > CHART_LIMITS.days) bad('chart.days.values', `values must be 1 to ${CHART_LIMITS.days} days`);
        else vals.forEach((v, i) => {
          if (v !== null && !isNum(v)) bad(`chart.days.values[${i}]`, 'must be a number or null');
        });
      }
    }
    if ('levels' in input && (!isNum(input.levels) || !Number.isInteger(input.levels) || input.levels < 2 || input.levels > 9)) bad('chart.levels', 'levels must be 2 to 9');
    if ('scale' in input && input.scale !== 'linear' && input.scale !== 'rank') bad('chart.scale', 'scale must be linear or rank');
    if ('legend' in input && typeof input.legend !== 'boolean') bad('chart.legend', 'legend must be true or false');
    if ('ramp' in input) {
      const r = input.ramp;
      const levels = isNum(input.levels) ? input.levels : 5;
      if (typeof r === 'string') {
        if (!(r in RAMPS.paper)) bad('chart.ramp', 'ramp must be accent, violet, green, blue, orange or a list of colours');
      } else if (!Array.isArray(r) || r.length !== levels || !r.every((c) => typeof c === 'string' && HEX.test(c))) {
        bad('chart.ramp', `a ramp list needs ${levels} colours, #rgb or #rrggbb`);
      }
    }
  }

  if (kind === 'bars') {
    const bars = input.bars;
    if (!Array.isArray(bars) || bars.length === 0 || bars.length > CHART_LIMITS.bars) bad('chart.bars', `bars must be 1 to ${CHART_LIMITS.bars}`);
    else bars.forEach((b, i) => {
      if (!isObj(b)) return bad(`chart.bars[${i}]`, 'a bar is { label, value }');
      text(b.label, `chart.bars[${i}].label`, CHART_LIMITS.text);
                                                                                                
      if (!isNum(b.value)) bad(`chart.bars[${i}].value`, 'must be a number');
    });
    if ('unit' in input) text(input.unit, 'chart.unit', 12);
    if ('highlight' in input) {
      const h = input.highlight;
      if (!isNum(h) || !Number.isInteger(h) || h < 0 || !Array.isArray(bars) || h >= bars.length) bad('chart.highlight', 'highlight must be the index of a bar');
    }
  }

  if (kind === 'line') {
    const x = input.x;
    if (!Array.isArray(x) || x.length < 2 || x.length > CHART_LIMITS.points) bad('chart.x', `x must be 2 to ${CHART_LIMITS.points} labels`);
    else x.forEach((l, i) => text(l, `chart.x[${i}]`, CHART_LIMITS.text));
    const series = input.series;
    if (!Array.isArray(series) || series.length === 0 || series.length > CHART_LIMITS.series) bad('chart.series', `series must be 1 to ${CHART_LIMITS.series}`);
    else series.forEach((s, i) => {
      if (!isObj(s)) return bad(`chart.series[${i}]`, 'a series is { name, values }');
      text(s.name, `chart.series[${i}].name`, CHART_LIMITS.text);
      const v = s.values;
      if (!Array.isArray(v) || !Array.isArray(x) || v.length !== x.length) bad(`chart.series[${i}].values`, 'one value for each x');
      else v.forEach((n, k) => {
        if (n !== null && !isNum(n)) bad(`chart.series[${i}].values[${k}]`, 'must be a number or null');
      });
    });
    if ('unit' in input) text(input.unit, 'chart.unit', 12);
  }

  if (reasons.length) return { ok: false, count: reasons.length, reasons };
  return { ok: true, chart: input as unknown as Chart };
}

                   

   
                                                                                                                                                               
   
export const RAMPS: Record<Theme, Record<Ramp, string[]>> = {
                                                                                                
                                                                                                  
                                                                                 
  dark: {
    accent: ['#30302d', '#5e5328', '#97801f', '#d0aa1c', '#ffd426'],
    violet: ['#5a5b5b', '#7443bc', '#be6bff', '#ff8fff', '#ffffff'],
    green: ['#4a4d4b', '#1f6b3a', '#2f9e55', '#57d37e', '#b9f5c9'],
    blue: ['#4a4c50', '#22508f', '#3478d6', '#6aa8ff', '#cfe3ff'],
    orange: ['#504c48', '#8a4a17', '#c96a1e', '#f29a45', '#ffd8a8'],
  },
  paper: {
    accent: ['#ecebe6', '#e2d29a', '#c9a93f', '#9c7c0e', '#735700'],
    violet: ['#e7e1d5', '#d3c3f4', '#a585e8', '#7a48cf', '#4c2296'],
    green: ['#e7e1d5', '#c6e6cf', '#86c79b', '#3f9a5d', '#1e6337'],
    blue: ['#e7e1d5', '#c8dbf1', '#86afe0', '#3f78c4', '#1f4a8a'],
    orange: ['#e7e1d5', '#f7d9b8', '#eda766', '#d2741f', '#8d4510'],
  },
};

                                                         
function resample(ramp: string[], n: number): string[] {
  if (n === ramp.length) return ramp.slice();
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (ramp.length - 1);
    out.push(ramp[Math.round(t)]);
  }
  return out;
}

export function rampFor(chart: HeatmapChart, theme: Theme): string[] {
  const levels = chart.levels ?? 5;
  if (Array.isArray(chart.ramp)) return chart.ramp.slice();
  return resample(RAMPS[theme][chart.ramp ?? 'accent'], levels);
}

                                                                                       
export function levelsOf(values: (number | null)[], levels: number, scale: 'linear' | 'rank' = 'rank'): (number | null)[] {
  const busy = values.filter((v): v is number => v !== null && v > 0);
  if (!busy.length) return values.map((v) => (v === null ? null : 0));
  const steps = levels - 1;
  if (scale === 'linear') {
    const max = Math.max(...busy);
    return values.map((v) => (v === null ? null : v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * steps))));
  }
  const sorted = busy.slice().sort((a, b) => a - b);
                                                                                                   
  const rankOf = (v: number) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo / sorted.length;
  };
  return values.map((v) => (v === null ? null : v <= 0 ? 0 : Math.min(steps, 1 + Math.floor(rankOf(v) * steps))));
}

                                                                                                
                                                                                           
export const DIVERGING: Record<Theme, { cool: string[]; warm: string[] }> = {
  dark: { cool: ['#cfe3ff', '#6aa8ff', '#3478d6', '#22508f'], warm: ['#8a4a17', '#c96a1e', '#f29a45', '#ffd8a8'] },
  paper: { cool: ['#1f4a8a', '#3f78c4', '#86afe0', '#c8dbf1'], warm: ['#f7d9b8', '#eda766', '#d2741f', '#8d4510'] },
};

                                                                      
export function isDiverging(values: (number | null)[]): boolean {
  return values.some((v) => v !== null && v < 0);
}

                                                                                                
export function divergingSide(levels: number): number {
  return Math.max(1, Math.min(4, Math.floor(levels / 2)));
}

   
                                                                                                 
                                                                                                   
                                                            
   
export function divergingOf(values: (number | null)[], k: number): (number | null)[] {
  const big = Math.max(0, ...values.map((v) => (v === null ? 0 : Math.abs(v))));
  if (big === 0) return values.map((v) => (v === null ? null : 0));
  return values.map((v) => (v === null ? null : v === 0 ? 0 : Math.sign(v) * Math.min(k, Math.max(1, Math.ceil((Math.abs(v) / big) * k)))));
}

                                                                                                   
                                                           
export function divergingRamp(chart: HeatmapChart, theme: Theme, k: number): string[] {
  if (Array.isArray(chart.ramp) && chart.ramp.length === 2 * k + 1) return chart.ramp.slice();
  const d = DIVERGING[theme];
  const pick = (r: string[], n: number) => (n >= r.length ? r.slice() : Array.from({ length: n }, (_, i) => r[Math.round((i / Math.max(1, n - 1)) * (r.length - 1))]));
                                                                                                 
  const cool = k === 1 ? [d.cool[theme === 'paper' ? 1 : 2]] : pick(d.cool, k);
  const warm = k === 1 ? [d.warm[2]] : pick(d.warm, k);
  return [...cool, RAMPS[theme].accent[0], ...warm];
}

                                                                                              
export function flatValues(values: HeatmapChart['values'], rows: number): (number | null)[] {
  const v = values ?? [];
  if (!v.length || !Array.isArray(v[0])) return (v as (number | null)[]).slice();
  const out: (number | null)[] = [];
  for (const col of v as (number | null)[][]) for (let r = 0; r < rows; r++) out.push(r < col.length ? col[r] : null);
  return out;
}

                                

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

                                                                                             
                                                                                              
                           
export function daysToGrid(start: string, values: (number | null)[]): { rows: 7; cols: number; values: (number | null)[]; colLabels: { at: number; text: string }[] } {
  const m = DATE.exec(start)!;
  const t0 = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const lead = new Date(t0).getUTCDay();
  const total = lead + values.length;
  const cols = Math.ceil(total / 7);
  const grid: (number | null)[] = new Array(cols * 7).fill(null);
  values.forEach((v, i) => {
    grid[lead + i] = v;
  });
  const colLabels: { at: number; text: string }[] = [];
  let lastMonth = -1;
  for (let i = 0; i < values.length; i++) {
    const d = new Date(t0 + i * 86400000);
    const mo = d.getUTCMonth();
    if (mo !== lastMonth) {
      const col = Math.floor((lead + i) / 7);
                                                                                              
      const at = d.getUTCDay() > 3 && i > 0 ? col + 1 : col;
      if (!colLabels.length || at - colLabels[colLabels.length - 1].at >= 3) colLabels.push({ at, text: MONTHS[mo] });
      lastMonth = mo;
    }
  }
  return { rows: 7, cols, values: grid, colLabels };
}
