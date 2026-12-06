                                                  
                                                                                  
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Mod = typeof import('./scene');
type Ex = typeof import('./examples');
const sceneMod = (await import(new URL('./scene.ts', import.meta.url).href)) as Mod;
const { validateScene, parseScene, buildSchedule, LIMITS } = sceneMod;
const { JET_ENGINE, PI5_CAMERA } = (await import(new URL('./examples.ts', import.meta.url).href)) as Ex;

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const box = (id: string, extra: Record<string, unknown> = {}) => ({ id, shape: 'box', size: [10, 10, 10], ...extra });

test('the two worked scenes are valid, with every repeat counted as meshes', () => {
  const jet = validateScene(JET_ENGINE);
  assert.ok(jet.ok, JSON.stringify(!jet.ok && jet.reasons));
                                                                                                  
                    
  assert.equal(jet.meshes, 12 - 4 + 26 + 6 + 96 + 2 + 40);
  const pi = validateScene(PI5_CAMERA);
  assert.ok(pi.ok, JSON.stringify(!pi.ok && pi.reasons));
  assert.equal(PI5_CAMERA.labels?.length, 7);
  assert.equal(JET_ENGINE.labels?.map((l) => `${l.n} ${l.text}`).join(', '), '1 Fan, 2 Compressor, 3 Combustor, 4 Turbine');
});

test('a malformed scene is refused whole, with one counted reason per fault and its path', () => {
  const cases: [string, unknown, string[]][] = [
    ['not an object', 'draw a jet', ['scene']],
    ['wrong version', { v: 2, parts: [box('a')] }, ['scene.v']],
    ['no parts', { v: 1, parts: [] }, ['scene.parts']],
    ['unknown field', { v: 1, parts: [box('a', { onload: 'x' })] }, ['parts[0].onload']],
    ['NaN size', { v: 1, parts: [box('a', { size: [1, Number.NaN, 1] })] }, ['parts[0].size[1]']],
    ['negative radius', { v: 1, parts: [{ id: 'c', shape: 'cylinder', r: -1, h: 5 }] }, ['parts[0].r']],
    ['unknown shape', { v: 1, parts: [{ id: 'a', shape: 'teapot' }] }, ['parts[0].shape']],
    ['CSS colour', { v: 1, parts: [box('a', { color: 'url(https://x.example/a.png)' })] }, ['parts[0].color']],
    ['duplicate id', { v: 1, parts: [box('a'), box('a')] }, ['parts[1].id']],
    ['parent after child', { v: 1, parts: [box('a', { parent: 'b' }), box('b')] }, ['parts[0].parent']],
    ['huge repeat', { v: 1, parts: [box('a', { repeat: { count: 1000000, step: [1, 0, 0] } })] }, ['parts[0].repeat.count']],
    ['row with no step', { v: 1, parts: [box('a', { repeat: { count: 4 } })] }, ['parts[0].repeat.step']],
    ['label on nothing', { v: 1, parts: [box('a')], labels: [{ text: 'Fan', on: 'fan' }] }, ['labels[0].on']],
    ['label with a control character', { v: 1, parts: [box('a')], labels: [{ text: 'Fan‮', on: 'a' }] }, ['labels[0].text']],
    ['label too long', { v: 1, parts: [box('a')], labels: [{ text: 'x'.repeat(41), on: 'a' }] }, ['labels[0].text']],
    ['zero arrow', { v: 1, parts: [box('a')], arrows: [{ from: [1, 1, 1], to: [1, 1, 1] }] }, ['arrows[0].to']],
    ['arrow colour word', { v: 1, parts: [box('a')], arrows: [{ from: [0, 0, 0], to: [1, 0, 0], color: 'javascript:x' }] }, ['arrows[0].color']],
    ['short lathe', { v: 1, parts: [{ id: 'l', shape: 'lathe', profile: [[1, 0]] }] }, ['parts[0].profile']],
    ['open outline', { v: 1, parts: [{ id: 'e', shape: 'extrude', outline: [[0, 0], [1, 0]], depth: 2 }] }, ['parts[0].outline']],
  ];
  for (const [what, scene, paths] of cases) {
    const r = validateScene(scene);
    assert.equal(r.ok, false, `${what} should be refused`);
    if (r.ok) continue;
    assert.equal(r.count, r.reasons.length, `${what}: count matches the reasons`);
    for (const p of paths) assert.ok(r.reasons.some((x) => x.path === p), `${what}: a reason at ${p}, got ${JSON.stringify(r.reasons)}`);
  }
});

test('three faults give three reasons, not the first one only', () => {
  const s = clone(PI5_CAMERA) as unknown as { parts: Record<string, unknown>[]; labels: Record<string, unknown>[] };
  s.parts[0].size = [85, -1, 56];
  s.parts[1].mat = 'unobtainium';
  s.labels[0].on = 'nope';
  const r = validateScene(s);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.count, 3);
  assert.deepEqual(r.reasons.map((x) => x.path).sort(), ['labels[0].on', 'parts[0].size[1]', 'parts[1].mat']);
});

