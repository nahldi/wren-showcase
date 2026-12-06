                                                                                    
  
                                           








import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');

globalThis.window ??= globalThis;
const asked = [];
class FakeWorker {
  onmessage = null;
  running = null;
  postMessage(m) {
    asked.push({ type: m.type, samples: m.audio?.length ?? 0, prefix: m.confirmedPrefix });
    if (m.type === 'cut') {
      if (this.running) this.running.cut = true;
      return;
    }
    const reply = (data, ms) => setTimeout(() => this.onmessage?.({ data: { id: m.id, ...data } }), ms);
    if (m.type === 'interim') {
      const job = { cut: false };
      this.running = job;
      setTimeout(() => {
        if (this.running === job) this.running = null;
        this.onmessage?.({ data: { id: m.id, type: 'result', interim: true, text: job.cut ? 'What is the' : 'What is the capital of France?', ms: 200, cut: job.cut } });
      }, job.cut ? 20 : 200);
    } else if (m.type === 'transcribe') reply({ type: 'result', text: 'What is the capital of France?', ms: 400, device: 'webgpu' }, 400);
  }
  terminate() {}
}
globalThis.Worker = FakeWorker;

const stubs = {
  './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const isLocalOnly = () => false;',
  './modelcache': 'export const cacheInfo = async () => ({ present: true }); export const clearCache = async () => {}; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
  './recorder': 'export const bytesToB64 = () => ""; export const MAX_SECONDS = 120; export const toWav = () => new Uint8Array();',
};
const plugin = {
  name: 'b2-stt',
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'b2' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'b2' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
  },
};
const built = await esbuild.build({ entryPoints: [at('shared/brain/stt.ts')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], define: { 'import.meta.url': JSON.stringify('file:///C:/b2/stt.js') } });
const stt = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const RATE = 16000;
                                                                                                  
function hold(speak, tail) {
  const lead = 0.3;
  const a = new Float32Array(Math.round((lead + speak + tail) * RATE));
  let seed = 7;
  for (let i = 0; i < a.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const noise = ((seed / 0x7fffffff) - 0.5) * 0.002;
    const t = i / RATE;
    const voiced = t >= lead && t < lead + speak;
    a[i] = noise + (voiced ? 0.25 * Math.sin(2 * Math.PI * 180 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * t)) : 0);
  }
  return a;
}
const cfg = { stt: 'whisper-local', whisperModel: 'onnx-community/whisper-base', language: 'auto' };
                                                                           
test.after(() => stt.release());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('lastVoiced finds the end of the speech, and gives up rather than guess on a flat recording', () => {
  const a = hold(1.5, 0.8);
  const end = stt.lastVoiced(a);
  assert.ok(Math.abs(end - 1.8 * RATE) <= 0.04 * RATE, `speech end at ${(end / RATE).toFixed(3)} s, said 1.80 s`);
  assert.equal(stt.lastVoiced(new Float32Array(RATE)), RATE, 'silence must read as its full length');
  const flat = new Float32Array(RATE).fill(0.1);
  assert.equal(stt.lastVoiced(flat), RATE, 'a steady tone has no end to find');
  assert.equal(stt.passCovers(1.9 * RATE, end, a.length), false, 'a pass 0.1 s past the end is too close');
  assert.equal(stt.passCovers(2.1 * RATE, end, a.length), true);
  assert.equal(stt.passCovers(a.length, a.length, a.length), false, 'speech up to the key-up is never covered');
});

test('a pass that read past the end of the speech is the transcript: no settled decode at key-up', async () => {
  asked.length = 0;
  const audio = hold(1.5, 0.8);
  const s = stt.startStreaming(cfg, {});
  s.push(audio);
  await wait(260);                                                     
  const t0 = performance.now();
  const f = await s.finish(audio, s.confirmed);
  const ms = performance.now() - t0;
  assert.equal(f.text, 'What is the capital of France?');
  assert.ok(ms < 50, `key-up to transcript ${ms.toFixed(0)} ms`);
  assert.equal(asked.filter((a) => a.type === 'transcribe').length, 0, 'a settled decode was still run');
  assert.match(f.engine, /read past the speech/);
});

test('a pass still running that covers the speech is waited for, not cut', async () => {
  asked.length = 0;
  const audio = hold(1.5, 0.8);
  const s = stt.startStreaming(cfg, {});
  s.push(audio);
  await wait(80);                                            
  const t0 = performance.now();
  const f = await s.finish(audio, s.confirmed);
  const ms = performance.now() - t0;
  assert.equal(f.text, 'What is the capital of France?');
  assert.equal(asked.filter((a) => a.type === 'cut').length, 0, 'the covering pass was cut');
  assert.equal(asked.filter((a) => a.type === 'transcribe').length, 0);
                                                                                      
                                                                                                
                                                
  assert.ok(ms < 300, `waited ${ms.toFixed(0)} ms for a pass with about 120 ms to go`);
});

test('speech up to the key-up still gets the settled decode, sent no prefix', async () => {
  asked.length = 0;
  const audio = hold(2.0, 0.0);
  const s = stt.startStreaming(cfg, {});
  s.push(audio.subarray(0, Math.round(1.2 * RATE)));
  await wait(260);
  s.push(audio.subarray(Math.round(1.2 * RATE)));
  const f = await s.finish(audio, 'What is');
  assert.equal(f.text, 'What is the capital of France?');
  const settled = asked.filter((a) => a.type === 'transcribe');
  assert.equal(settled.length, 1, 'no settled decode for speech the passes had not heard');
  assert.equal(settled[0].samples, audio.length);
  assert.equal(settled[0].prefix, undefined, 'the settled decode was sent a prefix, which runs a second decode in the worker');
});

test('a stream that missed frames never stands for the recording', async () => {
  asked.length = 0;
  const audio = hold(1.5, 0.8);
  const s = stt.startStreaming(cfg, {});
  s.push(audio.subarray(0, Math.round(1.0 * RATE)));
  s.push(audio.subarray(Math.round(1.4 * RATE)));
  await wait(260);
  await s.finish(audio, s.confirmed);
  assert.equal(asked.filter((a) => a.type === 'transcribe').length, 1, 'a pass over a gappy stream was used as the transcript');
});
