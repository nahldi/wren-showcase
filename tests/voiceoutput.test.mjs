                                                                                                                                 














import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (f) => path.join(root, f).replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

                                                                             
const SPEAKERS = { kind: 'audiooutput', deviceId: 'spk-1', label: 'Speakers (Realtek(R) Audio)' };
const HEADSET = { kind: 'audiooutput', deviceId: 'hs-2', label: 'Headset (Arctis 7)' };
const named = (...real) => [
  { kind: 'audioinput', deviceId: 'mic-9', label: 'Microphone (Arctis 7)' },
  { kind: 'audiooutput', deviceId: 'default', label: `Default - ${real[0].label}` },
  { kind: 'audiooutput', deviceId: 'communications', label: `Communications - ${real[real.length - 1].label}` },
  ...real,
];
const world = {
  devices: named(SPEAKERS, HEADSET),
  settings: {},
  watchers: new Set(),
  deviceListeners: new Set(),
  errors: [],
  spoken: [],
  resolve: async (v) => v || 'kokoro:af_heart',
  synth: async () => ({ buffer: { duration: 0.02 }, rateBaked: true }),
  contexts: [],
                                                                                   
  started: [],
};
globalThis.__r6 = world;
const setSetting = (id) => {
  world.settings = id === undefined ? {} : { voice: { outputDeviceId: id } };
  for (const w of world.watchers) w(world.settings);
};
const plug = async (...real) => {
  world.devices = named(...real);
  for (const fn of world.deviceListeners) fn();
  await sleep(80);
};

globalThis.window ??= globalThis;
Object.defineProperty(globalThis.navigator, 'mediaDevices', {
  configurable: true,
  value: {
    enumerateDevices: async () => world.devices.map((d) => ({ ...d })),
    addEventListener: (name, fn) => name === 'devicechange' && world.deviceListeners.add(fn),
    removeEventListener: (name, fn) => world.deviceListeners.delete(fn),
    getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
  },
});

                                                                                                 
                                                                                             
                                                                                        
                                                                                          
                                                         
class FakeContext {
  state = 'running';
  sinkId = '';
  currentTime = 0;
  destination = {};
  sinkCalls = [];
  constructor() {
    world.contexts.push(this);
  }
  async setSinkId(id) {
    this.sinkCalls.push(id);
    await sleep(30);
    if (id && id !== this.sinkId && !world.devices.some((d) => d.deviceId === id)) throw Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' });
    this.sinkId = id;
  }
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  createGain() {
    const ramp = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    return { gain: ramp, connect: (x) => x, disconnect() {} };
  }
  createBufferSource() {
    const ctx = this;
    return { buffer: null, playbackRate: { value: 1 }, onended: null, connect() {}, stop() {}, start() { world.started.push({ kind: 'voice', sink: ctx.sinkId }); setTimeout(() => this.onended?.(), 20); } };
  }
  createOscillator() {
    const ctx = this;
    return { type: '', frequency: { value: 0 }, onended: null, connect: (x) => x, disconnect() {}, stop() {}, start() { world.started.push({ kind: 'tone', sink: ctx.sinkId }); setTimeout(() => this.onended?.(), 20); } };
  }
  async resume() {}
  async close() { this.state = 'closed'; }
}
globalThis.AudioContext = FakeContext;

class FakeUtterance {
  constructor(text) { this.text = text; }
}
globalThis.SpeechSynthesisUtterance = FakeUtterance;
const DAVID = { name: 'Microsoft David', lang: 'en-US' };
const HELENA = { name: 'Microsoft Helena', lang: 'es-ES' };
world.voices = [DAVID];
                                                                           
world.spokenBy = [];
globalThis.speechSynthesis = {
  getVoices: () => world.voices,
  speak(u) { world.spoken.push(u.text); world.spokenBy.push(u.voice?.name ?? ''); setTimeout(() => { u.onstart?.(); u.onend?.(); }, 5); },
  cancel() {},
};

