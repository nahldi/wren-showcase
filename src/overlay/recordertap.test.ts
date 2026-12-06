                                                        
                                                                                                                                                                                   







import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('../../shared/brain/recorder');
const { Recording, MAX_SECONDS } = (await import(new URL('../../shared/brain/recorder.ts', import.meta.url).href)) as Mod;

type Inner = { accept(f: Float32Array): void; onFrame?: (f: Float32Array) => void; onLevel?: (l: number) => void; onCap?: () => void };

                                                                              
function wired(onFrame?: (f: Float32Array) => void, onCap?: () => void) {
  const r = new Recording();
  const i = r as unknown as Inner;
  i.onLevel = () => {};
  i.onFrame = onFrame;
  i.onCap = onCap;
  return { r, feed: (f: Float32Array) => i.accept(f), inner: i };
}

const frame = (fill: number, n = 128) => new Float32Array(n).fill(fill);

test('the tap gets a copy, not the frame the recording keeps', () => {
  const got: Float32Array[] = [];
  const { r, feed } = wired((f) => got.push(f));
  const sent = frame(0.5);
  feed(sent);
  assert.equal(got.length, 1);
  assert.notEqual(got[0], sent, 'the same object would let a worker write through what stop owes');
  assert.notEqual(got[0].buffer, sent.buffer, 'and the same buffer would be the same race one level down');
                                                                               
  got[0].fill(0);
  const out = (r as unknown as { chunks: Float32Array[] }).chunks[0];
  assert.equal(out[0], 0.5, 'the kept frame is untouched by the consumer');
});

test('frames arrive in order while the key is still down', () => {
  const got: number[] = [];
  const { feed } = wired((f) => got.push(f[0]));
  for (const v of [0.1, 0.2, 0.3, 0.4]) feed(frame(v));
  assert.deepEqual(
    got.map((v) => Math.round(v * 10) / 10),
    [0.1, 0.2, 0.3, 0.4],
  );
});

test('a tap that throws is dropped once and the recording carries on', () => {
  let calls = 0;
  const { r, feed, inner } = wired(() => {
    calls++;
    throw new Error('the worker went away');
  });
  for (let i = 0; i < 5; i++) feed(frame(0.2));
  assert.equal(calls, 1, 'a broken tap does not get 125 chances a second');
  assert.match(r.tapFailed, /the worker went away/);
  assert.equal(inner.onFrame, undefined);
                                                                       
  assert.equal((r as unknown as { chunks: Float32Array[] }).chunks.length, 5);
  assert.equal((r as unknown as { samples: number }).samples, 5 * 128);
});

test('the tap stops at the recording ceiling, and the cap fires once', () => {
  const got: Float32Array[] = [];
  let capped = 0;
  const { r, feed } = wired((f) => got.push(f), () => capped++);
  const big = new Float32Array(MAX_SECONDS * 16000);
  feed(big);
  assert.equal(got.length, 1, 'the frame that fits is tapped');
  feed(frame(0.9));
  feed(frame(0.9));
  assert.equal(got.length, 1, 'nothing past the ceiling is collected, so nothing past it is tapped');
  assert.equal(capped, 1, 'and the caller is told exactly once');
  assert.equal(r.capped, true);
});

test('nothing survives stop: a late frame reaches no consumer', () => {
  (globalThis as { window?: unknown }).window ??= { clearTimeout: () => {}, setTimeout: () => 0 };
  const got: Float32Array[] = [];
  const { r, feed } = wired((f) => got.push(f));
  feed(frame(0.3));
  const samples = r.stop();
  assert.equal(samples.length, 128, 'stop still returns the authoritative audio');
  feed(frame(0.4));
  assert.equal(got.length, 1, 'a frame queued on the port after stop goes nowhere');
});

test('the turn path can tell whether this build has the tap', () => {
                                                                                             
                                                                             
  assert.equal(Recording.prototype.start.length, 3);
});
