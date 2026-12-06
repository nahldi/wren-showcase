                                                  
                                                                                         
                                                                                             
                                                          
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./shake');
const { ShakeDetector, configFor } = (await import(new URL('./shake.ts', import.meta.url).href)) as Mod;

type Pt = { x: number; y: number; t: number; buttons?: number };

                                                                                     
function shake(amp: number, hz: number, ms: number, rateHz = 60, t0 = 0, axis: 'x' | 'y' | 'xy' = 'x', jitter = 0): Pt[] {
  const out: Pt[] = [];
  const dt = 1000 / rateHz;
  let seed = 7;
  const noise = () => {
    seed = (seed * 48271) % 2147483647;
    return ((seed / 2147483647) * 2 - 1) * jitter;
  };
  for (let t = 0; t <= ms; t += dt) {
    const v = amp * Math.sin((2 * Math.PI * hz * t) / 1000);
    const x = axis === 'y' ? 400 : 400 + v + noise();
    const y = axis === 'x' ? 300 : 300 + v + noise();
    out.push({ x, y, t: t0 + t });
  }
  return out;
}

function run(pts: Pt[], sensitivity = 0.5) {
  const d = new ShakeDetector(configFor(sensitivity));
  const hits: number[] = [];
  for (const p of pts) if (d.feed(p.x, p.y, p.t, p.buttons ?? 0)) hits.push(p.t);
  return hits;
}

test('a deliberate 5 Hz shake fires exactly once', () => {
  const hits = run(shake(50, 5, 1400));
  assert.equal(hits.length, 1, `hits at ${hits.join(', ')}`);
  assert.ok(hits[0] < 700, `fired at ${hits[0]} ms, should be inside the first strokes`);
});

test('a second shake after the debounce fires again, so it is one hit per shake', () => {
  const pts = [...shake(50, 5, 600), ...shake(50, 5, 600, 60, 2000)];
  const hits = run(pts);
  assert.equal(hits.length, 2, `hits at ${hits.join(', ')}`);
});

test('a lighter and slower shake still fires at the default sensitivity', () => {
  const hits = run(shake(30, 4, 1000));
  assert.equal(hits.length, 1, `hits at ${hits.join(', ')}`);
});

test('a plain mouse at 125 Hz behaves the same as the coalesced 60 Hz stream', () => {
  assert.equal(run(shake(45, 5, 900, 125)).length, 1);
});

test('shaking up and down, or diagonally, counts too', () => {
  assert.equal(run(shake(45, 5, 900, 60, 0, 'y')).length, 1);
  assert.equal(run(shake(45, 5, 900, 60, 0, 'xy')).length, 1);
});

test('hand jitter on top of a shake does not break it', () => {
  assert.equal(run(shake(45, 5, 900, 60, 0, 'x', 2.5)).length, 1);
});

test('a hard fast sweep across three monitors never fires', () => {
                                                                                            
                                                                     
  const pts: Pt[] = [];
  let t = 0;
  for (let i = 0; i < 26; i++, t += 16.7) {
    const total = i * 250;
    const x = total < 1920 ? total : total < 1920 + 2048 ? total - 1920 : total - 3968;
    pts.push({ x, y: 540, t });
  }
  const d = new ShakeDetector(configFor(1));
  let fired = false;
  for (const [i, p] of pts.entries()) {
    if (i === 8 || i === 16) d.reset();                                    
    if (d.feed(p.x, p.y, p.t)) fired = true;
  }
  assert.equal(fired, false);
});

test('overshooting a target and coming back is travel, not a shake', () => {
  const pts: Pt[] = [];
  let t = 0;
  for (let i = 0; i < 20; i++, t += 16.7) pts.push({ x: 100 + i * 80, y: 300, t });
  for (let i = 0; i < 6; i++, t += 16.7) pts.push({ x: 1700 - i * 50, y: 300, t });
  for (let i = 0; i < 6; i++, t += 16.7) pts.push({ x: 1400 + i * 30, y: 300, t });
  assert.equal(run(pts, 1).length, 0);
});

test('a game recentring the pointer every frame is a sawtooth, not a shake', () => {
  const pts: Pt[] = [];
  let t = 0;
  for (let cycle = 0; cycle < 20; cycle++) {
    for (let i = 1; i <= 5; i++, t += 16.7) pts.push({ x: 960 + i * 12, y: 540 + i * 3, t });
    pts.push({ x: 960, y: 540, t });
    t += 16.7;
  }
  assert.equal(run(pts, 1).length, 0);
});

test('drawing a circle reverses too slowly to count', () => {
  const pts: Pt[] = [];
  for (let t = 0; t < 3000; t += 16.7) {
    const a = (2 * Math.PI * t) / 1200;
    pts.push({ x: 600 + 80 * Math.cos(a), y: 400 + 80 * Math.sin(a), t });
  }
  assert.equal(run(pts, 1).length, 0);
});

test('a resting hand that wobbles a few pixels never fires', () => {
  assert.equal(run(shake(6, 6, 2000), 1).length, 0);
});

test('fast scribbling with the button held is a drag, never a shake', () => {
  const pts = shake(50, 5, 1000).map((p) => ({ ...p, buttons: 1 }));
  assert.equal(run(pts, 1).length, 0);
});

test('low sensitivity needs a longer, more vigorous shake', () => {
  assert.equal(run(shake(50, 5, 450), 0).length, 0, 'two and a half strokes are not enough on low');
  assert.equal(run(shake(50, 5, 1000), 0).length, 1, 'a full second of it is');
});

test('a pause between two half shakes starts over', () => {
  const pts = [...shake(50, 5, 300), ...shake(50, 5, 300, 60, 700)];
  assert.equal(run(pts, 0.5).length, 0);
});