const STORE = 'export const read = (k, d) => { let cur = globalThis.__r6.settings; for (const p of k.split(".")) { if (cur == null || typeof cur !== "object") return d; cur = cur[p]; } return cur ?? d; }; export const onChange = (fn) => { globalThis.__r6.watchers.add(fn); return () => globalThis.__r6.watchers.delete(fn); };';
const stubs = {
  './voices': `
    export const synthesize = (...a) => globalThis.__r6.synth(...a);
    export const parseVoice = (v) => { const s = String(v); const i = s.indexOf(':'); return i < 0 ? { engine: 'system', name: s || 'default' } : { engine: s.slice(0, i), name: s.slice(i + 1) }; };
    export const resolveVoiceAtCall = (v) => globalThis.__r6.resolve(v);
    export const localWarm = () => false;
    export const localFallbackVoice = async () => null;
    export const localVoiceDead = () => globalThis.__r6.dead === true;
  `,
  './store': STORE,
  '../brain/store': STORE,
  './errlog': 'export const fail = (row) => { globalThis.__r6.errors.push(row); };',
};
const plugin = {
  name: 'r6-stubs',
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'r6' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'r6' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
  },
};
const entry = `
  import * as speech from ${JSON.stringify(at('shared/brain/speech.ts'))};
  import * as sounds from ${JSON.stringify(at('shared/features/sounds.ts'))};
  import * as picker from ${JSON.stringify(at('src/ui/voicepicker.tsx'))};
  export { speech, sounds, picker };
`;
const built = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'ts', sourcefile: 'tests/r6-subject.ts' }, bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error', plugins: [plugin], external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'] });
const { speech, sounds, picker } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const say = async (voice, text = 'This is the line that is spoken for the test.') => {
  const sp = new speech.Speaker({ speak: true, voice, rate: 0, volume: 1 }, () => {}, () => {});
  sp.text(text);
  sp.end();
  await sp.done;
  return sp.result;
};
const voiceSinks = () => world.started.filter((s) => s.kind === 'voice').map((s) => s.sink);
const toneSinks = () => world.started.filter((s) => s.kind === 'tone').map((s) => s.sink);

                                                                            

test('the list leaves out the two Windows aliases and names the device the default is', async () => {
  const l = await speech.listOutputs();
  assert.equal(l.able, true);
  assert.equal(l.hidden, false);
  assert.deepEqual(l.devices, [{ id: 'spk-1', label: SPEAKERS.label }, { id: 'hs-2', label: HEADSET.label }]);
  assert.equal(l.defaultLabel, SPEAKERS.label);
});

test('the default is named by its device, whatever language Windows writes "Default" in', async () => {
  const german = { enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'default', label: 'Standard - Lautsprecher (USB Audio)' }, { kind: 'audiooutput', deviceId: 'x', label: 'Lautsprecher (USB Audio)' }, { kind: 'audiooutput', deviceId: 'y', label: 'Audio' }] };
  assert.equal((await speech.listOutputs(german, true)).defaultLabel, 'Lautsprecher (USB Audio)');
  const alone = { enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - Monitor (HDMI)' }] };
  assert.equal((await speech.listOutputs(alone, true)).defaultLabel, 'Monitor (HDMI)', 'no real device to match: the alias is cut at its dash');
});

test('names kept back by Windows read as hidden, not as a PC with no speakers', async () => {
  const cold = { enumerateDevices: async () => [{ kind: 'audioinput', deviceId: '', label: '' }, { kind: 'audiooutput', deviceId: '', label: '' }] };
  const l = await speech.listOutputs(cold, true);
  assert.equal(l.hidden, true);
  assert.deepEqual(l.devices, []);
  assert.equal(await speech.outputPresence('hs-2', cold), 'unknown', 'nothing can be said about a device while the names are kept back');
  assert.deepEqual(await speech.listOutputs(null), { able: false, hidden: false, devices: [], defaultLabel: '' });
});

test('a stored device is present, absent, or unknown', async () => {
  assert.equal(await speech.outputPresence(''), 'present', 'the Windows default is always there');
  assert.equal(await speech.outputPresence('hs-2'), 'present');
  assert.equal(await speech.outputPresence('gone-7'), 'absent');
  assert.equal(await speech.outputPresence('hs-2', { enumerateDevices: async () => { throw new Error('no'); } }), 'unknown');
});

