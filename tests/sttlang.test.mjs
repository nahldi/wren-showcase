                                                           
  
                                          











import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
                                                                                                 
                                                                          
                                                                                              
                                                                                                  
async function until(what, cond, ms = 8000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`never happened in ${ms} ms: ${what}`);
    await wait(5);
  }
}

async function bundle(entry, stubs = {}) {
  const plugin = {
    name: 'h6-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'h6' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'h6' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], define: { 'import.meta.url': JSON.stringify('file:///C:/h6/x.js') } });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

const L = await bundle('shared/brain/sttlang.ts');
const d = (language, p, noSpeech = 0.05, second = 'pt', p2 = 0.01) => ({ language, p, noSpeech, second, p2 });

                                                                                  

test('a detection is the share of each language among the languages, and the share of everything that is "no speech"', () => {
                                                                          
  const langs = [[2, 'en'], [3, 'fr'], [4, 'ja']];
  const row = new Float32Array(10).fill(-20);
  row[2] = Math.log(6);
  row[3] = Math.log(3);
  row[4] = Math.log(1);
  row[9] = Math.log(10);
  const got = L.pickLanguage(row, langs, 9);
  assert.deepEqual(got, { language: 'en', p: 0.6, noSpeech: 0.5, second: 'fr', p2: 0.3 });
                                                                                               
  const big = Float32Array.from(row, (v) => v + 900);
  assert.deepEqual(L.pickLanguage(big, langs, 9), got);
                                                            
  assert.equal(L.pickLanguage(row, langs).noSpeech, 0);
  assert.equal(L.pickLanguage(row, langs, 99).noSpeech, 0, 'an id outside the row is not read');
                                                                                             
  const struck = Float32Array.from(row);
  struck[2] = -Infinity;
  assert.equal(L.pickLanguage(struck, langs, 9).language, 'fr');
  assert.equal(L.pickLanguage(new Float32Array(10).fill(NaN), langs, 9), null);
  assert.equal(L.pickLanguage(row, [], 9), null);
});

                                                                                                      

test("synthetic detections are accepted exactly when language share and no-speech thresholds allow them", () => {
                                                                          
  const syntheticDetections = [
  [
    "Synthetic English: strong share",
    "en",
    0.95,
    0.2,
    true
  ],
  [
    "Synthetic English: low noise",
    "en",
    0.9,
    0.1,
    true
  ],
  [
    "Synthetic French: medium share",
    "fr",
    0.85,
    0.15,
    true
  ],
  [
    "Synthetic French: exact belief threshold",
    "fr",
    0.75,
    0.05,
    true
  ],
  [
    "Synthetic French: high confidence",
    "fr",
    0.96,
    0.02,
    true
  ],
  [
    "Synthetic Japanese: accepted share",
    "ja",
    0.8,
    0.2,
    true
  ],
  [
    "Synthetic Korean: low share",
    "ko",
    0.5,
    0.35,
    false
  ],
  [
    "Synthetic Japanese: strong share",
    "ja",
    0.92,
    0.1,
    true
  ],
  [
    "Synthetic Russian: high confidence",
    "ru",
    0.97,
    0.1,
    true
  ],
  [
    "Synthetic English: high confidence",
    "en",
    0.98,
    0.15,
    true
  ],
  [
    "Synthetic French: below threshold",
    "fr",
    0.7,
    0.05,
    false
  ],
  [
    "Synthetic French: just below threshold",
    "fr",
    0.74,
    0.03,
    false
  ],
  [
    "Synthetic English: noise-dominant",
    "en",
    0.5,
    0.75,
    false
  ],
  [
    "Synthetic English: high no-speech share",
    "en",
    0.55,
    0.7,
    false
  ],
  [
    "Synthetic English: above noise ceiling",
    "en",
    0.65,
    0.55,
    false
  ],
  [
    "Synthetic English: nearly all no-speech",
    "en",
    0.35,
    0.95,
    false
  ],
  [
    "Synthetic Korean: nearly all no-speech",
    "ko",
    0.3,
    0.9,
    false
  ],
  [
    "Synthetic Korean: insufficient language share",
    "ko",
    0.65,
    0.25,
    false
  ]
];
  for (const [what, language, p, noSpeech, want] of syntheticDetections) assert.equal(L.believed(d(language, p, noSpeech)), want, what);
  assert.equal(L.believed(null), false);
                                                                  
  assert.equal(L.believed(d('en', 0.99, 0.5)), false);
  assert.equal(L.believed(d('en', 0.75, 0.499)), true);
  assert.equal(L.believed(d('en', 0.749, 0)), false);
  assert.equal(L.believed(d('', 0.99, 0)), false);
});

test('nothing is asked under two seconds of audio', () => {
  assert.equal(L.enoughToDetect(16000), false, 'audio shorter than the configured minimum is not detected');
  assert.equal(L.enoughToDetect(31999), false);
  assert.equal(L.enoughToDetect(32000), true);
  assert.equal(L.DETECT_MIN_SECONDS, 2);
});

test('the language of a request: the setting, then what this utterance holds, then a believed detection, then the one to keep', () => {
  assert.deepEqual(L.resolveLanguage('de', 'fr', 'ja', d('ru', 0.99)), { language: 'de', from: 'set' });
  assert.deepEqual(L.resolveLanguage('auto', 'fr', 'ja', d('ru', 0.99)), { language: 'fr', from: 'held' });
  assert.deepEqual(L.resolveLanguage('auto', undefined, 'ja', d('ru', 0.99)), { language: 'ru', from: 'detected' });
  assert.deepEqual(L.resolveLanguage('auto', undefined, 'ja', d('ko', 0.5, 0.35)), { language: 'ja', from: 'kept' });
  assert.deepEqual(L.resolveLanguage('auto', undefined, 'ja', null), { language: 'ja', from: 'kept' });
  assert.deepEqual(L.resolveLanguage('auto', undefined, undefined, null), { language: 'en', from: 'kept' }, 'English before any utterance was believed');
  assert.deepEqual(L.resolveLanguage('', undefined, '', null), { language: 'en', from: 'kept' });
});

                                                                                           

test('an utterance sure of its language during the hold pays for no second detection at the release', () => {
  const m = L.newMemory();
  L.beginUtterance(m);
  assert.deepEqual(L.askWith(m, 'interim'), { held: undefined, keep: 'en' });
  assert.equal(L.learn(m, 'interim', { language: 'en', languageFrom: 'detected', detection: d('en', 0.95) }), false, 'English after English is no change');
  assert.deepEqual(L.askWith(m, 'interim'), { held: 'en', keep: 'en' });
  assert.deepEqual(L.askWith(m, 'final'), { held: 'en', keep: 'en' });
  L.learn(m, 'final', { language: 'en', languageFrom: 'held' });
  assert.deepEqual(m, { last: 'en', utterance: null, misses: 0 });
});

test('a language believed but not strongly decodes the words shown and is asked about again for the transcript; the next utterance falls back on what the transcript settled', () => {
  const m = L.newMemory();
  L.beginUtterance(m);
  assert.equal(L.learn(m, 'interim', { language: 'fr', languageFrom: 'detected', detection: d('fr', 0.85) }), true, 'the words shown changed language');
  assert.deepEqual(L.askWith(m, 'interim'), { held: 'fr', keep: 'en' }, 'the next words are not detected again');
  assert.equal(m.last, 'en', 'not strong enough to be the language to fall back on yet');
  assert.deepEqual(L.askWith(m, 'final'), { held: undefined, keep: 'fr' }, 'the transcript asks again, and stays on French if that is not believed');
                                                                                          
  L.learn(m, 'final', { language: 'fr', languageFrom: 'detected', detection: d('fr', 0.8) });
  assert.deepEqual(m, { last: 'fr', utterance: null, misses: 0 });
                                                                      
  L.beginUtterance(m);
  assert.deepEqual(L.askWith(m, 'interim'), { held: undefined, keep: 'fr' });
  assert.deepEqual(L.askWith(m, 'final'), { held: undefined, keep: 'fr' });
                                                                   
  assert.equal(L.learn(m, 'interim', { language: 'ru', languageFrom: 'detected', detection: d('ru', 0.97) }), true);
  assert.equal(m.last, 'ru');
});

test('a detection that was not believed moves nothing, and after three in one hold the words shown stop asking', () => {
  const m = L.newMemory();
  m.last = 'fr';
  L.beginUtterance(m);
  for (let i = 1; i <= 3; i++) {
    assert.equal(L.askWith(m, 'interim').held, undefined, `pass ${i} still asks`);
    assert.equal(L.learn(m, 'interim', { language: 'fr', languageFrom: 'kept', detection: d('ko', 0.5, 0.35) }), false);
  }
  assert.deepEqual(L.askWith(m, 'interim'), { held: 'fr', keep: 'fr' }, 'a fourth detection in one hold');
  assert.deepEqual(L.askWith(m, 'final'), { held: undefined, keep: 'fr' }, 'the transcript still asks once, on all of the audio');
  assert.equal(m.last, 'fr');
                                                           
  const n = L.newMemory();
  L.learn(n, 'interim', { language: 'en', languageFrom: 'kept', detection: null });
  assert.equal(n.misses, 0);
                                                                                              
                                                                                            
                                                      
  const s = L.newMemory();
  L.learn(s, 'interim', { language: 'de', languageFrom: 'detected', detection: d('de', 0.8) });
  assert.deepEqual(s.utterance, { language: 'de', p: 0.8 });
  L.settleOnShown(s);
  assert.deepEqual(s, { last: 'en', utterance: null, misses: 0 }, 'a belief of 0.8 moved what the next utterance falls back on');
  const strong = L.newMemory();
  strong.utterance = { language: 'fr', p: L.HOLD_FLOOR };
  L.settleOnShown(strong);
  assert.deepEqual(strong, { last: 'fr', utterance: null, misses: 0 });
  const nearly = L.newMemory();
  nearly.utterance = { language: 'fr', p: L.HOLD_FLOOR - 0.001 };
  L.settleOnShown(nearly);
  assert.equal(nearly.last, 'en');
});

                                                                                          

globalThis.self ??= { postMessage() {} };
const W = await bundle('shared/brain/whisper.worker.ts');

                                                                              
function fakePipe({ multilingual = true, scores = { en: 5, fr: 1 }, noSpeech = -9 } = {}) {
  const lang_to_id = { '<|en|>': 11, '<|fr|>': 12, '<|ru|>': 13, '<|ja|>': 14 };
  const seen = { processed: [], forwards: [], decodes: [] };
  class FakeTensor {
    constructor(type, data, dims) { Object.assign(this, { type, data, dims }); }
  }
  const pipe = async (audio, opts) => {
    seen.decodes.push({ samples: audio.length, ...opts });
    return { text: `heard in ${opts?.language ?? 'the default'}` };
  };
  pipe.processor = async (audio) => {
    seen.processed.push(audio.length);
    return { input_features: new FakeTensor('float32', new Float32Array(4), [1, 80, 3000]) };
  };
  pipe.model = async (inputs) => {
    seen.forwards.push(inputs);
    const row = new Float32Array(20).fill(-12);
    for (const [code, v] of Object.entries(pipe.scores)) row[lang_to_id[`<|${code}|>`]] = v;
    row[17] = pipe.noSpeech;
    return { logits: { data: row, dims: [1, 1, 20] } };
  };
  pipe.model.generation_config = multilingual ? { is_multilingual: true, lang_to_id, decoder_start_token_id: 10 } : { is_multilingual: false };
  pipe.model.config = { eos_token_id: 19 };
                                                                                                  
                                                           
  pipe.tokenizer = { convert_tokens_to_ids: (tokens) => tokens.map((t) => (t === '<|nocaptions|>' ? 17 : t === '<|nospeech|>' ? 3 : 10)) };
  pipe.scores = scores;
  pipe.noSpeech = noSpeech;
  pipe.Tensor = FakeTensor;
  return { pipe, seen };
}
const seconds = (s) => new Float32Array(16000 * s).fill(0.01);

test('the worker asks the model itself: one forward pass after the start token alone, on at most the window the model reads', async () => {
  const { pipe, seen } = fakePipe({ scores: { fr: 6, en: 2 } });
  const got = await W.detectLanguage(pipe, seconds(3));
  assert.equal(got.language, 'fr');
  assert.equal(got.second, 'en');
  assert.ok(got.p > 0.98 && got.p < 0.99, `share ${got.p}`);
  assert.equal(typeof got.ms, 'number');
  assert.equal(seen.forwards.length, 1);
  const ids = seen.forwards[0].decoder_input_ids;
  assert.ok(ids instanceof pipe.Tensor, "the start token is not in the library's own tensor");
  assert.deepEqual([ids.type, [...ids.data], ids.dims], ['int64', [10n], [1, 1]], 'something other than the start token alone was given to the decoder');
  assert.equal(seen.decodes.length, 0, 'a detection ran a decode');
                                                
  await W.detectLanguage(pipe, seconds(45));
  assert.equal(seen.processed[1], 30 * 16000);
                                                                                               
  pipe.noSpeech = 9;
  assert.ok((await W.detectLanguage(pipe, seconds(3))).noSpeech > 0.9);
                                                                                                  
  const mono = fakePipe({ multilingual: false });
  assert.equal(await W.detectLanguage(mono.pipe, seconds(3)), null);
  assert.deepEqual(mono.seen.processed, [], 'the audio of a model that cannot be asked was prepared for nothing');
  const broken = fakePipe().pipe;
  broken.model = Object.assign(async () => { throw new Error('the GPU went away'); }, { generation_config: broken.model.generation_config });
  assert.equal(await W.detectLanguage(broken, seconds(3)), null);
});

test('the language of a request in the worker: asked once there are two seconds, never when the setting or the utterance already says, never of a model with one language', async () => {
  const fr = fakePipe({ scores: { fr: 6, en: 1 } });
  assert.deepEqual(await W.utteranceLanguage(fr.pipe, seconds(3), 'de', undefined, 'en'), { language: 'de', from: 'set', detection: null });
  assert.equal(fr.seen.forwards.length, 0, 'a set language was detected over');
  const short = await W.utteranceLanguage(fr.pipe, seconds(1.5), 'auto', undefined, 'ja');
  assert.deepEqual([short.language, short.from, short.detection], ['ja', 'kept', null]);
  assert.equal(fr.seen.forwards.length, 0, 'under two seconds was asked about');
  const held = await W.utteranceLanguage(fr.pipe, seconds(5), 'auto', 'ru', 'en');
  assert.deepEqual([held.language, held.from], ['ru', 'held']);
  assert.equal(fr.seen.forwards.length, 0, 'an utterance that holds its language paid for a second detection');
  const found = await W.utteranceLanguage(fr.pipe, seconds(3), 'auto', undefined, 'en');
  assert.deepEqual([found.language, found.from, found.detection.language], ['fr', 'detected', 'fr']);
  assert.equal(fr.seen.forwards.length, 1);
                                                                                                   
  const unsure = fakePipe({ scores: { fr: 1, en: 0.9 } });
  const kept = await W.utteranceLanguage(unsure.pipe, seconds(3), 'auto', undefined, 'ja');
  assert.deepEqual([kept.language, kept.from, kept.detection.language], ['ja', 'kept', 'fr']);
  const noise = fakePipe({ scores: { en: 9 }, noSpeech: 12 });
  assert.equal((await W.utteranceLanguage(noise.pipe, seconds(3), 'auto', undefined, 'fr')).language, 'fr', 'a noise moved the language');
                                                                                                   
  const mono = fakePipe({ multilingual: false });
  assert.deepEqual(await W.utteranceLanguage(mono.pipe, seconds(3), 'auto', undefined, 'en'), { language: 'auto', from: 'set', detection: null });
  const text = await W.decodeFinalWithPrefill(mono.pipe, seconds(3), 'auto', undefined, undefined);
  assert.equal(text.text, 'heard in the default');
  assert.equal('language' in mono.seen.decodes[0], false);
});

                                                                                                         

globalThis.window ??= globalThis;
const world = { asked: [], interim: () => ({}), final: () => ({}), notes: [] };
globalThis.__h6 = world;
class FakeWorker {
  onmessage = null;
  postMessage(m) {
    if (m.type === 'cut') return;
    world.asked.push({ type: m.type, samples: m.audio?.length ?? 0, language: m.language, held: m.held, keep: m.keep, hasHeld: 'held' in m, hasKeep: 'keep' in m });
    const answer = m.type === 'interim' ? { interim: true, text: 'les mots', ms: 20, cut: false, ...world.interim(m) } : { text: 'la phrase entière', ms: 30, device: 'webgpu', ...world.final(m) };
                                                                                                     
    setTimeout(() => this.onmessage?.({ data: { id: m.id, type: 'result', ...answer } }), m.type === 'interim' ? world.interimMs ?? 20 : 20);
  }
  terminate() {}
}
globalThis.Worker = FakeWorker;
const stt = await bundle('shared/brain/stt.ts', {
  './net': 'export const http = async () => ({ status: 200, body: "{}" }); export const isLocalOnly = () => false;',
  './modelcache': 'export const cacheInfo = async () => ({ present: true }); export const clearCache = async () => {}; export const progressHub = () => ({ emit() {}, on() { return () => {}; } });',
  './recorder': 'export const bytesToB64 = () => ""; export const MAX_SECONDS = 120; export const toWav = () => new Uint8Array();',
  '../ipc': 'export const ipc = { logNote: async (kind, text) => { globalThis.__h6.notes.push(text); } };',
});
test.after(() => stt.release());

const RATE = 16000;
                                                                                                
function hold(speak) {
  const a = new Float32Array(Math.round(speak * RATE));
  for (let i = 0; i < a.length; i++) a[i] = 0.25 * Math.sin((2 * Math.PI * 180 * i) / RATE) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 3 * i) / RATE));
  return a;
}
const auto = { stt: 'whisper-local', whisperModel: 'onnx-community/whisper-base', language: 'auto' };
                                                                                           
                                                                         
const passesAsked = () => world.asked.filter((a) => a.type === 'interim').length;
const twoPasses = () => until('two passes of the words shown', () => passesAsked() >= 2);
const detected = (language, p) => ({ language, languageFrom: 'detected', detection: d(language, p) });

