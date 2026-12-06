                                                                                                                                        















const ROOTS = '.notch-wrap, .bubble';
const CONTROL = 'button, [role=button], [role=switch], [role=tab], [role=option], [role=combobox], input, textarea, a[href], [aria-expanded]';

type Box = [number, number, number, number];
type Snap = { boxes: Map<Element, Box>; scrolls: Map<Element, number> };

export function label(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const name = (el.getAttribute('aria-label') || el.getAttribute('title') || (el as HTMLElement).innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className.split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
  return `${tag}${cls ? '.' + cls : ''}${name ? ` "${name}"` : ''}`;
}

function snap(): Snap {
  const boxes = new Map<Element, Box>();
  const scrolls = new Map<Element, number>();
  for (const root of Array.from(document.querySelectorAll(ROOTS))) {
    for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      boxes.set(el, [r.x, r.y, r.width, r.height]);
      if (el.scrollHeight > el.clientHeight + 1) scrolls.set(el, el.scrollTop);
    }
  }
  return { boxes, scrolls };
}

                                                                                              
export function diffSnaps(a: Snap, b: Snap, skip: Element | null): string[] {
  const moved = new Map<Element, Box>();
  for (const [el, ra] of a.boxes) {
    const rb = b.boxes.get(el);
    if (!rb || (skip && skip !== el && skip.contains(el))) continue;
    const d: Box = [rb[0] - ra[0], rb[1] - ra[1], rb[2] - ra[2], rb[3] - ra[3]];
    if (Math.max(...d.map(Math.abs)) > 1) moved.set(el, d);
  }
  const out: string[] = [];
  for (const [el, d] of moved) {
                                                                                  
    const pd = el.parentElement ? moved.get(el.parentElement) : undefined;
    if (pd && Math.abs(pd[0] - d[0]) <= 1 && Math.abs(pd[1] - d[1]) <= 1 && Math.abs(d[2]) <= 1 && Math.abs(d[3]) <= 1) continue;
    out.push(`${label(el)} d=${d.map((v) => Math.round(v)).join(',')}${el === skip ? ' (itself)' : ''}`);
  }
  for (const [el, ta] of a.scrolls) {
    const tb = b.scrolls.get(el);
    if (tb !== undefined && Math.abs(tb - ta) > 1) out.push(`scroll ${label(el)} ${Math.round(ta)}->${Math.round(tb)}`);
  }
  return out;
}

function quiet(quietMs: number, maxMs: number): Promise<Snap> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let last = sig(snap());
    let since = t0;
    const tick = () => {
      const s = snap();
      const g = sig(s);
      const now = performance.now();
      if (g !== last) {
        last = g;
        since = now;
      }
      if (now - since >= quietMs || now - t0 >= maxMs) return resolve(s);
      window.setTimeout(() => requestAnimationFrame(tick), 40);
    };
    requestAnimationFrame(tick);
  });
}

function sig(s: Snap): string {
  let h = '';
  for (const b of s.boxes.values()) h += `${b[0] | 0},${b[1] | 0},${b[2] | 0},${b[3] | 0};`;
  for (const t of s.scrolls.values()) h += `s${t | 0};`;
  return h;
}

                                                                                               
export function startShiftLog(write: (text: string) => void, now: () => string): () => void {
  const lines: string[] = [];
  const put = (line: string) => {
    lines.push(`${now()} ${line}`);
    if (lines.length > 300) lines.shift();
    try {
      write(lines.join('\n'));
    } catch {}
  };
  put('layout trace on');
  let po: PerformanceObserver | null = null;
  try {
    po = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as any[]) {
                                                                                               
                                                                                       
        if (!e.value || e.value < 0.0005) continue;
        const src = (e.sources ?? []).slice(0, 3).map((s: any) => {
          const p = s.previousRect;
          const c = s.currentRect;
          return `${s.node ? label(s.node) : '?'} ${Math.round(p.x)},${Math.round(p.y)},${Math.round(p.width)}x${Math.round(p.height)}->${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.width)}x${Math.round(c.height)}`;
        });
        put(`shift ${e.value.toFixed(4)} recent=${e.hadRecentInput ? 1 : 0} ${src.join(' | ')}`);
      }
    });
    po.observe({ type: 'layout-shift', buffered: false } as PerformanceObserverInit);
  } catch {
    put('layout-shift entries are not available here');
  }
                                                                                         
  const busy = new Set<string>();
  const measure = async (kind: string, target: Element, wait: () => Promise<Snap>) => {
    if (busy.has(kind)) return;
    busy.add(kind);
    try {
      const before = snap();
      const after = await wait();
      const moved = diffSnaps(before, after, target);
      put(`${kind} ${label(target)}: ${moved.length ? `moved ${moved.length}: ${moved.slice(0, 10).join('; ')}` : 'nothing moved'}`);
    } catch {
    } finally {
      busy.delete(kind);
    }
  };
  const onDown = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || !t.closest(ROOTS)) return;
    const c = t.closest(CONTROL) ?? t;
    void measure('press', c, () => quiet(700, 4000));
  };
  let hovered: Element | null = null;
  const onOver = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    const c = t && t.closest(ROOTS) ? t.closest(CONTROL) : null;
    if (!c || c === hovered) return;
    hovered = c;
    void measure('hover', c, () => new Promise((r) => window.setTimeout(() => r(snap()), 250)));
  };
                                                                                                 
                                                                            
  let wheelTimer = 0;
  const onWheel = (e: WheelEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || !t.closest(ROOTS)) return;
    let sc: Element | null = t;
    while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    if (!sc) return;
    const el = sc;
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      const a = el.scrollTop;
      window.setTimeout(() => {
        const b = el.scrollTop;
        put(`wheel ${label(el)}: at ${Math.round(a)}, 3 s later ${Math.round(b)}, ${Math.abs(b - a) <= 1 ? 'held' : 'MOVED'}`);
      }, 3000);
    }, 300);
  };
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointerover', onOver, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: true });
  return () => {
    po?.disconnect();
    window.clearTimeout(wheelTimer);
    window.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('pointerover', onOver, true);
    window.removeEventListener('wheel', onWheel, { capture: true } as EventListenerOptions);
    put('layout trace off');
  };
}
