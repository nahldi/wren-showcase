                                                
                                                                                                                                                                                                                                                        






import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./float');

let frames: (() => void)[] = [];
(globalThis as any).requestAnimationFrame = (f: () => void) => {
  frames.push(f);
  return frames.length;
};
const nextFrame = () => {
  const f = frames;
  frames = [];
  for (const x of f) x();
};
(globalThis as any).getComputedStyle = (el: { overflow?: string; style?: Record<string, string> }) => ({
  overflowX: el.overflow ?? 'visible',
  overflowY: el.overflow ?? 'visible',
  marginBottom: el.style?.marginBottom || '0px',
});

                                                                                                   
                                                                                               
class Page {
  overflow = 'visible';
                                                       
  style: Record<string, string> = { marginBottom: '' };
  parentElement: Scroller | null = null;
  natural: number;
  constructor(natural: number) {
    this.natural = natural;
  }
  get isConnected() {
    return this.parentElement !== null;
  }
}

                                                                                                       
class Scroller {
  overflow = 'auto';
  parentElement = null;
  private top = 0;
  private fns = new Set<() => void>();
  lastElementChild: Page;
  clientHeight: number;
  constructor(page: Page, clientHeight: number) {
    this.lastElementChild = page;
    this.clientHeight = clientHeight;
    page.parentElement = this;
  }
  get scrollHeight() {
    return this.lastElementChild.natural + (parseFloat(this.lastElementChild.style.marginBottom || '0') || 0);
  }
  get scrollTop() {
    return this.top;
  }
  set scrollTop(v: number) {
    const t = Math.max(0, Math.min(v, this.scrollHeight - this.clientHeight));
    if (t === this.top) return;
    this.top = t;
    for (const f of [...this.fns]) f();
  }
                                                                                           
  layout() {
    this.scrollTop = this.top;
  }
  addEventListener(_: string, f: () => void) {
    this.fns.add(f);
  }
  removeEventListener(_: string, f: () => void) {
    this.fns.delete(f);
  }
  get listening() {
    return this.fns.size;
  }
}

                                                                   
class Control {
  parentElement: Page;
  offset: number;
  private sc: Scroller;
  constructor(page: Page, offset: number, sc: Scroller) {
    this.parentElement = page;
    this.offset = offset;
    this.sc = sc;
  }
  getBoundingClientRect() {
    const top = this.offset - this.sc.scrollTop;
    return { top, bottom: top + 36, left: 0, right: 100, width: 100, height: 36, x: 0, y: top };
  }
}

const { holdOnCollapse } = (await import(new URL('./float.ts', import.meta.url).href)) as Mod;

                                                                                     
function scene(scrollTop = 1109) {
  const page = new Page(1789);
  const sc = new Scroller(page, 680);
  sc.scrollTop = scrollTop;
  const toggle = new Control(page, 1259, sc);
  return { page, sc, toggle };
}

                                                                                                   
function close(s: ReturnType<typeof scene>, by: number, hold = true) {
  if (hold) holdOnCollapse(s.toggle as unknown as Element);
  s.page.natural -= by;
  s.sc.layout();
  nextFrame();
}

test('the control: without the hold the toggle drops by the clamp, 490 px', () => {
  const s = scene();
  const before = s.toggle.getBoundingClientRect().top;
  close(s, 490, false);
  assert.equal(s.toggle.getBoundingClientRect().top - before, 490);
});

test('a section closed at the page end leaves the toggle where it was clicked', () => {
  const s = scene();
  const before = s.toggle.getBoundingClientRect().top;
  close(s, 490);
  assert.equal(s.toggle.getBoundingClientRect().top, before, 'the toggle moved');
  assert.equal(s.sc.scrollTop, 1109);
                                                                           
  assert.equal(s.page.style.marginBottom, '490px');
});

test('scrolling back up gives the room back, then the loan is gone', () => {
  const s = scene();
  close(s, 490);
  s.sc.scrollTop -= 300;
  assert.equal(s.page.style.marginBottom, '190px');
  s.sc.scrollTop -= 1000;
  assert.equal(s.page.style.marginBottom, '', 'the page kept room it no longer needs');
  assert.equal(s.sc.listening, 0, 'the scroll listener outlived the loan');
                                                               
  assert.equal(s.sc.scrollHeight, 1299);
});

test('a close that does not reach the page end lends nothing', () => {
  const s = scene(300);
  const before = s.toggle.getBoundingClientRect().top;
  close(s, 490);
  assert.equal(s.toggle.getBoundingClientRect().top, before);
  assert.equal(s.page.style.marginBottom, '');
  assert.equal(s.sc.listening, 0);
});

test('a page swapped for another takes its room with it', () => {
  const s = scene();
  close(s, 490);
  s.page.parentElement = null;
  s.sc.scrollTop -= 10;
  assert.equal(s.sc.listening, 0, 'a loan on a page that is gone kept listening');
});
