                                                                                                                                                                                                                       
  
                                            








import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');

                                                                                         
async function bundle(entry, stubs) {
  const plugin = {
    name: 'm39-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'm39' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'm39' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], external: ['onnxruntime-node', '@huggingface/transformers'] });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

                                                                                               
globalThis.window ??= globalThis;
const synthCalls = [];
globalThis.__m39 = {
  synthesize(ctx, text, cfg, signal) {
    const call = { text, signal, settled: null };
    synthCalls.push(call);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        call.settled = 'made';
        resolve({ buffer: { duration: 0.05 }, rateBaked: true });
      }, 100);
      signal?.addEventListener('abort', () => {
        clearTimeout(t);
        call.settled = 'aborted';
        reject(new Error('aborted'));
      }, { once: true });
    });
  },
};
class FakeContext {
  state = 'running';
  destination = {};
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {} }; }
  createBufferSource() {
    return { buffer: null, playbackRate: { value: 1 }, onended: null, connect() {}, stop() {}, start() { setTimeout(() => this.onended?.(), 50); } };
  }
  resume() {}
}
globalThis.AudioContext = FakeContext;

const speech = await bundle('shared/brain/speech.ts', {
  './voices': `
    export const synthesize = (...a) => globalThis.__m39.synthesize(...a);
    export const parseVoice = (v) => { const [engine, name] = String(v).split(':'); return { engine, name }; };
    export const resolveVoiceAtCall = async (v) => v;
    export const localWarm = () => false;
    export const localFallbackVoice = async () => null;
    export const localVoiceDead = () => false;
  `,
  './store': 'export const read = (k, d) => d; export const onChange = () => () => {};',
  './errlog': 'export const fail = () => {};',
});

const THREE = 'Mount Everest is the tallest, at about 8,849 metres above the sea, and most climbers use oxygen near the top. The final summit push starts at night from the highest camp so they reach the top early. K2 is second.';

test('M39: a stopped speaker asks for no later chunk, and the one in flight is cancelled', async () => {
  synthCalls.length = 0;
  const sp = new speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
  sp.text(THREE);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(synthCalls.length, 1, `before the stop: ${synthCalls.length} chunks asked for`);
  sp.stop();
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(synthCalls.map((c) => c.text.slice(0, 24)), [synthCalls[0].text.slice(0, 24)], `chunks asked for after the stop: ${JSON.stringify(synthCalls.map((c) => c.text.slice(0, 30)))}`);
  assert.equal(synthCalls[0].signal?.aborted, true, 'the chunk in flight was not cancelled');
  assert.equal(synthCalls[0].settled, 'aborted');
});

test('M39: the next answer is asked for at once after a stop, and a speaker left alone says every chunk', async () => {
  synthCalls.length = 0;
  const a = new speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
  a.text(THREE);
  await new Promise((r) => setTimeout(r, 20));
                                                               
  const b = new speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
  b.text('K2 is the second tallest mountain, at 8,611 metres.');
  b.end();
  await b.done;
  const texts = synthCalls.map((c) => c.text);
                                                                                             
  assert.equal(texts.filter((t) => !THREE.includes(t)).join(' '), 'K2 is the second tallest mountain, at 8,611 metres.', `the new answer was not asked for whole: ${JSON.stringify(texts)}`);
  assert.equal(texts.filter((t) => THREE.includes(t)).length, 1, `the stopped answer asked for ${texts.filter((t) => THREE.includes(t)).length} chunks`);
  synthCalls.length = 0;
  const c = new speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
  c.text(THREE);
  c.end();
  await c.done;
  assert.ok(synthCalls.length >= 2, `a whole answer asked for ${synthCalls.length} chunks`);
  assert.equal(synthCalls.map((x) => x.text).join(' ').replace(/\s+/g, ' '), THREE.replace(/\s+/g, ' '), 'a chunk of a whole answer went missing');
  assert.ok(synthCalls.every((x) => x.settled === 'made'), 'a chunk of a whole answer was cancelled');
});

                                                                                             
const workerLog = [];
class FakeWorker {
  constructor() {
    workerLog.push({ op: 'new' });
  }
  postMessage(m) {
    workerLog.push({ op: 'post', type: m.type, id: m.id });
  }
  terminate() {
    workerLog.push({ op: 'terminate' });
  }
}
globalThis.Worker = FakeWorker;
                                                                                    