test('an utterance: its first words are asked about once, what was believed is held for the words that follow, and held for the transcript only when it was strong', async () => {
  world.asked.length = 0;
  world.notes.length = 0;
                                                                                   
  world.interim = (m) => (m.held ? { language: m.held, languageFrom: 'held' } : detected('fr', 0.85));
  world.final = (m) => (m.held ? { language: m.held, languageFrom: 'held' } : detected('fr', 0.97));
  const audio = hold(2.5);
  const s = stt.startStreaming(auto, { everyMs: 10 });
  s.push(audio);
  await twoPasses();
  const f = await s.finish(audio, s.confirmed);
  assert.equal(f.text, 'la phrase entière');
  const passes = world.asked.filter((a) => a.type === 'interim');
  assert.ok(passes.length >= 2, `${passes.length} passes`);
  assert.deepEqual([passes[0].held, passes[0].keep], [undefined, 'en'], 'the first pass of the first utterance');
  assert.equal(passes.slice(1).every((p) => p.held === 'fr'), true, `a later pass was detected again: ${JSON.stringify(passes)}`);
  const settled = world.asked.find((a) => a.type === 'transcribe');
  assert.deepEqual([settled.language, settled.held, settled.keep], ['auto', undefined, 'fr'], 'a language believed at 0.88 was held for the transcript, or the transcript would fall back on English');
  await until('the line in the log', () => world.notes.length >= 1);
  await wait(20);
  assert.equal(world.notes.length, 1);
  assert.match(world.notes[0], /^language fr \(detected: the model heard fr at 0\.97, then pt at 0\.01, no speech 0\.05/);

                                                                                                    
  world.asked.length = 0;
  world.interim = (m) => (m.held ? { language: m.held, languageFrom: 'held' } : detected('en', 0.95));
  const again = hold(2.5);
  const t = stt.startStreaming(auto, { everyMs: 10 });
  t.push(again);
  await twoPasses();
  await t.finish(again, t.confirmed);
  const first = world.asked.find((a) => a.type === 'interim');
  assert.deepEqual([first.held, first.keep], [undefined, 'fr'], 'nothing is held from the utterance before but the language to fall back on');
  const end = world.asked.find((a) => a.type === 'transcribe');
  assert.deepEqual([end.held, end.keep], ['en', 'en'], 'a detection at 0.96 during the hold was asked for again at the release');
                                                                                           
                                                                                    
  await until('the line for the held language', () => world.notes.length >= 2);
  await wait(20);
  assert.deepEqual(world.notes.slice(1), ['language en (held: the model heard en at 0.95 during the hold)']);

                                                                                                  
  world.asked.length = 0;
  world.interim = (m) => (m.held ? { language: m.held, languageFrom: 'held' } : detected('ja', 0.8));
  const dropped = stt.startStreaming(auto, { everyMs: 10 });
  dropped.push(hold(2.5));
                                                                                              
                                                   
  await until('a pass of the dropped hold holding its language', () => world.asked.some((a) => a.type === 'interim' && a.held === 'ja'));
  dropped.cancel();
  world.asked.length = 0;
  const next = stt.startStreaming(auto, { everyMs: 10 });
  next.push(hold(2.5));
  await until('the first pass of the next hold', () => passesAsked() >= 1);
  next.cancel();
  const opening = world.asked.find((a) => a.type === 'interim');
  assert.deepEqual([opening.held, opening.keep], [undefined, 'en'], 'the language of a hold that was dropped was held for the next utterance');
});

test('words agreed while they were decoded as another language are not kept when the language is found', async () => {
  world.asked.length = 0;
  let n = 0;
                                                                                  
  world.interim = (m) => (++n <= 2 ? { text: 'the next station is', language: 'en', languageFrom: 'kept', detection: null } : m.held ? { text: 'бег на средние', language: 'ru', languageFrom: 'held' } : { text: 'бег на', ...detected('ru', 0.97) });
  world.final = (m) => ({ language: m.held, languageFrom: 'held', text: 'бег на средние дистанции' });
  const chunks = [];
  const audio = hold(2.6);
  const s = stt.startStreaming(auto, { everyMs: 10, onChunk: (c) => chunks.push({ confirmed: c.confirmed, text: c.text }) });
  s.push(audio);
  await until('English words shown and then Russian ones', () => chunks.some((c) => /station/.test(c.text)) && chunks.some((c) => /бег/.test(c.text)));
  const before = chunks.filter((c) => /station/.test(c.text));
  const after = chunks.filter((c) => /бег/.test(c.text));
  assert.ok(before.length >= 1 && after.length >= 1, JSON.stringify(chunks));
  assert.equal(after.every((c) => !/station|next/.test(c.confirmed) && !/station|next/.test(c.text)), true, `English words stayed agreed under Russian ones: ${JSON.stringify(after)}`);
  const f = await s.finish(audio, s.confirmed);
  assert.equal(f.text, 'бег на средние дистанции');
  assert.equal(/station/.test(f.confirmedWhileSpeaking ?? ''), false);
});

test('a pass decoded in a language that was only kept, because the model was not believed, does not stand for the transcript', async () => {
  world.asked.length = 0;
  world.interim = () => ({ text: 'the delicious milk', language: 'en', languageFrom: 'kept', detection: d('ko', 0.533, 0.356) });
  world.final = () => ({ text: '森永のおいしい牛乳', ...detected('ja', 0.964) });
                                                                                                    
  const voiced = hold(2.4);
  const audio = new Float32Array(voiced.length + Math.round(0.8 * RATE));
  audio.set(voiced, 0);
  const s = stt.startStreaming(auto, { everyMs: 10 });
  s.push(audio);
  await twoPasses();
  const f = await s.finish(audio, s.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 1, 'the words of a language the model did not believe in were handed back as the transcript');
  assert.equal(f.text, '森永のおいしい牛乳');
                                                                                                
                                                                                                 
                                                                                        
                                                                                              
                                      
  world.asked.length = 0;
  world.interim = (m) => (m.held ? { text: 'das ist es', language: m.held, languageFrom: 'held' } : { text: 'das ist', ...detected('de', 0.8) });
  world.final = (m) => (m.held ? { text: 'held', language: m.held, languageFrom: 'held' } : { text: 'that is it', ...detected('en', 0.93) });
  const weak = stt.startStreaming(auto, { everyMs: 10 });
  weak.push(audio);
                                                                                                 
  await until('a pass holding the weak belief to have answered', () => passesAsked() >= 3);
  assert.equal(world.asked.some((a) => a.type === 'interim' && a.held === 'de'), true, 'no pass was decoded under the weak belief, so this checks nothing');
  const w = await weak.finish(audio, weak.confirmed);
  const second = world.asked.filter((a) => a.type === 'transcribe');
  assert.equal(second.length, 1, 'a pass decoded under a belief of 0.8 was handed back as the transcript, with no second ask');
  assert.deepEqual([second[0].held, second[0].keep], [undefined, 'de'], 'the second ask was told to hold the weak belief');
  assert.equal(w.text, 'that is it');
  world.asked.length = 0;
  world.interim = () => ({ text: 'stop', language: 'en', languageFrom: 'kept', detection: null });
  const short = stt.startStreaming(auto, { everyMs: 10 });
  short.push(hold(1.2));
  await until('the first pass of a short phrase after', () => passesAsked() >= 1);
  short.cancel();
  assert.equal(world.asked.find((a) => a.type === 'interim').keep, 'en', 'a short phrase after it fell back on the language of the weak belief');

                                                                                           
                                                        
  world.asked.length = 0;
  world.interim = (m) => (m.held ? { text: 'the milk', language: m.held, languageFrom: 'held' } : { text: 'the milk', language: 'en', languageFrom: 'kept', detection: d('ko', 0.533, 0.356) });
  world.final = () => ({ text: '森永のおいしい牛乳', ...detected('ja', 0.964) });
  const misses = stt.startStreaming(auto, { everyMs: 10 });
  misses.push(audio);
  await until('a pass after three misses to have answered', () => passesAsked() >= 5);
  assert.equal(world.asked.some((a) => a.type === 'interim' && a.held === 'en'), true, 'no pass held the last language, so this checks nothing');
  await misses.finish(audio, misses.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 1, 'a pass in a language nobody believed in was handed back as the transcript');

                                                                                           
                                                                                           
  world.asked.length = 0;
  world.notes.length = 0;
  world.interim = (m) => (m.held ? { text: 'les mots', language: 'fr', languageFrom: 'held' } : { text: 'les mots', ...detected('fr', 0.97) });
  world.final = (m) => ({ text: 'dictated', language: m.held ?? m.keep, languageFrom: m.held ? 'held' : 'kept', detection: null });
  const t = stt.startStreaming(auto, { everyMs: 10 });
  t.push(audio);
  await twoPasses();
  const g = await t.finish(audio, t.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 0);
  assert.match(g.engine, /read past the speech/);
  await until('the line for words shown that became the transcript', () => world.notes.length >= 1);
  await wait(20);
  assert.deepEqual(world.notes, ['language fr (shown: the model heard fr at 0.97 during the hold)']);
                                                                                               
  world.asked.length = 0;
  await stt.transcribe(hold(1.0), auto);
  const alone = world.asked.find((a) => a.type === 'transcribe');
  assert.deepEqual([alone.held, alone.keep], [undefined, 'fr'], 'an utterance that ended on its shown words was still held for the next decode');

                                                                                                 
                                                                                                
                                  
  world.asked.length = 0;
  const longer = new Float32Array(Math.round(3.8 * RATE));
  longer.set(hold(3.0), 0);
  const firstPart = Math.round(2.4 * RATE);
  const l = stt.startStreaming(auto, { everyMs: 10 });
  l.push(longer.slice(0, firstPart));
  await until('the pass that detects to be asked', () => passesAsked() >= 1);
  l.push(longer.slice(firstPart));
  const whole = () => world.asked.filter((a) => a.type === 'interim' && a.samples === longer.length);
  await until('a pass that read all of it to have answered', () => whole().length >= 2);
  assert.equal(whole().every((a) => a.held === 'fr'), true, 'the passes that read all of it were not held ones, so this checks nothing');
  const k = await l.finish(longer, l.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 0, 'a pass held on a belief of 0.97 was decoded again at the release');
  assert.match(k.engine, /read past the speech/);
                                                                                                
                                                          
  world.asked.length = 0;
  world.notes.length = 0;
  world.interim = () => ({ text: 'yes please', language: 'en', languageFrom: 'kept', detection: null });
  const u = stt.startStreaming(auto, { everyMs: 10 });
  u.push(audio);
  await twoPasses();
  const h = await u.finish(audio, u.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 0, 'a short utterance lost the pass that had already read it');
  assert.equal(h.text, 'yes please');
  await wait(30);
  assert.deepEqual(world.notes, [], 'a line about a language nobody asked the model for');
                                                                                 
  world.asked.length = 0;
  world.interim = () => ({ text: 'oui', language: 'fr', languageFrom: 'kept', detection: null });
  const v = stt.startStreaming(auto, { everyMs: 10 });
  v.push(audio);
  await until('the first pass of the hold after', () => passesAsked() >= 1);
  v.cancel();
  assert.equal(world.asked.find((a) => a.type === 'interim').keep, 'fr', 'the language of words shown that became the transcript was not kept');
});

test('a pass still running at the release is judged by its own detection: strong, it is the transcript and is learnt from; weaker, the release asks again', async () => {
                                                                                               
                                                                                           
  const audio = new Float32Array(Math.round(3.2 * RATE));
  audio.set(hold(2.4), 0);
  world.interimMs = 300;
  try {
    world.asked.length = 0;
    world.notes.length = 0;
    world.interim = () => ({ text: 'les mots', ...detected('fr', 0.97) });
    world.final = (m) => ({ text: 'settled', language: m.held ?? m.keep, languageFrom: m.held ? 'held' : 'kept', detection: null });
    const s = stt.startStreaming(auto, { everyMs: 10 });
    s.push(audio);
    await until('the first pass to be asked', () => passesAsked() >= 1);
    const f = await s.finish(audio, s.confirmed);
    assert.equal(passesAsked(), 1, 'the pass had answered before the release, so this is not the case it is about');
    assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 0, 'a pass that heard French at 0.97 and read past the speech was decoded again');
    assert.equal(f.text, 'les mots');
    await until('the line for the pass that came back after the release', () => world.notes.length >= 1);
    assert.deepEqual(world.notes, ['language fr (shown: the model heard fr at 0.97 during the hold)']);
    world.asked.length = 0;
    await stt.transcribe(hold(1.0), auto);
    assert.equal(world.asked.find((a) => a.type === 'transcribe').keep, 'fr', 'what that pass heard was not what the next phrase falls back on');

                                                                                            
    world.asked.length = 0;
    world.interim = () => ({ text: 'das ist', ...detected('de', 0.8) });
    world.final = () => ({ text: 'that is it', ...detected('en', 0.93) });
    const t = stt.startStreaming(auto, { everyMs: 10 });
    t.push(audio);
    await until('the first pass to be asked', () => passesAsked() >= 1);
    const g = await t.finish(audio, t.confirmed);
    assert.equal(passesAsked(), 1);
    assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 1, 'a pass that heard German at 0.8 was handed back as the transcript');
    assert.equal(g.text, 'that is it');
    world.asked.length = 0;
    await stt.transcribe(hold(1.0), auto);
    assert.equal(world.asked.find((a) => a.type === 'transcribe').keep, 'en');
  } finally {
    world.interimMs = undefined;
  }
});

