                                                   
                                                                                     
                                                                                  
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./labels');
const { layoutLabels, segmentsCross, rectsOverlap, LABEL_GAP_X, LABEL_MARGIN } = (await import(new URL('./labels.ts', import.meta.url).href)) as Mod;
type Out = ReturnType<Mod['layoutLabels']>[number];
type In = Parameters<Mod['layoutLabels']>[0][number];

const VIEW = { w: 1280, h: 720 };

function check(ins: In[], outs: Out[], what: string) {
  assert.equal(outs.length, ins.length, `${what}: one placement per label`);
  outs.forEach((o, i) => {
    assert.equal(o.to.x, ins[i].anchor.x, `${what}: leader ends at the point`);
    assert.equal(o.to.y, ins[i].anchor.y);
                                                              
    assert.equal(o.from.y, o.side === 'top' ? o.pill.y + o.pill.h : o.pill.y);
    assert.ok(o.from.x >= o.pill.x && o.from.x <= o.pill.x + o.pill.w);
  });
  for (let i = 0; i < outs.length; i++) {
    for (let j = i + 1; j < outs.length; j++) {
      assert.equal(rectsOverlap(outs[i].pill, outs[j].pill), false, `${what}: pills ${i} and ${j} overlap`);
      if (outs[i].side === outs[j].side) {
        assert.equal(segmentsCross(outs[i].from, outs[i].to, outs[j].from, outs[j].to), false, `${what}: leaders ${i} and ${j} cross`);
                                           
        const a = outs[i].pill;
        const b = outs[j].pill;
        const gap = a.x < b.x ? b.x - (a.x + a.w) : a.x - (b.x + b.w);
        assert.ok(gap >= LABEL_GAP_X - 1e-6, `${what}: gap ${gap}`);
      }
    }
  }
}

test("the jet engine's four pills: three under, one over, in the parts' order, nothing crossing", () => {
  const model = { x: 300, y: 240, w: 600, h: 300 };
  const ins: In[] = [
    { anchor: { x: 410, y: 300 }, w: 60, h: 26, side: 'bottom' },
    { anchor: { x: 490, y: 315 }, w: 118, h: 26, side: 'bottom' },
    { anchor: { x: 636, y: 290 }, w: 110, h: 26, side: 'top' },
    { anchor: { x: 720, y: 345 }, w: 86, h: 26, side: 'bottom' },
  ];
  const outs = layoutLabels(ins, model, VIEW);
  check(ins, outs, 'jet');
  assert.deepEqual(outs.map((o) => o.side), ['bottom', 'bottom', 'top', 'bottom']);
  const bottom = outs.filter((o) => o.side === 'bottom');
  assert.ok(bottom.every((o) => o.pill.y === model.y + model.h + 26), 'bottom row 26 px under the model');
  assert.equal(outs[2].pill.y + outs[2].pill.h, model.y - 26, 'top row 26 px over the model');
                                                 
  assert.ok(outs[0].pill.x < outs[1].pill.x && outs[1].pill.x < outs[3].pill.x);
                                                                              
  assert.equal(outs[3].pill.x + outs[3].pill.w / 2, 720);
});

test('auto sides follow the point: above the middle goes over, below goes under', () => {
  const model = { x: 400, y: 200, w: 400, h: 300 };
  const outs = layoutLabels(
    [
      { anchor: { x: 500, y: 250 }, w: 80, h: 26 },
      { anchor: { x: 600, y: 450 }, w: 80, h: 26 },
    ],
    model,
    VIEW,
  );
  assert.deepEqual(outs.map((o) => o.side), ['top', 'bottom']);
});

test('a cluster of points spreads into a row with gaps, all on screen', () => {
  const model = { x: 500, y: 300, w: 200, h: 120 };
  const ins: In[] = Array.from({ length: 6 }, (_, i) => ({ anchor: { x: 600 + i, y: 400 }, w: 100, h: 26, side: 'bottom' as const }));
  const outs = layoutLabels(ins, model, VIEW);
  check(ins, outs, 'cluster');
  for (const o of outs) {
    assert.ok(o.pill.x >= LABEL_MARGIN && o.pill.x + o.pill.w <= VIEW.w - LABEL_MARGIN);
  }
});

