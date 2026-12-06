                                                                                     
                                                                                               
                                                                                               
                            
  
                                                                                                 
                                                                                                   
                                                                                                 
                
import type { PickedPart, Scene3DHandle, SharedGL } from './render';
import { parseSceneLines, type LineReject } from './scene';

                                                                                                   
export interface StoredScene {
  kind: 'scene3d';
                                                                     
  v: 1;
  lines: string;
                                                                                        
  title?: string;
}

export interface MountStoredOptions {
  width: number;
  height: number;
                                                                          
  backdrop?: 'light' | 'dark';
                                                                                              
                                                  
  build?: 'instant' | 'replay';
                                                                                           
  live?: boolean;
  pixelRatio?: number;
                                                                                            
  onPick?: (p: PickedPart) => void;
                                                                   
  shared?: SharedGL;
}

export interface StoredSceneHandle {
                                                                                                
  rejects: LineReject[];
                                                                                     
  parts: number;
                                                                                       
  pick(x: number, y: number): PickedPart | null;
                                                                                              
                                                    
  still(type?: 'image/png' | 'image/webp', quality?: number, size?: { width: number; height: number }): string;
                                                                                            
  compile(): Promise<void>;
  dispose(): void;
}

                                                                                   
const LAYOUT_W = 560;
const LAYOUT_H = 420;

type Deps = { THREE: unknown; RoomEnvironment?: unknown };
let deps: Promise<Deps> | null = null;
let render: Promise<typeof import('./render')> | null = null;

function load(): Promise<[Deps, typeof import('./render')]> {
  deps ??= Promise.all([import('three'), import('three/examples/jsm/environments/RoomEnvironment.js')]).then(([THREE, env]) => ({ THREE, RoomEnvironment: env.RoomEnvironment }));
  render ??= import('./render');
  return Promise.all([deps, render]);
}

                                                                                      
export function checkStored(lines: string): { parts: number; rejects: LineReject[] } {
  const r = parseSceneLines(lines);
  return { parts: r.scene.parts.length, rejects: r.rejects };
}

   
                                                                                                
                                                                            
   
export async function mountStoredScene(host: HTMLElement, lines: string, opts: MountStoredOptions): Promise<StoredSceneHandle> {
  const parsed = parseSceneLines(lines);
  if (!parsed.scene.parts.length) {
    return { rejects: parsed.rejects, parts: 0, pick: () => null, still: () => '', compile: async () => {}, dispose: () => {} };
  }
  const [d, r] = await load();
  const live = opts.live !== false;
  const h = r.mountScene3D(d as Parameters<typeof r.mountScene3D>[0], host, parsed.scene, {
    width: opts.width,
    height: opts.height,
    pixelRatio: opts.pixelRatio,
    backdrop: opts.backdrop,
    animate: live,
    interactive: live,
    zoom: live,
                                                                              
    budgetMs: opts.build === 'replay' ? undefined : 1,
    onPick: opts.onPick,
    shared: opts.shared,
  });
                                                                                                 
                                                          
  if (!live && !opts.shared) h.renderAt(h.doneMs + 1);
  let gone = false;
  return {
    rejects: parsed.rejects,
    parts: parsed.scene.parts.length,
    pick: (x, y) => (gone ? null : h.pick(x, y)),
    compile: () => (gone ? Promise.resolve() : h.compile()),
    still: (type, quality, size) => (gone ? '' : compose(host, h, type, quality, size)),
    dispose: () => {
      if (gone) return;
      gone = true;
      h.dispose();
    },
  };
}

type PreviewOptions = { width: number; height: number; backdrop?: 'light' | 'dark'; pixelRatio?: number; type?: 'image/png' | 'image/webp'; quality?: number; doc?: Document };

                                                                               
let previewQueue: Promise<unknown> = Promise.resolve();

   
                                                                                                                                                                                                                                                                                                       
   









export function previewStoredScene(lines: string, opts: PreviewOptions): Promise<string> {
  const run = previewQueue.then(() => previewOnce(lines, opts));
  previewQueue = run.catch(() => undefined);
  return run;
}

   
                                                                                                
                                                                                               
                                                                                                
                                                                                 
                                                                                                
                                                                                                
                                                                                               
                   
   
let gl: { shared: SharedGL; idle: number } | null = null;
const GL_IDLE_MS = 20_000;

function borrowGL(d: Deps, r: typeof import('./render')): SharedGL {
  if (gl) window.clearTimeout(gl.idle);
  else gl = { shared: r.createSharedGL(d as Parameters<typeof r.createSharedGL>[0]), idle: 0 };
  return gl.shared;
}

function returnGL() {
  if (!gl) return;
  window.clearTimeout(gl.idle);
  gl.idle = window.setTimeout(() => {
    gl?.shared.dispose();
    gl = null;
  }, GL_IDLE_MS);
}

