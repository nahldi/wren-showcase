                                                                          







import { dragSpot, type Size, type Spot } from './visualspot';

                                                                                          
export const BAR_H = 28;

export type FrameOpts = {
  title: string;
                                                                                     
  window: () => Size;
  screen: () => Size;
                                                     
  at: () => Spot;
                                                                                                
                                                                                
  names?: { on: boolean; set: (on: boolean) => void };
                                                                                            
  onMove: (at: Spot, done: boolean) => void;
                                                                                                  
  onDrag: (on: boolean) => void;
  onClose: () => void;
                                                                                         
  onReset: () => void;
};

export type Frame = {
  bar: HTMLDivElement;
  setTitle: (t: string) => void;
                                                                                            
                                                                                                   
  cancel: () => void;
  dispose: () => void;
};

const SVG = 'http://www.w3.org/2000/svg';

                                                                                                 
                                                                                                 
                                                                                     
const BASE_STYLE = `
:where(.visual-bar){gap:8px;padding:0 2px;border-radius:8px 8px 0 0;background:var(--bezel,#0b0b0c);box-shadow:0 0 0 1px var(--bezel-line,rgba(255,255,255,.18));color:var(--on-bezel,#f1efea);font-size:12px;line-height:16px;font-weight:500}
:where(.visual-bar-grip){flex:none;display:grid;place-items:center;width:24px;height:24px;color:var(--on-bezel-2,#a9a7a0)}
:where(.visual-bar-title){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--on-bezel,#f1efea)}
:where(.visual-bar-close,.visual-bar-names){flex:none;display:grid;place-items:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--on-bezel-2,#a9a7a0);cursor:pointer}
:where(.visual-bar-close:hover,.visual-bar-close:focus-visible,.visual-bar-names:hover,.visual-bar-names:focus-visible){background:var(--bezel-fill,rgba(255,255,255,.1));color:var(--on-bezel,#fff)}
:where(.notch-visual){display:flex;align-items:center;gap:8px;width:100%;min-height:32px;margin:4px 0 0;padding:4px 8px;border:0;border-radius:var(--r-sm,8px);background:var(--surface-2,rgba(255,255,255,.06));box-shadow:var(--hairline-ring,none);color:var(--ink-2,#c4c4c9);font:inherit;font-size:12px;line-height:16px;text-align:left;cursor:pointer}
:where(.notch-visual:hover,.notch-visual:focus-visible){color:var(--ink,#fff)}
:where(.notch-visual-kind){flex:none;font-weight:500;color:var(--ink,#f4f4f5)}
:where(.notch-visual-name){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:where(.notch-visual-open){flex:none;margin-left:auto;color:var(--ink-3,#8f8f96)}
`;

function ensureStyle(doc: Document) {
  if (doc.querySelector('style[data-visual-frame]')) return;
  const s = doc.createElement('style');
  s.setAttribute('data-visual-frame', '');
  s.textContent = BASE_STYLE;
                                                                                      
  doc.head.insertBefore(s, doc.head.firstChild);
}

                                                                                             
export function installVisualStyle(doc: Document = document) {
  ensureStyle(doc);
}

                                                                                            
                                                                        