test('the mesh ceiling counts repeats: 120 by 20 copies of one box is over it', () => {
  const r = validateScene({ v: 1, parts: [box('a', { repeat: { count: 120, step: [1, 0, 0], count2: 20, step2: [0, 1, 0] } })] });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.reasons.some((x) => x.code === 'limit' && x.path === 'scene.parts'));
  assert.ok(LIMITS.meshes < 2400);
});

test('parseScene takes the JSON a model writes, fenced or not, and refuses anything else', () => {
  const fenced = parseScene('```json\n' + JSON.stringify({ v: 1, parts: [box('a')] }) + '\n```');
  assert.ok(fenced.ok);
  const bad = parseScene('{"v": 1, "parts": [');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.count, 1);
});

test('a label holding markup is still only text to the validator, and the renderer writes it only as text', () => {
  const r = validateScene({ v: 1, parts: [box('a')], labels: [{ text: '<img src=x onerror=alert(1)>', on: 'a' }] });
  assert.ok(r.ok);
  const src = readFileSync(new URL('./render.ts', import.meta.url), 'utf8');
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'eval(', 'new Function', 'fetch(', 'import(', 'XMLHttpRequest', 'WebSocket']) {
    assert.equal(src.includes(bad), false, `render.ts must not use ${bad}`);
  }
  assert.ok(src.includes('el.textContent = pillText(l)'));
});

test('the build puts parts up one at a time and the whole model in within the budget', () => {
  const s = buildSchedule(PI5_CAMERA);
  for (let i = 1; i < s.partStart.length; i++) assert.ok(s.partStart[i] > s.partStart[i - 1], 'parts start in order');
  assert.ok(s.partStart[s.partStart.length - 1] + 900 <= 2600 + 900, 'last part starts inside the budget');
                                                                               
  const idx = new Map(PI5_CAMERA.parts.map((p, i) => [p.id, i]));
  PI5_CAMERA.labels!.forEach((l, i) => {
    const p = idx.get(l.on)!;
    const arrive = PI5_CAMERA.parts[p].from ? 900 : s.partMs;
    assert.ok(s.labelStart[i] >= s.partStart[p] + arrive, `${l.text} waits for its part`);
  });
  const sorted = [...s.labelStart].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] >= 160);
                                                                           

  assert.ok(s.doneMs <= 4000, `done at ${s.doneMs}`);
                                                                   
  const big = buildSchedule({ v: 1, parts: Array.from({ length: 160 }, (_, i) => box(`p${i}`)) } as never);
  assert.ok(big.doneMs <= 160 * 90 + 460, `160 parts done at ${big.doneMs}`);
});

test('the material words, stretched scales and keys past the end a model writes are taken, as Sonnet 5.5 wrote them (2026-11-12)', () => {
  const { matOf } = sceneMod;
                                                                                                    
  const r = validateScene({ v: 1, parts: [box('env', { mat: 'cloth' }), box('rim', { mat: 'Steel' }), box('jet', { mat: 'water' })], anim: { duration: 2000, tracks: [{ on: 'env', keys: [{ t: 0, scale: [1, 0.8, 1] }, { t: 30000, scale: 1.2 }] }] } });
  assert.ok(r.ok, JSON.stringify(!r.ok && r.reasons));
  assert.deepEqual([matOf({ mat: 'cloth' }), matOf({ mat: 'Steel' }), matOf({ mat: 'water' }), matOf({}), matOf({ mat: 'glow' })], ['plastic', 'metal', 'glass', 'plastic', 'emissive']);
                                                                                           
  for (const mat of ['unobtainium', 'constructor', 'toString', '__proto__']) {
    const bad = validateScene({ v: 1, parts: [box('a', { mat })] });
    assert.equal(bad.ok, false, mat);
    assert.equal(matOf({ mat }), 'plastic', mat);
  }
                                                
  const s2 = validateScene({ v: 1, parts: [box('a')], anim: { duration: 1000, tracks: [{ on: 'a', keys: [{ t: 0, scale: [1, -1, 1] }] }] } });
  assert.equal(s2.ok, false);
  const s3 = validateScene({ v: 1, parts: [box('a')], anim: { duration: 1000, tracks: [{ on: 'a', keys: [{ t: 0, scale: [1, 2] }] }] } });
  assert.equal(s3.ok, false);
                                                  
  const s4 = validateScene({ v: 1, parts: [box('a')], anim: { duration: 1000, tracks: [{ on: 'a', keys: [{ t: 30001, rot: [0, 1, 0] }] }] } });
  assert.equal(s4.ok, false);
});
