                                                                                                                               








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
globalThis.__TAURI_INTERNALS__ ??= { transformCallback: () => 1, unregisterCallback() {}, invoke: async (cmd) => (cmd === 'settings_get' ? {} : null) };

const { voices } = await loadTogether({ voices: 'shared/brain/voices.ts' });

function deps(over = {}) {
  const log = { fetched: 0, released: 0, slept: [] };
  const d = {
    cached: async () => false,
    wanted: () => true,
    busyScreen: async () => false,
    fetch: async (onP) => {
      log.fetched++;
      onP({ status: 'progress', file: 'onnx/model_fp16.onnx', loaded: 78, total: 156 });
      onP({ status: 'progress', file: 'voices/af_heart.bin', loaded: 1, total: 1 });
      onP({ status: 'progress', file: 'onnx/model_fp16.onnx', loaded: 156, total: 156 });
    },
    release: () => { log.released++; },
    sleep: async (ms) => { log.slept.push(ms); },
    ...over,
  };
  return { d, log };
}

test('weights already cached: ready at once, nothing fetched, nothing loaded', async () => {
  const { d, log } = deps({ cached: async () => true });
  await voices.ensureLocalVoice({ deps: d });
  assert.equal(log.fetched, 0);
  assert.equal(voices.localFetchState().state, 'ready');
});

test('another voice chosen, or local only: nothing is fetched', async () => {
  const { d, log } = deps({ wanted: () => false });
  await voices.ensureLocalVoice({ deps: d });
  assert.equal(log.fetched, 0);
  assert.equal(voices.localFetchState().state, 'off');
});

test('a fresh install fetches after a wait, reports progress across files, and lets the model go', async () => {
  const seen = [];
  const off = voices.onLocalFetch((s) => seen.push({ state: s.state, pct: s.pct }));
  const { d, log } = deps();
  await voices.ensureLocalVoice({ deps: d });
  off();
  assert.equal(log.fetched, 1);
  assert.equal(log.slept[0], 20_000, 'the fetch did not wait for the app to settle first');
  assert.equal(log.released, 1, 'the model loaded to finish the download was kept resident');
  const pcts = seen.filter((s) => s.state === 'downloading' && s.pct != null).map((s) => s.pct);
  assert.ok(pcts.includes(50), `progress across files should pass 50: ${pcts.join(',')}`);
  assert.equal(pcts.at(-1), 100);
  assert.equal(seen.at(-1).state, 'ready');
});

test('a full-screen app holds the fetch until it is gone', async () => {
  let busy = 2;
  const states = [];
  const off = voices.onLocalFetch((s) => states.push(s.state));
  const { d, log } = deps({ busyScreen: async () => busy-- > 0 });
  await voices.ensureLocalVoice({ delayMs: 0, deps: d });
  off();
  assert.equal(log.fetched, 1);
  assert.equal(states.filter((s) => s === 'waiting').length, 2);
  assert.deepEqual(log.slept, [300_000, 300_000]);
});

test('three failures stop it until the next start, and say where to retry', async () => {
  const { d, log } = deps({ fetch: async () => { log.fetched++; throw new Error('network down'); } });
  await voices.ensureLocalVoice({ delayMs: 0, deps: d });
  assert.equal(log.fetched, 3);
  const s = voices.localFetchState();
  assert.equal(s.state, 'failed');
  assert.match(s.detail, /Voice page/);
});

test('one run at a time', async () => {
  let calls = 0;
  const { d } = deps({ fetch: async () => { calls++; await new Promise((r) => setTimeout(r, 20)); } });
  await Promise.all([voices.ensureLocalVoice({ delayMs: 0, deps: d }), voices.ensureLocalVoice({ delayMs: 0, deps: d })]);
  assert.equal(calls, 1);
});

test('who wants the fetch: the automatic voice and a local voice, not a chosen other voice', () => {
  const reader = (v, extra = {}) => (k, dflt) => ({ 'voice.voice': v, ...extra })[k] ?? dflt;
  assert.equal(voices.autoFetchWanted(reader(''), () => false), true);
  assert.equal(voices.autoFetchWanted(reader('kokoro:af_heart'), () => false), true);
  assert.equal(voices.autoFetchWanted(reader('system:Microsoft David Desktop'), () => false), false);
  assert.equal(voices.autoFetchWanted(reader('eleven:EXAVITQu4vr4xnSDxMaL'), () => false), false);
  assert.equal(voices.autoFetchWanted(reader(''), () => true), false, 'local only promises no network');
  assert.equal(voices.autoFetchWanted(reader('', { 'voice.autoFetch': false }), () => false), false);
});

test('a hold loads the local voice only when the answer will use it and it is cached and cold', async () => {
  let loads = 0;
  const base = { resolve: async () => 'kokoro:af_heart', ready: async () => true, warm: () => false, load: async () => { loads++; } };
  assert.equal(await voices.warmForAnswer('', base), true);
  assert.equal(await voices.warmForAnswer('', { ...base, warm: () => true }), false, 'loaded a model that was already warm');
  assert.equal(await voices.warmForAnswer('', { ...base, ready: async () => false }), false, 'a hold must never start a download');
  assert.equal(await voices.warmForAnswer('', { ...base, resolve: async () => 'system:default' }), false, 'loaded the local voice for a Windows answer');
  assert.equal(loads, 1);
});

test('the automatic voice is Heart once the weights are cached, and Windows before', async () => {
  const none = { secretNames: () => [], localOnly: () => false };
  assert.equal(await voices.resolveVoiceAtCall('', { ...none, localReady: async () => true }), 'kokoro:af_heart');
  assert.equal(await voices.resolveVoiceAtCall('', { ...none, localReady: async () => false }), 'system:default');
});
