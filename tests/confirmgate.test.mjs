                                                            
  
                                         
  
                                                                                                          
                                                                                                 
                                                                                                    
                                                                                            
                                                                                               
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { gate: mod } = await loadTogether({ gate: 'shared/brain/confirmgate.ts' });
const { confirmGate, ARM_MS } = mod;

function harness() {
  let t = 1000;
  const shown = [];
  const g = confirmGate((card) => shown.push(card), () => t);
  return { g, shown, on: () => shown.at(-1), tick: (ms) => (t += ms) };
}

test('a second request queues behind the card on screen instead of replacing it', async () => {
  const { g, on, tick } = harness();
  const a = g.request({ title: 'A', danger: true });
  const b = g.request({ title: 'B', danger: true });
  assert.equal(on().title, 'A', 'B replaced the card the person is reading');
  tick(ARM_MS);
  assert.equal(g.answer(on().id, true), true);
  assert.equal(await a, true);
  assert.equal(on().title, 'B', 'B is shown once A is answered');
  tick(ARM_MS);
  assert.equal(g.answer(on().id, false), true);
  assert.equal(await b, false);
  assert.equal(on(), null);
});

test('an answer counts only for the card it was given on', async () => {
  const { g, on, tick } = harness();
  const a = g.request({ title: 'A' });
  const idA = on().id;
  const b = g.request({ title: 'B', danger: true });
  g.answer(idA, false);
  assert.equal(await a, false);
  tick(ARM_MS);
  assert.equal(g.answer(idA, true), false, 'a Yes for A, which is gone, landed on B');
  assert.equal(on().title, 'B');
  g.answer(on().id, false);
  assert.equal(await b, false);
});

test('a Yes on a danger card is ignored for its first ARM_MS; a No is not', async () => {
  const { g, on, tick } = harness();
  const a = g.request({ title: 'Start Claude Code?', danger: true });
  tick(ARM_MS - 1);
  assert.equal(g.armed(on().id), false);
  assert.equal(g.answer(on().id, true), false, 'a Yes counted before the card armed');
  tick(1);
  assert.equal(g.armed(on().id), true);
  assert.equal(g.answer(on().id, true), true);
  assert.equal(await a, true);
  const b = g.request({ title: 'Again?', danger: true });
  assert.equal(g.answer(on().id, false), true, 'No is always allowed');
  assert.equal(await b, false);
  const c = g.request({ title: 'Open youtube.com?' });
  assert.equal(g.answer(on().id, true), true, 'a card that is not danger needs no wait');
  assert.equal(await c, true);
});

test('stopping the turn answers No to the card on screen and every queued one', async () => {
  const { g, on } = harness();
  const all = [g.request({ title: 'A', danger: true }), g.request({ title: 'B' }), g.request({ title: 'C' })];
  g.cancelAll();
  assert.deepEqual(await Promise.all(all), [false, false, false]);
  assert.equal(on(), null);
});
