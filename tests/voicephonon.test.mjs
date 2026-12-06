                                                                                                                      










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
    name: 'phonon-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'phonon-stub' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'phonon-stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], define, external: ['onnxruntime-node', '@huggingface/transformers'] });
  return built.outputFiles[0].text;
}
let copies = 0;
                                                                           
const fresh = (text) => import(`data:text/javascript;base64,${Buffer.from(`${text}\n// copy ${++copies}`).toString('base64')}`);

                                                                                            

const world = { loads: [], made: [], disposed: 0, settings: {}, errors: [], emitted: [], localOnly: false };
globalThis.__ph = world;
globalThis.window ??= globalThis;

const RATE = 24000;
const ms = (n) => Math.round((n / 1000) * RATE);
   
                                                                                         
   
function clip({ lead = 153, tone = 1000, tail = 772, level = 0.5, quiet = 0.0004 } = {}) {
  const a = new Float32Array(ms(lead) + ms(tone) + ms(tail)).fill(quiet);
  for (let i = 0; i < ms(tone); i++) a[ms(lead) + i] = level * (i % 2 ? 1 : -1);
  return a;
}
const PACKAGE = `
  export const PhononTTS = { load: async (options) => {
    const w = globalThis.__ph;
    w.loads.push(options);
    if (w.onLoad) await w.onLoad(options);
    if (w.loadFails) throw new Error(w.loadFails);
    return {
      sampleRate: 24000, device: 'cpu', threads: 3, threadsReason: 'default',
      synth: async (text, opts) => {
        w.made.push({ text, voice: opts && opts.voice });
        if (w.onSynth) await w.onSynth(opts);
        if (opts && opts.signal && opts.signal.aborted) { const e = new Error('stopped'); e.name = 'AbortError'; throw e; }
        return w.clipOf(text);
      },
      dispose() { w.disposed++; },
    };
  } };
`;
function reset() {
  world.loads = [];
  world.made = [];
  world.disposed = 0;
  world.errors = [];
  world.emitted = [];
  world.settings = {};
  world.localOnly = false;
  world.core = undefined;
  world.loadFails = '';
  world.onLoad = null;
  world.onSynth = null;
  world.clipOf = () => clip();
}

                                                                                                    

const KOKORO = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
const KOKORO_FILES = ['onnx/model_fp16.onnx', 'config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin'].map((f) => KOKORO + f);
const stored = (bytes) => ({ headers: { get: (h) => (h === 'content-length' ? String(bytes) : null) } });
                                                                                           
function setCache(phononUrls = null, kokoro = false) {
  const held = new Map();
  if (phononUrls) held.set('phonon-tts-v1', new Map(phononUrls.map((u) => [u, stored(1000)])));
  if (kokoro) held.set('transformers-cache', new Map(KOKORO_FILES.map((u) => [u, stored(5)])));
  const opened = [];
  globalThis.caches = {
    held,
    opened,
    has: async (name) => held.has(name),
    keys: async () => [...held.keys()],
    delete: async (name) => held.delete(name),
    open: async (name) => {
      opened.push(name);
      if (!held.has(name)) held.set(name, new Map());
      const files = held.get(name);
      return { match: async (u) => files.get(String(u?.url ?? u)), keys: async () => [...files.keys()].map((url) => ({ url })), put: async (u, r) => { files.set(String(u), r); } };
    },
  };
}

const phononText = await bundleText('shared/brain/phonon.ts', { 'phonon-tts': PACKAGE });
const voicesText = await bundleText('shared/brain/voices.ts', {
  'phonon-tts': PACKAGE,
  './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const httpStream = async () => ({ status: 200 }); export const isLocalOnly = () => globalThis.__ph.localOnly === true;',
  './modelcache': 'export const cacheInfo = async () => ({ bytes: 7 }); export const clearCache = async () => { globalThis.__ph.clearedModels = (globalThis.__ph.clearedModels || 0) + 1; }; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
  './store': 'const P = () => globalThis.__ph; export const get = () => P().settings; export const read = (k, d) => { let cur = P().settings; for (const p of k.split(".")) { if (cur == null || typeof cur !== "object") return d; cur = cur[p]; } return cur ?? d; }; export const onChange = () => () => {}; export const secrets = () => []; export const set = async () => P().settings;',
  './errlog': 'export const fail = (row) => { globalThis.__ph.errors.push(row); };',
  '../ipc': 'export const ipc = { fullscreenAppActive: async () => false, settingsGet: async () => globalThis.__ph.core ?? {} }; export const emit = async (name, payload) => { globalThis.__ph.emitted.push({ name, payload }); }; export const listen = async () => () => {};',
}, { 'import.meta.url': JSON.stringify('file:///C:/phonon/voices.js') });
const ctx = { createBuffer: (ch, n, rate) => ({ length: n, sampleRate: rate, copyToChannel() {} }) };
const LINE = 'This is the line that is spoken for the test.';

async function engine() {
  reset();
  setCache();
  return fresh(phononText);
}
async function page(phononUrls, kokoro = false) {
  reset();
  const probe = await fresh(phononText);
  setCache(phononUrls === 'all' ? [...probe.PHONON_CORE] : phononUrls, kokoro);
  const voices = await fresh(voicesText);
  return { voices, core: probe.PHONON_CORE, spec: probe.phononSpec() };
}

                                                                              

test('every file is pinned to a commit on huggingface.co, and the model is given whole so the Hub is asked nothing', async () => {
  const p = await engine();
  const spec = p.phononSpec();
  const urls = [spec.weights.q8, spec.tokenizer, spec.config, ...Object.values(spec.voices)];
  for (const u of urls) {
    assert.match(u, /^https:\/\/huggingface\.co\/gradium\/(phonon-31m-en|phonon-voices)\/resolve\/[0-9a-f]{40}\//, `${u} is not pinned to a commit on huggingface.co`);
    assert.doesNotMatch(u, /40m/, 'the 40m models are gated and not for commercial use: never fetched');
  }
  assert.equal(Object.keys(spec.voices).length, p.PHONON_VOICES.length);
  assert.equal(spec.defaultVoice, p.PHONON_VOICES[0].id);
  assert.deepEqual(p.PHONON_CORE, [spec.weights.q8, spec.tokenizer, spec.config, spec.voices[p.PHONON_VOICES[0].id]]);
  assert.equal(new Set(p.PHONON_VOICES.map((v) => v.id)).size, p.PHONON_VOICES.length);
  assert.equal(new Set(p.PHONON_VOICES.map((v) => v.file)).size, p.PHONON_VOICES.length, 'two voices share one file');

  await p.phononLoad();
  const o = world.loads[0];
  assert.equal(typeof o.model, 'object', 'a repo name would make the package ask the Hub for a file list on every load');
  assert.deepEqual({ lang: o.lang, quant: o.quant, device: o.device, threads: o.threads, cache: o.cache }, { lang: 'en', quant: 'q8', device: 'cpu', threads: 'auto', cache: true }, 'the measured setting is the processor, eight bit, the package\'s own thread count');
  p.releasePhonon();
});

test('downloaded means all four files are in the cache, and looking leaves nothing behind', async () => {
  const p = await engine();
  assert.equal(await p.phononCached(), false);
  assert.deepEqual(globalThis.caches.opened, [], 'asking whether it is downloaded created the cache');
  assert.equal(await p.phononCached(null), false, 'a window with no Cache Storage has nothing downloaded');
  setCache(p.PHONON_CORE.slice(0, 3));
  assert.equal(await p.phononCached(), false, 'three of four files read as downloaded');
  setCache([...p.PHONON_CORE]);
  assert.equal(await p.phononCached(), true);
  assert.equal(await p.phononVoiceCached(p.PHONON_VOICES[0].id), true);
  assert.equal(await p.phononVoiceCached(p.PHONON_VOICES[1].id), false, 'a voice whose file was never fetched read as here');
  assert.equal(await p.phononVoiceCached('nobody'), false);
  globalThis.caches.has = async () => { throw new Error('storage is blocked'); };
  assert.equal(await p.phononCached(), false);
});

test('a clip is trimmed of the quiet at its ends: 30 ms kept before the first sound, 140 ms after the last', async () => {
  const p = await engine();
                                                                      
  const out = p.trimQuiet(clip({ lead: 153, tone: 1000, tail: 772 }), RATE);
  assert.equal(Math.abs(out.length - ms(30 + 1000 + 140)) <= 2, true, `${Math.round((out.length / RATE) * 1000)} ms, wanted 1170`);
  assert.equal(Math.abs(out[ms(30) + 5]), 0.5, 'the sound does not start where it should');
  assert.equal(Math.abs(out[ms(30) - 5]) < 0.01, true, 'sound was cut from the start');
                                                                   
  const tight = clip({ lead: 10, tone: 500, tail: 100 });
  assert.equal(p.trimQuiet(tight, RATE), tight);
  const nothing = new Float32Array(2400);
  assert.equal(p.trimQuiet(nothing, RATE), nothing, 'a clip with no sound in it comes back as it is');
  assert.equal(p.trimQuiet(clip(), RATE, { leadMs: 0, tailMs: 0 }).length, ms(1000));
});

test('a clip that is not sound is named: a sample that is not a number, far out of range, or silent where there were words', async () => {
  const p = await engine();
  assert.equal(p.clipFault(clip()), '');
  const nan = clip();
  nan[ms(400)] = NaN;
  assert.equal(p.clipFault(nan), 'not finite');
  const inf = clip();
  inf[3] = -Infinity;
  assert.equal(p.clipFault(inf), 'not finite');
  const blast = clip();
  blast[ms(300)] = 1645640.625;
  assert.equal(p.clipFault(blast), 'out of range');
  assert.equal(p.clipFault(new Float32Array(2400)), 'silent');
  assert.equal(p.clipFault(new Float32Array(2400), false), '', 'text with nothing to pronounce may be silent');
  assert.equal(p.clipFault(new Float32Array(0), false), 'silent');
  assert.equal(p.clipFault(new Float32Array(100).fill(0.99)), '');
});

test('the model is loaded once however many ask, and a failed load is tried again', async () => {
  const p = await engine();
  let open;
  world.onLoad = () => new Promise((r) => { open = r; });
  const heard = [];
  const a = p.phononLoad((x) => heard.push(x.file));
  const b = p.phononLoad();
  await sleep(10);
  assert.equal(world.loads.length, 1, 'two loads at once: two workers, twice the memory');
  world.loads[0].onProgress({ file: 'weights', loaded: 10, total: 100, cached: false });
  assert.deepEqual(heard, ['weights']);
  open();
  assert.equal(await a, await b);
  assert.equal(p.phononWarm(), true);
  assert.deepEqual(p.phononRuntime(), { device: 'cpu', threads: 3, threadsReason: 'default' });
  await p.phononLoad();
  assert.equal(world.loads.length, 1, 'a loaded model was loaded again');
  p.releasePhonon();
  assert.equal(world.disposed, 1);
  assert.equal(p.phononWarm(), false);
  assert.equal(p.phononRuntime(), null);

  world.onLoad = null;
  world.loadFails = 'failed to fetch the weights: HTTP 503';
  await assert.rejects(p.phononLoad(), /HTTP 503/);
  world.loadFails = '';
  await p.phononLoad();
  assert.equal(p.phononWarm(), true, 'one failed load left the voice unable to load for the session');
  p.releasePhonon();
});

test('the model is let go after ten idle minutes, a use starts the ten minutes again, and a line still being made keeps it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = await engine();
  await p.phononSynth(LINE, 'hadley');
  t.mock.timers.tick(9 * 60_000);
  assert.equal(world.disposed, 0);
  await p.phononSynth(LINE, 'hadley');
  t.mock.timers.tick(9 * 60_000);
  assert.equal(world.disposed, 0, 'let go nine minutes after its last line');
                                                                                
  await p.phononLoad();
  t.mock.timers.tick(9 * 60_000);
  assert.equal(world.disposed, 0, 'let go under a key that had just asked for it');
  t.mock.timers.tick(61_000);
  assert.equal(world.disposed, 1, 'still loaded ten minutes after its last use: 290 MB held for nothing');
  assert.equal(p.phononWarm(), false);

                                                                      
  let finish;
  world.onSynth = () => new Promise((r) => { finish = r; });
  const slow = p.phononSynth(LINE, 'hadley');
  for (let k = 0; k < 20 && !finish; k++) await Promise.resolve();
  t.mock.timers.tick(10 * 60_000 + 1000);
  assert.equal(world.disposed, 1, 'the model was taken from under a line it was making');
  finish();
  await slow;
  world.onSynth = null;
  t.mock.timers.tick(10 * 60_000 + 1000);
  assert.equal(world.disposed, 2);
});

test('a line comes back trimmed, on the voice asked for; a stopped one is an abort; one that is not sound is refused', async () => {
  const p = await engine();
                                                                 
  const gone = new AbortController();
  gone.abort();
  await assert.rejects(p.phononSynth(LINE, 'hadley', gone.signal), { name: 'AbortError' });
  assert.deepEqual(world.loads, [], 'a line that was already stopped loaded the model');

  const made = await p.phononSynth(LINE, 'maeve');
  assert.deepEqual(world.made, [{ text: LINE, voice: 'maeve' }]);
  assert.equal(made.sampleRate, RATE);
  assert.equal(Math.abs(made.pcm.length - ms(1170)) <= 2, true, 'the clip was not trimmed, so every sentence would be followed by most of a second of nothing');
  await p.phononSynth(LINE, 'someone-removed');
  assert.equal(world.made[1].voice, p.PHONON_VOICES[0].id, 'a voice that is no longer offered falls to the first one');

  const before = new AbortController();
  before.abort();
  world.made = [];
  await assert.rejects(p.phononSynth(LINE, 'hadley', before.signal), { name: 'AbortError' });
  assert.deepEqual(world.made, [], 'a line stopped before it started was still made');
  const during = new AbortController();
  world.onSynth = async () => { during.abort(); };
  await assert.rejects(p.phononSynth(LINE, 'hadley', during.signal), { name: 'AbortError' });
  world.onSynth = null;

  world.clipOf = () => { const c = clip(); c.fill(NaN, 100, 200); return c; };
  await assert.rejects(p.phononSynth(LINE, 'hadley'), (e) => e.message.startsWith(p.PHONON_NOT_SOUND) && /not finite/.test(e.message));
  world.clipOf = () => new Float32Array(4800);
  await assert.rejects(p.phononSynth(LINE, 'hadley'), /silent/);
  assert.equal((await p.phononSynth('...', 'hadley')).pcm.length, 4800, 'silence for text with nothing to say is the right answer');
  p.releasePhonon();
});

                                                                                                     

test('the picker lists the Phonon voices first on this PC, in their own order, and says not downloaded until they are', async () => {
  const cold = await page(null, true);
  const list = await cold.voices.list();
  const local = list.filter((v) => v.local && v.realistic);
  const ph = local.filter((v) => v.engine === 'phonon');
  assert.equal(ph.length, 8);
  assert.deepEqual(local.slice(0, 8).map((v) => v.engine), Array(8).fill('phonon'), 'Kokoro or Windows listed above the newer voice');
  assert.equal(ph[0].id, 'phonon:hadley', 'the voice fetched with the model does not lead');
  assert.equal(ph.every((v) => /not downloaded/.test(v.needs)), true);
  assert.equal(list.filter((v) => v.engine === 'kokoro').every((v) => !v.needs), true, 'Kokoro, downloaded, stopped being offered');
  assert.deepEqual(world.loads, [], 'listing the voices loaded a model');

  const warm = await page('all');
  const now = (await warm.voices.list()).filter((v) => v.engine === 'phonon');
  assert.equal(now.every((v) => !v.needs), true);
  assert.deepEqual(now.map((v) => v.id), ['hadley', 'harper', 'delia', 'preston', 'trevor', 'maeve', 'bryony', 'hugh'].map((x) => `phonon:${x}`));
  assert.deepEqual(warm.voices.parseVoice('phonon:maeve'), { engine: 'phonon', name: 'maeve' });
});

test('Automatic uses Phonon once it is downloaded and Kokoro until then; a failed line falls back to Kokoro first', async () => {
  const both = await page('all', true);
  assert.equal(await both.voices.resolveVoiceAtCall(''), 'phonon:hadley');
  assert.equal(await both.voices.resolveVoiceAtCall('kokoro:af_bella'), 'kokoro:af_bella', 'a voice the operator chose was changed');
  assert.equal(await both.voices.defaultVoice(), 'phonon:hadley');
  assert.equal(await both.voices.localFallbackVoice(), 'kokoro:af_heart', 'Kokoro is the fallback that is kept');

  const kokoroOnly = await page(null, true);
  assert.equal(await kokoroOnly.voices.resolveVoiceAtCall(''), 'kokoro:af_heart');
  assert.equal(await kokoroOnly.voices.localFallbackVoice(), 'kokoro:af_heart');

  const phononOnly = await page('all');
  assert.equal(await phononOnly.voices.resolveVoiceAtCall(''), 'phonon:hadley');
  assert.equal(await phononOnly.voices.localFallbackVoice(), 'phonon:hadley');

  const neither = await page(null);
  assert.equal(await neither.voices.resolveVoiceAtCall(''), 'system:default');
  assert.equal(await neither.voices.localFallbackVoice(), null);
});

test('a Phonon voice speaks through the same door as every other, with the speed left to the player', async () => {
  const { voices } = await page('all');
  const out = await voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:maeve', rate: 20 });
  assert.equal(out.rateBaked, false, 'the model has no speed input, so the player has to apply the setting');
  assert.equal(out.buffer.sampleRate, RATE);
  assert.equal(Math.abs(out.buffer.length - ms(1170)) <= 2, true);
  assert.deepEqual(world.made, [{ text: LINE, voice: 'maeve' }]);
  voices.clearCache();
});

test('a voice that is not downloaded says so and loads nothing; local-only mode never fetches a voice file', async () => {
  const cold = await page(null);
  await assert.rejects(cold.voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:hadley', rate: 0 }), /not downloaded/);
  assert.deepEqual(world.loads, [], 'speaking with a voice that is not here started a 65 MB download');

  const { voices, spec } = await page('all');
  world.localOnly = true;
  await assert.rejects(voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:maeve', rate: 0 }), /local-only/);
  assert.deepEqual(world.made, [], 'local-only mode promises no network, and this voice file would have been fetched');
  await voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:hadley', rate: 0 });
  globalThis.caches.held.get('phonon-tts-v1').set(spec.voices.maeve, stored(1000));
  await voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:maeve', rate: 0 });
  assert.deepEqual(world.made.map((m) => m.voice), ['hadley', 'maeve']);
  voices.clearCache();
});

test('a clip that is not sound ends Phonon for the session: said once in the error log, not offered, and Automatic goes back to Kokoro', async () => {
  const { voices } = await page('all', true);
  world.clipOf = () => new Float32Array(4800).fill(NaN);
                                                                                      
  const cfg = { speak: true, voice: 'phonon:hadley', rate: 0 };
  const pair = await Promise.allSettled([voices.synthesize(ctx, LINE, cfg), voices.synthesize(ctx, 'A second sentence.', cfg)]);
  assert.deepEqual(pair.map((r) => r.status), ['rejected', 'rejected']);
  await assert.rejects(voices.synthesize(ctx, LINE, cfg), /not available: it produced audio that is not sound/);
  await sleep(20);
  assert.equal(world.errors.length, 1, `${world.errors.length} lines in the error log`);
  assert.equal(world.errors[0].reason, 'voice-unsound');
  assert.equal(world.made.length, 2, 'a voice that gave no sound was asked for another line');
  assert.equal(world.disposed, 1, 'the model that cannot be used stayed loaded');
  assert.equal(await voices.phononAvailable(), false);
  assert.equal(await voices.resolveVoiceAtCall(''), 'kokoro:af_heart');
  const rows = (await voices.list()).filter((v) => v.engine === 'phonon');
  assert.equal(rows.every((v) => /no sound/i.test(v.needs)), true, 'still offered, or offered as a download that would fix nothing');

                                                                                                  
  const other = await page('all', true);
  world.clipOf = () => { throw new Error('the worker stopped'); };
  await assert.rejects(other.voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:hadley', rate: 0 }), /worker stopped/);
  assert.equal(await other.voices.phononAvailable(), true);
  assert.equal(world.errors.length, 0);
  other.voices.clearCache();
});

                                                                                

test('Download fetches the model once, says how far it is on the channel the picker reads, and lets the model go again', async () => {
  const { voices, core } = await page(null);
  const seen = [];
  voices.onLocalFetch((s) => seen.push({ ...s }));
  world.onLoad = async (o) => {
    o.onProgress({ file: 'config', loaded: 5, total: null, cached: false });
    o.onProgress({ file: 'weights', loaded: 250, total: 1000, cached: false });
    await sleep(600);                                            
    o.onProgress({ file: 'weights', loaded: 1000, total: 1000, cached: false });
    const files = globalThis.caches.held.get('phonon-tts-v1') ?? globalThis.caches.held.set('phonon-tts-v1', new Map()).get('phonon-tts-v1');
    for (const u of core) files.set(u, stored(1000));
  };
  const a = voices.fetchPhonon();
  const b = voices.fetchPhonon();
  assert.equal(a, b, 'two presses started two downloads');
  await a;
  assert.equal(world.loads.length, 1);
  assert.deepEqual(seen.map((s) => s.state), ['downloading', 'downloading', 'downloading', 'ready']);
  assert.deepEqual(seen.map((s) => s.pct), [0, 25, 100, undefined]);
  assert.equal(seen.every((s) => s.voice === 'phonon' && s.mb === 65), true, JSON.stringify(seen));
  await sleep(30);
  assert.equal(world.emitted.filter((e) => e.name === voices.LOCAL_FETCH_EVENT).length >= 3, true, 'other windows were not told');
  assert.equal(world.disposed, 1, 'the model stayed loaded after a download: 290 MB held by a voice nobody chose yet');
  assert.equal(await voices.phononAvailable(), true);
  assert.equal(voices.localFetchState().state, 'ready');
});

test('Download is refused in local-only mode, and a download that fails is the status line, never an exception', async () => {
  const off = await page(null);
  world.localOnly = true;
  await off.voices.fetchPhonon();
  assert.deepEqual(world.loads, [], 'local-only mode promises no network');
  assert.equal(off.voices.localFetchState().state, 'failed');
  assert.match(off.voices.localFetchState().detail, /Local-only mode is on/);

                                                                                           
                                                                                                   
  const panel = await page(null);
  world.core = { privacy: { localOnly: true } };
  await panel.voices.fetchPhonon();
  assert.deepEqual(world.loads, [], 'downloaded from the panel in local-only mode');
  assert.match(panel.voices.localFetchState().detail, /Local-only mode is on/);
                                                          
  const told = await page(null);
  await told.voices.fetchPhonon({ localOnly: true });
  assert.deepEqual(world.loads, []);
                                                                                
  const preview = await page('all');
  world.core = { privacy: { localOnly: true } };
  await assert.rejects(preview.voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:maeve', rate: 0 }), /local-only/);
  assert.deepEqual(world.made, []);
  preview.voices.clearCache();

  const down = await page(null);
  world.loadFails = 'failed to fetch the weights: HTTP 503';
  await down.voices.fetchPhonon();
  assert.equal(down.voices.localFetchState().state, 'failed');
  assert.match(down.voices.localFetchState().detail, /HTTP 503.*Press Download to try again/);
  assert.equal(await down.voices.phononAvailable(), false);

                                                                                  
  const lost = await page(null);
  await lost.voices.fetchPhonon();
  assert.equal(lost.voices.localFetchState().state, 'failed');
  assert.match(lost.voices.localFetchState().detail, /did not stay in the cache/);
});

test('holding the talk key loads a downloaded Phonon voice from the cache, and never starts a download', async () => {
  const { voices } = await page('all');
  assert.equal(await voices.warmForAnswer('phonon:hadley'), true);
  assert.equal(world.loads.length, 1);
  assert.equal(await voices.warmForAnswer('phonon:hadley'), false, 'a warm model was loaded again');
  assert.equal(await voices.warmForAnswer(''), false);
  voices.clearCache();

  const cold = await page(null);
  assert.equal(await cold.voices.warmForAnswer('phonon:hadley'), false);
  assert.deepEqual(world.loads, [], 'a key held down started a 65 MB download');
});

test('clearing downloaded voices removes Phonon too, and its size is counted', async () => {
  const { voices } = await page('all');
  assert.equal(await voices.cacheSize(), 7 + 4000);
  await voices.synthesize(ctx, LINE, { speak: true, voice: 'phonon:hadley', rate: 0 });
  await voices.clearCache();
  assert.equal(globalThis.caches.held.has('phonon-tts-v1'), false, 'Clear left 65 MB nobody can remove');
  assert.equal(world.disposed, 1);
  assert.equal(world.clearedModels >= 1, true, 'the other models were not cleared');
  assert.equal(await voices.phononAvailable(), false);
  assert.equal(await voices.cacheSize(), 7);
});

                                                                                      

test('the picker says where a Phonon voice runs, and its download size is the brain\'s', async () => {
  const built = await esbuild.build({ entryPoints: [at('src/ui/voicepicker.tsx')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers', 'phonon-tts'] });
  const picker = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
  const { voices } = await page('all');
  assert.equal(picker.SECOND_MB, voices.PHONON_MB);
  const hadley = (await voices.list()).find((v) => v.id === 'phonon:hadley');
  assert.equal(picker.voiceName(hadley), 'Hadley (US, even)');
  assert.equal(picker.voiceWhere(hadley), 'Natural, on this PC, no GPU needed');
  assert.equal(picker.automaticWords([hadley], { state: 'ready', mb: 65 }, 'phonon:hadley'), 'Hadley (US, even), the best voice ready');
  assert.equal(picker.automaticWords([], { state: 'downloading', mb: 65, voice: 'phonon' }, 'system:default'), 'Windows voice until Hadley is downloaded');
  assert.equal(picker.automaticWords([], { state: 'downloading', mb: 156 }, 'system:default'), 'Windows voice until Heart is downloaded');
  assert.equal(picker.fetchWords({ state: 'downloading', pct: 25, mb: 65, voice: 'phonon' }), 'Getting the natural voice, 25% of 65 MB');
});
