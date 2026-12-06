                                                                                                                                   









import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THEIRS = { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' }, fast: { provider: '', model: '' }, vision: { provider: '', model: '' }, agent: { runner: 'claude', model: '' } };

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: THEIRS, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

test('M38: an empty quick or vision job picks the Answers route, model and effort', () => {
  for (const role of ['fast', 'vision']) {
    const got = registry.pick(role);
    assert.equal(got?.provider, 'anthropic-key', `${role}: provider`);
    assert.equal(got?.model, 'claude-sonnet-5-5', `${role} ran ${got?.model}, not the Answers model`);
    assert.equal(got?.effort, 'high', `${role}: effort`);
  }
});

test('M38: a quick job they chose keeps its own model', async () => {
  try {
    registry.configure({ ...store.get(), models: { ...THEIRS, fast: { provider: 'anthropic-key', model: 'claude-haiku-5-5', effort: 'low' } } }, ['anthropic_key']);
    const got = registry.pick('fast');
    assert.equal(got?.model, 'claude-haiku-5-5');
    assert.equal(got?.effort, 'low');
    assert.equal(registry.pick('chat')?.model, 'claude-sonnet-5-5');
  } finally {
    registry.configure(store.get(), ['anthropic_key']);
  }
});

test('M38: a short spoken question, on the quick role it takes, is answered by Sonnet 5.5 and says so', async () => {
  const bodies = [];
  const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
  core.script = (body) => {
    bodies.push(body);
    return [
      [10, frame({ type: 'message_start', message: { model: body.model, usage: { input_tokens: 80 } } })],
      [30, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Blue light scatters most.' } })],
      [40, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 8 } })],
    ];
  };
  turn.closeChat();
                                                                                           
  const r = await turn.runTurn({ kind: 'typed', text: 'Why is the sky blue?', role: 'fast' });
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].model, 'claude-sonnet-5-5', `the request went to ${bodies[0].model}`);
  assert.equal(r.model, 'claude-sonnet-5-5', `the answer's chip would read ${r.model}`);
  assert.equal(r.provider, 'anthropic-key');
});

                                                                                        
const stubs = {
  name: 'm38-stubs',
  setup(b) {
    b.onResolve({ filter: /^\.\.\/(api|providers)$/ }, (a) => (a.importer.replace(/\\/g, '/').includes('/src/panel/pages/') ? { path: a.path.slice(3), namespace: 'm38' } : undefined));
    b.onLoad({ filter: /^api$/, namespace: 'm38' }, () => ({
      contents: `
        export const brain = async () => ({});
        export const setLocalOnly = async () => {};
        export const setRoleModel = async () => {};
        export const setRoleFast = async () => {};
        export const useAsync = () => ({ data: null, loading: false, error: null, reload() {} });
        export const useEvent = () => {};
        export const useSettings = () => ({ s: globalThis.__m38.s, patch: async () => {} });
      `,
      loader: 'js',
    }));
    b.onLoad({ filter: /^providers$/, namespace: 'm38' }, () => ({
      contents: `
        export const isClaude = () => false;
        export const isChatGPT = () => false;
        export const listProviders = async () => [];
        export const providerHealth = async () => ({ ok: true });
        export const panelModelSource = { list: () => [], models: async () => [], efforts: async () => ({ list: [] }) };
        export const ProviderConnect = () => null;
        export const UsageMeter = () => null;
      `,
      loader: 'js',
    }));
  },
};

test('M38: the Models page names the model an empty quick job runs', async () => {
  globalThis.__m38 = { s: { models: THEIRS, answer: { maxTokens: 1400 }, localOnly: false } };
  globalThis.document ??= { documentElement: { dataset: { theme: 'dark' } } };
  globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  const built = await esbuild.build({
    stdin: { contents: `export { default as Models } from ${JSON.stringify(path.join(root, 'src/panel/pages/Models.tsx').replace(/\\/g, '/'))};\nexport { renderToStaticMarkup } from 'react-dom/server';\nexport { createElement } from 'react';`, resolveDir: root, loader: 'ts', sourcefile: 'tests/m38-subject.ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'error',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [stubs],
    external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'],
    banner: { js: `import { createRequire as __m38req } from 'node:module'; const require = __m38req(${JSON.stringify(pathToFileURL(path.join(root, 'package.json')).href)});` },
  });
  const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
  const html = m.renderToStaticMarkup(m.createElement(m.Models));
  const at = html.indexOf('>Quick jobs<');
  assert.ok(at > 0, 'no Quick jobs row');
  const end = html.indexOf('>Background tasks<', at);
  assert.ok(end > at, 'no Background tasks row after Quick jobs');
  const row = html.slice(at, end);
  assert.match(row, /Same as Answers \(Claude Sonnet 5\.5\)/, `the field does not name the model it runs: ${row.replace(/<[^>]+>/g, ' | ').replace(/(\s\|\s)+/g, ' | ').slice(0, 300)}`);
  assert.match(row, /Anthropic API key · High effort/, 'the field does not give the route and effort it runs on');
                                                                                                      
  const jobs = html.slice(0, html.indexOf('>Models in the picker<') > 0 ? html.indexOf('>Models in the picker<') : html.length);
  assert.doesNotMatch(jobs, /Haiku|its quick model/, 'the page still points at a quick model of the route');
});