async function previewOnce(lines: string, opts: PreviewOptions): Promise<string> {
  if (!parseSceneLines(lines).scene.parts.length) return '';
  const [d, r] = await load();
  const shared = borrowGL(d, r);
  try {
    return await previewWith(lines, opts, shared);
  } catch (e) {
                                                  
    gl?.shared.dispose();
    gl = null;
    throw e;
  } finally {
    returnGL();
  }
}

async function previewWith(lines: string, opts: PreviewOptions, shared: SharedGL): Promise<string> {
  const doc = opts.doc ?? document;
  const host = doc.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;';
  doc.body.appendChild(host);
  try {
                                                                                                                                            


    const k = Math.max(1, Math.min(LAYOUT_W / opts.width, LAYOUT_H / opts.height));
    const m = await mountStoredScene(host, lines, { width: Math.round(opts.width * k), height: Math.round(opts.height * k), backdrop: opts.backdrop, pixelRatio: 1, live: false, shared });
    try {
      if (m.parts) await m.compile();
      return m.parts ? m.still(opts.type ?? 'image/webp', opts.quality ?? 0.86, { width: Math.round(opts.width * (opts.pixelRatio ?? 1)), height: Math.round(opts.height * (opts.pixelRatio ?? 1)) }) : '';
    } finally {
      m.dispose();
    }
  } finally {
                                                                                    
    host.remove();
  }
}

   
                                                                                             
                                                                                             
   
function compose(host: HTMLElement, h: Scene3DHandle, type: 'image/png' | 'image/webp' = 'image/png', quality?: number, size?: { width: number; height: number }): string {
  const gl = host.querySelector('canvas');
  if (!gl) return '';
  const box = host.getBoundingClientRect();
  const W = Math.round(box.width) || gl.clientWidth;
  const H = Math.round(box.height) || gl.clientHeight;
  const scale = gl.width / Math.max(1, gl.clientWidth || W);
  const out = host.ownerDocument.createElement('canvas');
  out.width = Math.round(W * scale);
  out.height = Math.round(H * scale);
  const g = out.getContext('2d');
  if (!g) return '';
  h.renderAt(h.doneMs + 1);
  g.drawImage(gl, 0, 0, out.width, out.height);
  g.scale(scale, scale);
                                                                
  const svg = host.querySelector('svg');
  if (svg) {
    for (const el of Array.from(svg.children)) {
      const op = Number(el.getAttribute('opacity') ?? '1');
      if (!(op > 0)) continue;
      g.globalAlpha = op;
      if (el.tagName.toLowerCase() === 'line') {
        g.strokeStyle = el.getAttribute('stroke') ?? '#2b2e35';
        g.lineWidth = Number(el.getAttribute('stroke-width') ?? '1.6');
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(Number(el.getAttribute('x1')), Number(el.getAttribute('y1')));
        g.lineTo(Number(el.getAttribute('x2')), Number(el.getAttribute('y2')));
        g.stroke();
      } else if (el.tagName.toLowerCase() === 'circle') {
        const rr = Number(el.getAttribute('r') ?? '0');
        if (!(rr > 0)) continue;
        g.beginPath();
        g.arc(Number(el.getAttribute('cx')), Number(el.getAttribute('cy')), rr, 0, Math.PI * 2);
        g.fillStyle = el.getAttribute('fill') ?? '#fff';
        g.fill();
        g.strokeStyle = el.getAttribute('stroke') ?? '#2b2e35';
        g.lineWidth = Number(el.getAttribute('stroke-width') ?? '1.5');
        g.stroke();
      }
    }
  }
                                                                        
  for (const el of Array.from(host.querySelectorAll<HTMLElement>(':scope > div > div'))) {
    const st = getComputedStyle(el);
    const op = Number(st.opacity);
    if (!(op > 0) || !el.textContent) continue;
    const r = el.getBoundingClientRect();
    const x = r.left - box.left;
    const y = r.top - box.top;
    g.globalAlpha = op;
    g.fillStyle = st.backgroundColor;
    roundRect(g, x, y, r.width, r.height, 5);
    g.fill();
    g.fillStyle = st.borderLeftColor;
    g.fillRect(x, y + 1, Math.min(5, r.width), r.height - 2);
    g.fillStyle = st.color;
    g.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    g.textBaseline = 'middle';
    g.fillText(el.textContent, x + parseFloat(st.paddingLeft) + parseFloat(st.borderLeftWidth), y + r.height / 2 + 0.5);
  }
  g.globalAlpha = 1;
  if (!size || (size.width === out.width && size.height === out.height)) return out.toDataURL(type, quality);
  const small = host.ownerDocument.createElement('canvas');
  small.width = Math.max(1, size.width);
  small.height = Math.max(1, size.height);
  const sg = small.getContext('2d');
  if (!sg) return out.toDataURL(type, quality);
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(out, 0, 0, small.width, small.height);
  return small.toDataURL(type, quality);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
