                                                       
                                                                                          
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./bubblespot');
const { besidePointer, droppedAt, BUBBLE_WIDTH } = (await import(new URL('./bubblespot.ts', import.meta.url).href)) as Mod;

const W = 1920;
const H = 1080;
                                                                       
const anchorFor = (x: number, y: number) => ({ x: x + 36, y: y + 28 });
                                                                                             
function reach(s: ReturnType<Mod['besidePointer']>) {
  if (s.top !== undefined) return { top: s.top, bottom: s.top + s.maxHeight };
  return { top: H - (s.bottom as number) - s.maxHeight, bottom: H - (s.bottom as number) };
}

test('high on the screen it hangs under the pointer, as it always has', () => {
                                                                                      
  const s = besidePointer(anchorFor(880, 300), W, H);
  assert.deepEqual(s, { left: 916, top: 328, maxHeight: 648 });
});

test('by the taskbar it sits above the pointer and grows up, whole on screen', () => {
                                                                                          
  const s = besidePointer(anchorFor(880, 960), W, H);
  assert.equal(s.top, undefined);
  assert.equal(H - (s.bottom as number), 952, 'bottom edge 8 px over the pointer tip');
  assert.equal(s.maxHeight, 648);
});

test('in the middle it takes the roomier side and is held to it', () => {
  const s = besidePointer(anchorFor(880, 500), W, H);
  assert.equal(s.top, 528);
  assert.equal(s.maxHeight, H - 12 - 528);
});

test('wherever the pointer is, the bubble at its tallest stays 12 px inside the screen', () => {
  for (let y = 0; y <= H; y += 4) {
    for (const x of [0, 900, W - 1]) {
      const s = besidePointer(anchorFor(x, y), W, H);
      const r = reach(s);
      assert.ok(r.top >= 12 && r.bottom <= H - 12, `pointer ${x},${y}: reaches ${r.top}..${r.bottom}`);
      assert.ok(s.left >= 12 && s.left + BUBBLE_WIDTH <= W - 12, `pointer ${x},${y}: left ${s.left}`);
      assert.ok(s.maxHeight >= 140, `pointer ${x},${y}: only ${s.maxHeight} tall`);
    }
  }
});

test('a bubble dropped low keeps its head on screen and is held to the room under it', () => {
  const s = droppedAt(100, 1000, W, H);
  assert.deepEqual(s, { left: 100, top: 940, maxHeight: 128 });
  assert.deepEqual(droppedAt(5000, 200, W, H), { left: W - BUBBLE_WIDTH - 12, top: 200, maxHeight: 648 });
});
