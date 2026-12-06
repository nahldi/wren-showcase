                                                                                                                                                                                                                                                                              
  
                                                                                                                                                                                                                                               






















import { useEffect, useLayoutEffect, type RefObject } from 'react';

export type FloatSide = 'down' | 'up';

export type Box = { top: number; left: number; right: number; bottom: number };

                                                                                               
                                     
export function safeBox(el: Element): Box {
  let top = 0;
  let left = 0;
  let right = window.innerWidth;
  let bottom = window.innerHeight;
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    top = Math.max(top, r.top);
    left = Math.max(left, r.left);
    right = Math.min(right, r.right);
    bottom = Math.min(bottom, r.bottom);
  }
  return { top, left, right, bottom };
}

function fixedOrigin(menu: HTMLElement): { left: number; top: number } {
  const host = menu.parentElement;
  if (!host) return { left: 0, top: 0 };
  const m = document.createElement('div');
  m.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;animation:none;transform:none';
  host.appendChild(m);
  const r = m.getBoundingClientRect();
  m.remove();
  return { left: r.left, top: r.top };
}

export type PlaceOptions = {
                                                   
  prefer?: FloatSide;
                                                
  gap?: number;
                                                  
  margin?: number;
                                                                                              
  width?: 'anchor' | number;
                                                                                         
                                      
  list?: HTMLElement | null;
  listMax?: number;
  minList?: number;
};

                                                                                                 
                                                                                                     
export function place(anchor: HTMLElement, menu: HTMLElement, o: PlaceOptions = {}): FloatSide {
  const gap = o.gap ?? 6;
  const margin = o.margin ?? 8;
  const box = safeBox(anchor);
  const a = anchor.getBoundingClientRect();
  const st = menu.style;
  st.position = 'fixed';
  st.right = 'auto';
  st.bottom = 'auto';
  st.left = '0px';
  st.top = '0px';
  const roomW = Math.max(160, box.right - box.left - 2 * margin);
  const w = o.width === 'anchor' || o.width == null ? Math.min(a.width, roomW) : Math.min(o.width, roomW);
  st.width = `${Math.round(w)}px`;
  if (o.list && o.listMax) o.list.style.maxHeight = `${o.listMax}px`;
                                                                                                
                                                                                                 
                                                                                     
  const origin = fixedOrigin(menu);
  delete menu.dataset.tight;
  let h = menu.getBoundingClientRect().height;

  const below = box.bottom - margin - (a.bottom + gap);
  const above = a.top - gap - (box.top + margin);
                                                                                            
                                                                                        
  if (h > Math.max(below, above)) {
    menu.dataset.tight = 'true';
    h = menu.getBoundingClientRect().height;
  }
  const prefer = o.prefer ?? 'down';
  const side: FloatSide =
    prefer === 'down' ? (below >= h || below >= above ? 'down' : 'up') : above >= h || above >= below ? 'up' : 'down';
  const room = Math.max(0, side === 'down' ? below : above);

                                                                      
  const whole = box.bottom - box.top - 2 * margin;
  if (o.list && o.listMax && h > room) {
    const floor = Math.min(o.minList ?? 120, o.listMax);
                                                                
    let fit = o.listMax - (h - room);
                                                                                               
                                                              
    if (fit < floor) fit = Math.min(floor, o.listMax - Math.max(0, h - whole));
    o.list.style.maxHeight = `${Math.round(Math.max(48, fit))}px`;
    h = menu.getBoundingClientRect().height;
  }

  let top = side === 'down' ? a.bottom + gap : a.top - gap - h;
                                                                
  top = Math.min(Math.max(top, box.top + margin), Math.max(box.top + margin, box.bottom - margin - h));
  let left = a.left;
  left = Math.min(Math.max(left, box.left + margin), Math.max(box.left + margin, box.right - margin - w));

  st.left = `${Math.round(left - origin.left)}px`;
  st.top = `${Math.round(top - origin.top)}px`;
  menu.dataset.side = side;
  return side;
}

   
                                                                                                  
                                                                                                  
                                                                                    
   
export function useFloating(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  menu: RefObject<HTMLElement | null>,
  opts: PlaceOptions & { onScrollAway?: () => void; listRef?: RefObject<HTMLElement | null> },
  deps: unknown[] = [],
) {
  useLayoutEffect(() => {
    if (!open) return;
    const a = anchor.current;
    const m = menu.current;
    if (!a || !m) return;
                                                                                               
                          
    const run = () => {
      if (anchor.current && menu.current) place(anchor.current, menu.current, { ...opts, list: opts.listRef ? opts.listRef.current : opts.list });
    };
    run();
                                                                                                 
                                    
    let last = m.getBoundingClientRect().height;
    const ro = new ResizeObserver(() => {
      const h = m.getBoundingClientRect().height;
      if (Math.abs(h - last) < 1) return;
      last = h;
      run();
    });
                                                                                                 
                                                   
    for (const c of Array.from(m.children)) ro.observe(c);
    window.addEventListener('resize', run);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', run);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...deps]);

  const away = opts.onScrollAway;
  useEffect(() => {
    if (!open || !away) return;
    const a = anchor.current;
    if (!a) return;
    const start = new Map<EventTarget, number>();
    const onScroll = (e: Event) => {
      const t = e.target;
      if (!(t instanceof Element) && t !== document) return;
      const el = t === document ? document.scrollingElement : (t as Element);
      if (!el) return;
      if (menu.current && menu.current.contains(el)) return;
      if (!el.contains(a)) return;
                                                                                                
      const top = (el as Element).scrollTop;
      if (!start.has(el)) return;
      if (Math.abs(top - (start.get(el) ?? top)) > 2) away();
    };
    for (let p: Element | null = a.parentElement; p; p = p.parentElement) start.set(p, p.scrollTop);
    if (document.scrollingElement) start.set(document.scrollingElement, document.scrollingElement.scrollTop);
    document.addEventListener('scroll', onScroll, true);
    return () => document.removeEventListener('scroll', onScroll, true);
  }, [open, away, anchor, menu]);
}

function scrollParent(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy === 'auto' || oy === 'scroll') return p;
  }
  return null;
}

   
                                                                                            
                                                                                             
                                                                                                   
                                                                                                
                                                                  
   
export function holdInPlace(el: Element | null, ms = 1200) {
  if (!el) return;
  const sc = scrollParent(el);
  if (!sc) return;
  const top0 = el.getBoundingClientRect().top;
  const t0 = performance.now();
  let stop = false;
  const off = () => {
    stop = true;
  };
  sc.addEventListener('wheel', off, { passive: true, once: true });
  sc.addEventListener('pointerdown', off, { passive: true, once: true });
  window.addEventListener('keydown', off, { once: true });
  const tick = () => {
    if (stop || !el.isConnected) return;
    const d = el.getBoundingClientRect().top - top0;
    if (Math.abs(d) >= 1) sc.scrollTop += d;
    if (performance.now() - t0 < ms) requestAnimationFrame(tick);
    else {
      sc.removeEventListener('wheel', off);
      sc.removeEventListener('pointerdown', off);
      window.removeEventListener('keydown', off);
    }
  };
  requestAnimationFrame(tick);
}

   
                                                                                                                                                                                                                                                                
   


