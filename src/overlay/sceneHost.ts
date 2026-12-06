                                                                                     
                                                                                               
                                                                                   
  
                                                                                                 
                                                                                                 
                                                                                          
  
                                                                                         
                                                 
import type { StreamHandle } from '../scene3d/render';
import { drawnOut } from './scenepick';
import { BAR_H, frameVisual, type Frame } from './visualFrame';
import { fitSpot, type Spot } from './visualspot';

                                                                  
export type SceneBox = { x: number; y: number; w: number; h: number };

   
                                       
   
export const SCENE_W = 560;
export const SCENE_H = 420;
                                                                                                 
                                                                              
export const SCENE_W_LARGE = 720;
export const SCENE_H_LARGE = 540;

                                                                                               
                                                                                                
                           
export function sceneWin(screen: { w: number; h: number }): { w: number; h: number } {
  const large = screen.w >= 1600 && screen.h >= 900;
  return { w: large ? SCENE_W_LARGE : SCENE_W, h: (large ? SCENE_H_LARGE : SCENE_H) + BAR_H };
}

                                                                                                   
export type SceneHooks = {
  onBox: (box: SceneBox | null) => void;
  log: (line: string) => void;
  onFirstPart?: () => void;
                                                                                                
  onPick?: (name: string, title: string, from: 'pill' | 'model') => void;
                                           
  onDrag?: (on: boolean) => void;
                                                                                                
                                                 
  onPlaced?: (at: Spot | null) => void;
                                                                                               
  autoPlace?: () => SceneBox;
  screen?: () => { w: number; h: number };
};

                                                                                                 
                                                                                       
const NAMES_KEY = 'wren.visual.names';
function loadNames(): boolean {
  try {
    return localStorage.getItem(NAMES_KEY) === 'on';
  } catch {
    return false;
  }
}
function saveNames(on: boolean) {
  try {
    localStorage.setItem(NAMES_KEY, on ? 'on' : 'off');
  } catch {
                                                                        
  }
}

export class SceneHost {
  private el: HTMLDivElement | null = null;
  private frame: Frame | null = null;
                                                                                       
  private namesOn = loadNames();
  private handle: StreamHandle | null = null;
  private pending: string[] = [];
  private ended = false;
  private id = '';
  private t0 = 0;
                                                                        
  private lastLineAt = 0;
                                                                                       
  private title = '';
                                                                                                  
  private names: string[] = [];
  box: SceneBox | null = null;

  constructor(private readonly hooks: SceneHooks) {}

                                                                                         
  about(): { title: string; parts: string[] } {
    return { title: this.title, parts: [...this.names] };
  }

                                                                                                
                                                                          
