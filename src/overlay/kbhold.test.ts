                                                   
                                                                                
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./kbhold');
const { keyboardHold } = (await import(new URL('./kbhold.ts', import.meta.url).href)) as Mod;

                                                                                                    
function slowCore() {
  const calls: boolean[] = [];
  const pending: Array<() => void> = [];
  const focus = (on: boolean) =>
    new Promise<void>((resolve) => {
      calls.push(on);
      pending.push(resolve);
    });
                                                                                               
  async function answerAll() {
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 0));
      const p = pending.splice(0);
      if (!p.length) return;
      p.forEach((f) => f());
    }
  }
  return { calls, focus, answerAll };
}
                                                                                         
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a close while the take is still on its way gives the keyboard back (the Close button race)', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
                                                                                             
                                                             
  const took = kb.take();
  await tick();
  assert.deepEqual(core.calls, [true], 'the take is on its way');
  const released = kb.release();
  await core.answerAll();
  await Promise.all([took, released]);
  assert.equal(kb.held, false, 'the hold must end released');
  assert.deepEqual(core.calls, [true, false], 'the core is asked to take, then to give back');
});

test('a take cancelled before it reached the core asks nothing', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
  const a = kb.take();
  const b = kb.release();
  await core.answerAll();
  await Promise.all([a, b]);
  assert.equal(kb.held, false);
  assert.deepEqual(core.calls, []);
});

test('a release with nothing held asks the core nothing', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
  await kb.release();
  assert.deepEqual(core.calls, []);
  assert.equal(kb.held, false);
});

test('two presses take once, and a later release lets go', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
  const a = kb.take();
  const b = kb.take();
  await core.answerAll();
  await Promise.all([a, b]);
  assert.equal(kb.held, true);
  assert.deepEqual(core.calls, [true]);
  const c = kb.release();
  await core.answerAll();
  await c;
  assert.equal(kb.held, false);
  assert.deepEqual(core.calls, [true, false]);
});

test('closed and opened again quickly ends holding, as the last request said', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
  const a = kb.take();
  await core.answerAll();
  await a;
  const b = kb.release();
  await tick();
  assert.deepEqual(core.calls, [true, false], 'the release is on its way');
  const c = kb.take();
  await core.answerAll();
  await Promise.all([b, c]);
  assert.equal(kb.held, true);
  assert.deepEqual(core.calls, [true, false, true]);
});

test('a hold the window gained by itself is still given back', async () => {
  const core = slowCore();
  const kb = keyboardHold({ focus: core.focus });
                                                                  
  kb.held = true;
  const r = kb.release();
  await core.answerAll();
  await r;
  assert.equal(kb.held, false);
  assert.deepEqual(core.calls, [false]);
});

test('a core without the command falls back, and the fallback never marks the hold', async () => {
  const seen: string[] = [];
  const kb = keyboardHold({
    focus: () => Promise.reject(new Error('no command')),
    fallbackTake: async () => {
      seen.push('take');
    },
    fallbackRelease: async () => {
      seen.push('release');
    },
  });
  await kb.take();
  assert.equal(kb.held, false, 'only the window focus event may say the fallback worked');
  kb.held = true;
  await kb.release();
  assert.deepEqual(seen, ['take', 'release']);
  assert.equal(kb.held, false);
});
