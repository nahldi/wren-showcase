                                                                                 
                                                                                         
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });

                                                                             
const monitor = { id: 7, x: 2560, y: 0, w: 2560, h: 1440, scale: 1.25, hz: 60 };
const shots = [{ monitor, width: 1456, height: 819 }];
const refs = [{ id: '12', label: 'Privacy policy', kind: 'link', x: 700, y: 400, w: 56, h: 20, screen: 1 }];

test('a screen item clicks at its centre on the real monitor', () => {
  const a = turn.clickArgs({ ref: '#12' }, shots, refs, 'pixels');
                                                                                     
  assert.ok(Math.abs(a.sx - (2560 + (728 / 1456) * 2560)) < 2, `sx ${a.sx}`);
  assert.ok(Math.abs(a.sy - (410 / 819) * 1440) < 2, `sy ${a.sy}`);
  assert.equal(a.what, 'Privacy policy');
});

test('a point on the screenshot clicks there, in norm1000 too', () => {
  const a = turn.clickArgs({ x: 500, y: 250, what: 'Accept' }, shots, refs, 'norm1000');
  assert.ok(Math.abs(a.sx - (2560 + 1280)) < 2 && Math.abs(a.sy - 360) < 2, `${a.sx},${a.sy}`);
  assert.equal(a.what, 'Accept');
});

test('nothing resolves, nothing is clicked, and the reason says why', () => {
  for (const [args, why] of [
    [{ ref: '#99' }, /no screen item/],
    [{ x: 5000, y: 10 }, /off the screenshot/],
    [{}, /no target/],
    [{ ref: '#12', sx: 1, sy: 1 }, null],
  ]) {
    const a = turn.clickArgs(args, shots, refs, 'pixels');
    if (why) {
      assert.equal(a.sx, undefined);
      assert.match(a.why, why);
    } else assert.ok(a.sx > 2560, 'a model-written sx is replaced, never trusted');
  }
});
