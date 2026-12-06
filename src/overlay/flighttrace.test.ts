                                                        
  
                                                                                      
                                                                                           
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./flighttrace');
const { FlightTrace } = (await import(new URL('./flighttrace.ts', import.meta.url).href)) as Mod;

function rig() {
  let now = 1000;
  const saved: { reason: string; trace: string }[] = [];
  const ft = new FlightTrace(
    async (reason, trace) => {
      saved.push({ reason, trace });
    },
    () => now,
  );
  return { ft, saved, at: (ms: number) => (now = ms), step: (ms: number) => (now += ms) };
}

test('a calm minute saves nothing and keeps what happened', () => {
  const { ft, saved, step } = rig();
  ft.openChanged(true);
  ft.animating('notch', true);
  for (let i = 0; i < 30; i++) ft.frame(16.7);
  ft.animating('notch', false);
  step(5000);
  ft.openChanged(false);
  assert.equal(saved.length, 0);
  const d = JSON.parse(ft.dump());
  assert.deepEqual(d.events.map((e: { kind: string }) => e.kind), ['open', 'anim-start', 'anim-end', 'fold']);
  assert.equal(d.frames.length, 30);
});

test('a frame over 50 ms during an animation saves, and the same frame while idle does not', () => {
  const { ft, saved } = rig();
  ft.frame(80);
  assert.equal(saved.length, 0, 'no animation running');
  ft.animating('notch', true);
  ft.frame(16);
  ft.frame(72);
  assert.equal(saved.length, 1);
  assert.match(saved[0].reason, /72 ms frame during notch/);
  assert.ok(JSON.parse(saved[0].trace).frames.some((f: { ms: number }) => f.ms === 72));
});

test('three open-and-fold flips inside ten seconds save; slower ones do not', () => {
  const slow = rig();
  for (let i = 0; i < 6; i++) {
    slow.ft.openChanged(i % 2 === 0);
    slow.step(2500);
  }
  assert.equal(slow.saved.length, 0, 'six changes over 15 s');
  const fast = rig();
  for (let i = 0; i < 6; i++) {
    fast.ft.openChanged(i % 2 === 0);
    fast.step(600);
  }
  assert.equal(fast.saved.length, 1);
  assert.match(fast.saved[0].reason, /3 open-and-fold flips/);
});

test('a menu open over a minute with no input saves; input keeps it quiet', () => {
  const { ft, saved, step } = rig();
  ft.menu('Answers model', true);
  step(30_000);
  ft.input();
  step(45_000);
  ft.checkMenus();
  assert.equal(saved.length, 0, 'input 45 s ago');
  step(20_000);
  ft.checkMenus();
  assert.equal(saved.length, 1);
  assert.match(saved[0].reason, /Answers model menu open over a minute/);
  ft.menu('Answers model', false);
});

test('an error saves, and saves are at most one per 15 s', () => {
  const { ft, saved, step } = rig();
  ft.error('boom');
  ft.error('boom again');
  assert.equal(saved.length, 1);
  step(15_001);
  ft.error('later');
  assert.equal(saved.length, 2);
});

test('an interrupted animation (two starts, one end) is not left running', () => {
  const { ft } = rig();
  ft.animating('notch', true);
  ft.animating('notch', true);
  ft.animating('notch', false);
  assert.deepEqual(JSON.parse(ft.dump()).animating, []);
});

test('a long task just before a fold is reported saves, at the fold (VISUALS 23:53)', () => {
  const { ft, saved, step } = rig();
  ft.longTask(120);
  assert.equal(saved.length, 0, 'nothing animating and no change yet');
  step(30);
  ft.openChanged(false);
  assert.equal(saved.length, 1);
  assert.match(saved[0].reason, /120 ms task as the notch folded/);
});

test('a long task that ended 120 or 300 ms before a smooth open does not save (VISUALS 23:59)', () => {
  for (const gap of [120, 300]) {
    const { ft, saved, step } = rig();
    ft.longTask(200);
    step(gap);
    ft.openChanged(true);
    assert.equal(saved.length, 0, `${gap} ms before the open`);
  }
});

test('a long task during an animation or just after a change saves; one far from both does not', () => {
  const during = rig();
  during.ft.animating('notch', true);
  during.ft.longTask(90);
  assert.equal(during.saved.length, 1);
  const after = rig();
  after.ft.openChanged(true);
  after.step(200);
  after.ft.longTask(70);
  assert.equal(after.saved.length, 1);
  const far = rig();
  far.ft.openChanged(true);
  far.step(3000);
  far.ft.longTask(200);
  far.step(3000);
  far.ft.openChanged(false);
  assert.equal(far.saved.length, 0, 'the long task was 3 s from either change');
  const short = rig();
  short.ft.animating('notch', true);
  short.ft.longTask(40);
  assert.equal(short.saved.length, 0, 'under 50 ms');
});

test('only the last minute is kept', () => {
  const { ft, step } = rig();
  ft.note('old');
  step(61_000);
  ft.note('new');
  const kinds = JSON.parse(ft.dump()).events.map((e: { kind: string }) => e.kind);
  assert.deepEqual(kinds, ['new']);
});
