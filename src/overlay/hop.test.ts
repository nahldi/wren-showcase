                                                
                                                                                    
                                                                                                                
                                                                       
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./hop');
const { hopVeil, laidOutFor } = (await import(new URL('./hop.ts', import.meta.url).href)) as Mod;

const tick = () => new Promise((r) => setTimeout(r, 0));
const D1 = { w: 2560, h: 1440, scale: 1.25 };
const D3 = { w: 1920, h: 1080, scale: 1 };

                                                                                 
function rig() {
  const frames: Array<() => void> = [];
  const timers: Array<{ fn: () => void; off: boolean }> = [];
  const shown: boolean[] = [];
  const veil = hopVeil({
    setHidden: (on) => shown.push(!on),
    frame: () => new Promise<void>((r) => frames.push(r)),
    later: (fn) => {
      const t = { fn, off: false };
      timers.push(t);
      return () => {
        t.off = true;
      };
    },
  });
  async function frame() {
    frames.splice(0).forEach((r) => r());
    await tick();
  }
  function limit() {
    for (const t of timers) {
      if (t.off) continue;
      t.off = true;
      t.fn();
    }
  }
  return { veil, shown, frame, limit };
}

test('the 1.0 screen to the 1.25 one: hidden through both wrong layouts, shown on the right one', async () => {
  const r = rig();
  void r.veil.hide();
  assert.deepEqual(r.shown, [false]);
  r.veil.target(D1);
  r.veil.check({ w: 1920, h: 1080, dpr: 1 });                                                      
  await r.frame();
  assert.equal(r.veil.hidden, true);
  r.veil.check({ w: 2560, h: 1440, dpr: 1 });                                              
  await r.frame();
  assert.equal(r.veil.hidden, true);
  r.veil.check({ w: 2048, h: 1152, dpr: 1.25 });
  assert.equal(r.veil.hidden, true, 'not before the frame that paints the right layout');
  await r.frame();
  assert.equal(r.veil.hidden, false);
  assert.deepEqual(r.shown, [false, true]);
});

test('the 1.25 screen to the 1.0 one, the same', async () => {
  const r = rig();
  void r.veil.hide();
  r.veil.target(D3);
  r.veil.check({ w: 2048, h: 1152, dpr: 1.25 });
  await r.frame();
  r.veil.check({ w: 1536, h: 864, dpr: 1.25 });
  await r.frame();
  assert.equal(r.veil.hidden, true);
  r.veil.check({ w: 1920, h: 1080, dpr: 1 });
  await r.frame();
  assert.equal(r.veil.hidden, false);
});

test('hide says it is done only after two frames have gone by hidden', async () => {
  const r = rig();
  let done = false;
  void r.veil.hide().then(() => {
    done = true;
  });
  await tick();
  assert.equal(done, false);
  await r.frame();
  assert.equal(done, false);
  await r.frame();
  assert.equal(done, true);
});

test('a layout that fits counts only once the screen it went to is known', async () => {
  const r = rig();
  void r.veil.hide();
  r.veil.check({ w: 2048, h: 1152, dpr: 1.25 });
  await r.frame();
  await r.frame();
  assert.equal(r.veil.hidden, true);
});

test('a second hop before the first settles waits for the second screen', async () => {
  const r = rig();
  void r.veil.hide();
  r.veil.target(D1);
  void r.veil.hide();
  r.veil.target(D3);
  r.veil.check({ w: 2048, h: 1152, dpr: 1.25 });
  await r.frame();
  assert.equal(r.veil.hidden, true);
  r.veil.check({ w: 1920, h: 1080, dpr: 1 });
  await r.frame();
  assert.equal(r.veil.hidden, false);
  assert.deepEqual(r.shown, [false, true], 'hidden once, shown once');
});

test('a showing that was due for one hop does not lift the next one', async () => {
  const r = rig();
  void r.veil.hide();
  r.veil.target(D1);
  r.veil.check({ w: 2048, h: 1152, dpr: 1.25 });
  void r.veil.hide();                                               
  await r.frame();
  assert.equal(r.veil.hidden, true);
});

test('the veil never stays: it lifts itself at the limit', async () => {
  const r = rig();
  void r.veil.hide();
  r.limit();
  assert.equal(r.veil.hidden, false);
  assert.deepEqual(r.shown, [false, true]);
});

test('laidOutFor reads CSS pixels at the screen scale', () => {
  assert.equal(laidOutFor({ w: 2048, h: 1152, dpr: 1.25 }, D1), true);
  assert.equal(laidOutFor({ w: 2560, h: 1440, dpr: 1 }, D1), false);
  assert.equal(laidOutFor({ w: 1536, h: 864, dpr: 1.25 }, { w: 1920, h: 1080, scale: 1.25 }), true);
  assert.equal(laidOutFor({ w: 1920, h: 1080, dpr: 1 }, { w: 1920, h: 1080, scale: 0 }), false);
});
