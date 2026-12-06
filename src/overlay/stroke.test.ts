                                                   
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./stroke');
const { Stroke, Pen, DRAW_BUTTON, markedRegion, MAX_POINTS, PEN } = (await import(new URL('./stroke.ts', import.meta.url).href)) as Mod;

test('C48: a hold with no press draws nothing; each press is its own stroke; the region covers them', () => {
  const pen = new Pen();
                                                                                 
  for (let x = 0; x <= 200; x += 10) assert.equal(pen.feed(x, 50, 0), false);
  assert.equal(pen.path(), '');
  assert.equal(pen.meaningful(), false);
                                                                                          
  assert.equal(pen.feed(210, 50, 1), false);
                                      
  for (let x = 300; x <= 360; x += 10) pen.feed(x, 100, DRAW_BUTTON);
  pen.feed(370, 100, 0);
                                                             
  pen.feed(500, 300, 0);
                                                                          
  for (let y = 400; y <= 460; y += 10) pen.feed(600, y, DRAW_BUTTON | 1);
  assert.equal(pen.strokes.length, 2);
  assert.equal((pen.path().match(/M/g) ?? []).length, 2, pen.path());
  assert.ok(!pen.path().includes('L500 300'), 'the move between presses was drawn');
  const r = markedRegion(pen.merged(), null);
  assert.ok(r);
  assert.deepEqual(r!.box, { x: 300 - PEN / 2, y: 100 - PEN / 2, w: 300 + PEN, h: 360 + PEN });
});

test('hand noise under the step is dropped, real movement is kept', () => {
  const s = new Stroke();
  assert.equal(s.add(100, 100), true);
  assert.equal(s.add(101, 101), false);
  assert.equal(s.add(110, 100), true);
  assert.equal(s.points.length, 2);
  assert.equal(Math.round(s.length()), 10);
});

test('a dot or a twitch is not a marked region, a short line is', () => {
  const dot = new Stroke();
  dot.add(10, 10);
  dot.add(15, 10);
  assert.equal(markedRegion(dot, null), null);
  const line = new Stroke();
  for (let x = 0; x <= 40; x += 5) line.add(x, 20);
  const r = markedRegion(line, null);
  assert.ok(r);
  assert.deepEqual(r!.box, { x: -PEN / 2, y: 20 - PEN / 2, w: 40 + PEN, h: PEN });
});

test('the region maps to physical pixels on a scaled monitor', () => {
  const s = new Stroke();
  s.add(100, 50);
  s.add(200, 50);
  const r = markedRegion(s, { id: 7, x: 2560, y: 0, w: 1920, h: 1080, scale: 1.25 });
  assert.ok(r);
  assert.equal(r!.monitor, 7);
  assert.deepEqual(r!.points, [
    [2560 + 125, 63],
    [2560 + 250, 63],
  ]);
  assert.equal(r!.box.x, Math.round(2560 + (100 - PEN / 2) * 1.25));
});

test('a long hold stays bounded', () => {
  const s = new Stroke();
  for (let i = 0; i < MAX_POINTS * 2; i++) s.add(i * 5, 0);
  assert.equal(s.points.length, MAX_POINTS);
});

test('the path bends through midpoints and ends on the last point', () => {
  const s = new Stroke();
  s.add(0, 0);
  s.add(10, 0);
  s.add(10, 10);
  const d = s.path();
  assert.ok(d.startsWith('M0 0 Q10 0 10 5'), d);
  assert.ok(d.endsWith('L10 10'), d);
});
