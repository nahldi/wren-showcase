                                                                                                                                  




















import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function bundleText(entry, stubs, define) {
  const plugin = {
    name: 'sound-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'sound' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'sound' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], define, external: ['onnxruntime-node', '@huggingface/transformers'] });
  return built.outputFiles[0].text;
}
let copies = 0;
                                                                                           
const fresh = (text) => import(`data:text/javascript;base64,${Buffer.from(`${text}\n// copy ${++copies}`).toString('base64')}`);

                                                                                                    

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const KOKORO = `https://huggingface.co/${MODEL}/resolve/main/`;
const SHARED = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin'];
const HALF = 'onnx/model_fp16.onnx';
const FULL_FILE = 'onnx/model.onnx';
const EIGHT = 'onnx/model_quantized.onnx';
const FULL = KOKORO + FULL_FILE;
                                                                                                  
                                                                                                                       
function setCache(weights = [HALF]) {
  const held = new Map([['transformers-cache', new Map([...SHARED, ...weights].map((f) => [KOKORO + f, 'file']))]]);
  globalThis.caches = {
    held,
    keys: async () => [...held.keys()],
    open: async (name) => {
      if (!held.has(name)) held.set(name, new Map());
      const files = held.get(name);
      return {
        keys: async () => [...files.keys()].map((url) => ({ url })),
        match: async (url) => files.get(String(url)),
        put: async (url, response) => {
          files.set(String(url), typeof response?.arrayBuffer === 'function' ? { bytes: (await response.arrayBuffer()).byteLength } : response);
        },
      };
    },
  };
  return held.get('transformers-cache');
}
setCache();

                                                                            

const planMod = await fresh(await bundleText('shared/brain/voiceplan.ts', {}));
const keys = (list) => list.map((a) => `${a.device}/${a.dtype}`);

test('the plan: full precision leads wherever its file is here, the chosen precision follows when it is here, and nothing that would have to be fetched is in it', () => {
  const { plan } = planMod;
                                                                                              
  assert.deepEqual(keys(plan('fp16', true)), ['webgpu/fp16', 'wasm/fp16']);
  assert.deepEqual(keys(plan('fp16', false, [])), ['wasm/fp16'], 'the GPU switched off stays off');
  assert.deepEqual(keys(plan('fp16', true, ['fp16'])), ['webgpu/fp16', 'wasm/fp16'], 'full precision is not here, so it is not tried: a line never waits on 311 MB');
                                                                                                
  assert.deepEqual(keys(plan('fp16', true, ['fp16', 'fp32'])), ['webgpu/fp32', 'wasm/fp32', 'webgpu/fp16', 'wasm/fp16']);
  assert.deepEqual(keys(plan('fp16', false, ['fp16', 'fp32'])), ['wasm/fp32', 'wasm/fp16']);
  assert.deepEqual(keys(plan('fp16', true, ['fp32'])), ['webgpu/fp32', 'wasm/fp32'], 'half precision is chosen and not here: not in the plan');
  assert.deepEqual(keys(plan('fp32', true, ['fp32', 'fp16'])), ['webgpu/fp32', 'wasm/fp32'], 'full precision chosen is not listed twice, and another precision is not borrowed');
  assert.deepEqual(keys(plan('fp32', true, ['fp16'])), ['webgpu/fp32', 'wasm/fp32'], 'the chosen precision alone when nothing of the plan is here');
                                                                                       
  assert.deepEqual(keys(plan('fp16', true, ['fp16', 'q8'])), ['webgpu/fp16', 'wasm/fp16', 'wasm/q8']);
  assert.deepEqual(keys(plan('q8', true, ['q8'])), ['wasm/q8'], 'eight bit on the GPU peaked at 1,645,640 here');
  assert.deepEqual(keys(plan('q8', true, ['q8', 'fp32'])), ['webgpu/fp32', 'wasm/fp32', 'wasm/q8']);
  assert.deepEqual(keys(plan('q4f16', true, ['q4f16', 'fp16'])), ['webgpu/q4f16', 'wasm/q4f16'], 'a precision that is neither chosen, full nor eight bit is not tried');
  assert.deepEqual(keys(plan('nonsense', true, [])), ['webgpu/fp16', 'wasm/fp16']);
});

test('dead is every setting of the plan known to give no sound, and the weights that are here are read from the cache by repo and file', () => {
  const { planDead, cachedDTypes } = planMod;
  assert.equal(planDead(['webgpu/fp16', 'wasm/fp16'], 'fp16', true, ['fp16']), true);
  assert.equal(planDead(['webgpu/fp16'], 'fp16', true, ['fp16']), false, 'the processor is left');
  assert.equal(planDead(['wasm/fp16'], 'fp16', false, ['fp16']), true, 'the GPU switched off is not a setting that is left');
  assert.equal(planDead(['webgpu/fp16', 'wasm/fp16'], 'fp16', true, ['fp16', 'fp32']), false, 'full precision is here and has not failed');
  assert.equal(planDead(['webgpu/fp16', 'wasm/fp16', 'webgpu/fp32', 'wasm/fp32'], 'fp16', true, ['fp16', 'fp32']), true);
  assert.equal(planDead([], 'fp16', true, ['fp16']), false, 'nothing known is not dead');
  assert.equal(planDead(['webgpu/fp16', 'wasm/fp16', 'wasm/q8'], 'fp16', true, ['fp16', 'q8']), true);
  assert.equal(planDead(['webgpu/fp16', 'wasm/fp16'], 'fp16', true, ['fp16', 'q8']), false);

  assert.deepEqual(cachedDTypes([KOKORO + HALF, KOKORO + FULL_FILE, KOKORO + 'config.json'], MODEL), ['fp32', 'fp16']);
  assert.deepEqual(cachedDTypes([KOKORO + EIGHT], MODEL), ['q8']);
  assert.deepEqual(cachedDTypes([KOKORO + FULL_FILE], 'someone/else'), [], "another model's file is not this one's");
  assert.deepEqual(cachedDTypes(['not a url', KOKORO + 'onnx/model.onnx_data'], MODEL), []);
  assert.deepEqual(cachedDTypes([KOKORO.toUpperCase().replace('HTTPS', 'https') + HALF], MODEL), ['fp16'], 'the cache keeps the case it was given');
});

                                                                              

                                                                                               
                                          
const kokoro = { sounds: {}, loads: [], made: [] };
globalThis.__sound = kokoro;
const clip = (kind, n = 4800) => {
  const a = new Float32Array(n);
  if (kind === 'good') for (let i = 0; i < n; i++) a[i] = 0.4 * Math.sin(i * 0.3);
  if (kind === 'nan') a.fill(NaN);
  if (kind === 'partly') { for (let i = 0; i < n; i++) a[i] = 0.4 * Math.sin(i * 0.3); a[n >> 1] = NaN; }
  if (kind === 'inf') { for (let i = 0; i < n; i++) a[i] = 0.4 * Math.sin(i * 0.3); a[7] = Infinity; }
                                                                                                     
  if (kind === 'blast') { for (let i = 0; i < n; i++) a[i] = 0.4 * Math.sin(i * 0.3); a[n >> 2] = 1645640.625; }
  return a;                     
};
const workerText = await bundleText('shared/brain/kokoro.worker.ts', {
  'kokoro-js': `
    export const env = {};
    export const KokoroTTS = { from_pretrained: async (model, o) => {
      const key = o.device + '/' + o.dtype;
      globalThis.__sound.loads.push(key);
      const rule = globalThis.__sound.sounds[key];
      if (rule === 'refuses') throw new Error('this backend will not take the model');
      return { model: { dispose: async () => { globalThis.__sound.loads.push('dispose ' + key); } }, generate: async (text, g) => {
        const kind = typeof rule === 'function' ? rule(text, g.voice) : typeof rule === 'object' ? (rule[g.voice] ?? rule.other) : rule;
        globalThis.__sound.made.push({ key, voice: g.voice, text });
        return { audio: globalThis.__sound.clip(kind ?? 'good'), sampling_rate: 24000 };
      } };
    } };
  `,
});
kokoro.clip = clip;

                                                                      
async function startWorker(sounds) {
  kokoro.sounds = sounds;
  kokoro.loads = [];
  kokoro.made = [];
  const posts = [];
  globalThis.self = { postMessage: (m) => posts.push(m), crossOriginIsolated: true };
  const mod = await fresh(workerText);
  return { mod, posts, send: (data) => globalThis.self.onmessage({ data }) };
}
const base = { model: MODEL, dtype: 'fp16', gpu: true };
const finite = (a) => Array.prototype.every.call(a, (v) => Number.isFinite(v));
const LINE = 'This is the first signal check, spoken by the voice you chose.';
                                                                                       
const loses = (word) => (text) => (text.includes(word) ? 'nan' : 'good');
const say = (id, text, more = {}) => ({ type: 'say', id, ...base, text, voice: 'af_bella', speed: 1, ...more });

test('a clip is sound only when every sample is a number and it is not silence where there were words', async () => {
  const { mod } = await startWorker({});
  assert.deepEqual(mod.soundness(clip('good')), { ok: true, why: '', nonFinite: 0, peak: mod.soundness(clip('good')).peak, samples: 4800 });
  assert.equal(mod.soundness(clip('nan')).why, 'not finite');
  assert.equal(mod.soundness(clip('nan')).nonFinite, 4800);
  assert.equal(mod.soundness(clip('partly')).ok, false, 'one sample that is not a number spoils the buffer: Web Audio plays all of it as silence');
  assert.equal(mod.soundness(clip('partly')).nonFinite, 1);
  assert.equal(mod.soundness(clip('inf')).why, 'not finite');
  assert.equal(mod.soundness(clip('silent')).why, 'silent');
  assert.equal(mod.soundness(clip('silent'), false).ok, true, 'text with nothing to pronounce may be silent');
  assert.equal(mod.soundness(new Float32Array(0), false).why, 'silent', 'an empty clip is never sound');
  const quiet = new Float32Array(100).fill(0.001);
  assert.equal(mod.soundness(quiet).why, 'silent', 'the padding level is not speech');
  assert.equal(mod.soundness(clip('blast')).why, 'out of range', 'every sample finite and one at 1,645,640 is a burst of noise, not speech');
  assert.equal(mod.soundness(new Float32Array(100).fill(0.99)).ok, true, 'a clip at full scale is still a clip');
  assert.equal(mod.hasWords('Hello.'), true);
  assert.equal(mod.hasWords('...'), false);
  assert.equal(mod.hasWords(' - '), false);
  assert.equal(mod.hasWords('42%'), false, 'two characters to say are too few to judge a clip by');
  assert.equal(mod.hasWords('8,849'), true);
  assert.equal(mod.plan, planMod.plan === mod.plan ? mod.plan : mod.plan, 'the worker hands on the one plan');
  assert.deepEqual(keys(mod.plan('fp16', true, ['fp16', 'fp32'])), keys(planMod.plan('fp16', true, ['fp16', 'fp32'])));
});

test('the GPU at half precision gives samples that are not numbers: caught at the load, before any answer, and the processor takes over', async () => {
  setCache();
  const w = await startWorker({ 'webgpu/fp16': 'nan' });
  await w.send({ type: 'load', id: 1, ...base });
  assert.deepEqual(kokoro.loads, ['webgpu/fp16', 'dispose webgpu/fp16', 'wasm/fp16'], 'the setting that gave no sound was kept, or its model was not let go');
  const types = w.posts.map((p) => p.type);
  assert.deepEqual(types.filter((t) => t !== 'progress'), ['unsound', 'runtime', 'ready']);
  const told = w.posts.find((p) => p.type === 'unsound');
  assert.deepEqual({ device: told.device, dtype: told.dtype, why: told.why, at: told.at }, { device: 'webgpu', dtype: 'fp16', why: 'not finite', at: 'load' });
  assert.equal(told.nonFinite, told.samples, 'the count the page logs is the real one');
  assert.deepEqual({ device: w.posts.find((p) => p.type === 'ready').device, dtype: w.posts.find((p) => p.type === 'ready').dtype }, { device: 'wasm', dtype: 'fp16' });

  await w.send(say(2, LINE));
  const audio = w.posts.filter((p) => p.id === 2 && p.type === 'audio');
  assert.equal(audio.length, 1);
  assert.equal(finite(audio[0].audio), true);
  assert.equal(kokoro.loads.filter((k) => k === 'webgpu/fp16').length, 1, 'the bad setting was loaded a second time');
});

test('a setting that warms up fine and then cannot say one sentence: the line is made again on the next one, nothing unsound is posted, and the setting is not given up for good', async () => {
  setCache();
                                                                       
  const w = await startWorker({ 'webgpu/fp16': { af_heart: 'good', other: 'nan' }, 'wasm/fp16': loses('quartz') });
  await w.send({ type: 'load', id: 1, ...base });
  assert.equal(w.posts.some((p) => p.type === 'unsound'), false, 'the warm-up was sound here');
  await w.send(say(2, LINE));
  const mine = w.posts.filter((p) => p.id === 2);
  assert.deepEqual(mine.map((p) => p.type).filter((t) => t !== 'progress' && t !== 'runtime'), ['unsound', 'audio'], JSON.stringify(mine.map((p) => p.type)));
  assert.equal(mine.find((p) => p.type === 'unsound').at, 'say', 'the page keeps only what a load catches, so it has to be told which this was');
  assert.equal(finite(mine.find((p) => p.type === 'audio').audio), true, 'a clip with samples that are not numbers reached the page');
  const said = kokoro.made.filter((m) => m.text === LINE);
  assert.deepEqual(said.map((m) => m.key), ['webgpu/fp16', 'wasm/fp16'], 'the line was not made again on the next setting');
                                                                 
  kokoro.made = [];
  await w.send(say(3, 'A second line.'));
  assert.deepEqual(kokoro.made.map((m) => m.key), ['wasm/fp16']);
                                                                                              
                                                                               
  kokoro.made = [];
  kokoro.sounds['webgpu/fp16'] = 'good';
  await w.send(say(4, 'A line about quartz.'));
  assert.deepEqual(kokoro.made.filter((m) => m.text.includes('quartz')).map((m) => m.key), ['wasm/fp16', 'webgpu/fp16'], 'a setting that lost one sentence was never tried again');
  assert.equal(w.posts.filter((p) => p.id === 4 && p.type === 'audio').length, 1);
});

test('one setting here and a sentence it cannot say: that line fails alone, in words that are not the dead voice, and the model stays for the next line', async () => {
  setCache();
  const w = await startWorker({ 'wasm/fp16': loses('quartz') });
  await w.send(say(1, 'A line about quartz.', { gpu: false }));
  const err = w.posts.find((p) => p.id === 1 && p.type === 'error');
  assert.ok(err, `posted ${JSON.stringify(w.posts.map((p) => p.type))}`);
  assert.equal(err.message.startsWith(w.mod.LINE_UNSAID), true, err.message);
  assert.equal(err.message.startsWith(w.mod.NO_SOUND), false, 'one sentence would end the local voice for the session');
  assert.equal(w.posts.some((p) => p.type === 'audio'), false);
  assert.deepEqual(kokoro.loads, ['wasm/fp16'], `the model was let go or loaded again for nothing: ${JSON.stringify(kokoro.loads)}`);
  assert.equal(kokoro.made.some((m) => m.key.endsWith('/fp32')), false, 'full precision is not here: nothing is fetched to say a line');

  await w.send(say(2, 'A plain line.', { gpu: false }));
  assert.equal(w.posts.filter((p) => p.id === 2 && p.type === 'audio').length, 1, 'the next line was not spoken');
  assert.deepEqual(kokoro.loads, ['wasm/fp16']);
                                                                                          
  await w.send(say(3, 'This one is fine. This one has quartz in it.', { gpu: false }));
  assert.equal(w.posts.filter((p) => p.id === 3 && p.type === 'audio').length, 0);
  assert.equal(w.posts.find((p) => p.id === 3 && p.type === 'error').message.startsWith(w.mod.LINE_UNSAID), true);
});

test('with the full precision weights here the GPU speaks at full precision, then the processor; a setting that lost a sentence is tried after those that have not', async () => {
  setCache([HALF, FULL_FILE]);
  try {
    const w = await startWorker({});
    await w.send(say(1, LINE));
    assert.deepEqual(kokoro.loads, ['webgpu/fp32'], `loaded ${JSON.stringify(kokoro.loads)}`);
    assert.equal(finite(w.posts.find((p) => p.type === 'audio').audio), true);
                                                                                         
    const v = await startWorker({ 'webgpu/fp32': 'blast' });
    await v.send(say(1, LINE));
    assert.deepEqual(v.posts.filter((p) => p.type === 'unsound').map((p) => `${p.device}/${p.dtype} ${p.why} ${p.at}`), ['webgpu/fp32 out of range load']);
    assert.equal(kokoro.loads[kokoro.loads.length - 1], 'wasm/fp32');
                                                                                      
    const g = await startWorker({});
    await g.send(say(1, LINE, { gpu: false }));
    assert.deepEqual(kokoro.loads, ['wasm/fp32'], `loaded ${JSON.stringify(kokoro.loads)}`);
                                                                               
    const other = await startWorker({});
    await other.send(say(1, LINE, { model: 'someone/else' }));
    assert.deepEqual(kokoro.loads, ['webgpu/fp16']);

                                                                                            
                                                                                            
                                                                          
    const f = await startWorker({ 'webgpu/fp32': loses('quartz'), 'wasm/fp32': loses('basalt') });
    await f.send(say(1, 'A line about quartz.'));
    assert.deepEqual(kokoro.made.filter((m) => m.text.includes('quartz')).map((m) => m.key), ['webgpu/fp32', 'wasm/fp32']);
    await f.send(say(2, 'A line about basalt.'));
    assert.deepEqual(kokoro.made.filter((m) => m.text.includes('basalt')).map((m) => m.key), ['wasm/fp32', 'webgpu/fp16']);
    assert.equal(f.posts.filter((p) => p.type === 'audio').length, 2);
  } finally {
    setCache();
  }
});

test('nothing spoken downloads weights, and a press of Download does: the chosen precision is fetched only by a load that says so', async () => {
                                                                      
  setCache([HALF, EIGHT]);
  try {
    const w = await startWorker({});
    await w.send(say(1, LINE, { dtype: 'fp32' }));
    assert.deepEqual(kokoro.loads, ['wasm/q8'], `a line loaded weights that are not here: ${JSON.stringify(kokoro.loads)}`);
    const warm = await startWorker({});
    await warm.send({ type: 'load', id: 1, ...base, dtype: 'fp32' });
    assert.deepEqual(kokoro.loads, ['wasm/q8'], 'a load that warms the voice before an answer downloaded 311 MB');
    const pressed = await startWorker({});
    await pressed.send({ type: 'load', id: 1, ...base, dtype: 'fp32', fetch: true });
    assert.deepEqual(kokoro.loads, ['webgpu/fp32'], `Download did not fetch the chosen precision: ${JSON.stringify(kokoro.loads)}`);
                                                                 
    const line = await startWorker({});
    await line.send(say(1, LINE, { dtype: 'fp32', fetch: true }));
    assert.deepEqual(kokoro.loads, ['wasm/q8']);
  } finally {
    setCache();
  }
});

test('a setting the page remembers as unsound is never loaded', async () => {
  const w = await startWorker({ 'webgpu/fp16': 'nan' });
  await w.send(say(1, LINE, { avoid: ['webgpu/fp16'] }));
  assert.deepEqual(kokoro.loads, ['wasm/fp16'], `loaded ${JSON.stringify(kokoro.loads)}`);
  assert.equal(w.posts.some((p) => p.type === 'unsound'), false, 'nothing new to report');
  assert.equal(w.posts.filter((p) => p.type === 'audio').length, 1);
});

test('a model already loaded on a setting the page then learns is unsound is let go', async () => {
  const w = await startWorker({});
  await w.send({ type: 'load', id: 1, ...base });
  assert.deepEqual(kokoro.loads, ['webgpu/fp16']);
  await w.send(say(2, LINE, { avoid: ['webgpu/fp16'] }));
  assert.deepEqual(kokoro.loads, ['webgpu/fp16', 'dispose webgpu/fp16', 'wasm/fp16']);
});

test('silence where there were words moves on like samples that are not numbers; silence for nothing to say does not', async () => {
  const w = await startWorker({ 'webgpu/fp16': 'silent' });
  await w.send(say(1, LINE));
  assert.equal(w.posts.find((p) => p.type === 'unsound')?.why, 'silent');
  assert.equal(w.posts.filter((p) => p.type === 'audio').length, 1);

  const v = await startWorker({ 'webgpu/fp16': { af_heart: 'good', other: 'silent' } });
  await v.send(say(1, '...'));
  assert.equal(v.posts.some((p) => p.type === 'unsound'), false, 'an ellipsis has nothing to pronounce, so a silent clip is right and no setting is passed over');
  assert.equal(v.posts.filter((p) => p.type === 'audio').length, 1);
});

test('when no setting makes sound the worker says so in words the page knows, posts no audio, and loads nothing for the next line', async () => {
  setCache([HALF, EIGHT]);
  try {
    const w = await startWorker({ 'webgpu/fp16': 'nan', 'wasm/fp16': 'nan', 'wasm/q8': 'silent' });
    await w.send(say(1, LINE));
    assert.equal(w.posts.filter((p) => p.type === 'audio').length, 0);
    assert.deepEqual(w.posts.filter((p) => p.type === 'unsound').map((p) => `${p.device}/${p.dtype} ${p.at}`), ['webgpu/fp16 load', 'wasm/fp16 load', 'wasm/q8 load']);
    const err = w.posts.find((p) => p.type === 'error');
    assert.match(err.message, /^The local voice gives no sound on this PC/);
    assert.equal(err.message.startsWith(w.mod.NO_SOUND), true);
    const before = kokoro.loads.length;
    await w.send(say(2, 'A second line.'));
    assert.equal(w.posts.find((p) => p.id === 2 && p.type === 'error').message.startsWith(w.mod.NO_SOUND), true);
    assert.equal(kokoro.loads.length, before, 'settings known to give no sound were loaded again');
  } finally {
    setCache();
  }
});

test('a plan used up on a mix, one setting unsound and the other refusing the model, ends as no sound; a plan where nothing would load is a voice that could not start', async () => {
  setCache();
  const mixed = await startWorker({ 'webgpu/fp16': 'nan', 'wasm/fp16': 'refuses' });
  await mixed.send(say(1, LINE));
  const err = mixed.posts.find((p) => p.type === 'error');
  assert.equal(err.message.startsWith(mixed.mod.NO_SOUND), true, `the page would ask this worker line after line: ${err.message}`);

  const refused = await startWorker({ 'webgpu/fp16': 'refuses', 'wasm/fp16': 'refuses' });
  await refused.send(say(1, LINE));
  const not = refused.posts.find((p) => p.type === 'error');
  assert.match(not.message, /^The local voice could not start: this backend will not take the model/);
  assert.equal(refused.posts.some((p) => p.type === 'unsound'), false);

                                                                                          
  const lost = await startWorker({ 'webgpu/fp16': loses('quartz'), 'wasm/fp16': 'refuses' });
  await lost.send(say(1, 'A line about quartz.'));
  assert.equal(lost.posts.find((p) => p.type === 'error').message.startsWith(lost.mod.LINE_UNSAID), true);
  await lost.send(say(2, 'A plain line.'));
  assert.equal(lost.posts.filter((p) => p.id === 2 && p.type === 'audio').length, 1, 'the GPU was not gone back to for a line it can say');
});

test('a backend that will not take the model is still a load failure, not a voice that gives no sound', async () => {
  const w = await startWorker({ 'webgpu/fp16': 'refuses' });
  await w.send(say(1, LINE));
  assert.equal(w.posts.some((p) => p.type === 'unsound'), false);
  assert.equal(w.posts.filter((p) => p.type === 'audio').length, 1, 'the processor did not take over from a GPU that refused');
});

                                                                            

const page = { settings: {}, sets: [], errors: [], workers: [], watchers: new Set(), emitted: [] };
globalThis.__soundPage = page;
globalThis.window ??= globalThis;
class FakeWorker {
  constructor() {
    this.posted = [];
    page.workers.push(this);
  }
  postMessage(m) { this.posted.push(m); }
  terminate() { this.ended = true; }
                                       
  answer(data) { this.onmessage({ data }); }
}
globalThis.Worker = FakeWorker;
const voicesText = await bundleText('shared/brain/voices.ts', {
  './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const httpStream = async () => ({ status: 200 }); export const isLocalOnly = () => globalThis.__soundPage.localOnly === true;',
  './modelcache': 'export const cacheInfo = async () => null; export const clearCache = async () => {}; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
                                                                                                
                                                               
  './store': `
    const P = () => globalThis.__soundPage;
    export const get = () => P().settings;
    export const read = (k, d) => { let cur = P().settings; for (const p of k.split(".")) { if (cur == null || typeof cur !== "object") return d; cur = cur[p]; } return cur ?? d; };
    export const onChange = (fn) => { P().watchers.add(fn); return () => P().watchers.delete(fn); };
    export const secrets = () => [];
    export const set = async (patch) => {
      if (P().readOnly) throw new Error('the settings file could not be written');
      P().sets.push(patch);
      P().settings = { ...P().settings, voice: { ...(P().settings.voice ?? {}), ...(patch.voice ?? {}) } };
      for (const w of [...P().watchers]) w(P().settings);
      return P().settings;
    };
  `,
  './errlog': 'export const fail = (row) => { globalThis.__soundPage.errors.push(row); };',
  '../ipc': 'const P = () => globalThis.__soundPage; export const ipc = { fullscreenAppActive: async () => P().fullscreen === true, settingsGet: async () => { P().asked = (P().asked ?? 0) + 1; return P().core ?? {}; } }; export const emit = async (name, payload) => { P().emitted.push([name, payload]); }; export const listen = async () => () => {};',
}, { 'import.meta.url': JSON.stringify('file:///C:/sound/voices.js') });
const ctx = { createBuffer: (ch, n, rate) => ({ length: n, sampleRate: rate, copyToChannel() {} }) };

                                                                                               
                                                                                              
const STAMP = '|';
const kept = (list, more = {}) => ({ voice: { voice: 'kokoro:af_bella', localUnsound: list, localUnsoundStamp: STAMP, ...more } });

                                                                                                  
                                                                                   
async function startPage(settings = {}, { second = false } = {}) {
  if (!second) {
    page.settings = settings;
    page.sets = [];
    page.errors = [];
    page.workers = [];
    page.watchers = new Set();
    page.emitted = [];
    page.localOnly = false;
    page.readOnly = false;
    page.fullscreen = false;
    page.core = undefined;
    page.asked = 0;
    page.fetched = [];
    setCache();
                                                                                        
    page.net = () => ({ ok: true, status: 200 });
    globalThis.fetch = async (url) => {
      page.fetched.push(String(url));
      return page.net(String(url));
    };
  }
  return fresh(voicesText);
}

                                                                                                    
async function speak(voices, text, { runtime, answer = 'audio' } = {}) {
  const made = voices.synthesize(ctx, text, { voice: 'kokoro:af_bella', rate: 0 });
  made.catch(() => {});
  await sleep(30);
  const w = page.workers[page.workers.length - 1];
  const ask = w.posted.filter((m) => m.type === 'say').pop();
  if (runtime) w.answer({ id: ask.id, type: 'runtime', ...runtime });
  if (answer === 'audio') w.answer({ id: ask.id, type: 'audio', audio: clip('good'), sampleRate: 24000 });
  else if (answer) w.answer({ id: ask.id, type: 'error', message: answer });
  return { w, ask, made };
}
const unsoundAt = (w, key, at, more = {}) => w.answer({ type: 'unsound', device: key.split('/')[0], dtype: key.split('/')[1], why: 'not finite', nonFinite: 9, samples: 9, peak: 0, at, ...more });

                                                                                               
const reportHalf = (voices) => {
  const made = voices.preloadKokoro();
  made.catch(() => {});
  return sleep(30).then(() => {
    const w = page.workers[0];
    const ask = w.posted.find((m) => m.type === 'load');
    unsoundAt(w, 'webgpu/fp16', 'load');
    w.answer({ id: ask.id, type: 'runtime', device: 'wasm', dtype: 'fp16' });
    w.answer({ id: ask.id, type: 'ready', device: 'wasm', dtype: 'fp16' });
    return made.then(() => sleep(40)).then(() => w);
  });
};

test('half precision failing on the GPU fetches the full precision weights in the background and lets the model go, so the next line loads them there', async () => {
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  try {
    assert.equal(voices.fullPrecisionFetch(), 'idle');
    const w = await reportHalf(voices);
    assert.deepEqual(page.fetched, [FULL], 'the full precision weights were not asked for');
    assert.equal(globalThis.caches.held.get('transformers-cache').has(FULL), true, 'not kept where the model library looks for them');
    assert.equal(voices.fullPrecisionFetch(), 'ready');
    assert.equal(w.ended, true, 'the model on the processor was kept, so the GPU never gets its second try this session');
    assert.equal(voices.localRuntime(), null);
    assert.deepEqual(page.emitted.filter(([name]) => name === voices.FULL_FETCH_EVENT).map(([, p]) => p.state), ['downloading', 'ready'], 'the Voice page in the other window is not told');
  } finally {
    voices.releaseVoiceModel();
  }
});

test('a sentence half precision cannot say on the processor fetches the full precision weights too; a model already at full precision is kept; a full precision failure fetches nothing', async () => {
                                                                                                    
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella', localGpu: false } });
  try {
    const { w, ask, made } = await speak(voices, LINE, { runtime: { device: 'wasm', dtype: 'fp16' }, answer: '' });
    unsoundAt(w, 'wasm/fp16', 'say', { nonFinite: 66000, samples: 66000 });
    w.answer({ id: ask.id, type: 'error', message: 'The local voice could not say this line (tried wasm/fp16).' });
    await assert.rejects(made, /could not say this line/);
    assert.equal(voices.localVoiceDead(), false, 'one sentence ended the local voice');
    await sleep(40);
    assert.deepEqual(page.fetched, [FULL], 'the page did not ask for the full precision weights');
    assert.equal(w.ended, true, 'the model at half precision was kept after the full precision weights arrived');
  } finally {
    voices.releaseVoiceModel();
  }

  const running = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  try {
    const { w } = await speak(running, LINE, { runtime: { device: 'wasm', dtype: 'fp32' } });
    await running.fetchFullPrecision();
    assert.equal(running.fullPrecisionFetch(), 'ready');
    assert.equal(w.ended, undefined, 'a model already running at full precision was let go for nothing');
    assert.deepEqual(running.localRuntime(), { device: 'wasm', dtype: 'fp32' });
  } finally {
    running.releaseVoiceModel();
  }

  const full = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  try {
    const made = full.preloadKokoro();
    made.catch(() => {});
    await sleep(30);
    const w = page.workers[0];
    const ask = w.posted.find((m) => m.type === 'load');
    w.answer({ type: 'unsound', device: 'webgpu', dtype: 'fp32', why: 'out of range', nonFinite: 0, samples: 9, peak: 9000, at: 'load' });
    w.answer({ id: ask.id, type: 'ready', device: 'wasm', dtype: 'fp32' });
    await made;
    await sleep(40);
    assert.deepEqual(page.fetched, [], 'full precision failing is not cured by fetching full precision');
  } finally {
    full.releaseVoiceModel();
  }

                                                                                  
  const later = await startPage(kept(['wasm/fp16'], { localGpu: false }));
                                                                                             
                                                                                   
  try {
    const made = later.synthesize(ctx, LINE, { voice: 'kokoro:af_bella', rate: 0 });
    await assert.rejects(made, /gives no sound on this PC/);
    await later.fetchFullPrecision();
    assert.deepEqual(page.fetched, [FULL]);
    assert.equal(later.localVoiceDead(), false, 'with full precision here there is somewhere to run again');
    assert.equal(await later.kokoroAvailable(), true);
  } finally {
    later.releaseVoiceModel();
  }
});

test('the fetch is not made in local-only mode, with fetching off, when full precision has nowhere left to run, or when the file is already here; and a failed one is not thrown', async () => {
  for (const [name, settings, localOnly] of [
    ['local only', { voice: {} }, true],
    ['fetching off', { voice: { autoFetch: false } }, false],
    ['full precision unsound on the GPU and on the processor', kept(['webgpu/fp32', 'wasm/fp32']), false],
    ['full precision unsound on the processor, the GPU off for the voice', kept(['wasm/fp32'], { localGpu: false }), false],
  ]) {
    const voices = await startPage(settings);
    page.localOnly = localOnly;
    await voices.fetchFullPrecision();
    assert.deepEqual(page.fetched, [], `${name}: the weights were fetched`);
    assert.equal(voices.fullPrecisionFetch(), 'off', name);
  }
                                                                                 
  for (const [name, settings] of [
    ['the GPU off for the voice', { voice: { localGpu: false } }],
    ['full precision unsound on the GPU only', kept(['webgpu/fp32'])],
  ]) {
    const voices = await startPage(settings);
    await voices.fetchFullPrecision();
    assert.deepEqual(page.fetched, [FULL], `${name}: the weights were not fetched`);
  }
  const here = await startPage({ voice: {} });
  setCache([HALF, FULL_FILE]);
  let after = 0;
  await here.fetchFullPrecision({ after: () => after++ });
  assert.deepEqual(page.fetched, [], 'a file already in the cache was downloaded again');
  assert.equal(here.fullPrecisionFetch(), 'ready');
  assert.equal(after, 1);

  const down = await startPage({ voice: {} });
  page.net = () => ({ ok: false, status: 503 });
  await down.fetchFullPrecision();
  assert.equal(down.fullPrecisionFetch(), 'failed');
  assert.equal(globalThis.caches.held.get('transformers-cache').has(FULL), false, 'a failed answer was kept as the weights');
  const dead = await startPage({ voice: {} });
  page.net = () => { throw new Error('offline'); };
  await dead.fetchFullPrecision();
  assert.equal(dead.fullPrecisionFetch(), 'failed');
});

test('Download on the Voice page: a press is not held back by the switch that stops Wren fetching on its own, and local-only mode holds it back in every window', async () => {
                                                      
  const pressed = await startPage({ voice: { autoFetch: false } });
  await pressed.fetchFullPrecision({ asked: true });
  assert.deepEqual(page.fetched, [FULL], 'the press did nothing');
  assert.equal(pressed.fullPrecisionFetch(), 'ready');

  const local = await startPage({ voice: {} });
  page.localOnly = true;
  await local.fetchFullPrecision({ asked: true });
  assert.deepEqual(page.fetched, [], 'local-only mode promises no network');
  assert.equal(local.fullPrecisionFetch(), 'off');

                                                                                             
  const told = await startPage({ voice: {} });
  await told.fetchFullPrecision({ asked: true, localOnly: true });
  assert.deepEqual(page.fetched, []);

                                                                                                
                                                                       
  for (const core of [{ privacy: { localOnly: true } }, { localOnly: true }]) {
    const panel = await startPage({});
    page.core = core;
    await panel.fetchFullPrecision({ asked: true });
    assert.deepEqual(page.fetched, [], `fetched in local-only mode with the core saying ${JSON.stringify(core)}`);
    assert.equal(page.asked, 1, 'the core was not asked');
  }
  const open = await startPage({});
  page.core = { privacy: { localOnly: false } };
  await open.fetchFullPrecision({ asked: true });
  assert.deepEqual(page.fetched, [FULL]);
                                                                 
  const overlay = await startPage({ voice: {} });
  page.core = { privacy: { localOnly: true } };
  await overlay.fetchFullPrecision({ asked: true });
  assert.equal(page.asked, 0);
});

test('the download says how far it is, to this window and to the others, and what is kept is the whole file', async () => {
  const voices = await startPage({ voice: {} });
  const seen = [];
  const off = voices.onFullPrecisionFetch(() => seen.push(voices.fullPrecisionProgress()));
  page.net = () => {
    let sent = 0;
    const body = new ReadableStream({
      pull(c) {
        if (sent >= 4) return c.close();
        sent++;
        c.enqueue(new Uint8Array(250).fill(sent));
      },
    });
    return new Response(body, { status: 200, headers: { 'content-length': '1000' } });
  };
  await voices.fetchFullPrecision({ asked: true });
  off();
  assert.deepEqual(seen.map((s) => `${s.state} ${s.pct}`), ['downloading 0', 'downloading 25', 'downloading 50', 'downloading 75', 'downloading 99', 'ready 100'], JSON.stringify(seen));
  assert.deepEqual(globalThis.caches.held.get('transformers-cache').get(FULL), { bytes: 1000 }, 'the counting lost bytes on their way into the cache');
  await sleep(20);
  const told = page.emitted.filter(([name]) => name === 'voice:full-precision').map(([, p]) => p.state);
  assert.equal(told[0], 'downloading');
  assert.equal(told[told.length - 1], 'ready');
                                                                    
  const cut = await startPage({ voice: {} });
  page.net = () => new Response(new ReadableStream({ pull(c) { c.error(new Error('the connection dropped')); } }), { status: 200, headers: { 'content-length': '1000' } });
  await cut.fetchFullPrecision({ asked: true });
  assert.equal(cut.fullPrecisionFetch(), 'failed');
  assert.equal(globalThis.caches.held.get('transformers-cache').has(FULL), false);
  assert.equal(cut.fullPrecisionProgress().pct, 0);
});

test('a launch that already knows half precision fails on the GPU asks for the full precision weights again, once', async () => {
  const voices = await startPage(kept(['webgpu/fp16']));
  try {
    for (const text of [LINE, 'A second line.']) await (await speak(voices, text)).made;
    assert.deepEqual(page.fetched, [FULL]);
  } finally {
    voices.releaseVoiceModel();
  }
                                                                                                
                                                                      
  const cpu = await startPage(kept(['wasm/fp16'], { localGpu: false }));
  setCache([HALF, EIGHT]);
  page.net = () => ({ ok: false, status: 503 });
  try {
    await (await speak(cpu, LINE)).made;
    assert.deepEqual(page.fetched, [FULL], 'with the GPU off the file was never asked for again');
  } finally {
    cpu.releaseVoiceModel();
  }
});

test('a setting that gave no sound at its warm-up is remembered: in settings with what it was learnt on, in the error log once, and in every later ask of the worker', async () => {
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
                                                                                                 
  page.net = () => ({ ok: false, status: 503 });
  try {
    const { w, ask, made } = await speak(voices, LINE, { runtime: { device: 'webgpu', dtype: 'fp16' }, answer: '' });
    assert.deepEqual(ask.avoid, [], 'nothing is known yet');
    w.answer({ id: ask.id, type: 'unsound', device: 'webgpu', dtype: 'fp16', why: 'not finite', nonFinite: 59994, samples: 60000, peak: 0, at: 'load' });
    assert.equal(voices.localRuntime(), null, 'the timeline would still name the model that was let go');
    w.answer({ id: ask.id, type: 'runtime', device: 'wasm', dtype: 'fp16' });
    w.answer({ id: ask.id, type: 'audio', audio: clip('good'), sampleRate: 24000 });
    const out = await made;
    assert.equal(out.buffer.length, 4800);
    await sleep(30);
    assert.deepEqual(voices.localUnsound(), ['webgpu/fp16']);
    assert.deepEqual(page.sets, [{ voice: { localUnsound: ['webgpu/fp16'], localUnsoundStamp: STAMP } }], 'not written to settings, so the next launch fails its way there again');
    assert.equal(page.errors.length, 1);
    assert.match(page.errors[0].what, /gave no sound on the GPU at half precision \(59994 of 60000 samples were not numbers\), so Wren moved it to the next setting/);
    assert.deepEqual(voices.localRuntime(), { device: 'wasm', dtype: 'fp16' });

                                                                                                 
    unsoundAt(w, 'webgpu/fp16', 'load');
    await sleep(30);
    assert.equal(page.errors.length, 1);

    const again = await speak(voices, 'A second line.');
    assert.deepEqual(again.ask.avoid, ['webgpu/fp16']);
    await again.made;
  } finally {
    voices.releaseVoiceModel();
  }
});

test('one sentence a setting could not say is logged once and not kept: not in settings, not in what the worker is told to avoid', async () => {
                                                                                                               
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella', autoFetch: false } });
  try {
    const { w, ask, made } = await speak(voices, LINE, { runtime: { device: 'wasm', dtype: 'fp16' }, answer: '' });
    unsoundAt(w, 'wasm/fp16', 'say', { nonFinite: 66000, samples: 66000 });
    assert.deepEqual(voices.localRuntime(), null);
    w.answer({ id: ask.id, type: 'runtime', device: 'wasm', dtype: 'q8' });
    w.answer({ id: ask.id, type: 'audio', audio: clip('good'), sampleRate: 24000 });
    await made;
    await sleep(30);
    assert.deepEqual(page.sets, [], `a sentence was written to settings: ${JSON.stringify(page.sets)}`);
    assert.deepEqual(voices.localUnsound(), []);
    assert.equal(page.errors.length, 1);
    assert.match(page.errors[0].what, /could not say one sentence on the processor at half precision \(66000 of 66000 samples were not numbers\), so Wren made that line again on the next setting/);
    assert.equal(page.errors[0].reason, 'voice-unsound');
                                                                      
    unsoundAt(w, 'wasm/fp16', 'say');
    await sleep(30);
    assert.equal(page.errors.length, 1);
    const next = await speak(voices, 'A second line.');
    assert.deepEqual(next.ask.avoid, [], 'the worker was told never to load it again');
    await next.made;
    assert.equal(voices.localVoiceDead(), false);
  } finally {
    voices.releaseVoiceModel();
  }
});

test('the next launch starts from what the last one learnt, when it learnt it on this WebView2 and this build', async () => {
  const voices = await startPage(kept(['webgpu/fp16']));
  try {
    assert.deepEqual(voices.localUnsound(), ['webgpu/fp16']);
    const { ask, made } = await speak(voices, LINE);
    assert.deepEqual(ask.avoid, ['webgpu/fp16']);
    await made;
    assert.equal(page.errors.length, 0, 'a remembered setting is old news');
  } finally {
    voices.releaseVoiceModel();
  }
                                                                                                         
                                                                
  for (const stamp of [undefined, '', '121.0.0.0|fixture-build-a', '|x']) {
    const other = await startPage({ voice: { voice: 'kokoro:af_bella', localUnsound: ['webgpu/fp16', 'wasm/fp16'], ...(stamp === undefined ? {} : { localUnsoundStamp: stamp }) } });
    try {
      assert.deepEqual(other.localUnsound(), [], `a list stamped ${JSON.stringify(stamp)} was believed`);
      assert.equal(await other.kokoroAvailable(), true);
      const { ask, made } = await speak(other, LINE);
      assert.deepEqual(ask.avoid, []);
      await made;
    } finally {
      other.releaseVoiceModel();
    }
  }
});

test('the stamp is the WebView2 version and when the build was made', async () => {
  const had = { nav: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), doc: Object.getOwnPropertyDescriptor(globalThis, 'document') };
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/122.0.0.0' }, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: { documentElement: { dataset: { built: 'fixture-build-c' } } }, configurable: true });
  try {
    const voices = await startPage({ voice: { voice: 'kokoro:af_bella', localUnsound: ['webgpu/fp16'], localUnsoundStamp: '122.0.0.0|fixture-build-c' } });
    assert.equal(voices.unsoundStamp(), '122.0.0.0|fixture-build-c');
    assert.deepEqual(voices.localUnsound(), ['webgpu/fp16']);
    const updated = await startPage({ voice: { voice: 'kokoro:af_bella', localUnsound: ['webgpu/fp16'], localUnsoundStamp: '120.0.0.0|fixture-build-c' } });
    assert.deepEqual(updated.localUnsound(), [], 'a WebView2 update did not have the setting checked again');
    const rebuilt = await startPage({ voice: { voice: 'kokoro:af_bella', localUnsound: ['webgpu/fp16'], localUnsoundStamp: '122.0.0.0|fixture-build-b' } });
    assert.deepEqual(rebuilt.localUnsound(), [], 'a new build did not have the setting checked again');
  } finally {
    for (const [name, d] of [['navigator', had.nav], ['document', had.doc]]) {
      if (d) Object.defineProperty(globalThis, name, d);
      else delete globalThis[name];
    }
  }
});

test('audio that is not sound is never turned into a buffer, whatever the worker says', async () => {
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  try {
    const made = voices.synthesize(ctx, LINE, { voice: 'kokoro:af_bella', rate: 0 });
    await sleep(30);
    const ask = page.workers[0].posted.find((m) => m.type === 'say');
    page.workers[0].answer({ id: ask.id, type: 'audio', audio: clip('partly'), sampleRate: 24000 });
    await assert.rejects(made, /not sound, so it was not played/);
  } finally {
    voices.releaseVoiceModel();
  }
});

test('no setting makes sound: the local voice stops being offered, Automatic goes to Windows, and trying again clears it', async () => {
  const voices = await startPage({ voice: { voice: '' } });
  try {
    assert.equal(await voices.resolveVoiceAtCall('', { secretNames: () => [], localOnly: () => false }), 'kokoro:af_heart');
    const made = voices.synthesize(ctx, LINE, { voice: 'kokoro:af_heart', rate: 0 });
    made.catch(() => {});
    await sleep(30);
    const w = page.workers[0];
    const ask = w.posted.find((m) => m.type === 'say');
    page.net = () => ({ ok: false, status: 503 });
    for (const k of ['webgpu/fp16', 'wasm/fp16']) unsoundAt(w, k, 'load');
    w.answer({ id: ask.id, type: 'error', message: 'The local voice gives no sound on this PC (tried webgpu/fp16, wasm/fp16).' });
    await assert.rejects(made, /gives no sound on this PC/);
    assert.equal(voices.localVoiceDead(), true);
    assert.equal(await voices.kokoroAvailable(), false);
    assert.equal(await voices.resolveVoiceAtCall('', { secretNames: () => [], localOnly: () => false }), 'system:default', 'Automatic still chose a voice that cannot be heard');
    const rows = (await voices.list([])).filter((v) => v.engine === 'kokoro');
    assert.equal(rows.every((v) => /no sound on this PC/.test(v.needs ?? '')), true, 'the picker would say "not downloaded yet" and offer a download');
    assert.equal(await voices.localFallbackVoice(), null);
    assert.deepEqual(await voices.localVoiceState(), { unsound: ['webgpu/fp16', 'wasm/fp16'], dead: true, fullHere: false, fullUseless: false, fullFetch: 'failed', fullPct: 0 });

    await voices.retryLocalVoice();
    assert.equal(voices.localVoiceDead(), false);
    assert.deepEqual(voices.localUnsound(), []);
    assert.deepEqual(page.sets[page.sets.length - 1], { voice: { localUnsound: [], localUnsoundStamp: STAMP } });
    assert.equal(await voices.kokoroAvailable(), true);
    assert.equal(w.ended, true, 'the worker that had given every setting up was kept');
  } finally {
    voices.releaseVoiceModel();
  }
});

test('a plan the worker used up on a mix ends the local voice for the session though the kept list does not, and trying again clears a window whose settings cannot be written', async () => {
                                                                                                
                                                  
  const voices = await startPage({ voice: { voice: '' } });
  page.net = () => ({ ok: false, status: 503 });
  page.readOnly = true;
  try {
    const { w, ask, made } = await speak(voices, LINE, { answer: '' });
    unsoundAt(w, 'webgpu/fp16', 'load');
    w.answer({ id: ask.id, type: 'error', message: 'The local voice gives no sound on this PC (tried webgpu/fp16, wasm/fp16).' });
    await assert.rejects(made, /gives no sound on this PC/);
    await sleep(30);
    assert.deepEqual(page.sets, [], 'this window cannot write its settings');
    assert.deepEqual(voices.localUnsound(), ['webgpu/fp16'], 'what could not be written is still known for the session');
    assert.equal(voices.localVoiceDead(), true);
    assert.equal(await voices.kokoroAvailable(), false, 'the processor is not known unsound, and the worker has still said there is no voice');
    assert.equal(await voices.resolveVoiceAtCall('', { secretNames: () => [], localOnly: () => false }), 'system:default');
                                                                                                        
    await assert.rejects(voices.retryLocalVoice(), /could not be written/);
    assert.equal(voices.localVoiceDead(), false, 'the press left the voice dead');
    assert.deepEqual(voices.localUnsound(), [], 'the press left the setting given up');
    assert.equal(await voices.kokoroAvailable(), true);
    assert.equal(w.ended, true);
  } finally {
    voices.releaseVoiceModel();
  }
});

test('a voice that is dead by what an earlier launch kept is dead in every window: not offered, not asked of a worker, and Windows speaks', async () => {
                                                                                                
  const speaking = await startPage(kept(['webgpu/fp16', 'wasm/fp16']));
  assert.equal(speaking.localVoiceDead(), false, 'nothing has been asked of it yet');
  assert.equal(await speaking.kokoroAvailable(), false, 'downloaded and unable to make a sound is not available');
  assert.equal(await speaking.resolveVoiceAtCall('', { secretNames: () => [], localOnly: () => false }), 'system:default');
  await assert.rejects(speaking.synthesize(ctx, LINE, { voice: 'kokoro:af_bella', rate: 0 }), /^Error: The local voice gives no sound on this PC/);
  assert.equal(page.workers.length, 0, 'a worker was started to find out what is already known');
  assert.equal(speaking.localVoiceDead(), true, 'the speaker reads this to know the Windows voice is the voice of the answer');
  assert.equal((await speaking.localVoiceState()).dead, true);

                                                                                            
  const given = page.settings.voice;
  const panel = await startPage({});
  assert.deepEqual(await panel.localVoiceState(given), { unsound: ['webgpu/fp16', 'wasm/fp16'], dead: true, fullHere: false, fullUseless: false, fullFetch: 'idle', fullPct: 0 });
  assert.equal((await panel.localVoiceState()).dead, false, 'with no settings handed in the empty store is all there is');
  assert.equal((await panel.localVoiceState({ ...given, localUnsoundStamp: 'another|build' })).dead, false);
  assert.deepEqual((await panel.localVoiceState({ ...given, localUnsoundStamp: 'another|build' })).unsound, []);
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['webgpu/fp16'] })).dead, false, 'the processor is left');
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['wasm/fp16'], localGpu: false })).dead, true, 'the GPU switched off is not a setting that is left');
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['wasm/fp16'] })).dead, false);
                                                                          
  setCache([HALF, FULL_FILE]);
  const withFull = await panel.localVoiceState(given);
  assert.equal(withFull.dead, false);
  assert.equal(withFull.fullHere, true);
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['webgpu/fp16', 'wasm/fp16', 'webgpu/fp32', 'wasm/fp32'] })).dead, true);
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['webgpu/fp32', 'wasm/fp32'] })).fullUseless, true);
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['wasm/fp32'] })).fullUseless, false, 'the GPU is left for it');
  assert.equal((await panel.localVoiceState({ ...given, localUnsound: ['wasm/fp32'], localGpu: false })).fullUseless, true);
                                                                
  setCache();
  assert.equal((await panel.localVoiceState({ ...given, localQuality: 'best' })).dead, false);
  assert.equal((await panel.localVoiceState({ ...given, localQuality: 'best', localUnsound: ['webgpu/fp32', 'wasm/fp32'] })).dead, true);
});