test('a device known to be gone is never asked for: the context goes to the default and the log says so once', async () => {
  world.errors.length = 0;
  const calls = [];
  const target = { state: 'running', setSinkId: async (id) => { calls.push(id); } };
  assert.equal(await speech.applyOutputDevice(target, 'gone-7', async () => 'absent'), 'fell-back');
  assert.deepEqual(calls, [''], 'asked for the gone device, where the same id set twice would have read as applied');
  assert.equal(await speech.applyOutputDevice(target, 'gone-7', async () => 'absent'), 'fell-back');
  assert.equal(world.errors.length, 1, `one line in the error log for a device that stays unplugged, not ${world.errors.length}`);
  assert.match(world.errors[0].what, /Windows default/);
  assert.equal(await speech.applyOutputDevice(target, 'hs-2', async () => 'present'), 'applied');
  assert.equal(await speech.applyOutputDevice(target, 'gone-7', async () => 'absent'), 'fell-back');
  assert.equal(world.errors.length, 2, 'unplugged again after working is said again');
});

                                                                             

test('the first spoken line of a window waits for the sink: it starts on the chosen device, not on the default', async () => {
  world.started.length = 0;
  setSetting('hs-2');
  assert.equal(speech.outputState().status, 'idle', 'nothing has made a sound yet');
  const r = await say('kokoro:af_heart');
  assert.equal(r.status, 'spoken');
                                                                                               
                                               
  assert.deepEqual(voiceSinks(), ['hs-2'], `the line started on ${JSON.stringify(voiceSinks())}`);
  assert.deepEqual(speech.outputState(), { chosen: 'hs-2', status: 'applied' });
});

test('a changed choice moves the voice while its context is alive, and back to the default when cleared', async () => {
  world.started.length = 0;
  setSetting('spk-1');
  await say('kokoro:af_heart');
  setSetting('');
  await say('kokoro:af_heart');
  assert.deepEqual(voiceSinks(), ['spk-1', '']);
  assert.deepEqual(speech.outputState(), { chosen: '', status: 'default' });
  assert.equal(world.contexts.filter((c) => c.sinkCalls.length && c.state === 'running').length, 1, 'one context for the voice, moved, not rebuilt');
});

test('the chosen device unplugged under a live context: the voice goes to the default and says so; plugged back, it returns', async () => {
  world.started.length = 0;
  world.errors.length = 0;
  setSetting('hs-2');
  await say('kokoro:af_heart');
  await plug(SPEAKERS);
  assert.deepEqual(speech.outputState(), { chosen: 'hs-2', status: 'fell-back' }, 'the unplugged device still read as in use');
  await say('kokoro:af_heart');
  assert.deepEqual(voiceSinks(), ['hs-2', ''], 'the line after the unplug did not play on the default');
  assert.equal(world.errors.filter((e) => /Windows default/.test(e.what)).length, 1);
  await plug(SPEAKERS, HEADSET);
  await say('kokoro:af_heart');
  assert.deepEqual(voiceSinks(), ['hs-2', '', 'hs-2'], 'the device came back and the voice did not');
  assert.deepEqual(speech.outputState(), { chosen: 'hs-2', status: 'applied' });
});

test('a window whose store holds no settings is told the device by the row, and the store wins once it has one', async () => {
  world.started.length = 0;
  setSetting(undefined);
  assert.equal(speech.chosenOutputDevice(), '');
  speech.pinOutputDevice('spk-1');
  assert.equal(speech.chosenOutputDevice(), 'spk-1');
  await sleep(80);
  await say('kokoro:af_heart');
  assert.deepEqual(voiceSinks(), ['spk-1']);
  setSetting('hs-2');
  assert.equal(speech.chosenOutputDevice(), 'hs-2', 'a started store is the truth');
  speech.pinOutputDevice(null);
  assert.equal(speech.chosenOutputDevice(), 'hs-2');
});

                                                                                     

test('a failed chunk is not handed to the Windows voice while a device is chosen, and is while none is', async () => {
  const good = world.synth;
  world.synth = async () => { throw new Error('the model fell over'); };
  try {
    world.spoken.length = 0;
    world.errors.length = 0;
    setSetting('hs-2');
    await sleep(80);
    const held = await say('kokoro:af_heart');
    assert.deepEqual(world.spoken, [], 'the stand-in voice spoke on the Windows default while the headset was chosen');
    assert.equal(held.status, 'failed');
    assert.equal(world.errors.filter((e) => e.reason === 'output-device').length, 1, 'held back without a line in the error log');

    setSetting('');
    await sleep(80);
    const stood = await say('kokoro:af_heart');
    assert.equal(world.spoken.length > 0, true, 'with nothing chosen the Windows voice still stands in');
    assert.equal(stood.status, 'spoken');
  } finally {
    world.synth = good;
  }
});

