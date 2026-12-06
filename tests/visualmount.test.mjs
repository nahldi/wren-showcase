                                                                                        
                                                                                               
                                       
                                         
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { cmount, smount } = await loadTogether({ cmount: 'src/charts/mount.ts', smount: 'src/scene3d/mount.ts' });
const { renderStoredChart, previewStoredChart } = cmount;
const { checkStored } = smount;

const bars = { kind: 'bars', title: 'Cups of coffee', bars: [{ label: 'Mon', value: 3 }, { label: 'Tue', value: 1 }, { label: 'Wed', value: 4 }] };

test('a stored chart draws as the same SVG every time, and its preview is that SVG', () => {
  const a = renderStoredChart(bars, { theme: 'paper', maxWidth: 400 });
  const b = renderStoredChart(structuredClone(bars), { theme: 'paper', maxWidth: 400 });
  assert.equal(a.ok, true);
  assert.ok(a.svg.startsWith('<svg'));
  assert.ok(a.width > 0 && a.width <= 400 && a.height > 0);
  assert.equal(a.svg, b.svg);
  const url = previewStoredChart(bars, { theme: 'paper', maxWidth: 400 });
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(decodeURIComponent(url.slice(url.indexOf(',') + 1)), a.svg);
});

test('a stored chart that does not validate draws nothing and says why', () => {
  const r = renderStoredChart({ kind: 'bars', bars: [] });
  assert.equal(r.ok, false);
  assert.ok(r.count >= 1 && r.reasons.length >= 1);
  assert.equal(previewStoredChart({ kind: 'pie' }), '');
});

test('markup in a stored chart stays text', () => {
  const r = renderStoredChart({ kind: 'bars', title: '<img src=x onerror="alert(1)">', bars: [{ label: '<script>x()</script>', value: 2 }, { label: 'b', value: 1 }] });
  assert.equal(r.ok, true);
  assert.equal(/<img|<script/i.test(r.svg), false, 'raw markup reached the SVG');
  assert.ok(r.svg.includes('&lt;img'));
});

test('stored scene lines are counted without drawing: parts kept, bad lines refused with a reason', () => {
  const lines = [
    '{"title":"A cup"}',
    '{"part":{"id":"cup","shape":"cylinder","r":40,"h":90,"pos":[0,45,0],"mat":"plastic","color":"#d9d4cc"}}',
    '{"part":{"id":"cup","shape":"cylinder","r":40,"h":90,"pos":[0,45,0],"mat":"plastic","color":"#d9d4cc"}}',
    '{"part":{"id":"handle","shape":"torus","r":22,"tube":6,"pos":[46,50,0],"mat":"plastic","color":"#d9d4cc"}}',
    'not json',
  ].join('\n');
  const r = checkStored(lines);
  assert.equal(r.parts, 2);
  assert.ok(r.rejects.length >= 2, `rejects ${JSON.stringify(r.rejects)}`);
  assert.equal(checkStored('').parts, 0);
});