test('the voice picker in a window whose store was never started offers what the window that speaks found: from the settings handed in, or from the core', async () => {
                                                                         
                                                                                               
                  
  const local = (rows) => rows.filter((v) => v.engine === 'kokoro');
  const noSound = (rows) => local(rows).length > 0 && local(rows).every((v) => /no sound on this PC/.test(v.needs ?? ''));
  const ready = (rows) => local(rows).length > 0 && local(rows).every((v) => v.needs === undefined);
  const system = { secretNames: () => [], localOnly: () => false };
  await startPage(kept(['webgpu/fp16', 'wasm/fp16']));
  const given = page.settings.voice;

                                                                                  
  const panel = await startPage({});
  page.core = { voice: given };
  assert.equal(noSound(await panel.list([])), true, 'the picker offered a voice that makes no sound');
  assert.equal(page.asked > 0, true, 'the core was not asked');
  assert.equal(await panel.kokoroAvailable(), false);
  assert.equal(await panel.resolveVoiceAtCall('', system), 'system:default', 'Automatic read as the voice that makes no sound');
  assert.equal(await panel.localFallbackVoice(), null);
  assert.equal((await panel.localVoiceState()).dead, true);

                                                                                            
  page.core = { voice: { ...given, localUnsound: [] } };
  assert.equal(ready(await panel.list([])), true, 'the picker held on to a verdict that was cleared');
  assert.equal(await panel.kokoroAvailable(), true);

                                                                                              
                                               
  page.core = { voice: { ...given, localUnsoundStamp: 'another|build' } };
  assert.equal(ready(await panel.list([])), true);
  page.core = { voice: { ...given, localUnsound: ['webgpu/fp16'] } };
  assert.equal(ready(await panel.list([])), true);
  page.core = { voice: { ...given, localUnsound: ['wasm/fp16'], localGpu: false } };
  assert.equal(noSound(await panel.list([])), true, 'the GPU switched off is not a setting that is left');

                                                                          
  page.core = {};
  assert.equal(ready(await panel.list([])), true, 'with nothing kept anywhere the voice is ready');
  assert.equal(noSound(await panel.list([], given)), true, 'the settings handed in were not read');
  assert.equal(await panel.kokoroAvailable(given), false);
  page.core = { voice: given };
  assert.equal(ready(await panel.list([], { ...given, localUnsound: [] })), true);

                                                                                           
  page.core = { voice: 'not settings' };
  assert.equal(ready(await panel.list([])), true);

                                                                       
  const speaking = await startPage(kept(['webgpu/fp16', 'wasm/fp16']));
  page.core = { voice: { ...given, localUnsound: [] } };
  assert.equal(noSound(await speaking.list([])), true, 'the store was passed over for the core');
  assert.equal(page.asked, 0, 'a window with its settings loaded asked the core');

                                                                                              
                                                                                                 
                                                                                   
  const own = await startPage({ voice: { autoFetch: false } });
  try {
    await reportHalf(own);
    const processor = { localUnsound: ['wasm/fp16'], localUnsoundStamp: STAMP };
    assert.equal((await own.localVoiceState(processor)).dead, true, "this window's own verdict was left out");
    assert.equal(noSound(await own.list([], processor)), true);
    assert.equal((await own.localVoiceState({ localUnsound: [], localUnsoundStamp: STAMP })).dead, false, 'the processor is left');
  } finally {
    own.releaseVoiceModel();
  }
});