test('a chunk that fails before the sink has settled is judged by where the sink ends up, not by where it was', async () => {
                                                                                               
                                                                                             
  const good = world.synth;
  world.synth = async () => { throw new Error('the model fell over'); };
  try {
    setSetting('');
    await sleep(80);
    world.spoken.length = 0;
    world.errors.length = 0;
                                                        
    setSetting('hs-2');
    const held = await say('kokoro:af_heart');
    assert.deepEqual(world.spoken, [], 'the stand-in voice spoke on the Windows default while the move to the headset was under way');
    assert.equal(held.status, 'failed');
    assert.equal(world.errors.filter((e) => e.reason === 'output-device').length, 1);
                                                                                         
    setSetting('');
    const stood = await say('kokoro:af_heart');
    assert.equal(world.spoken.length > 0, true, 'a line was held back for a device that is no longer chosen');
    assert.equal(stood.status, 'spoken');
  } finally {
    world.synth = good;
  }
});

test('a local voice that gives no sound on this PC on any setting is spoken by Windows, a device chosen or not: silence is the one wrong answer', async () => {
  const good = world.synth;
  world.synth = async () => { throw new Error('The local voice gives no sound on this PC (tried the GPU, the processor)'); };
  world.dead = true;
  try {
    world.spoken.length = 0;
    world.errors.length = 0;
    setSetting('hs-2');
    await sleep(80);
    const r = await say('kokoro:af_bella');
    assert.equal(world.spoken.length > 0, true, 'the line was held back as a failed chunk, so an answer made no sound at all');
    assert.equal(r.status, 'spoken');
    assert.equal(world.errors.filter((e) => e.reason === 'output-device').length, 0, 'logged as a line not spoken');
                                                                                                
                                                                 
    world.dead = false;
    world.spoken.length = 0;
    const held = await say('kokoro:af_bella');
    assert.deepEqual(world.spoken, []);
    assert.equal(held.status, 'failed');
  } finally {
    world.dead = false;
    world.synth = good;
  }
});

test('a Windows voice the operator chose is spoken with a device chosen, and is known not to follow it', async () => {
  world.spoken.length = 0;
  setSetting('hs-2');
  await sleep(80);
                                                                                        
  world.resolve = async (v) => v || 'system:default';
  world.synth = async () => null;
  try {
    const r = await say('');
    assert.equal(r.status, 'spoken');
    assert.equal(world.spoken.length > 0, true, 'Automatic resolved to Windows said nothing');
    assert.equal(await speech.voiceFollowsOutput(''), false);
    assert.equal(await speech.voiceFollowsOutput('system:Microsoft David'), false);
    world.resolve = async (v) => v || 'kokoro:af_heart';
    assert.equal(await speech.voiceFollowsOutput(''), true);
    assert.equal(await speech.voiceFollowsOutput('kokoro:af_bella'), true);
  } finally {
    world.resolve = async (v) => v || 'kokoro:af_heart';
    world.synth = async () => ({ buffer: { duration: 0.02 }, rateBaked: true });
  }
});

                                                                                               

