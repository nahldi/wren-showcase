                                                                                             
  
                                                                                               
                                                                                              
                                                                                          
                                                                                       
                                                                            
import type { LessonMeta } from '@shared/ipc';
import type { Mark } from './marks';

                                                                                         
export const LESSON_V = 1;
                                                                                              
                                                                                           
                                                            
export const MAX_MARKS = 120;
export const MAX_LINES = 80;

export type TimedMark = { at_ms: number; mark: Mark };
export type TimedLine = { at_ms: number; text: string };
export type Screen = { w: number; h: number; scale: number };
export type LessonRecord = {
  v: number;
  id: string;
  title: string;
  created_at: string;
  duration_ms: number;
  process: string;
  window_title: string;
  screen: Screen;
  marks: { at_ms: number; mark: unknown }[];
  narration: TimedLine[];
};
export type { LessonMeta };

                                                                                     
export class Recorder {
  readonly marks: TimedMark[] = [];
  readonly lines: TimedLine[] = [];
  private readonly t0: number;
  private readonly now: () => number;
  constructor(now: () => number = () => performance.now()) {
    this.now = now;
    this.t0 = now();
  }
  private at(): number {
    return Math.max(0, Math.round(this.now() - this.t0));
  }
                                                                                        
                             
  dropped = 0;
                                                                
  mark(m: Mark) {
    if (m.kind === 'miss' || m.kind === 'clear') return;
    if (this.marks.length >= MAX_MARKS) {
      this.dropped++;
      return;
    }
    this.marks.push({ at_ms: this.at(), mark: m });
  }
                                           
  line(text: string) {
    const t = text.trim();
    if (!t) return;
    if (this.lines.length >= MAX_LINES) {
      this.dropped++;
      return;
    }
    this.lines.push({ at_ms: this.at(), text: t });
  }
  get count(): number {
    return this.marks.length;
  }
  finish(): { marks: TimedMark[]; narration: TimedLine[]; durationMs: number } {
    const last = Math.max(0, ...this.marks.map((m) => m.at_ms), ...this.lines.map((l) => l.at_ms));
    return { marks: this.marks.slice(), narration: this.lines.slice(), durationMs: Math.max(this.at(), last) };
  }
}

                                                                                              
                                                                                            
export function scaleMark(m: Mark, sx: number, sy: number): Mark {
  const r = (v: number, s: number) => Math.round(v * s * 10) / 10;
  switch (m.kind) {
    case 'point':
    case 'num':
    case 'check':
    case 'cross':
    case 'note':
      return { ...m, x: r(m.x, sx), y: r(m.y, sy) };
    case 'ring':
    case 'frame':
    case 'spotlight':
      return { ...m, x: r(m.x, sx), y: r(m.y, sy), w: r(m.w, sx), h: r(m.h, sy) };
    case 'underline':
    case 'strike':
      return { ...m, x: r(m.x, sx), y: r(m.y, sy), w: r(m.w, sx) };
    case 'arrow':
      return { ...m, x1: r(m.x1, sx), y1: r(m.y1, sy), x2: r(m.x2, sx), y2: r(m.y2, sy) };
    case 'sheet': {
      const { box: _box, ...rest } = m;
      return rest as Mark;
    }
    default:
      return m;
  }
}

export type ReplayStep = { at_ms: number } & ({ kind: 'mark'; mark: Mark } | { kind: 'say'; text: string });
export type ReplayPlan = {
  steps: ReplayStep[];
  durationMs: number;
                                                                  
  scaled: boolean;
                                                                   
  otherApp: boolean;
                                                                                         
  note: string;
                                                                 
  skipped: number;
};

const KINDS = new Set(['point', 'ring', 'underline', 'num', 'frame', 'arrow', 'note', 'spotlight', 'check', 'cross', 'strike', 'sheet', 'sheetClose', 'shape', 'line', 'text', 'dot']);

