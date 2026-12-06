                                                                                                                                      
  
                                               


import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./interim');
const { applyInterim, hasInterim, interimText, noInterim, settleInterim } = (await import(new URL('./interim.ts', import.meta.url).href)) as Mod;

type Ev = Parameters<Mod['applyInterim']>[1];

                                                                                               
function chunk(seq: number, confirmed: string, guess: string, extra: Partial<Extract<Ev, { kind: 'text' }>> = {}): Ev {
  return { kind: 'text', seq, confirmed, guess, grew: false, contradicted: false, audioSeconds: seq * 0.6, ...extra };
}

test('nothing is drawn until the first pass says something', () => {
  assert.equal(hasInterim(noInterim), false);
  const v = applyInterim(noInterim, chunk(1, '', 'Remind me'));
  assert.equal(hasInterim(v), true);
  assert.deepEqual([v.confirmed, v.guess, v.live], ['', 'Remind me', true]);
});

test('a guess becomes a confirmed prefix as the passes agree', () => {
  let v = noInterim;
  v = applyInterim(v, chunk(1, '', 'Remind me in 20 minutes to check the bill.'));
  v = applyInterim(v, chunk(2, 'Remind me in 20 minutes to check the', 'build.', { grew: true }));
  assert.equal(v.confirmed, 'Remind me in 20 minutes to check the');
  assert.equal(v.guess, 'build.');
  assert.equal(interimText(v), 'Remind me in 20 minutes to check the build.');
});

test('a contradicted pass keeps the guess already on screen rather than blanking it', () => {
  let v = applyInterim(noInterim, chunk(1, 'Why is the install folder so large and what can I', 'delete safely?'));
  v = applyInterim(v, chunk(2, 'Why is the install folder so large and what can I', '', { contradicted: true }));
  assert.equal(v.guess, 'delete safely?', 'the words the operator is reading must not flicker out and back');
  assert.equal(v.confirmed, 'Why is the install folder so large and what can I');
  assert.equal(v.live, true);
});

test('confirmed text never shrinks, whatever the stream sends', () => {
  let v = applyInterim(noInterim, chunk(1, 'Start a background task that runs the', 'test suite'));
  v = applyInterim(v, chunk(2, 'Start a background', 'task'));
  assert.equal(v.confirmed, 'Start a background task that runs the');
  assert.equal(v.guess, 'task', 'the guess is still the newest one; only the settled prefix is held');
});

test('a chunk from behind is ignored, and a seq of 1 starts a new stream', () => {
  let v = applyInterim(noInterim, chunk(4, 'open the', 'settings panel'));
  const same = applyInterim(v, chunk(3, 'something else', 'entirely'));
  assert.equal(same, v, 'a late chunk returns the same object, so nothing re-renders');
  v = applyInterim(v, chunk(1, '', 'a new question'));
  assert.deepEqual([v.confirmed, v.guess, v.seq], ['', 'a new question', 1]);
});

test('interim work stopping keeps the words and stops the caret', () => {
  let v = applyInterim(noInterim, chunk(1, 'Can you point at the button', 'I need'));
  v = applyInterim(v, { kind: 'stopped', reason: 'interim passes are too slow on this machine to keep up' });
  assert.equal(v.confirmed, 'Can you point at the button');
  assert.equal(v.guess, 'I need');
  assert.equal(v.live, false);
  assert.match(v.stopped, /too slow/);
                                                                                       
  v = applyInterim(v, chunk(2, 'Can you point at the button I need', 'to press'));
  assert.deepEqual([v.live, v.stopped], [true, '']);
});

test('the key coming up stops the caret and keeps every word', () => {
  const v = applyInterim(noInterim, chunk(1, 'Open the settings', 'panel'));
  const up = settleInterim(v);
  assert.deepEqual([up.confirmed, up.guess, up.live], ['Open the settings', 'panel', false]);
  assert.equal(settleInterim(up), up, 'a second release changes nothing, so nothing re-renders');
  assert.equal(settleInterim(noInterim), noInterim);
});

test('a cancelled turn clears everything', () => {
  const v = applyInterim(applyInterim(noInterim, chunk(1, 'half a', 'question')), { kind: 'clear' });
  assert.deepEqual(v, noInterim);
  assert.equal(hasInterim(v), false);
});
