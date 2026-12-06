                                                                                                                                                                                 
  
                                            










import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
globalThis.__TAURI_INTERNALS__ ??= { transformCallback: () => 1, unregisterCallback() {}, invoke: async (cmd) => (cmd === 'settings_get' ? {} : null) };

                                                                                          
const base = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
const files = ['onnx/model_fp16.onnx', 'config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin'];
globalThis.caches = {
  keys: async () => ['transformers-cache'],
  open: async () => ({ keys: async () => files.map((f) => ({ url: base + f })) }),
};

const { voices, picker } = await loadTogether({ voices: 'shared/brain/voices.ts', picker: 'src/ui/voicepicker.tsx' });

const idle = { state: 'ready', mb: 156 };

async function shown(secretNames) {
  const list = await voices.list(secretNames);
  const auto = await voices.resolveVoiceAtCall('', { secretNames: () => secretNames, localOnly: () => false });
  return { list, auto, words: picker.automaticWords(list, idle, auto) };
}

test('local voice ready, no keys: Automatic is named Heart, the voice that speaks', async () => {
  const { list, auto, words } = await shown([]);
  assert.equal(auto, 'kokoro:af_heart', 'the speaker resolves Automatic to Heart');
                                                               
  assert.equal(list.find((v) => !v.needs && v.engine !== 'system')?.id, 'kokoro:af_bella');
  assert.equal(words, 'Heart (US, warm), the best voice ready');
  assert.doesNotMatch(words, /Bella/);
});

test('a Gemini key saved: Automatic is named for the Gemini voice the speaker picks', async () => {
  const { auto, words } = await shown(['gemini_key']);
  assert.equal(auto, 'gemini:Kore');
  assert.equal(words, 'Kore, the best voice ready');
});

test('the resolver falls to Windows: the picker says Windows, not a local voice it cannot use', () => {
  assert.equal(picker.automaticWords([], { state: 'downloading', mb: 156, pct: 40 }, 'system:default'), 'Windows voice until Heart is downloaded');
  assert.equal(picker.automaticWords([], idle, 'system:default'), 'Windows voice for now');
});

test('before the resolver answers, no voice is named', () => {
  assert.equal(picker.automaticWords([], idle, null), 'Finding the best voice');
});