const KOKORO = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
globalThis.caches = {
  keys: async () => ['transformers-cache'],
  open: async () => ({ keys: async () => ['onnx/model_fp16.onnx', 'config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin'].map((f) => ({ url: KOKORO + f })) }),
};
async function bundleVoices() {
  const stubs = {
    './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const httpStream = async () => ({ status: 200 }); export const isLocalOnly = () => false;',
    './modelcache': 'export const cacheInfo = async () => null; export const clearCache = async () => {}; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
    './store': 'export const read = (k, d) => d; export const onChange = () => () => {};',
  };
  const plugin = {
    name: 'm39-voices',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'm39' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'm39' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at('shared/brain/voices.ts')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], define: { 'import.meta.url': JSON.stringify('file:///C:/m39/voices.js') }, external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'] });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

test('M39: a cancelled local chunk tells the worker to drop it and keeps the worker, with its model, alive', async () => {
  const voices = await bundleVoices();
  try {
    const ctl = new AbortController();
    const made = voices.synthesize(new FakeContext(), 'The final summit push starts at night.', { voice: 'kokoro:af_heart', rate: 0 }, ctl.signal);
    await new Promise((r) => setTimeout(r, 20));
    const say = workerLog.find((e) => e.op === 'post' && e.type === 'say');
    assert.ok(say, `no job was posted: ${JSON.stringify(workerLog)}`);
    ctl.abort();
    await assert.rejects(made, /abort/i);
    assert.deepEqual(workerLog.filter((e) => e.op === 'post' && e.type === 'cancel').map((e) => e.id), [say.id], 'the worker was not told to drop the job');
    assert.equal(workerLog.filter((e) => e.op === 'terminate').length, 0, 'the worker was ended, so the next answer loads the model again');
  } finally {
                                                                 
    voices.releaseVoiceModel();
  }
});

                                                             
const generated = [];
const posts = [];
globalThis.self = { postMessage: (m) => posts.push(m) };
globalThis.__m39k = {
  async generate(piece) {
    generated.push(piece);
    await new Promise((r) => setTimeout(r, 40));
    return { audio: new Float32Array(2400).fill(0.5), sampling_rate: 24000 };
  },
};
await bundle('shared/brain/kokoro.worker.ts', {
  'kokoro-js': 'export const env = {}; export const KokoroTTS = { from_pretrained: async () => ({ generate: (p, o) => globalThis.__m39k.generate(p, o) }) };',
});
const send = (data) => globalThis.self.onmessage({ data });
const LONG = `${'The first sentence is long enough that the worker cuts it alone and sends it as its own piece of audio. '.repeat(2)}${'The second one is the same length again, so the job has at least two pieces to make before it answers. '.repeat(2)}`;
const job = (id) => ({ type: 'say', id, model: 'kokoro', text: LONG, voice: 'af_heart', speed: 1, dtype: 'fp32', gpu: false });

test('M39: the worker drops a cancelled job before its first sentence, or between its sentences', async () => {
                                                          
  await send({ type: 'load', id: 100, model: 'kokoro', dtype: 'fp32', gpu: false });
  generated.length = 0;
  posts.length = 0;

  const before = send(job(1));
  send({ type: 'cancel', id: 1 });
  await before;
  assert.deepEqual(posts.filter((p) => p.id === 1).map((p) => p.type), ['error'], 'a job cancelled before it started still ran');
  assert.equal(posts.find((p) => p.id === 1).message, 'cancelled');
  assert.equal(generated.length, 0, `${generated.length} sentences made for a job cancelled before it started`);

  const mid = send(job(2));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(generated.length, 1, 'the job did not start');
  send({ type: 'cancel', id: 2 });
  await mid;
  assert.deepEqual(posts.filter((p) => p.id === 2).map((p) => p.type), ['error']);
  assert.equal(generated.length, 1, `${generated.length} sentences made after the cancel`);

  generated.length = 0;
  await send(job(3));
  const whole = posts.filter((p) => p.id === 3);
  assert.deepEqual(whole.map((p) => p.type), ['audio'], 'a job left alone did not answer with its audio');
  assert.ok(generated.length >= 2, `a whole job made ${generated.length} sentences`);
                                                                          
  send({ type: 'cancel', id: 3 });
  await send({ ...job(4) });
  assert.deepEqual(posts.filter((p) => p.id === 4).map((p) => p.type), ['audio']);
});
