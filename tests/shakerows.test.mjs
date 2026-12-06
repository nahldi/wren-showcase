                                                                                                                           










import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

                                                                                    
const operator = () => ({
  appearance: { theme: 'dark' },
  companion: { color: '#7C9CFF', size: 1, followCursor: true, hideInFullscreen: true, style: 'orb', docked: true, shakeToDetach: true, shakeSensitivity: 1, highlightWhileTalking: true },
  notifications: { toasts: true },
  sessions: { speakFinished: false },
  tasks: { speakAlerts: false },
  sounds: { enabled: true, volume: 0.5 },
  launchAtLogin: false,
  taskbarEntry: false,
  notch: {},
});

const harness = { s: operator(), patches: [] };
globalThis.__m36 = harness;

                                                                                              
                                                                                                        
const stubs = {
  name: 'm36-stubs',
  setup(b) {
    b.onResolve({ filter: /^\.\.?\/api$/ }, (a) => (a.importer.replace(/\\/g, '/').includes('/src/panel/') ? { path: 'api', namespace: 'm36' } : undefined));
    b.onResolve({ filter: /shared\/features$/ }, () => ({ path: 'features', namespace: 'm36' }));
    b.onLoad({ filter: /^api$/, namespace: 'm36' }, () => ({
      contents: 'export function useSettings() { const h = globalThis.__m36; return { s: h.s, patch: async (p) => { h.patches.push(p); }, ready: true, error: null }; }',
      loader: 'js',
    }));
    b.onLoad({ filter: /^features$/, namespace: 'm36' }, () => ({
      contents: "export const sounds = { names: ['receive'], labels: { receive: 'Answer' }, preview() {} };",
      loader: 'js',
    }));
  },
};

const entry = [
  `export { default as Appearance } from ${JSON.stringify(path.join(root, 'src/panel/pages/Appearance.tsx').replace(/\\/g, '/'))};`,
  `export { CompanionNotchRows, NotchRows, SHAKE_LEVELS, shakeLevelOf } from ${JSON.stringify(path.join(root, 'src/panel/companion.tsx').replace(/\\/g, '/'))};`,
  `export { configFor } from ${JSON.stringify(path.join(root, 'src/overlay/shake.ts').replace(/\\/g, '/'))};`,
  "export { renderToStaticMarkup } from 'react-dom/server';",
  "export { createElement } from 'react';",
].join('\n');

                                                                                                 
globalThis.document ??= { documentElement: { dataset: { theme: 'dark' } } };
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });

const built = await esbuild.build({
  stdin: { contents: entry, resolveDir: root, loader: 'ts', sourcefile: 'tests/m36-subject.ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'error',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [stubs],
  external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'],
                                                                                                    
  banner: { js: `import { createRequire as __m36req } from 'node:module'; const require = __m36req(${JSON.stringify(pathToFileURL(path.join(root, 'package.json')).href)});` },
});
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const page = () => m.renderToStaticMarkup(m.createElement(m.Appearance));
                                                                       
const groupOf = (html, label) => {
  const at = html.indexOf(`>${label}</h2>`);
  if (at < 0) return null;
  const next = [html.indexOf('</h2>', at + label.length + 6), html.indexOf('class="more"', at)].filter((i) => i > 0);
  return html.slice(at, next.length ? Math.min(...next) : undefined);
};
                                                                         
const byLabel = (el, out = {}) => {
  if (!el || typeof el !== 'object') return out;
  if (Array.isArray(el)) {
    for (const c of el) byLabel(c, out);
    return out;
  }
  const p = el.props ?? {};
  if (p['aria-label']) out[p['aria-label']] = el;
  byLabel(p.children, out);
  return out;
};

test('M36: with More closed, the Companion group shows the shake switch and its strength beside its other rows', () => {
  harness.s = operator();
  const html = page();
  assert.match(html, /class="more-toggle"[^>]*aria-expanded="false"/, 'More options is not closed on a fresh page');
  const group = groupOf(html, 'Companion');
  assert.ok(group, 'no Companion group');
  const titles = [...group.matchAll(/<div class="row-t">([^<]*)<\/div>/g)].map((x) => x[1]);
  assert.deepEqual(titles, ['Size', 'Follow the cursor', 'Rest in the notch', 'Shake the mouse to put it away', 'How hard a shake', 'Hide in full-screen apps']);
  assert.match(group, /role="switch"[^>]*aria-checked="true"[^>]*aria-label="Shake the mouse to put it away"|aria-checked="true"[^>]*aria-label="Shake the mouse to put it away"/);
  assert.match(group, /role="combobox"/, 'the strength menu is not on the page');
                                                                 
  assert.match(group, /Four gentle changes of direction; the easiest to set off by accident/);
                                                         
  assert.doesNotMatch(html, /Draw while you talk|Where the notch sits/);
  assert.equal(html.split('Shake the mouse to put it away').length - 1, 2, 'the shake row is drawn more than once (its title and its switch label)');
});

test('M36: the shake switch writes companion.shakeToDetach, the menu writes the number the detector reads', () => {
  harness.s = operator();
  harness.patches = [];
  const rows = byLabel(m.CompanionNotchRows());
  rows['Shake the mouse to put it away'].props.onChange(false);
  rows['How hard a shake'].props.onChange('firm');
  rows['How hard a shake'].props.onChange('normal');
  rows['Rest in the notch'].props.onChange(false);
  assert.deepEqual(harness.patches, [
    { companion: { shakeToDetach: false } },
    { companion: { shakeSensitivity: 0.2 } },
    { companion: { shakeSensitivity: 0.5 } },
    { companion: { docked: false, followCursor: true } },
  ]);
  assert.equal(rows['How hard a shake'].props.value, 'light');
  assert.equal(rows['How hard a shake'].props.disabled, false);
});

test('M36: with the shake off the strength greys out and keeps its line, so no row below it moves', () => {
  harness.s = operator();
  const on = byLabel(m.CompanionNotchRows());
  harness.s = { ...operator(), companion: { ...operator().companion, shakeToDetach: false } };
  const off = byLabel(m.CompanionNotchRows());
  assert.equal(off['How hard a shake'].props.disabled, true);
  assert.equal(off['Shake the mouse to put it away'].props.checked, false);
  const subOf = (html) => html.match(/How hard a shake<\/div><div class="row-s">([^<]*)</)?.[1];
  harness.s = operator();
  const before = subOf(m.renderToStaticMarkup(m.createElement(m.CompanionNotchRows)));
  harness.s = { ...operator(), companion: { ...operator().companion, shakeToDetach: false } };
  const after = subOf(m.renderToStaticMarkup(m.createElement(m.CompanionNotchRows)));
  assert.ok(before, 'no line under the strength row');
  assert.equal(after, before);
  assert.ok(on['How hard a shake'] && off['How hard a shake']);
});

test('M36: each level\'s words say what the overlay\'s detector needs at that number', () => {
  const words = { 6: 'Six', 5: 'Five', 4: 'Four' };
  for (const l of m.SHAKE_LEVELS) {
    const need = m.configFor(l.number).reversals;
    assert.equal(m.shakeLevelOf(l.number), l.value);
    assert.ok(l.sub.startsWith(words[need]), `${l.label} says "${l.sub}" but the detector needs ${need} changes of direction`);
    assert.ok(l.hint.startsWith(words[need].toLowerCase()), `${l.label}'s menu hint "${l.hint}" disagrees with ${need}`);
  }
  assert.equal(m.shakeLevelOf(1), 'light');
  assert.equal(m.shakeLevelOf(0), 'firm');
});
