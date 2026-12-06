                                                                                                                                                                                                                                                            















export type TraceEvent = { t: number; at: number; kind: string; detail?: string };

const KEEP_MS = 60_000;
const KEEP_MAX = 2000;
const FRAME_LIMIT_MS = 50;
const FLIP_WINDOW_MS = 10_000;
const FLIP_CHANGES = 6;
const MENU_IDLE_MS = 60_000;
const SAVE_GAP_MS = 15_000;
const NEAR_CHANGE_MS = 500;
                                                                                                                                                                               


const BEFORE_CHANGE_MS = 100;

export type Saver = (reason: string, trace: string) => Promise<unknown>;

export class FlightTrace {
  private events: TraceEvent[] = [];
  private frames: { t: number; ms: number; what: string }[] = [];
  private animations = new Map<string, number>();
  private raf = 0;
  private lastFrame = 0;
  private flips: number[] = [];
  private menus = new Map<string, number>();
  private lastInput = 0;
  private menuTimer = 0;
  private lastSave = -Infinity;
  private lastChange = -Infinity;
  private longs: { end: number; ms: number }[] = [];
  saves: string[] = [];

  private readonly save: Saver;
  private readonly now: () => number;
  constructor(save: Saver, now: () => number = () => performance.now()) {
    this.save = save;
    this.now = now;
  }

                                                    
  note(kind: string, detail?: string) {
    const t = this.now();
    this.events.push({ t: Math.round(t), at: Date.now(), kind, ...(detail ? { detail } : {}) });
    this.trim(t);
  }

                                                                                                     
  openChanged(open: boolean) {
    this.note(open ? 'open' : 'fold');
    const t = this.now();
    this.lastChange = t;
                                                                                                                                                            


    const late = this.longs.find((l) => t - l.end <= BEFORE_CHANGE_MS);
    if (late) {
      this.longs = [];
      this.slow(late.ms, `a ${Math.round(late.ms)} ms task as the notch ${open ? 'opened' : 'folded'}`);
    }
    this.flips = this.flips.filter((f) => t - f <= FLIP_WINDOW_MS);
    this.flips.push(t);
    if (this.flips.length >= FLIP_CHANGES) {
      this.flips = [];
      this.trigger(`${FLIP_CHANGES / 2} open-and-fold flips inside ${FLIP_WINDOW_MS / 1000} s`);
    }
  }

                                                                                                  
                                                                                               
  animating(what: string, on: boolean) {
    if (on) this.animations.set(what, this.now());
    else this.animations.delete(what);
    this.note(on ? 'anim-start' : 'anim-end', what);
    if (this.animations.size && !this.raf) this.startFrames();
  }

                                                                                      
  menu(name: string, open: boolean) {
    this.note(open ? 'menu-open' : 'menu-close', name);
    if (open) this.menus.set(name, this.now());
    else this.menus.delete(name);
    this.lastInput = this.now();
    if (this.menus.size && !this.menuTimer && typeof window !== 'undefined') this.menuTimer = window.setInterval(() => this.checkMenus(), 5000);
    if (!this.menus.size && this.menuTimer) {
      window.clearInterval(this.menuTimer);
      this.menuTimer = 0;
    }
  }

  input() {
    this.lastInput = this.now();
  }

                                                                                                
                                                                              
  longTask(ms: number) {
    if (ms < FRAME_LIMIT_MS) return;
    const t = this.now();
    if (this.animations.size || t - this.lastChange <= NEAR_CHANGE_MS) {
      this.slow(ms, `a ${Math.round(ms)} ms task during ${[...this.animations.keys()].join('+') || 'an open or fold'}`);
      return;
    }
    this.longs = this.longs.filter((l) => t - l.end <= BEFORE_CHANGE_MS);
    this.longs.push({ end: t, ms });
  }

                                                                        
  hidden() {
    this.lastFrame = 0;
  }

  private slow(ms: number, reason: string) {
    this.note('slow-task', `${Math.round(ms)} ms`);
    this.trigger(reason);
  }

  error(message: string) {
    this.note('error', message.slice(0, 300));
    this.trigger(`an error in the overlay: ${message.slice(0, 80)}`);
  }

                                                         
  frame(ms: number) {
    const what = [...this.animations.keys()].join('+') || 'none';
    const t = this.now();
    this.frames.push({ t: Math.round(t), ms: Math.round(ms * 10) / 10, what });
    if (ms > FRAME_LIMIT_MS && this.animations.size) {
      this.note('slow-frame', `${Math.round(ms)} ms during ${what}`);
      this.trigger(`a ${Math.round(ms)} ms frame during ${what}`);
    }
    this.trim(t);
  }

  checkMenus() {
    const t = this.now();
    for (const [name, since] of this.menus) {
      if (t - since > MENU_IDLE_MS && t - this.lastInput > MENU_IDLE_MS) {
        this.menus.set(name, t);
        this.trigger(`the ${name} menu open over a minute with no input`);
      }
    }
  }

  dump(): string {
    this.trim(this.now());
    return JSON.stringify({ v: 1, at: Date.now(), events: this.events, frames: this.frames, animating: [...this.animations.keys()], menus: [...this.menus.keys()] });
  }

  private trigger(reason: string) {
    const t = this.now();
    if (t - this.lastSave < SAVE_GAP_MS) return;
    this.lastSave = t;
    this.saves.push(reason);
    this.note('auto-save', reason);
    void this.save(reason, this.dump()).catch(() => {});
  }

  private startFrames() {
    if (typeof requestAnimationFrame === 'undefined') return;
    this.lastFrame = 0;
    const step = (ts: number) => {
      if (typeof document !== 'undefined' && document.hidden) this.lastFrame = 0;
      else if (this.lastFrame) this.frame(ts - this.lastFrame);
      this.lastFrame = ts;
      if (this.animations.size) this.raf = requestAnimationFrame(step);
      else {
        this.raf = 0;
        this.lastFrame = 0;
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  private trim(t: number) {
    const cut = t - KEEP_MS;
    while (this.events.length && (this.events[0].t < cut || this.events.length > KEEP_MAX)) this.events.shift();
    while (this.frames.length && (this.frames[0].t < cut || this.frames.length > KEEP_MAX)) this.frames.shift();
  }
}

let shared: FlightTrace | null = null;

                                                                               
export function flightTrace(): FlightTrace | null {
  return shared;
}

                                                                                           
export function installFlightTrace(save: Saver): FlightTrace {
  if (shared) return shared;
  const ft = new FlightTrace(save);
  shared = ft;
  const onInput = () => ft.input();
  window.addEventListener('pointerdown', onInput, true);
  window.addEventListener('keydown', onInput, true);
  window.addEventListener('wheel', onInput, { capture: true, passive: true });
                                                                                      
  window.addEventListener('pointermove', onInput, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => ft.hidden());
                                                                                             
                                                                              
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) ft.longTask(e.duration);
    }).observe({ type: 'longtask', buffered: false });
  } catch {
                                                                                                
  }
  window.addEventListener('error', (e) => ft.error(String(e.message || e.error || 'error')));
  window.addEventListener('unhandledrejection', (e) => ft.error(`unhandled rejection: ${String((e.reason as Error)?.message ?? e.reason)}`));
  (globalThis as { wrenFlightTrace?: () => string }).wrenFlightTrace = () => ft.dump();
  return ft;
}
