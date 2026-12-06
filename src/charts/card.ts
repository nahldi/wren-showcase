                                                                                     
                                                                                      
                                                                                                  
                                                                                                  
  
                                                                                             
                                                                                                  
                                                                                          
                                                                                     
import { validateChart, type Reason, type Theme } from './chart';
import { drawChart, FACES, type Drawn, type Face, type Shape } from './draw';

export interface ChartCardOptions {
                                                                                      
  theme?: Theme;
                                                                        
  maxWidth?: number;
                                                                                            
  build?: boolean;
                                                                                                
                                                                   
  font?: string;
                                                                                              
                                                       
  pad?: number;
}

export interface ChartCardHandle {
                                                           
  ok: boolean;
  reasons: Reason[];
                                                                      
  width: number;
  height: number;
  title: string;
                                                                       
  stored: { kind: 'chart'; v: 1; spec: unknown } | null;
                                                                                  
  built: Promise<void>;
                                                                      
  dispose(): void;
}

                                                                          
export const CARD_PAD = 14;
                                                                                              
export const BUILD_MS = 700;
const SVGNS = 'http://www.w3.org/2000/svg';
                                                                                                 
                                                                                            
                                                                                                    
const FACE_CSS: Record<Face, string> = {
  sans: `var(--font-sans, ${FACES.sans})`,
  mono: `var(--font-mono, ${FACES.mono})`,
};

function shapeEl(doc: Document, s: Shape, sansFont?: string): SVGElement {
  const el = doc.createElementNS(SVGNS, s.t) as SVGElement;
  const set = (k: string, v: string | number | undefined) => {
    if (v !== undefined) el.setAttribute(k, String(v));
  };
  if (s.t === 'rect') {
    set('x', s.x);
    set('y', s.y);
    set('width', s.w);
    set('height', s.h);
    if (s.r) set('rx', s.r);
    set('fill', s.fill);
    if (s.stroke) {
      set('stroke', s.stroke);
      set('stroke-width', s.sw ?? 1);
    }
  } else if (s.t === 'text') {
    set('x', s.x);
    set('y', s.y);
    set('font-size', s.size);
    set('fill', s.fill);
    if (s.anchor && s.anchor !== 'start') set('text-anchor', s.anchor);
    if (s.weight) set('font-weight', s.weight);
    (el as SVGElement).style.fontFamily = s.face === 'mono' ? FACE_CSS.mono : sansFont ?? FACE_CSS.sans;
                                                                 
    el.textContent = s.text;
  } else if (s.t === 'path') {
    set('d', s.d);
    set('stroke', s.stroke);
    set('stroke-width', s.sw);
    set('fill', s.fill ?? 'none');
    if (s.dash) set('stroke-dasharray', s.dash);
    set('stroke-linecap', 'round');
    set('stroke-linejoin', 'round');
  } else {
    set('cx', s.cx);
    set('cy', s.cy);
    set('r', s.r);
    set('fill', s.fill);
    if (s.stroke) {
      set('stroke', s.stroke);
      set('stroke-width', s.sw ?? 1);
    }
  }
  return el;
}

                                                                      
function leftOf(s: Shape): number {
  if (s.t === 'circle') return s.cx;
  if (s.t === 'path') return 0;
  return s.x;
}

function reducedMotion(doc: Document): boolean {
  try {
    return !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

                                                                                
export function mountChartCard(host: HTMLElement, spec: unknown, opts: ChartCardOptions = {}): ChartCardHandle {
  const checked = validateChart(spec);
  if (!checked.ok) {
    return { ok: false, reasons: checked.reasons, width: 0, height: 0, title: '', stored: null, built: Promise.resolve(), dispose: () => {} };
  }
  const theme = opts.theme ?? 'paper';
  const pad = opts.pad ?? CARD_PAD;
  const drawn: Drawn = drawChart(checked.chart, { theme, maxWidth: opts.maxWidth ?? 520 });
  const doc = host.ownerDocument;
  const card = doc.createElement('div');
  card.className = 'chart-card';
  card.dataset.theme = theme;
  card.style.padding = `${pad}px`;
  card.setAttribute('role', 'img');
  card.setAttribute('aria-label', checked.chart.title ?? 'Chart');
  card.style.width = `${drawn.width + 2 * pad}px`;
  card.style.height = `${drawn.height + 2 * pad}px`;
  const svg = doc.createElementNS(SVGNS, 'svg');
  svg.setAttribute('width', String(drawn.width));
  svg.setAttribute('height', String(drawn.height));
  svg.setAttribute('viewBox', `0 0 ${drawn.width} ${drawn.height}`);
  svg.setAttribute('font-family', opts.font ?? FACES.sans);
  svg.setAttribute('aria-hidden', 'true');
  const els = drawn.shapes.map((s) => {
    const el = shapeEl(doc, s, opts.font);
    svg.appendChild(el);
    return { s, el };
  });
  card.appendChild(svg);
  host.replaceChildren(card);

  const animations: Animation[] = [];
  if (opts.build !== false && !reducedMotion(doc) && typeof (card as HTMLElement).animate === 'function') {
    const kind = checked.chart.kind;
    const marks = els.filter((e) => e.s.t !== 'text').sort((a, b) => leftOf(a.s) - leftOf(b.s));
    const words = els.filter((e) => e.s.t === 'text');
    const markSpan = BUILD_MS * 0.6;
    const each = Math.min(320, Math.max(160, BUILD_MS * 0.45));
    const step = marks.length > 1 ? (markSpan - each * 0.5) / (marks.length - 1) : 0;
    const ease = 'cubic-bezier(0.23, 1, 0.32, 1)';
    marks.forEach(({ s, el }, i) => {
      const delay = Math.max(0, Math.round(i * step));
      if (s.t === 'path' && s.dash) {
                                                                                               
                                           
        animations.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: each * 1.6, delay, easing: ease, fill: 'backwards' }));
      } else if (s.t === 'path') {
                                                                             
        el.setAttribute('pathLength', '1');
        el.style.strokeDasharray = '1';
        animations.push(el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: each * 1.6, delay, easing: ease, fill: 'backwards' }));
      } else if (s.t === 'rect' && kind === 'bars') {
                                         
        el.style.transformBox = 'fill-box';
        el.style.transformOrigin = 'center bottom';
        animations.push(el.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: each, delay, easing: ease, fill: 'backwards' }));
      } else {
        animations.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: each, delay, easing: ease, fill: 'backwards' }));
      }
    });
    const wordsAt = Math.round(BUILD_MS * 0.35);
    words.forEach(({ el }) => {
      animations.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: BUILD_MS - wordsAt, delay: wordsAt, easing: 'ease-out', fill: 'backwards' }));
    });
  }
  const built = Promise.all(animations.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
  let gone = false;
  return {
    ok: true,
    reasons: [],
    width: drawn.width + 2 * pad,
    height: drawn.height + 2 * pad,
    title: checked.chart.title ?? '',
    stored: { kind: 'chart', v: 1, spec },
    built,
    dispose: () => {
      if (gone) return;
      gone = true;
      for (const a of animations) a.cancel();
      card.remove();
    },
  };
}