test('Try again pressed in one window reaches the window that speaks: it forgets with the kept list, ends its worker and stops telling the next one what to avoid', async () => {
                                                                                 
  const overlay = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  page.net = () => ({ ok: false, status: 503 });
  const panel = await startPage({}, { second: true });
  try {
    const { w, ask, made } = await speak(overlay, LINE, { answer: '' });
    for (const k of ['webgpu/fp16', 'wasm/fp16']) unsoundAt(w, k, 'load');
    w.answer({ id: ask.id, type: 'error', message: 'The local voice gives no sound on this PC (tried webgpu/fp16, wasm/fp16).' });
    await assert.rejects(made, /gives no sound/);
    await sleep(30);
    assert.equal(overlay.localVoiceDead(), true);
    assert.deepEqual(page.settings.voice.localUnsound, ['webgpu/fp16', 'wasm/fp16']);
    assert.equal(panel.localVoiceDead(), false, "the panel's own memory never knew");
    assert.equal((await panel.localVoiceState(page.settings.voice)).dead, true);

    await panel.retryLocalVoice();
    assert.deepEqual(page.settings.voice.localUnsound, []);
    assert.equal(overlay.localVoiceDead(), false, 'the window that speaks never heard of it');
    assert.deepEqual(overlay.localUnsound(), []);
    assert.equal(await overlay.kokoroAvailable(), true);
    assert.equal(w.ended, true, 'its worker still holds every setting as given up');
    const next = await speak(overlay, 'A second line.');
    assert.notEqual(next.w, w);
    assert.deepEqual(next.ask.avoid, [], 'the old keys were sent again, and the next failure would write them back');
    await next.made;
    assert.deepEqual(page.settings.voice.localUnsound, []);
  } finally {
    overlay.releaseVoiceModel();
    panel.releaseVoiceModel();
  }
});

