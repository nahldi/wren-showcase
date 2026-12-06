                                                                                       
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Mod = typeof import('./zoom.ts');
const { wheelZoom, panFor, clampPan, panAfter, ZOOM_MIN, ZOOM_MAX } = (await import(new URL('./zoom.ts', import.meta.url).href)) as Mod;

test('the wheel goes in to eight times and out to a little past the whole model, and no further', () => {
  assert.equal(ZOOM_MAX, 8);
  let z = 1;
  for (let i = 0; i < 100; i++) z = wheelZoom(z, -120, false);
  assert.equal(z, ZOOM_MAX);
  for (let i = 0; i < 200; i++) z = wheelZoom(z, 120, false);
  assert.equal(z, ZOOM_MIN);
                                                                                        
  const step = wheelZoom(1, -120, false);
  assert.ok(step > 1.15 && step < 1.25, `one notch went to ${step}`);
                                                                          
  assert.ok(wheelZoom(1, -10, true) > wheelZoom(1, -10, false));
  assert.equal(wheelZoom(2, Number.NaN, false), 2);
});

test('the point under the pointer stays under it', () => {
                                                                                                 
                                                                                               
  const look: [number, number, number] = [10, 20, 30];
  const under: [number, number, number] = [110, -30, 30];
  for (const [before, after] of [[1, 2], [2, 5], [5, 2], [1.3, 1.31], [3, 8]]) {
    const d = panFor(look, under, before, after);
    const look2 = [look[0] + d[0], look[1] + d[1], look[2] + d[2]];
    for (let i = 0; i < 3; i++) {
      const was = (under[i] - look[i]) * before;
      const now = (under[i] - look2[i]) * after;
      assert.ok(Math.abs(was - now) < 1e-9, `axis ${i}, ${before} to ${after}: ${was} against ${now}`);
    }
  }
                                                                    
  assert.deepEqual(panFor(look, look, 1, 4), [0, 0, 0]);
  assert.deepEqual(panFor(look, under, 2, 2), [0, 0, 0]);
  assert.deepEqual(panFor(look, under, 0, 2), [0, 0, 0]);
});

test('the model cannot be lost: the pan is held to its reach, and zooming out to the whole model centres it', () => {
  assert.deepEqual(clampPan([3, 4, 0], 10), [3, 4, 0]);
  const held = clampPan([30, 40, 0], 10);
  assert.ok(Math.abs(Math.hypot(...held) - 10) < 1e-9);
  assert.ok(Math.abs(held[0] / held[1] - 0.75) < 1e-9, 'the direction changed');
  assert.deepEqual(clampPan([1, 1, 1], 0), [0, 0, 0]);
                                                                       
  assert.deepEqual(panAfter([50, 0, 0], [50, 0, 0], [80, 0, 0], 2, 1, 100), [0, 0, 0]);
  assert.deepEqual(panAfter([50, 0, 0], [50, 0, 0], [80, 0, 0], 1.2, 0.8, 100), [0, 0, 0]);
                                                              
  const far = panAfter([0, 0, 0], [0, 0, 0], [1000, 0, 0], 1, 8, 60);
  assert.ok(Math.abs(far[0] - 60) < 1e-9 && far[1] === 0);
                                                                                            
  assert.deepEqual(panAfter([5, 0, 0], [5, 0, 0], null, 2, 3, 100), [5, 0, 0]);
});

                                                                                              
const render = readFileSync(new URL('./render.ts', import.meta.url), 'utf8');
const host = readFileSync(new URL('../overlay/sceneHost.ts', import.meta.url), 'utf8');

test('the renderer zooms through these, and the model on screen takes the wheel', () => {
  assert.match(render, /userZoom = wheelZoom\(userZoom, e\.deltaY, e\.ctrlKey\);/);
  assert.match(render, /const next = panAfter\(\[userPan\.x, userPan\.y, userPan\.z\], \[look\.x, look\.y, look\.z\], hit \? \[hit\.x, hit\.y, hit\.z\] : null, before, userZoom, shown\.dist \* 0\.6\);/);
  assert.match(render, /const target = shown\.target\.clone\(\)\.add\(userPan\);/);
  assert.doesNotMatch(render, /Math\.min\(3, userZoom/);
  assert.match(host, /interactive: true,[\s\S]{0,260}?zoom: true,/);
});