test('an answer plainly in another language is read by the Windows voice of that language, whole, when its own voice cannot speak it; English, a preview and a hosted voice change nothing', async () => {
  const SPANISH = 'Claro, puedo ayudarte con eso.';
  const ENGLISH = 'Sure, I can help you with that.';
  const good = world.synth;
  const made = [];
                                                                                           
  world.synth = async (_ctx, text, cfg) => {
    made.push([cfg.voice, text]);
    return cfg.voice.startsWith('system:') ? null : { buffer: { duration: 0.02 }, rateBaked: true };
  };
  const fresh = () => { made.length = 0; world.spoken.length = 0; world.spokenBy.length = 0; world.started.length = 0; };
  const speakLine = async (voice, text, more = {}) => {
    const sp = new speech.Speaker({ speak: true, voice, rate: 0, volume: 1, ...more }, () => {}, () => {});
    sp.text(text);
    sp.end();
    await sp.done;
    return sp.result;
  };
  try {
    setSetting('');
    await sleep(80);
    world.errors.length = 0;
    world.voices = [DAVID, HELENA];

                                                                                                             
    fresh();
    assert.equal((await speakLine('kokoro:af_heart', SPANISH)).status, 'spoken');
    assert.deepEqual(world.spokenBy, ['Microsoft Helena'], 'a Spanish answer was not read by the Spanish voice');
    assert.deepEqual(world.spoken, [SPANISH]);
    assert.deepEqual(voiceSinks(), [], 'the local voice spoke it as well');
    assert.equal(made.some(([v]) => v.startsWith('kokoro:')), false, 'the local voice was asked for a line it was not going to say');

                                                                                   
    fresh();
    assert.equal((await speakLine('kokoro:af_heart', ENGLISH)).status, 'spoken');
    assert.deepEqual(world.spoken, [], 'an English answer was moved off its voice');
    assert.deepEqual(made.map(([v]) => v), ['kokoro:af_heart']);
    assert.equal(voiceSinks().length, 1);

                                                                                               
                                                                 
    fresh();
    await speakLine('kokoro:af_heart', `${SPANISH} The file is called report.docx and it is in your folder.`);
    assert.equal(world.spokenBy.length >= 2, true, `one chunk only, so this checks nothing: ${JSON.stringify(world.spoken)}`);
    assert.equal(world.spokenBy.every((n) => n === 'Microsoft Helena'), true, `an answer was read by two voices: ${JSON.stringify(world.spokenBy)}`);
    assert.deepEqual(voiceSinks(), []);
    fresh();
    await speakLine('kokoro:af_heart', `${ENGLISH} In Spanish that is: claro, puedo ayudarte con eso, y el archivo está en la carpeta.`);
    assert.deepEqual(world.spoken, [], 'an answer that opened in English changed voice part of the way through');
    assert.equal(made.every(([v]) => v === 'kokoro:af_heart'), true);

                                                                                               
    fresh();
    await speakLine('system:Microsoft David', SPANISH);
    assert.deepEqual(world.spokenBy, ['Microsoft Helena']);
    fresh();
    await speakLine('system:Microsoft David', ENGLISH);
    assert.deepEqual(world.spokenBy, ['Microsoft David']);
    fresh();
    await speakLine('system:Microsoft Helena', SPANISH);
    assert.deepEqual(world.spokenBy, ['Microsoft Helena']);
                                                      
    fresh();
    await speakLine('system:Microsoft David', `${SPANISH} The file is called report.docx and it is in your folder.`);
    assert.equal(world.spokenBy.length >= 2, true, `one chunk only, so this checks nothing: ${JSON.stringify(world.spoken)}`);
    assert.equal(world.spokenBy.every((n) => n === 'Microsoft Helena'), true, JSON.stringify(world.spokenBy));
    fresh();
    await speakLine('system:Microsoft David', `${ENGLISH} In Spanish that is: claro, puedo ayudarte con eso, y el archivo está en la carpeta.`);
    assert.equal(world.spokenBy.length >= 2 && world.spokenBy.every((n) => n === 'Microsoft David'), true, JSON.stringify(world.spokenBy));

                                                                                                  
    fresh();
    world.resolve = async (v) => v || 'system:default';
    await speakLine('', SPANISH);
    assert.deepEqual(world.spokenBy, ['Microsoft Helena']);
    fresh();
    await speakLine('', ENGLISH);
    assert.deepEqual(world.spokenBy, ['Microsoft David']);
    world.resolve = async (v) => v || 'kokoro:af_heart';

                                                                                                    
    fresh();
    await speakLine('gemini:Kore', SPANISH);
    assert.deepEqual(world.spoken, []);
    assert.deepEqual(made.map(([v]) => v), ['gemini:Kore']);

                                                                       
    fresh();
    await speakLine('kokoro:af_heart', SPANISH, { strictVoice: true });
    assert.deepEqual(world.spoken, []);
    assert.deepEqual(made.map(([v]) => v), ['kokoro:af_heart']);
    assert.equal(world.errors.filter((e) => e.reason === 'voice-language').length, 0, 'a move that worked was logged as a fault');

                                                                                              
    world.voices = [DAVID];
    fresh();
    await speakLine('kokoro:af_heart', SPANISH);
    await speakLine('kokoro:af_heart', 'El archivo está en la carpeta de descargas.');
    assert.deepEqual(world.spoken, []);
    assert.equal(made.every(([v]) => v === 'kokoro:af_heart') && made.length === 2, true);
    const none = world.errors.filter((e) => e.reason === 'voice-language');
    assert.equal(none.length, 1, `logged ${none.length} times`);
    assert.match(none[0].what, /^an answer in Spanish was read by a voice that does not speak it: Windows has no voice of that language installed$/);

                                                                                                 
                                                                             
    world.voices = [DAVID, HELENA];
    world.errors.length = 0;
    setSetting('hs-2');
    await sleep(80);
    fresh();
    assert.equal((await speakLine('kokoro:af_heart', SPANISH)).status, 'spoken');
    assert.deepEqual(world.spoken, [], 'the answer left the chosen speaker for the Windows default');
    assert.deepEqual(voiceSinks(), ['hs-2']);
    const held = world.errors.filter((e) => e.reason === 'voice-language');
    assert.equal(held.length, 1);
    assert.match(held[0].what, /cannot play on the chosen speaker$/);
                                                                                                
    fresh();
    await speakLine('system:Microsoft David', SPANISH);
    assert.deepEqual(world.spokenBy, ['Microsoft Helena']);
                                                                                             
                                                                       
    setSetting('');
    await sleep(80);
    fresh();
    setSetting('hs-2');
    await speakLine('kokoro:af_heart', SPANISH);
    assert.deepEqual(world.spoken, [], 'the answer went to the Windows default while the move to the headset was under way');
    assert.deepEqual(voiceSinks(), ['hs-2']);
  } finally {
    world.synth = good;
    world.voices = [DAVID];
    world.resolve = async (v) => v || 'kokoro:af_heart';
    setSetting('');
    await sleep(80);
  }
});