type Loan = { extra: number; need: () => number; set: (n: number) => void };
const loans = new WeakMap<HTMLElement, Loan>();

function loanOf(sc: HTMLElement): Loan | null {
  const had = loans.get(sc);
  if (had) return had;
  const host = sc.lastElementChild as HTMLElement | null;
  if (!host) return null;
  const inline = host.style.marginBottom;
  const base = parseFloat(getComputedStyle(host).marginBottom) || 0;
  const loan: Loan = {
    extra: 0,
                                                           
    need: () => sc.scrollTop + sc.clientHeight - (sc.scrollHeight - loan.extra),
    set: (n) => {
                                                                                                   
      loan.extra = host.isConnected && host.parentElement === sc ? Math.max(0, Math.round(n)) : 0;
      if (loan.extra > 0) {
        host.style.marginBottom = `${base + loan.extra}px`;
        return;
      }
      host.style.marginBottom = inline;
      sc.removeEventListener('scroll', onScroll);
      loans.delete(sc);
    },
  };
                                                                                             
  const onScroll = () => {
    const n = loan.need();
    if (n < loan.extra) loan.set(n);
  };
  sc.addEventListener('scroll', onScroll, { passive: true });
  loans.set(sc, loan);
  return loan;
}

   
                                                                                                                                                                                                                                                                                                
   









export function holdOnCollapse(el: Element | null) {
  if (!el) return;
  const sc = scrollParent(el);
  if (!sc) return;
  const loan = loanOf(sc);
  if (!loan) return;
  loan.set(loan.extra + sc.scrollHeight);
  requestAnimationFrame(() => {
    if (loans.get(sc) !== loan) return;
    loan.set(Math.min(loan.extra, Math.max(0, loan.need())));
  });
}

                                                                                                  
                                                                            
export function revealInList(list: HTMLElement | null, item: HTMLElement | null, pad = 4) {
  if (!list || !item) return;
  const lr = list.getBoundingClientRect();
  const ir = item.getBoundingClientRect();
  if (ir.top < lr.top + pad) list.scrollTop -= lr.top + pad - ir.top;
  else if (ir.bottom > lr.bottom - pad) list.scrollTop += ir.bottom - (lr.bottom - pad);
}
