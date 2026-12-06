                                                                                 
  
                                            








import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');

async function bundle(entry, stubs, extra = {}) {
  const plugin = {
    name: 'b4-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'b4' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'b4' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], external: ['onnxruntime-node', '@huggingface/transformers', 'kokoro-js'], ...extra });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

globalThis.window ??= globalThis;
const speech = await bundle('shared/brain/speech.ts', {
  './voices': `
    export const synthesize = async () => null;
    export const parseVoice = (v) => { const [engine, name] = String(v).split(':'); return { engine, name }; };
    export const resolveVoiceAtCall = async (v) => v;
    export const localWarm = () => false;
    export const localFallbackVoice = async () => null;
    export const localVoiceDead = () => false;
  `,
  './store': 'export const read = (k, d) => d; export const onChange = () => () => {};',
  './errlog': 'export const fail = () => {};',
});

                                                                                      
function chunks(text, viaEngine = false, step = 7) {
  const out = [];
  let pending = '';
  for (let i = 0; i < text.length; i += step) {
    pending += text.slice(i, i + step);
    for (;;) {
      const cut = speech.chunkCut(pending, out.length, viaEngine, out.length ? out[out.length - 1].trim().length : 0);
      if (cut < 0) break;
      out.push(pending.slice(0, cut));
      pending = pending.slice(cut);
    }
  }
  if (pending.trim()) out.push(pending);
  return out.map((c) => c.trim()).filter(Boolean);
}

                                                                                        
const K2 = 'K2 is the second tallest, at about 8,611 metres (28,251 feet). It sits on the China and Pakistan border in the Karakoram range and is far harder to climb than Everest, with a much higher death rate and no easy route to the top for anyone.';
const JET = 'A jet engine makes thrust in four steps: it pulls air in, squeezes it hard with spinning blades, burns fuel in it so the gas gets very hot and expands, and blasts that gas out the back through a turbine and a nozzle. The turbine takes some of that energy to spin the fan and compressor at the front.';

                                                                                                   
                                                                                               
function gaps(parts, rtf, perJobMs = 150) {
  const say = (c) => (c.split(/\s+/).length / 150) * 60_000;
  let made = 0;
  let playEnd = 0;
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    made += say(parts[i]) * rtf + perJobMs;
    const start = Math.max(made, playEnd);
    if (i > 0) out.push(Math.max(0, start - playEnd));
    playEnd = start + say(parts[i]);
  }
  return out;
}

test('B4: the first chunk is a clause, the second a little longer, and no chunk runs on', () => {
  const k2 = chunks(K2);
  assert.equal(k2[0], 'K2 is the second tallest,');
  assert.ok(k2[1].length <= 100, `second chunk ${k2[1].length} characters: ${k2[1]}`);
  for (const c of k2) assert.ok(c.length <= 180, `a chunk of ${c.length} characters: ${c}`);
  assert.equal(k2.join(' '), K2.replace(/\s+/g, ' '), 'words were lost or moved by the cut');
  const jet = chunks(JET);
  assert.equal(jet[0], 'A jet engine makes thrust in four steps:');
  for (const c of jet) assert.ok(c.length <= 180, `a chunk of ${c.length} characters: ${c}`);
  assert.equal(jet.join(' '), JET.replace(/\s+/g, ' '));
});

test('B4: made one after another, the voice never waits on the GPU, and on the CPU waits far less than before', () => {
                                                                                                                                                                        


  const oldCut = (t) => {
    const out = [];
    let rest = t;
    let first = true;
    while (rest) {
      const min = first ? 12 : 60;
      let at = -1;
      for (let i = 0; i < rest.length - 1; i++) {
        const hard = '.!?;:'.includes(rest[i]) && /\s/.test(rest[i + 1]);
        const soft = first && ',-'.includes(rest[i]) && /\s/.test(rest[i + 1]);
        if ((hard || soft) && i + 1 >= min) { at = i + 1; break; }
      }
      if (at < 0) { out.push(rest.trim()); break; }
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
      first = false;
    }
    return out;
  };
  const s = (ms) => `${(ms / 1000).toFixed(2)} s`;
  for (const [name, text] of [['K2', K2], ['jet engine', JET]]) {
    const cut = chunks(text);
    const gpu = gaps(cut, 0.12, 100);
    assert.equal(Math.max(...gpu), 0, `${name} on the GPU waits ${gpu.map(s).join(', ')}`);
    const before = Math.max(...gaps(oldCut(text), 0.85, 700));
    const after = Math.max(...gaps(cut, 0.85, 700));
    assert.ok(before > 4000, `the old cut of ${name} should stall on the CPU (${s(before)}), or this measures nothing`);
    assert.ok(after <= before / 2, `${name} on the CPU: longest wait ${s(after)}, was ${s(before)}`);
  }
});

test('B4: a browser voice is still cut at sentence ends only, since it keeps its own queue', () => {
  const c = chunks(K2, true);
  assert.deepEqual(c, ['K2 is the second tallest, at about 8,611 metres (28,251 feet).', K2.slice(K2.indexOf('It sits'))]);
});

                                                        
const generated = [];
const posts = [];
globalThis.self = { postMessage: (m) => posts.push(m) };
globalThis.__b4k = {
  async generate(piece) {
    generated.push(piece);
    await new Promise((r) => setTimeout(r, 30));
    return { audio: new Float32Array(2400).fill(0.5), sampling_rate: 24000 };
  },
};
await bundle('shared/brain/kokoro.worker.ts', {
  'kokoro-js': 'export const env = {}; export const KokoroTTS = { from_pretrained: async () => ({ generate: (p, o) => globalThis.__b4k.generate(p, o) }) };',
});
const send = (data) => globalThis.self.onmessage({ data });
const two = 'First sentence of this chunk is here and long enough to stand alone as one piece of the job, which is the point. '.repeat(2);

test('B4: jobs posted together are made in order, each whole before the next starts', async () => {
  await send({ type: 'load', id: 50, model: 'kokoro', dtype: 'fp16', gpu: false });
  generated.length = 0;
  posts.length = 0;
  const a = send({ type: 'say', id: 51, model: 'kokoro', text: `A. ${two}`, voice: 'af_heart', speed: 1, dtype: 'fp16', gpu: false });
  const b = send({ type: 'say', id: 52, model: 'kokoro', text: `B. ${two}`, voice: 'af_heart', speed: 1, dtype: 'fp16', gpu: false });
  await Promise.all([a, b]);
  const owner = generated.map((p) => (p.startsWith('A.') || generated.indexOf(p) < generated.findIndex((q) => q.startsWith('B.')) ? 'A' : 'B'));
  const firstB = generated.findIndex((p) => p.startsWith('B.'));
  assert.ok(firstB > 0, `B never started: ${JSON.stringify(generated)}`);
  assert.ok(owner.slice(0, firstB).every((o) => o === 'A') && firstB >= 2, `A's pieces were interleaved with B's: ${JSON.stringify(generated.map((p) => p.slice(0, 8)))}`);
  assert.deepEqual(posts.filter((p) => p.type === 'audio').map((p) => p.id), [51, 52], 'the answers came back out of order');
                                                                                         
  generated.length = 0;
  posts.length = 0;
  const c = send({ type: 'say', id: 53, model: 'kokoro', text: two, voice: 'af_heart', speed: 1, dtype: 'fp16', gpu: false });
  const d = send({ type: 'say', id: 54, model: 'kokoro', text: 'Never said.', voice: 'af_heart', speed: 1, dtype: 'fp16', gpu: false });
  send({ type: 'cancel', id: 54 });
  await Promise.all([c, d]);
  assert.ok(!generated.includes('Never said.'), 'a job cancelled in the queue was still made');
  assert.equal(posts.find((p) => p.id === 54)?.message, 'cancelled');
});

test('B2: the warm-up on the GPU says three lengths, so the first real line does not compile kernels', async () => {
                                                            
  generated.length = 0;
  globalThis.self = { postMessage: () => {} };
  await bundle('shared/brain/kokoro.worker.ts', {
    'kokoro-js': 'export const env = {}; export const KokoroTTS = { from_pretrained: async () => ({ generate: (p, o) => globalThis.__b4k.generate(p, o) }) };',
  }, { banner: { js: '// gpu warm' } });
  await globalThis.self.onmessage({ data: { type: 'load', id: 1, model: 'kokoro', dtype: 'fp16', gpu: true } });
  assert.equal(generated.length, 3, `warm-up said ${generated.length} lines on the GPU`);
});

                                                                                                      
async function voicesWith(settings) {
  const stubs = {
    './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const httpStream = async () => ({ status: 200 }); export const isLocalOnly = () => false;',
    './modelcache': 'export const cacheInfo = async () => null; export const clearCache = async () => {}; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
    './store': `const s = ${JSON.stringify(settings)}; export const read = (k, d) => (k in s ? s[k] : d); export const onChange = () => () => {}; export const secrets = () => [];`,
  };
  return bundle('shared/brain/voices.ts', stubs, { define: { 'import.meta.url': JSON.stringify('file:///C:/b4/voices.js') }, banner: { js: `// ${JSON.stringify(settings)}` } });
}

test('B2: the local voice uses the GPU by default, never while a full-screen app has the screen, never when turned off', async () => {
  const unset = await voicesWith({});
  assert.equal(await unset.gpuAllowed(async () => false), true, 'unset should mean the GPU when the screen is free');
  assert.equal(await unset.gpuAllowed(async () => true), false, 'a full-screen app must keep its GPU');
  assert.equal(await unset.gpuAllowed(async () => { throw new Error('no answer'); }), false, 'an unreadable screen state must refuse the GPU');
  const off = await voicesWith({ 'voice.localGpu': false });
  assert.equal(await off.gpuAllowed(async () => false), false, 'turned off must stay on the CPU');
  const on = await voicesWith({ 'voice.localGpu': true });
  assert.equal(await on.gpuAllowed(async () => false), true);
});
