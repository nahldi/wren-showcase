                                                   
                                                                                         
                                                                                          
                                                                                          
               
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./charts');
const { fmtValue, cut, barLayout, lineLayout, timelineLayout, MAX_POINTS, LABEL_H, VALUE_H, TITLE_H } = (await import(new URL('./charts.ts', import.meta.url).href)) as Mod;

const box = { x: 0, y: 0, w: 400, h: 200 };

test('numbers read the way a person says them', () => {
  assert.equal(fmtValue(12), '12');
  assert.equal(fmtValue(9.5), '9.5');
  assert.equal(fmtValue(9.04), '9');
  assert.equal(fmtValue(1234), '1.2k');
  assert.equal(fmtValue(3400000), '3.4M');
  assert.equal(fmtValue(-7), '-7');
  assert.equal(fmtValue(Number.NaN), '');
});

test('labels are cut to the slot with one ellipsis', () => {
  assert.equal(cut('  Quarter   one ', 8), 'Quarter…');
  assert.equal(cut('Q1', 8), 'Q1');
});

test('bars stand on one baseline, scaled so the tallest leaves room for its number', () => {
  const l = barLayout([{ label: 'Q1', value: 10 }, { label: 'Q2', value: 20 }, { label: 'Q3', value: 5 }], box, true);
  assert.equal(l.baseline, 200 - LABEL_H);
  const chartH = l.baseline - TITLE_H - VALUE_H;
  assert.equal(l.bars[1].h, chartH, 'the tallest bar fills the chart height');
  assert.equal(l.bars[0].h, Math.round(chartH / 2));
  assert.equal(l.bars[2].h, Math.round(chartH / 4));
  for (const b of l.bars) assert.equal(b.y + b.h, l.baseline, 'every bar ends on the baseline');
  assert.ok(l.bars[0].x < l.bars[1].x && l.bars[1].x < l.bars[2].x, 'left to right in the order given');
  assert.deepEqual(l.bars.map((b) => b.value), ['10', '20', '5']);
});

test('a value below zero is a zero-height bar with its real number, never a bar going down', () => {
  const l = barLayout([{ label: 'a', value: -4 }, { label: 'b', value: 8 }], box, false);
  assert.equal(l.bars[0].h, 0);
  assert.equal(l.bars[0].value, '-4');
});

test('a line graph puts points at slot centres and the path joins them in order', () => {
  const l = lineLayout([{ label: 'Jan', value: 1 }, { label: 'Feb', value: 3 }, { label: 'Mar', value: 2 }], box, false);
  assert.deepEqual(l.pts.map((p) => p.x), [400 / 6, 200, 400 - 400 / 6].map((v) => Math.round(v * 10) / 10));
  assert.ok(l.pts[1].y < l.pts[0].y && l.pts[1].y < l.pts[2].y, 'the highest value is the highest point');
  assert.equal(l.pts[0].y, Math.round((l.baseline - (1 / 3) * (l.baseline - VALUE_H)) * 10) / 10, 'scaled from zero, to a tenth of a pixel');
  assert.match(l.path, /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/);
  assert.ok(l.len > 0);
});

test('never more than eight points, whatever arrives', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ label: `p${i}`, value: i + 1 }));
  assert.equal(barLayout(many, box, false).bars.length, MAX_POINTS);
  assert.equal(lineLayout(many, box, false).pts.length, MAX_POINTS);
  assert.equal(timelineLayout(many.map((p) => ({ when: p.label, text: 'x' })), box, false).dots.length, MAX_POINTS);
});

test('a timeline spaces its events evenly and alternates captions past four so neighbours never touch', () => {
  const four = timelineLayout([1, 2, 3, 4].map((i) => ({ when: `d${i}`, text: `step ${i}` })), box, true);
  assert.ok(four.dots.every((d) => d.above), 'up to four, every caption sits above');
  assert.equal(four.dots[0].x, four.x1);
  assert.equal(four.dots[3].x, four.x2);
  const gaps = four.dots.slice(1).map((d, i) => Math.round(d.x - four.dots[i].x));
  assert.ok(gaps.every((g) => g === gaps[0]), 'even spacing');
  const six = timelineLayout([1, 2, 3, 4, 5, 6].map((i) => ({ when: `d${i}`, text: `step ${i}` })), box, true);
  assert.deepEqual(six.dots.map((d) => d.above), [true, false, true, false, true, false]);
  assert.equal(six.y, Math.round(TITLE_H + (200 - TITLE_H) / 2), 'the line sits in the middle of what is left under the title');
});