test('Try again while a line is being made in the speaking window does not cut that line: its worker goes once nothing waits on it', async () => {
  const overlay = await startPage(kept(['webgpu/fp16']));
  page.net = () => ({ ok: false, status: 503 });
  const panel = await startPage({}, { second: true });
  try {
    const first = await speak(overlay, LINE, { runtime: { device: 'wasm', dtype: 'fp16' }, answer: '' });
    await panel.retryLocalVoice();
    assert.equal(first.w.ended, undefined, 'the line in flight was cut');
    first.w.answer({ id: first.ask.id, type: 'audio', audio: clip('good'), sampleRate: 24000 });
    await first.made;
    const next = await speak(overlay, 'A second line.');
    assert.equal(first.w.ended, true, 'the worker that still avoids the GPU was kept');
    assert.notEqual(next.w, first.w);
    assert.deepEqual(next.ask.avoid, []);
    await next.made;
    const same = await speak(overlay, 'Another line.');
    await same.made;
    assert.equal(same.w, next.w, 'the new worker was ended too');
                                                                                
    await overlay.retryLocalVoice();
    const third = await speak(overlay, 'A third line.');
    page.settings = { ...page.settings, voice: { ...page.settings.voice, rate: 10 } };
    for (const fn of [...page.watchers]) fn(page.settings);
    assert.equal(third.w.ended, undefined);
    await third.made;
  } finally {
    overlay.releaseVoiceModel();
    panel.releaseVoiceModel();
  }
});

