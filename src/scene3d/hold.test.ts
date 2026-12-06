                                                                                             
                                                                  
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./hold.ts');
const { holdLayout } = (await import(new URL('./hold.ts', import.meta.url).href)) as Mod;

const out = (px: number, ax: number) => ({ pill: { x: px, y: 10, w: 60, h: 20 }, from: { x: px + 30, y: 30 }, to: { x: ax, y: 120 }, side: 'top' as const });

test('a pill stays put while its part moves under the same key; only the leader end follows', () => {
  let r = holdLayout(null, 'k', [out(100, 130)], 220);
  r = holdLayout(r.held, 'k', [out(140, 170)], 220);
  assert.equal(r.outs[0]!.pill.x, 100);
  assert.equal(r.outs[0]!.to.x, 170);
});

test('a new key (the person moved the view, or a spin passed a step) lays the pills out afresh', () => {
  let r = holdLayout(null, 'k1', [out(100, 130)], 220);
  r = holdLayout(r.held, 'k2', [out(140, 170)], 220);
  assert.equal(r.outs[0]!.pill.x, 140);
});

test('a part gone past the reach from its pill lays them out afresh', () => {
  let r = holdLayout(null, 'k', [out(100, 130)], 220);
  r = holdLayout(r.held, 'k', [out(400, 430)], 220);
  assert.equal(r.outs[0]!.pill.x, 400);
});

test('a pill appearing or going lays them out afresh', () => {
  let r = holdLayout(null, 'k', [out(100, 130), null], 220);
  r = holdLayout(r.held, 'k', [out(140, 170), out(300, 320)], 220);
  assert.equal(r.outs[0]!.pill.x, 140);
});

test('the render loop keys the hold on the person view and the coarse view less the idle sway', async () => {
  const { readFileSync } = await import('node:fs');
  const r = readFileSync(new URL('./render.ts', import.meta.url), 'utf8');
  assert.match(r, /placed = holdPills\(userView, placed\);/);
  const cam = r.slice(r.indexOf('function cameraAt'), r.indexOf('function draw('));
  assert.match(cam, /const idle = !view\.spin/);
  assert.match(cam, /Math\.round\(\(az - idle\) \/ \(view\.spin \? 0\.2 : 5\)\)/);
  assert.match(r, /\|\$\{autoView\}`/);
});