function grip(doc: Document): HTMLSpanElement {
  const box = doc.createElement('span');
  box.className = 'visual-bar-grip';
  box.setAttribute('aria-hidden', 'true');
  const s = doc.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '16');
  s.setAttribute('height', '16');
  for (const [x, y] of [[9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]]) {
    const c = doc.createElementNS(SVG, 'circle');
    c.setAttribute('cx', String(x));
    c.setAttribute('cy', String(y));
    c.setAttribute('r', '1.5');
    c.setAttribute('fill', 'currentColor');
    s.appendChild(c);
  }
  box.appendChild(s);
  return box;
}

                                                                                 
function cross(doc: Document): SVGElement {
  const s = doc.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '16');
  s.setAttribute('height', '16');
  s.setAttribute('aria-hidden', 'true');
  const p = doc.createElementNS(SVG, 'path');
  p.setAttribute('d', 'M18 6 6 18M6 6l12 12');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.5');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('fill', 'none');
  s.appendChild(p);
  return s;
}

                                                                                        
                                                                                         
                                                                                  
function namesFace(doc: Document): DocumentFragment {
  const f = doc.createDocumentFragment();
  const word = doc.createElement('span');
  word.className = 'visual-bar-names-word';
  word.textContent = 'Names';
  word.setAttribute('aria-hidden', 'true');
  const track = doc.createElement('span');
  track.className = 'visual-bar-names-track';
  track.setAttribute('aria-hidden', 'true');
  const knob = doc.createElement('span');
  knob.className = 'visual-bar-names-knob';
  track.appendChild(knob);
  f.append(word, track);
  return f;
}

                                                                                             
export function frameVisual(host: HTMLDivElement, opts: FrameOpts): Frame {
  const doc = host.ownerDocument;
  ensureStyle(doc);
  const bar = doc.createElement('div');
  bar.className = 'visual-bar';
  bar.setAttribute('data-visual-bar', '');
  bar.title = 'Drag to move. Double click to put it back.';
                                                                                            
                                                                                              
                                                                                                  
                                                                             
  Object.assign(bar.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: 'max-content',
    maxWidth: 'calc(100% - 16px)',
    height: `${BAR_H}px`,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    pointerEvents: 'auto',
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'grab',
  });
  bar.appendChild(grip(doc));
  const name = doc.createElement('span');
  name.className = 'visual-bar-title';
  name.textContent = opts.title;
  bar.appendChild(name);
  bar.dataset.names = opts.names ? 'true' : 'false';
                                                                                                 
                                                                        
  let names: HTMLButtonElement | null = null;
  const onNames = (e: MouseEvent) => {
    e.stopPropagation();
    if (!names || !opts.names) return;
    const on = names.getAttribute('aria-pressed') !== 'true';
    names.setAttribute('aria-pressed', String(on));
    names.title = on ? 'Hide the part names' : 'Show the part names';
    opts.names.set(on);
  };
  if (opts.names) {
    names = doc.createElement('button');
    names.type = 'button';
    names.className = 'visual-bar-names';
    names.setAttribute('aria-label', 'Part names');
    names.setAttribute('aria-pressed', String(opts.names.on));
    names.title = opts.names.on ? 'Hide the part names' : 'Show the part names';
    names.appendChild(namesFace(doc));
    names.addEventListener('click', onNames);
    bar.appendChild(names);
  }
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'visual-bar-close';
  close.setAttribute('aria-label', 'Close');
  close.appendChild(cross(doc));
  bar.appendChild(close);
  host.appendChild(bar);

  let press: { id: number; at: Spot; from: Spot; win: Size; screen: Size; moved: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element | null)?.closest('.visual-bar-close, .visual-bar-names')) return;
    press = { id: e.pointerId, at: { x: e.clientX, y: e.clientY }, from: opts.at(), win: opts.window(), screen: opts.screen(), moved: false };
    bar.setPointerCapture?.(e.pointerId);
    bar.style.cursor = 'grabbing';
                                                                                                   
    host.setAttribute('data-dragging', '');
    opts.onDrag(true);
  };
  const where = (e: PointerEvent) => dragSpot(press!.from, press!.at, { x: e.clientX, y: e.clientY }, press!.win, press!.screen, BAR_H);
  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.moved && Math.hypot(e.clientX - press.at.x, e.clientY - press.at.y) < 3) return;
    press.moved = true;
    opts.onMove(where(e), false);
  };
  const onUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
                                                                                             
                                                                               
                                                                                         
    const at = p.moved && e.type === 'pointerup' ? where(e) : null;
    press = null;
    bar.style.cursor = 'grab';
    host.removeAttribute('data-dragging');
    opts.onDrag(false);
                                                                                             
    if (at) opts.onMove(at, true);
    else if (p.moved) opts.onMove(p.from, true);
  };
  const onDouble = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest('.visual-bar-close, .visual-bar-names')) return;
    opts.onReset();
  };
  const onClose = (e: MouseEvent) => {
    e.stopPropagation();
    opts.onClose();
  };
  bar.addEventListener('pointerdown', onDown);
  bar.addEventListener('pointermove', onMove);
  bar.addEventListener('pointerup', onUp);
  bar.addEventListener('pointercancel', onUp);
  bar.addEventListener('lostpointercapture', onUp);
  bar.addEventListener('dblclick', onDouble);
  close.addEventListener('click', onClose);

  return {
    bar,
    setTitle: (t) => {
      name.textContent = t;
    },
    cancel: () => {
      if (!press) return;
      const p = press;
      press = null;
      bar.style.cursor = 'grab';
      host.removeAttribute('data-dragging');
      opts.onDrag(false);
      if (p.moved) opts.onMove(p.from, true);
    },
    dispose: () => {
                                                                                          
      if (press) opts.onDrag(false);
      host.removeAttribute('data-dragging');
      press = null;
      bar.removeEventListener('pointerdown', onDown);
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerup', onUp);
      bar.removeEventListener('pointercancel', onUp);
      bar.removeEventListener('lostpointercapture', onUp);
      bar.removeEventListener('dblclick', onDouble);
      names?.removeEventListener('click', onNames);
      close.removeEventListener('click', onClose);
      bar.remove();
    },
  };
}