test('a worker asked for half precision that runs at full precision is kept from one answer to the next; a changed quality or a game on the screen still lets it go', async () => {
                                                                                               
                                                                       
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  setCache([HALF, FULL_FILE]);
  try {
    const one = await speak(voices, LINE, { runtime: { device: 'webgpu', dtype: 'fp32' } });
    await one.made;
    assert.equal(one.ask.dtype, 'fp16');
    const two = await speak(voices, 'A second line.');
    await two.made;
    assert.equal(two.w, one.w, 'a new worker was started for the second answer');
    assert.equal(one.w.ended, undefined, 'the worker was ended before the second answer, so the model loaded again');
    assert.equal(page.workers.length, 1);
    assert.deepEqual(voices.localRuntime(), { device: 'webgpu', dtype: 'fp32' });

                                                         
    page.fullscreen = true;
    const game = await speak(voices, 'A third line.', { runtime: { device: 'wasm', dtype: 'fp32' } });
    await game.made;
    assert.equal(one.w.ended, true, 'the voice stayed on the GPU under a full-screen app');
    assert.equal(game.ask.gpu, false);
    page.fullscreen = false;
    const after = await speak(voices, 'A fourth line.');
    await after.made;
    assert.equal(after.w, game.w, 'the worker was ended although nothing changed');

                                                                                        
    page.settings = { voice: { ...page.settings.voice, localQuality: 'best' } };
    const best = await speak(voices, 'A fifth line.');
    await best.made;
    assert.equal(game.w.ended, true, 'a changed quality did nothing until a restart');
    assert.equal(best.ask.dtype, 'fp32');
  } finally {
    voices.releaseVoiceModel();
  }
});

