                                                                                            
  
                                        
  
                                                                                                                   
                                                                                             
                                                                                                
                                                                                          
                                                                               
import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');

async function bundle(entry, stubs) {
  const plugin = {
    name: 'speakfirst-stubs',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'sf' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'sf' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    },
  };
  const built = await esbuild.build({ entryPoints: [at(entry)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], external: ['onnxruntime-node', '@huggingface/transformers'] });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

globalThis.window ??= globalThis;
const asked = [];
globalThis.__sf = {
  synthesize(ctx, text) {
    asked.push({ text, at: Date.now() });
    return new Promise((resolve) => setTimeout(() => resolve({ buffer: { duration: 0.05 }, rateBaked: true }), 20));
  },
};
class FakeContext {
  state = 'running';
  destination = {};
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {} }; }
  createBufferSource() {
    return { buffer: null, playbackRate: { value: 1 }, onended: null, connect() {}, stop() {}, start() { setTimeout(() => this.onended?.(), 20); } };
  }
  resume() {}
}
globalThis.AudioContext = FakeContext;

const speech = await bundle('shared/brain/speech.ts', {
  './voices': `
    export const synthesize = (...a) => globalThis.__sf.synthesize(...a);
    export const parseVoice = (v) => { const [engine, name] = String(v).split(':'); return { engine, name }; };
    export const resolveVoiceAtCall = async (v) => v;
    export const localWarm = () => false;
    export const localFallbackVoice = async () => null;
    export const localVoiceDead = () => false;
  `,
  './store': 'export const read = (k, d) => d; export const onChange = () => () => {};',
  './errlog': 'export const fail = () => {};',
});
const cfg = { speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('the line before a search is spoken while the search runs', async () => {
  asked.length = 0;
  const sp = new speech.Speaker(cfg, () => {}, () => {});
  const t0 = Date.now();
  sp.text('Let me check the National Park Service visitation figures.');
  await sleep(speech.QUIET_MS + 200);
  assert.equal(asked.length, 1, 'the line before the search waited for the answer after it');
  assert.equal(asked[0].text.trim(), 'Let me check the National Park Service visitation figures.');
  assert.ok(asked[0].at - t0 < speech.QUIET_MS + 150, `spoken after ${asked[0].at - t0} ms`);
                                                                            
  sp.text('\nAbout 4.73 million people visited Grand Canyon National Park in 2023.');
  sp.end();
  await sleep(300);
  assert.ok(asked.some((a) => a.text.includes('4.73 million')), `asked for: ${JSON.stringify(asked.map((a) => a.text))}`);
  sp.stop();
});

test('which endings count as finished on a pause (VISUALS 02:16)', () => {
  for (const s of ['Let me check the EIA figures for 2024.', '...and chart 2015 through 2024.', 'Checking the latest figures now...', 'Checking the latest figures now…', 'Let me look at the numbers for Q3.', 'Want me to check 2023?', 'Let me check "the official table."']) {
    assert.ok(speech.QUIET_END.test(s), `"${s}" would wait for the search`);
  }
  for (const s of ['It averaged about $3.', 'Prices rose across the U.S.', 'It was about 8,849.', 'Version 1.2024.', 'Let me check the']) {
    assert.ok(!speech.QUIET_END.test(s), `"${s}" would be cut on a pause`);
  }
});

test('a line ending on a year is spoken while the search runs', async () => {
  asked.length = 0;
  const sp = new speech.Speaker(cfg, () => {}, () => {});
  sp.text('Let me check the EIA figures for 2024.');
  await sleep(speech.QUIET_MS + 200);
  assert.equal(asked.length, 1, 'a preamble ending on a year waited for the answer');
  sp.stop();
});

test('a pause mid-number or mid-abbreviation is not a sentence end', async () => {
  for (const half of ['It averaged about $3.', 'Prices rose across the U.S.']) {
    asked.length = 0;
    const sp = new speech.Speaker(cfg, () => {}, () => {});
    sp.text(half);
    await sleep(speech.QUIET_MS + 200);
    assert.equal(asked.length, 0, `"${half}" was spoken on a pause`);
    sp.stop();
  }
});

test('words still streaming are never cut by the quiet timer', async () => {
  asked.length = 0;
  const sp = new speech.Speaker(cfg, () => {}, () => {});
  for (const w of 'Tokyo had about fourteen million people in the census. Its wards held most of them'.split(' ')) {
    sp.text(`${w} `);
    await sleep(30);
  }
  await sleep(speech.QUIET_MS + 200);
                                                                                                   
  assert.ok(!asked.some((a) => a.text.includes('wards held most of them')), `asked for: ${JSON.stringify(asked.map((a) => a.text))}`);
  sp.stop();
});