test('with a language chosen on the Voice page nothing is asked, held or kept', async () => {
  world.asked.length = 0;
  world.notes.length = 0;
  world.interim = () => ({});
  world.final = () => ({});
  const audio = hold(2.2);
  const s = stt.startStreaming({ ...auto, language: 'de' }, { everyMs: 10 });
  s.push(audio);
  await until('a pass of the words shown', () => passesAsked() >= 1);
  await s.finish(audio, s.confirmed);
  assert.ok(world.asked.length >= 2);
  assert.equal(world.asked.every((a) => a.language === 'de' && !a.hasHeld && !a.hasKeep), true, JSON.stringify(world.asked));
                                                                                                  
  await wait(30);
  assert.deepEqual(world.notes, []);
                                                                                                
                                                      
  world.asked.length = 0;
  world.interim = () => ({ text: 'ja genau', language: 'de', languageFrom: 'set', detection: null });
  const quiet = new Float32Array(Math.round(3.2 * RATE));
  quiet.set(hold(2.4), 0);
  const t = stt.startStreaming({ ...auto, language: 'de' }, { everyMs: 10 });
  t.push(quiet);
  await twoPasses();
  const g = await t.finish(quiet, t.confirmed);
  assert.equal(world.asked.filter((a) => a.type === 'transcribe').length, 0, 'a pass in the language chosen on the Voice page was decoded again');
  assert.equal(g.text, 'ja genau');
});