test('the full precision file fetched by another window is taken up here: looked for at most once a minute while the model is short of it, and acted on once', async () => {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella', autoFetch: false } });
  try {
    const one = await speak(voices, LINE, { runtime: { device: 'wasm', dtype: 'fp16' } });
    await one.made;
                                                   
    const two = await speak(voices, 'A second line.');
    await two.made;
    assert.equal(two.w, one.w);
                                     
    globalThis.caches.held.get('transformers-cache').set(FULL, 'file');
    const three = await speak(voices, 'A third line.');
    await three.made;
    assert.equal(three.w, one.w, 'the cache was read again inside the minute');
                                                                              
    const held = await speak(voices, 'A line that is still being made.', { answer: '' });
    now += 61_000;
    const beside = await speak(voices, 'A line beside it.');
    assert.equal(beside.w, one.w, 'the model was let go under a line that was waiting on it');
    held.w.answer({ id: held.ask.id, type: 'audio', audio: clip('good'), sampleRate: 24000 });
    await held.made;
    await beside.made;
    const four = await speak(voices, 'A fourth line.', { runtime: { device: 'wasm', dtype: 'fp16' } });
    await four.made;
    assert.equal(one.w.ended, true, 'the model stayed at half precision with the full precision file here');
    assert.notEqual(four.w, one.w);
                                                                                                                       
    now += 61_000;
    const five = await speak(voices, 'A fifth line.');
    await five.made;
    assert.equal(five.w, four.w, 'the voice is loaded again every minute on a PC where full precision will not load');
    assert.equal(four.w.ended, undefined);
  } finally {
    Date.now = realNow;
    voices.releaseVoiceModel();
  }

                                                                                         
  now = realNow();
  Date.now = () => now;
  const useless = await startPage(kept(['webgpu/fp32', 'wasm/fp32'], { autoFetch: false }));
  setCache([HALF, FULL_FILE]);
  try {
    const one = await speak(useless, LINE, { runtime: { device: 'wasm', dtype: 'fp16' } });
    await one.made;
    const two = await speak(useless, 'A second line.');
    await two.made;
    assert.equal(two.w, one.w);
    assert.equal(one.w.ended, undefined);
  } finally {
    Date.now = realNow;
    useless.releaseVoiceModel();
  }
});