function readable(x: unknown): x is Mark {
  return !!x && typeof x === 'object' && typeof (x as { kind?: unknown }).kind === 'string' && KINDS.has((x as { kind: string }).kind);
}

                                                                                            
export function planReplay(lesson: LessonRecord, now: { screen: Screen; process: string }): ReplayPlan {
  const sw = lesson.screen?.w || now.screen.w;
  const sh = lesson.screen?.h || now.screen.h;
  const sx = now.screen.w / sw;
  const sy = now.screen.h / sh;
  const scaled = Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001;
  const otherApp = !!lesson.process && !!now.process && lesson.process.toLowerCase() !== now.process.toLowerCase();
  const steps: ReplayStep[] = [];
  let skipped = 0;
  for (const m of lesson.marks ?? []) {
    if (!readable(m.mark)) {
      skipped++;
      continue;
    }
    steps.push({ at_ms: Math.max(0, m.at_ms | 0), kind: 'mark', mark: scaled ? scaleMark(m.mark, sx, sy) : m.mark });
  }
  for (const l of lesson.narration ?? []) {
    if (typeof l.text === 'string' && l.text.trim()) steps.push({ at_ms: Math.max(0, l.at_ms | 0), kind: 'say', text: l.text.trim() });
  }
  steps.sort((a, b) => a.at_ms - b.at_ms);
  const parts: string[] = [];
  if (otherApp) parts.push(`This was drawn over ${lesson.window_title || lesson.process}. Open it first, or replay anyway.`);
  if (scaled) parts.push(`Drawn on a ${sw} by ${sh} screen at ${Math.round((lesson.screen?.scale || 1) * 100)} percent, scaled to this one.`);
  if (skipped) parts.push(`${skipped} of the marks were saved in a shape this version cannot draw.`);
  const last = steps.length ? steps[steps.length - 1].at_ms : 0;
  return { steps, durationMs: Math.max(lesson.duration_ms | 0, last), scaled, otherApp, note: parts.join(' '), skipped };
}

export type ReplayIo = { mark: (m: Mark) => void; say: (text: string) => void; done: () => void };
type Timers = { set: (f: () => void, ms: number) => number; clear: (id: number) => void };

                                                                                               
                                                                                 
  
                                                                                          
                                                                                            
                                                                            
export function runReplay(plan: ReplayPlan, io: ReplayIo, timers: Timers = { set: (f, ms) => window.setTimeout(f, ms), clear: (id) => window.clearTimeout(id) }): () => void {
  const steps = plan.steps;
  let live = true;
  let pending: number | null = null;
  let i = 0;
  let at = 0;
  const arm = () => {
    if (!live) return;
    if (i >= steps.length) {
      const tail = steps.length ? 1200 : 0;
      pending = timers.set(() => {
        pending = null;
        if (!live) return;
        live = false;
        io.done();
      }, tail);
      return;
    }
    const next = steps[i].at_ms;
    pending = timers.set(() => {
      pending = null;
      if (!live) return;
      at = next;
                                                                                   
      while (i < steps.length && steps[i].at_ms <= at) {
        const s = steps[i++];
        if (s.kind === 'mark') io.mark(s.mark);
        else io.say(s.text);
      }
      arm();
    }, Math.max(0, next - at));
  };
  arm();
  return () => {
    if (!live) return;
    live = false;
    if (pending !== null) timers.clear(pending);
    pending = null;
  };
}

                                                                                             
                                                                                           
                                                                                             
export function isAbsent(err: unknown): boolean {
  const s = String((err as { message?: unknown })?.message ?? err ?? '');
  return /\bos error (2|3)\b/.test(s) || /\bnot found\b/i.test(s);
}

                                                                         
export function errorLine(err: unknown): string {
  const s = String((err as { message?: unknown })?.message ?? err ?? 'unknown error').trim();
  return s.length > 160 ? `${s.slice(0, 159)}…` : s;
}

                                                                      
export function whenLabel(createdAt: string, now: number = Date.now()): string {
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  return new Date(t).toLocaleDateString();
}

                                                                      
export function lessonTitle(question: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  return q.length > 80 ? `${q.slice(0, 79).trimEnd()}…` : q || 'Untitled drawing';
}
