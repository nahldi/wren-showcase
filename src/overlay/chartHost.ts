                                                                                     
                                                                                                   
                                                                                        
  
                                                                                                   
                                                                                
  
                                                                                         
                                                                                                   
                                                 
import type { ChartCardHandle } from '../charts/card';
import { BAR_H, frameVisual, type Frame } from './visualFrame';
import { fitSpot, type Spot } from './visualspot';

                                                                 
export type ChartBox = { x: number; y: number; w: number; h: number };

                                                                                                     
export type ChartPlacer = (w: number, h: number) => ChartBox;

export type ChartHooks = {
                                           
  onDrag?: (on: boolean) => void;
                                                                                                   
  onPlaced?: (at: Spot | null) => void;
                                                                      
  kept?: () => Spot | null;
};

export class ChartHost {
  private el: HTMLDivElement | null = null;
  private frame: Frame | null = null;
  private handle: ChartCardHandle | null = null;
  private id = '';
                                                                                               
                                                                                  
  private gen = 0;
  box: ChartBox | null = null;

  constructor(
    private readonly onBox: (box: ChartBox | null) => void,
    private readonly log: (line: string) => void,
    private readonly hooks: ChartHooks = {},
  ) {}

                                                                                 
  bar(): ChartBox | null {
    if (!this.box) return null;
                                                                                                               
                                                                                   
    const r = this.frame?.bar.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: this.box.x, y: this.box.y, w: this.box.w, h: BAR_H };
  }

                                                                                                
                                                                                               
  async show(id: string, spec: unknown, place: ChartPlacer, theme: 'paper' | 'dark' = 'paper'): Promise<boolean> {
    this.dispose('a new chart started');
    const mine = ++this.gen;
    this.id = id;
    const t0 = performance.now();
    let mod: typeof import('../charts/card');
    try {
      mod = await import('../charts/card');
    } catch (e) {
      this.log(`chart ${id}: the card could not load: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
      return false;
    }
    if (this.gen !== mine) return false;
    const el = document.createElement('div');
    el.className = 'chart-card-host';
                                                                                                    
    Object.assign(el.style, { position: 'fixed', left: '-10000px', top: '0px', pointerEvents: 'none', zIndex: '40', visibility: 'hidden' });
    const body = document.createElement('div');
    body.className = 'chart-card-body';
    Object.assign(body.style, { position: 'absolute', left: '0', top: `${BAR_H}px` });
    el.appendChild(body);
    document.body.appendChild(el);
                                                                                          
    const look = { theme, pad: 20, maxWidth: 440 };
    const h = mod.mountChartCard(body, spec, { ...look, build: false });
    if (!h.ok) {
      el.remove();
      if (this.id === id) this.id = '';
      this.log(`chart ${id}: nothing drawn: ${JSON.stringify(h.reasons).slice(0, 300)}`);
      return false;
    }
    const w = h.width;
    const ht = h.height;
    h.dispose();
    const win = { w, h: ht + BAR_H };
    const screen = () => ({ w: window.innerWidth, h: window.innerHeight });
    const kept = this.hooks.kept?.() ?? null;
    const auto = () => {
      const b = place(win.w, win.h);
      return { x: Math.round(b.x), y: Math.round(b.y), ...win };
    };
    const box: ChartBox = kept ? { ...fitSpot(kept, win, screen(), BAR_H), ...win } : auto();
    Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${win.w}px`, height: `${win.h}px`, visibility: 'visible' });
    Object.assign(body.style, { width: `${w}px`, height: `${ht}px` });
                                                                                                     
    const shown = mod.mountChartCard(body, spec, look);
    const moveTo = (at: Spot) => {
      if (!this.box || this.el !== el) return;
      this.box = { ...this.box, x: at.x, y: at.y };
      el.style.left = `${at.x}px`;
      el.style.top = `${at.y}px`;
    };
                                                                                        
                                                      
    this.refitNow = (keptNow) => {
      if (!this.box || this.el !== el) return;
      const at = fitSpot(keptNow ?? { x: this.box.x, y: this.box.y }, win, screen(), BAR_H);
      if (at.x === this.box.x && at.y === this.box.y) return;
      moveTo(at);
      this.onBox(this.box);
    };
    this.frame = frameVisual(el, {
                                                                                                                                                                                 




      title: 'Chart',
      window: () => win,
      screen,
      at: () => ({ x: this.box?.x ?? box.x, y: this.box?.y ?? box.y }),
      onDrag: (on) => this.hooks.onDrag?.(on),
      onMove: (at, done) => {
        if (this.gen !== mine) return;
        moveTo(at);
        if (!done) return;
        this.log(`chart ${id}: moved to ${at.x},${at.y}`);
        this.onBox(this.box);
        this.hooks.onPlaced?.(at);
      },
      onClose: () => {
        if (this.gen === mine) this.dispose('closed from its bar');
      },
      onReset: () => {
        if (this.gen !== mine) return;
        this.hooks.onPlaced?.(null);
        const b = auto();
        moveTo({ x: b.x, y: b.y });
        this.log(`chart ${id}: put back at ${b.x},${b.y}`);
        this.onBox(this.box);
      },
    });
                                                                                 
    this.frame.bar.dataset.kind = 'chart';
    this.el = el;
    this.handle = shown;
    this.box = box;
    this.onBox(box);
    this.log(`chart ${id}: "${shown.title.slice(0, 80)}" placed at ${box.x},${box.y} size ${win.w}x${win.h}, ${Math.round(performance.now() - t0)} ms after the event`);
    return true;
  }

  private refitNow: ((kept: Spot | null) => void) | null = null;
                                                                                          
  refit(kept: Spot | null) {
    this.refitNow?.(kept);
  }

                                                                             
  cancelDrag() {
    this.frame?.cancel();
  }

  dispose(why = 'cleared') {
    this.gen++;
    this.refitNow = null;
    if (this.id && this.el) this.log(`chart ${this.id}: disposed: ${why}`);
    try {
      this.handle?.dispose();
    } catch {
                                                                        
    }
    this.handle = null;
    this.frame?.dispose();
    this.frame = null;
    this.el?.remove();
    this.el = null;
    this.id = '';
    if (this.box) {
      this.box = null;
      this.onBox(null);
    }
  }
}
