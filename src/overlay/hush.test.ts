                                                 
                                                                                            
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./hush');
const { Hush, HUSH_MS } = (await import(new URL('./hush.ts', import.meta.url).href)) as Mod;

test('at rest nothing is refused', () => {
  const h = new Hush(() => 0);
  for (const w of ['speech', 'words', 'mark', 'clear'] as const) assert.equal(h.refuses(w), false, w);
  assert.deepEqual(h.finish(), { endsChat: false });
});

test('after a Close the card that starts talking and drawing is refused, the clear is not', () => {
  let t = 1000;
  const h = new Hush(() => t);
  h.start(true);
  t += 5000;                                                       
  assert.equal(h.refuses('speech'), true);
  assert.equal(h.refuses('words'), true);
  assert.equal(h.refuses('mark'), true);
  assert.equal(h.refuses('clear'), false, 'the stop itself must reach the screen');
  assert.deepEqual(h.finish(), { endsChat: true }, 'its done is not painted into the closed chat');
  assert.equal(h.refuses('speech'), false, 'and the next turn speaks');
});

test('a Stop or Escape keeps the chat, so its result still shows', () => {
  const h = new Hush(() => 0);
  h.start(false);
  assert.equal(h.refuses('mark'), true);
  assert.deepEqual(h.finish(), { endsChat: false });
});

test('the next question ends it, and so do two minutes', () => {
  let t = 0;
  const h = new Hush(() => t);
  h.start(true);
  h.clear();
  assert.equal(h.refuses('speech'), false, 'a new question owns the screen');
  h.start(true);
  t = HUSH_MS - 1;
  assert.equal(h.on(), true);
  t = HUSH_MS + 1;
  assert.equal(h.on(), false, 'a turn that never sends done cannot mute Wren for good');
  assert.deepEqual(h.finish(), { endsChat: false });
});