test('an answer streamed a few letters at a time: a first chunk too short to tell is read with what follows it, and an English one waits for nothing', async () => {
                                                                                                 
                                                                                               
                             
  const good = world.synth;
  const made = [];
  world.synth = async (_ctx, text, cfg) => {
    made.push([cfg.voice, text, Date.now()]);
    return cfg.voice.startsWith('system:') ? null : { buffer: { duration: 0.02 }, rateBaked: true };
  };
  const stream = async (voice, text, { every = 5, size = 4 } = {}) => {
    const sp = new speech.Speaker({ speak: true, voice, rate: 0, volume: 1 }, () => {}, () => {});
    const began = Date.now();
    for (let i = 0; i < text.length; i += size) {
      sp.text(text.slice(i, i + size));
      await sleep(every);
    }
    sp.end();
    await sp.done;
    return began;
  };
                                                                                          
  const waits = [];
  const readOn = speech.Speaker.prototype.moreToRead;
  assert.equal(typeof readOn, 'function', 'the speaker no longer reads on by this name, so the counts below would count nothing');
  speech.Speaker.prototype.moreToRead = async function (...a) {
    const read = await readOn.apply(this, a);
    waits.push(read);
    return read;
  };
  const fresh = () => { made.length = 0; waits.length = 0; world.spoken.length = 0; world.spokenBy.length = 0; world.started.length = 0; };
  try {
    setSetting('');
    await sleep(80);
    world.voices = [DAVID, HELENA];

    fresh();
    await stream('kokoro:af_heart', 'Por supuesto, el archivo está en la carpeta de descargas. ¿Quieres que lo abra ahora?');
    assert.equal(world.spoken[0], 'Por supuesto,', `the first chunk was not the short one this is about: ${JSON.stringify(world.spoken)}`);
    assert.equal(world.spokenBy.length >= 2 && world.spokenBy.every((n) => n === 'Microsoft Helena'), true, `a streamed Spanish answer was not read by the Spanish voice: ${JSON.stringify(world.spokenBy)} ${JSON.stringify(made.map(([v]) => v))}`);
    assert.deepEqual(voiceSinks(), []);

    assert.equal(waits.length, 1, 'the short first chunk was decided on without reading on');

                                                                                           
                                               
    fresh();
    await stream('kokoro:af_heart', 'Por supuesto, el archivo está aquí mismo. Puedo abrirlo ahora si quieres, claro.');
    assert.match(waits[0] ?? '', /^Por supuesto, el archivo está aquí mismo\. Puedo/, 'a chunk already queued behind the first was left out of what was read');
    assert.equal(world.spokenBy.length >= 2 && world.spokenBy.every((n) => n === 'Microsoft Helena'), true);

                                                                                              
                                            
    fresh();
    await stream('kokoro:af_heart', 'I can do that, the file is in your downloads folder and it opens with a double click.');
    assert.deepEqual(world.spoken, []);
    assert.equal(made[0][1], 'I can do that,', `the first chunk was not the short one this is about: ${JSON.stringify(made.map((m) => m[1]))}`);
    assert.deepEqual(waits, [], 'an English answer waited for more of itself before its voice was asked');

                                                                                             
                                                                                               
                                                                       
    world.voices = [DAVID];
    for (const text of ['Por supuesto, el archivo está en la carpeta de descargas. ¿Quieres que lo abra ahora?', 'La La Land, directed by Damien Chazelle, came out in 2016 and it won six Academy Awards.']) {
      fresh();
      await stream('kokoro:af_heart', text);
      assert.deepEqual(waits, [], `the first word waited with no voice to move to: ${JSON.stringify(text.slice(0, 14))}`);
      assert.equal(made.length > 0 && made.every(([v]) => v === 'kokoro:af_heart'), true);
      assert.deepEqual(world.spoken, []);
    }
                                                                               
    world.voices = [DAVID, HELENA];
    fresh();
    await stream('gemini:Kore', 'Por supuesto, el archivo está en la carpeta de descargas. ¿Quieres que lo abra ahora?');
    assert.deepEqual(waits, [], 'a hosted voice waited for a move it never makes');
    assert.equal(made.length > 0 && made.every(([v]) => v === 'gemini:Kore'), true);
                                                                                                    
    world.resolve = async (v) => v || 'gemini:Kore';
    try {
      fresh();
      await stream('', 'Por supuesto, el archivo está en la carpeta de descargas. ¿Quieres que lo abra ahora?');
      assert.deepEqual(waits, [], 'Automatic on a hosted voice waited');
      assert.equal(made.length > 0 && made.every(([v]) => v === 'gemini:Kore'), true);
    } finally {
      world.resolve = async (v) => v || 'kokoro:af_heart';
    }

                                                                                         
    fresh();
    await stream('kokoro:af_heart', 'La La Land, directed by Damien Chazelle, came out in 2016 and it won six Academy Awards.');
    assert.deepEqual(world.spoken, [], 'an English answer that opens with a foreign small word was moved');
    assert.equal(made.length > 0 && made.every(([v]) => v === 'kokoro:af_heart'), true);
    assert.equal(waits.length, 1);
    assert.match(waits[0], /^La La Land, directed by/, 'what was read on did not hold what followed the first chunk');

                                                                                               
                                       
    fresh();
    const sp = new speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
    const at = Date.now();
    sp.text('Por supuesto, ');
    try {
      for (let k = 0; k < 200 && made.length === 0; k++) await sleep(25);
      assert.equal(made.length, 1, 'a first chunk waited for good on words that never came');
      assert.equal(made[0][2] - at >= speech.LANG_WAIT_MS - 40, true, `it waited ${made[0][2] - at} ms, so not for more of the answer`);
    } finally {
                                                                                                    
      sp.end();
      await sp.done;
    }
  } finally {
    speech.Speaker.prototype.moreToRead = readOn;
    world.synth = good;
    world.voices = [DAVID];
  }
});

