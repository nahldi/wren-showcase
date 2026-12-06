                                                                                                                                                       
  
                                              




import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./escape.ts');
const { escapePlan } = (await import(new URL('./escape.ts', import.meta.url).href)) as Mod;

test('an Escape for another app, with nothing of Wren running, is not Wren press at all', () => {
  assert.equal(escapePlan({ from: 'hook', over: false, focused: false, running: false }), 'ignore');
});

test('an Escape for another app stops a running turn or voice and keeps the screen', () => {
  assert.equal(escapePlan({ from: 'hook', over: false, focused: false, running: true }), 'stop');
});

test('an Escape aimed at Wren is the close button, running or not', () => {
  for (const running of [true, false]) {
    assert.equal(escapePlan({ from: 'hook', over: true, focused: false, running }), 'close', 'the pointer is on something Wren drew');
    assert.equal(escapePlan({ from: 'hook', over: false, focused: true, running }), 'close', 'the overlay has the keyboard');
    assert.equal(escapePlan({ from: 'peek', over: false, focused: false, running }), 'close', 'the peek reported the key itself');
  }
});

test('every case has an answer, and only the unaimed idle press is ignored', () => {
  let ignored = 0;
  for (const from of ['hook', 'peek'] as const)
    for (const over of [true, false])
      for (const focused of [true, false])
        for (const running of [true, false]) {
          const plan = escapePlan({ from, over, focused, running });
          assert.ok(['ignore', 'stop', 'close'].includes(plan));
          if (plan === 'ignore') ignored++;
        }
  assert.equal(ignored, 1);
});