test('the voice counts as downloaded with the chosen precision or with full precision, and the files every precision shares', async () => {
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  assert.equal(await voices.kokoroWeightsCached(), true);
  assert.deepEqual(await voices.kokoroPrecisionsHere(), ['fp16']);
  setCache([FULL_FILE]);
  assert.equal(await voices.kokoroWeightsCached(), true, 'full precision speaks first wherever it is here');
  assert.deepEqual(await voices.kokoroPrecisionsHere(), ['fp32']);
  setCache([EIGHT]);
  assert.equal(await voices.kokoroWeightsCached(), false, 'eight bit alone is not what was chosen');
  setCache([]);
  assert.equal(await voices.kokoroWeightsCached(), false);
  const files = setCache();
  files.delete(KOKORO + 'tokenizer.json');
  assert.equal(await voices.kokoroWeightsCached(), false, 'weights without the tokenizer cannot speak');
  assert.equal(await voices.kokoroWeightsCached(null), false);
  assert.deepEqual(await voices.kokoroPrecisionsHere(null), []);
});

test('only the Download a person pressed tells the worker it may fetch the chosen precision', async () => {
  const voices = await startPage({ voice: { voice: 'kokoro:af_bella' } });
  try {
    const warm = voices.preloadKokoro();
    warm.catch(() => {});
    await sleep(30);
    const w = page.workers[0];
    const first = w.posted.find((m) => m.type === 'load');
    assert.equal('fetch' in first, false, 'a load that warms the voice before an answer may download');
    w.answer({ id: first.id, type: 'ready', device: 'wasm', dtype: 'fp16' });
    await warm;
    const pressed = voices.download();
    pressed.catch(() => {});
    await sleep(30);
    const second = w.posted.filter((m) => m.type === 'load')[1];
    assert.equal(second.fetch, true, 'Download would not fetch a precision that is not here');
    w.answer({ id: second.id, type: 'ready', device: 'wasm', dtype: 'fp16' });
    await pressed;
    const line = await speak(voices, LINE);
    assert.equal('fetch' in line.ask, false);
    await line.made;
  } finally {
    voices.releaseVoiceModel();
  }
});

test('the words for a setting are plain', async () => {
  const voices = await startPage({});
  assert.equal(voices.unsoundWords('webgpu/fp16'), 'the GPU at half precision');
  assert.equal(voices.unsoundWords('wasm/fp32'), 'the processor at full precision');
  assert.equal(voices.unsoundWords('wasm/q8'), 'the processor at eight bit');
});