test('a row at the screen edge is pushed back on, and keeps its order', () => {
  const model = { x: 1100, y: 300, w: 170, h: 120 };
  const ins: In[] = [
    { anchor: { x: 1240, y: 400 }, w: 120, h: 26, side: 'bottom' },
    { anchor: { x: 1270, y: 400 }, w: 120, h: 26, side: 'bottom' },
  ];
  const outs = layoutLabels(ins, model, VIEW);
  check(ins, outs, 'edge');
  assert.ok(outs[1].pill.x + outs[1].pill.w <= VIEW.w - LABEL_MARGIN + 1e-6);
  assert.ok(outs[0].pill.x < outs[1].pill.x);
});

test('a row too wide for the screen hands pills to the other row', () => {
  const model = { x: 100, y: 250, w: 1080, h: 200 };
  const ins: In[] = Array.from({ length: 8 }, (_, i) => ({ anchor: { x: 150 + i * 130, y: 300 + (i % 3) * 20 }, w: 200, h: 26, side: 'auto' as const }));
  const outs = layoutLabels(ins, model, VIEW);
  const top = outs.filter((o) => o.side === 'top').length;
  const bottom = outs.length - top;
  assert.ok(top > 0 && bottom > 0, `${top} over, ${bottom} under`);
  for (const side of ['top', 'bottom'] as const) {
    const row = outs.filter((o) => o.side === side);
    const width = row.reduce((s, o) => s + o.pill.w, 0) + LABEL_GAP_X * (row.length - 1);
    assert.ok(width <= VIEW.w - 2 * LABEL_MARGIN, `${side} row fits: ${width}`);
  }
  check(ins, outs, 'overflow');
});

test('500 random scenes: no pill on a pill, no crossing in a row, every row that fits on screen', () => {
  let seed = 20261101;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let k = 0; k < 500; k++) {
    const mw = 200 + rnd() * 800;
    const mh = 120 + rnd() * 300;
    const model = { x: (1280 - mw) * rnd(), y: 100 + (520 - mh) * rnd(), w: mw, h: mh };
    const n = 1 + Math.floor(rnd() * 7);
    const sides = ['top', 'bottom', 'auto'] as const;
    const ins: In[] = Array.from({ length: n }, () => ({
      anchor: { x: model.x + rnd() * model.w, y: model.y + rnd() * model.h },
      w: 50 + rnd() * 110,
      h: 26,
      side: sides[Math.floor(rnd() * 3)],
    }));
    const outs = layoutLabels(ins, model, VIEW);
    check(ins, outs, `random ${k}`);
    for (const side of ['top', 'bottom'] as const) {
      const row = outs.filter((o) => o.side === side);
      const width = row.reduce((s, o) => s + o.pill.w, 0) + LABEL_GAP_X * Math.max(0, row.length - 1);
      if (width <= VIEW.w - 2 * LABEL_MARGIN) {
        for (const o of row) assert.ok(o.pill.x >= LABEL_MARGIN - 1e-6 && o.pill.x + o.pill.w <= VIEW.w - LABEL_MARGIN + 1e-6, `random ${k}: on screen`);
      }
    }
  }
});

test('segmentsCross: an X crosses, a shared end and parallel lines do not', () => {
  assert.equal(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }), true);
  assert.equal(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 0 }), false);
  assert.equal(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }), false);
});

test('a pill keeps its row while its point drifts across the middle line, and moves once it is well past', () => {
                                                                                      
                                                 
  const model = { x: 400, y: 200, w: 400, h: 300 };
  const mid = model.y + model.h / 2;
  const at = (dy: number, was?: 'top' | 'bottom'): In => ({ anchor: { x: 600, y: mid + dy }, w: 80, h: 24, was });
  assert.equal(layoutLabels([at(10)], model, VIEW)[0].side, 'bottom');
  assert.equal(layoutLabels([at(-10, 'bottom')], model, VIEW)[0].side, 'bottom', 'just over the line it stays');
  assert.equal(layoutLabels([at(-10)], model, VIEW)[0].side, 'top', 'with no history it takes the nearer row');
  assert.equal(layoutLabels([at(-0.25 * model.h, 'bottom')], model, VIEW)[0].side, 'top', 'well past the line it moves');
  assert.equal(layoutLabels([{ ...at(-10, 'bottom'), side: 'top' }], model, VIEW)[0].side, 'top', 'a side the scene names wins');
});