  start(id: string, box: SceneBox, backdrop: 'light' | 'dark', title = '') {
    this.dispose('a new scene started');
    const { log } = this.hooks;
    this.id = id;
    this.box = box;
    this.ended = false;
    this.pending = [];
    this.title = title;
    this.names = [];
    this.t0 = performance.now();
    this.lastLineAt = this.t0;
    const el = document.createElement('div');
    el.className = 'scene3d-host';
    Object.assign(el.style, {
      position: 'fixed',
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.w}px`,
      height: `${box.h}px`,
      pointerEvents: 'auto',
      zIndex: '40',
    });
    const body = document.createElement('div');
    body.className = 'scene3d-body';
    Object.assign(body.style, { position: 'absolute', left: '0', top: `${BAR_H}px`, width: `${box.w}px`, height: `${box.h - BAR_H}px` });
    el.appendChild(body);
    document.body.appendChild(el);
    this.el = el;
    this.frame = frameVisual(el, {
      title: title || '3D model',
      window: () => ({ w: box.w, h: box.h }),
      screen: () => this.hooks.screen?.() ?? { w: window.innerWidth, h: window.innerHeight },
      at: () => ({ x: this.box?.x ?? box.x, y: this.box?.y ?? box.y }),
      onDrag: (on) => this.hooks.onDrag?.(on),
      onMove: (at, done) => {
        if (this.id !== id) return;
        this.moveTo(at);
        if (!done) return;
        log(`scene ${id}: moved to ${at.x},${at.y}`);
        this.hooks.onBox(this.box);
        this.hooks.onPlaced?.(at);
      },
                                                                                    
                              
      names: {
        on: this.namesOn,
        set: (on) => {
          this.namesOn = on;
          saveNames(on);
          this.handle?.setNames(on);
          log(`scene ${id}: part names ${on ? 'shown' : 'hidden'}`);
        },
      },
      onClose: () => {
        if (this.id === id) this.dispose('closed from its bar');
      },
      onReset: () => {
        if (this.id !== id || !this.hooks.autoPlace) return;
        this.hooks.onPlaced?.(null);
        const b = this.hooks.autoPlace();
        this.moveTo({ x: Math.round(b.x), y: Math.round(b.y) });
        log(`scene ${id}: put back at ${Math.round(b.x)},${Math.round(b.y)}`);
        this.hooks.onBox(this.box);
      },
    });
    this.hooks.onBox(box);
    void Promise.all([import('three'), import('three/examples/jsm/environments/RoomEnvironment.js'), import('../scene3d/render')])
      .then(([THREE, env, render]) => {
        if (this.id !== id || !this.el) return;
        const h = render.streamScene3D({ THREE, RoomEnvironment: env.RoomEnvironment }, body, {
          width: box.w,
          height: box.h - BAR_H,
          animate: true,
          interactive: true,
                                                                                      
                                                                              
          zoom: true,
                                                                                                  
          font: 'var(--font-sans)',
          fontPx: 12,
          names: this.namesOn,
          backdrop,
                                                                                                                    
                                                                                         
          onPick: (p) => {
            if (this.id !== id) return;
                                                                                                
                                                                                              
                                                                             
              
                                                                                                
                                                                                                 
                                                                          
            if (!drawnOut(this.ended, this.lastLineAt, performance.now())) {
              log(`scene ${id}: a click on a part was left alone, the scene is still being drawn: ${p.name.slice(0, 60)}`);
              return;
            }
            log(`scene ${id}: part picked from the ${p.from}: ${p.name.slice(0, 60)}`);
            this.hooks.onPick?.(p.name, this.title, p.from);
          },
        });
        this.handle = h;
        log(`scene ${id}: renderer ready ${Math.round(performance.now() - this.t0)} ms after the scene started`);
        for (const c of this.pending.splice(0)) this.feed(c);
        if (this.ended) this.finish();
      })
      .catch((e) => log(`scene ${id}: the renderer could not load: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  }

     
                                                                                              
                                                                                               
                                                                                                
                                                                                 
                                                   
     
  refit(kept: Spot | null) {
    if (!this.el || !this.box) return;
    const screen = this.hooks.screen?.() ?? { w: window.innerWidth, h: window.innerHeight };
    const at = fitSpot(kept ?? { x: this.box.x, y: this.box.y }, { w: this.box.w, h: this.box.h }, screen, BAR_H);
    if (at.x === this.box.x && at.y === this.box.y) return;
    this.moveTo(at);
    this.hooks.onBox(this.box);
  }

                                                                             
  cancelDrag() {
    this.frame?.cancel();
  }

                                                                                            
                                                               
  private moveTo(at: Spot) {
    if (!this.el || !this.box) return;
    this.box = { ...this.box, x: at.x, y: at.y };
    this.el.style.left = `${at.x}px`;
    this.el.style.top = `${at.y}px`;
  }

  private feed(text: string) {
    const h = this.handle;
    if (!h) return;
    const had = h.firstPartMs();
    for (const item of h.push(text)) {
      const t = (item as { title?: unknown }).title;
      if (typeof t === 'string' && t.trim()) {
        this.title = t;
        this.frame?.setTitle(t.trim().slice(0, 80));
      }
      const l = (item as { label?: { text?: unknown } }).label;
      if (l && typeof l.text === 'string' && l.text.trim() && this.names.length < 40) this.names.push(l.text.trim());
    }
    if (had === null && h.firstPartMs() !== null) {
      this.hooks.log(`scene ${this.id}: first part drawn ${Math.round(performance.now() - this.t0)} ms after the scene started`);
      this.hooks.onFirstPart?.();
    }
  }

  push(id: string, text: string) {
    if (id !== this.id) return;
    this.lastLineAt = performance.now();
    if (this.handle) this.feed(text);
    else this.pending.push(text);
  }

  end(id: string) {
    if (id !== this.id) return;
    this.ended = true;
    if (this.handle) this.finish();
  }

                                                                                                   
  whole(): boolean {
    return !!this.id && drawnOut(this.ended, this.lastLineAt, performance.now());
  }

  private finish() {
    const h = this.handle;
    if (!h) return;
    h.end();
    const rejected = h.rejects();
    this.hooks.log(`scene ${this.id}: stream ended ${Math.round(performance.now() - this.t0)} ms after it started; ${rejected.length} line(s) refused${rejected.length ? `: ${JSON.stringify(rejected.slice(0, 3)).slice(0, 300)}` : ''}`);
  }

  dispose(why = 'cleared') {
                                                                                                   
    if (this.id) this.hooks.log(`scene ${this.id}: disposed: ${why}`);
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
    this.pending = [];
    if (this.box) {
      this.box = null;
      this.hooks.onBox(null);
    }
  }
}
