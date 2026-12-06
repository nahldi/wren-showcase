                                                                                  
                                                                                                  
                                                                                                
                                                                      
import { validateChart, type Reason, type Theme } from './chart';
import { drawChart, toSvg, type Drawn } from './draw';

                                                                                     
export interface StoredChart {
  kind: 'chart';
  v: 1;
  spec: unknown;
}

export interface ChartMountOptions {
                                                                                
  theme?: Theme;
                                                               
  maxWidth?: number;
                                                                                          
  font?: string;
}

export type ChartRendered =
  | { ok: true; svg: string; width: number; height: number; drawn: Drawn }
  | { ok: false; count: number; reasons: Reason[] };

                                                             
export function renderStoredChart(spec: unknown, opts: ChartMountOptions = {}): ChartRendered {
  const c = validateChart(spec);
  if (!c.ok) return { ok: false, count: c.count, reasons: c.reasons };
  const drawn = drawChart(c.chart, { theme: opts.theme ?? 'paper', maxWidth: opts.maxWidth });
  return { ok: true, svg: opts.font ? toSvg(drawn, opts.font) : toSvg(drawn), width: drawn.width, height: drawn.height, drawn };
}

                                                                
export function mountStoredChart(host: HTMLElement, spec: unknown, opts: ChartMountOptions = {}): ChartRendered & { dispose(): void } {
  const r = renderStoredChart(spec, opts);
  if (!r.ok) return { ...r, dispose: () => {} };
                                                                                                
                                                                                            
  const parsed = new DOMParser().parseFromString(r.svg, 'image/svg+xml').documentElement;
  const el = host.ownerDocument.importNode(parsed, true) as unknown as SVGElement;
  el.setAttribute('role', 'img');
  host.replaceChildren(el);
  return { ...r, dispose: () => host.replaceChildren() };
}

   
                                                                                                   
                                                                                                 
                                                                                 
   
export function previewStoredChart(spec: unknown, opts: ChartMountOptions = {}): string {
  const r = renderStoredChart(spec, opts);
  return r.ok ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}` : '';
}
