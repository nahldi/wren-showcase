                                             
                                                                                   
                                                                                              
                                                                                             
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./float');

type Rect = { left: number; top: number; width: number; height: number };

class El {
  parentElement: El | null = null;
  children: El[] = [];
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  overflow: string;
  box: Rect | null;
  constructor(overflow: string, box: Rect | null) {
    this.overflow = overflow;
    this.box = box;
  }
  appendChild(c: El) {
    c.parentElement = this;
    this.children.push(c);
    return c;
  }
  remove() {
    const p = this.parentElement;
    if (p) p.children = p.children.filter((c) => c !== this);
    this.parentElement = null;
  }
  getBoundingClientRect() {
    const b = this.box ?? { left: 0, top: 0, width: 0, height: 0 };
    return { ...b, x: b.left, y: b.top, right: b.left + b.width, bottom: b.top + b.height };
  }
}

                                                                                                
let origin = { left: 0, top: 0 };

class Marker extends El {
  constructor() {
    super('visible', null);
  }
  override getBoundingClientRect() {
    return { left: origin.left, top: origin.top, width: 0, height: 0, x: origin.left, y: origin.top, right: origin.left, bottom: origin.top };
  }
}

                                                                                           
                                                                             
class Menu extends El {
  list = new El('auto', null);
  listNatural: number;
  constructor(listNatural: number) {
    super('hidden', null);
    this.listNatural = listNatural;
  }
  override getBoundingClientRect() {
    const cap = parseFloat(this.list.style.maxHeight ?? '') || Infinity;
    const h = 49 + Math.min(this.listNatural, cap) + (this.dataset.tight ? 100 : 140);
    const left = origin.left + (parseFloat(this.style.left ?? '0') || 0);
    const top = origin.top + (parseFloat(this.style.top ?? '0') || 0);
    const width = parseFloat(this.style.width ?? '0') || 0;
    return { left, top, width, height: h, x: left, y: top, right: left + width, bottom: top + h };
  }
}

const html = new El('visible', { left: 0, top: 0, width: 1280, height: 800 });
(globalThis as any).window = { innerWidth: 1280, innerHeight: 800 };
(globalThis as any).document = { documentElement: html, createElement: () => new Marker() };
(globalThis as any).getComputedStyle = (el: El) => ({ overflowX: el.overflow, overflowY: el.overflow });

const { place, safeBox } = (await import(new URL('./float.ts', import.meta.url).href)) as Mod;

                                                                                                
function scene(trigger: Rect, listNatural = 300, scroller: Rect = { left: 38, top: 116, width: 602, height: 430 }) {
  const sc = html.appendChild(new El('auto', scroller));
  const row = sc.appendChild(new El('visible', null));
  const anchor = row.appendChild(new El('visible', trigger));
  const menu = row.appendChild(new Menu(listNatural)) as Menu;
  menu.appendChild(menu.list);
  return { sc, anchor, menu };
}

const at = (m: Menu) => m.getBoundingClientRect();

test('the safe box is the visible part of whatever clips, not the whole window', () => {
  origin = { left: 0, top: 0 };
  const { anchor } = scene({ left: 60, top: 200, width: 558, height: 48 });
  assert.deepEqual(safeBox(anchor as unknown as Element), { top: 116, left: 38, right: 640, bottom: 546 });
});

test('with room below, the menu opens under the trigger, as wide as it, and the list keeps its height', () => {
  origin = { left: 0, top: 0 };
  const { anchor, menu } = scene({ left: 60, top: 140, width: 558, height: 48 }, 120, { left: 0, top: 0, width: 1280, height: 800 });
  const side = place(anchor as unknown as HTMLElement, menu as unknown as HTMLElement, { width: 'anchor', list: menu.list as unknown as HTMLElement, listMax: 300 });
  const r = at(menu);
  assert.equal(side, 'down');
  assert.equal(r.top, 140 + 48 + 6);
  assert.equal(r.left, 60);
  assert.equal(r.width, 558);
  assert.equal(menu.list.style.maxHeight, '300px');
  assert.equal(menu.dataset.tight, undefined);
});

test('a transformed containing block (the notch) does not move where it lands', () => {
  origin = { left: -217, top: 31 };
  const { anchor, menu } = scene({ left: 60, top: 140, width: 558, height: 48 }, 120, { left: 0, top: 0, width: 1280, height: 800 });
  place(anchor as unknown as HTMLElement, menu as unknown as HTMLElement, { width: 'anchor', list: menu.list as unknown as HTMLElement, listMax: 300 });
  const r = at(menu);
  assert.equal(r.top, 194);
  assert.equal(r.left, 60);
  origin = { left: 0, top: 0 };
});

test('with room only above, it opens up and ends 6 px over the trigger', () => {
  origin = { left: 0, top: 0 };
  const { anchor, menu } = scene({ left: 60, top: 700, width: 558, height: 48 }, 120, { left: 0, top: 0, width: 1280, height: 800 });
  const side = place(anchor as unknown as HTMLElement, menu as unknown as HTMLElement, { prefer: 'down', width: 'anchor', list: menu.list as unknown as HTMLElement, listMax: 300 });
  const r = at(menu);
  assert.equal(side, 'up');
  assert.equal(r.top + r.height, 700 - 6);
});

test('with no room on either side it folds, shrinks the list, and never leaves the box', () => {
  origin = { left: 0, top: 0 };
                                                                                  
  const { anchor, menu } = scene({ left: 60, top: 295, width: 558, height: 48 }, 400);
  place(anchor as unknown as HTMLElement, menu as unknown as HTMLElement, { width: 'anchor', list: menu.list as unknown as HTMLElement, listMax: 300, minList: 140 });
  const r = at(menu);
  assert.equal(menu.dataset.tight, 'true');
  assert.ok(parseFloat(menu.list.style.maxHeight) < 300, 'the list gave up height');
  assert.ok(r.top >= 116 + 8, `top ${r.top} inside the box`);
  assert.ok(r.top + r.height <= 546 - 8, `bottom ${r.top + r.height} inside the box`);
  assert.ok(r.left >= 38 + 8 && r.left + r.width <= 640, 'inside sideways');
});

test('a list that can shrink to fit beside the trigger does, rather than covering it', () => {
  origin = { left: 0, top: 0 };
                                                                                              
  const { anchor, menu } = scene({ left: 60, top: 152, width: 558, height: 48 }, 400);
  const side = place(anchor as unknown as HTMLElement, menu as unknown as HTMLElement, { width: 'anchor', list: menu.list as unknown as HTMLElement, listMax: 300, minList: 140 });
  const r = at(menu);
  assert.equal(side, 'down');
  assert.equal(r.top, 206);
  assert.ok(r.top + r.height <= 538, 'ends inside the box');
});