test('the first answer of a window, in Spanish, with a speaker chosen: it stays on the chosen speaker', async () => {
                                                                                             
                                                                                                    
  const window2 = await import(`data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// a second window`).toString('base64')}`);
  const good = world.synth;
  const made = [];
  world.synth = async (_ctx, _text, cfg) => {
    made.push(cfg.voice);
    return cfg.voice.startsWith('system:') ? null : { buffer: { duration: 0.02 }, rateBaked: true };
  };
  try {
    world.voices = [DAVID, HELENA];
    setSetting('hs-2');
    await sleep(80);
    world.spoken.length = 0;
    world.spokenBy.length = 0;
    world.started.length = 0;
    world.errors.length = 0;
    assert.equal(window2.speech.outputState().status, 'idle', 'this window has made a sound already, so this checks nothing');
    const sp = new window2.speech.Speaker({ speak: true, voice: 'kokoro:af_heart', rate: 0, volume: 1 }, () => {}, () => {});
    sp.text('Claro, puedo ayudarte con eso.');
    sp.end();
    await sp.done;
    assert.deepEqual(world.spoken, [], 'the first answer of the window left the chosen speaker for the Windows default');
    assert.deepEqual(made, ['kokoro:af_heart']);
    assert.deepEqual(voiceSinks(), ['hs-2']);
    assert.equal(world.errors.filter((e) => e.reason === 'voice-language').length, 1);
  } finally {
    world.synth = good;
    world.voices = [DAVID];
    setSetting('');
    await sleep(80);
  }
});

                                                                               

test('an earcon plays on the chosen device, and its notes wait for the sink', async () => {
  world.started.length = 0;
  world.settings = { voice: { outputDeviceId: 'hs-2' }, sounds: { enabled: true, volume: 0.5 } };
  sounds.play('send');
  await sleep(120);
  assert.deepEqual(toneSinks(), ['hs-2', 'hs-2'], `the two notes of "send" started on ${JSON.stringify(toneSinks())}`);
});

test('an earcon with nothing chosen asks for no device, and with the device gone plays on the default', async () => {
  await sleep(1700);                                                               
  const before = world.contexts.length;
  world.started.length = 0;
  world.settings = { sounds: { enabled: true, volume: 0.5 } };
  sounds.play('open');
  await sleep(60);
  const fresh = world.contexts[world.contexts.length - 1];
  assert.equal(world.contexts.length, before + 1, 'the earcons build their own context');
  assert.deepEqual(fresh.sinkCalls, [], 'the default needs no sink call');
  assert.deepEqual(toneSinks(), ['']);

  world.started.length = 0;
  world.settings = { voice: { outputDeviceId: 'gone-7' }, sounds: { enabled: true, volume: 0.5 } };
  sounds.play('open');
  await sleep(120);
  assert.deepEqual(toneSinks(), [''], 'a missing device silenced the earcon instead of falling back');
  assert.deepEqual(fresh.sinkCalls, [''], 'the gone device was asked for');
});

test('earcons switched off make no sound and build nothing', async () => {
  world.started.length = 0;
  world.settings = { voice: { outputDeviceId: 'hs-2' }, sounds: { enabled: false, volume: 0.5 } };
  sounds.play('done');
  await sleep(60);
  assert.deepEqual(toneSinks(), []);
});

                                                                                  

test('the test sound plays on the device asked for, closes its context, and refuses a device that is gone in plain words', async () => {
  world.started.length = 0;
  const before = world.contexts.length;
  await speech.testOutput('spk-1');
  const c = world.contexts[world.contexts.length - 1];
  assert.equal(world.contexts.length, before + 1);
  assert.deepEqual(toneSinks(), ['spk-1', 'spk-1']);
  assert.equal(c.state, 'closed', 'the test left an audio context open');
  await assert.rejects(speech.testOutput('gone-7'), /not plugged in/);
  world.started.length = 0;
  await speech.testOutput('');
  assert.deepEqual(toneSinks(), ['', ''], 'the Windows default is tested without a sink call');
});

                                                                                   

test('the quick-settings row says where the sound goes', () => {
  const list = { able: true, hidden: false, devices: [{ id: 'spk-1', label: SPEAKERS.label }, { id: 'hs-2', label: HEADSET.label }], defaultLabel: SPEAKERS.label };
  assert.equal(picker.speakerWords('', list), `Same as Windows: ${SPEAKERS.label}`);
  assert.equal(picker.speakerWords('', null), 'Same as Windows');
  assert.equal(picker.speakerWords('hs-2', list), HEADSET.label);
  assert.equal(picker.speakerWords('gone-7', list), 'Not plugged in, so Windows default');
  assert.equal(picker.speakerWords('gone-7', { ...list, hidden: true, devices: [] }), 'A chosen device', 'unplugged is not claimed while Windows keeps the names back');

  assert.equal(picker.speakerNote('', list, true), '');
  assert.equal(picker.speakerNote('hs-2', list, true), '');
  assert.match(picker.speakerNote('gone-7', list, true), /not plugged in/);
  assert.match(picker.speakerNote('hs-2', list, false), /Windows voice always plays on the Windows default/);
  assert.equal(picker.speakerNote('', list, false), '', 'with nothing chosen a Windows voice is already where it would be');
  assert.match(picker.speakerNote('hs-2', { ...list, able: false }, true), /cannot send sound to a chosen device/);
});
