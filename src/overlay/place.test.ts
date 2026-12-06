                                                  
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./place');
const { placeNotch, monitorKey, notchFraction, readSpots, EDGE_GAP } = (await import(new URL('./place.ts', import.meta.url).href)) as Mod;

test('no place means the middle', () => {
  assert.equal(placeNotch(null, 64, 2048), 1024);
  assert.equal(placeNotch(undefined, 64, 1920), 960);
  assert.equal(placeNotch(Number.NaN, 64, 1920), 960);
});

test('a place well inside the screen is kept exactly', () => {
  assert.equal(placeNotch(300, 64, 1920), 300);
  assert.equal(placeNotch(1600, 188, 1920), 1600);
});

test('the box at its current width never crosses an edge', () => {
                                                 
  const sliver = placeNotch(1915, 64, 1920);
  assert.equal(sliver, 1920 - 32 - EDGE_GAP);
                                                               
  const peek = placeNotch(1915, 384, 1920);
  assert.equal(peek + 192 + EDGE_GAP, 1920);
                                                              
  assert.equal(placeNotch(-50, 64, 1920), 32 + EDGE_GAP);
  for (const w of [64, 188, 384, 640]) {
    for (const c of [-100, 0, 10, 960, 1910, 2500]) {
      const x = placeNotch(c, w, 1920);
      assert.ok(x - w / 2 >= EDGE_GAP - 0.5 && x + w / 2 <= 1920 - EDGE_GAP + 0.5, `width ${w} at ${c} stays on screen, got ${x}`);
    }
  }
});

test('a box wider than the screen is centred rather than pushed off one side', () => {
  assert.equal(placeNotch(100, 2000, 1920), 960);
});

test('a monitor is named by its rectangle, so two same-sized screens are different screens', () => {
  const a = monitorKey({ x: 2560, y: 153, w: 1920, h: 1080 });
  const b = monitorKey({ x: -1920, y: 158, w: 1920, h: 1080 });
  assert.notEqual(a, b);
  assert.equal(a, '2560,153,1920x1080');
  assert.equal(monitorKey(null), '');
});

test('a drop near the middle is the middle, anything else is a fraction of the width', () => {
  assert.equal(notchFraction(960, 1920), null);
  assert.equal(notchFraction(975, 1920), null);
  assert.equal(notchFraction(null, 1920), null);
  assert.equal(notchFraction(480, 1920), 0.25);
  assert.equal(notchFraction(1919, 1920), 0.9995);
                                                                            
  assert.equal(notchFraction(5000, 1920), 1);
  assert.equal(notchFraction(-10, 1920), 0);
});

test('only numbers between 0 and 1 are read back as places', () => {
  assert.deepEqual(readSpots({ a: 0.25, b: 1.5, c: 'left', d: -0.1, e: 0, f: 1 }), { a: 0.25, e: 0, f: 1 });
  assert.deepEqual(readSpots(null), {});
  assert.deepEqual(readSpots('x'), {});
});

test('what is stored comes back to the same place on the same screen', () => {
  const vw = 2048;
  for (const x of [100, 700, 1300, 1990]) {
    const f = notchFraction(x, vw);
    assert.ok(f != null);
    const back = placeNotch(readSpots({ k: f })['k']! * vw, 64, vw);
    assert.ok(Math.abs(back - placeNotch(x, 64, vw)) <= 1, `${x} came back as ${back}`);
  }
});
