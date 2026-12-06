                                                                                   
                                                                    
                                           
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { prompt, scene } = await loadTogether({ prompt: 'src/scene3d/prompt.ts', scene: 'src/scene3d/scene.ts' });
const { SCENE3D_FORMAT, SCENE_ROUTE_RULE, SCENE_MARK, choseScene, sceneAsk } = prompt;
const { EMITTER_KINDS, LABEL_COLORS, LIMITS } = scene;

test('the format page names every shape, material, line kind, emitter kind and label colour the validator takes', () => {
  for (const w of ['box', 'cylinder', 'cone', 'sphere', 'torus', 'lathe', 'extrude']) assert.ok(SCENE3D_FORMAT.includes(w), w);
  for (const w of ['"metal"', '"plastic"', '"glass"', '"emissive"']) assert.ok(SCENE3D_FORMAT.includes(w), w);
  for (const k of ['title', 'view', 'lighting', 'part', 'label', 'arrow', 'light', 'anim', 'track', 'camera', 'emitter']) assert.ok(SCENE3D_FORMAT.includes(`{"${k}"`), k);
  for (const k of EMITTER_KINDS) assert.ok(SCENE3D_FORMAT.includes(k), k);
  for (const c of LABEL_COLORS) assert.ok(SCENE3D_FORMAT.includes(c), c);
                                                                
  assert.ok(SCENE3D_FORMAT.includes(`At most ${LIMITS.parts} parts`));
  assert.ok(SCENE3D_FORMAT.includes(`At most ${LIMITS.labels}`));
});

test('the route rule names kinds of question, never a subject the operator gave as an example', () => {
  assert.ok(SCENE_ROUTE_RULE.includes(SCENE_MARK));
  for (const example of ['heat pump', 'rocket', 'jet engine', 'Raspberry']) assert.equal(SCENE_ROUTE_RULE.toLowerCase().includes(example.toLowerCase()), false, example);
});

test('the first line decides: the mark is a scene, anything else a card, a partial line waits', () => {
  assert.equal(choseScene(`${SCENE_MARK}\n{"title":"x"}`), true);
  assert.equal(choseScene(`\n  ${SCENE_MARK}  \n`), true);
  assert.equal(choseScene('[CARD]\n'), false);
  assert.equal(choseScene('[SHEET:100,64]\n[BOX:...'), false);
  assert.equal(choseScene(''), null);
  assert.equal(choseScene('[SCE'), null, 'could still become the mark');
  assert.equal(choseScene('[SHE'), false, 'cannot become the mark');
  assert.equal(choseScene(SCENE_MARK), true);
});

test('a click on a part asks about that part in that scene (board H1)', () => {
  assert.equal(prompt.partAsk('Lift fan', 'Jet seen from the side'), 'About the Lift fan in this Jet seen from the side: what is it and what does it do?');
  assert.equal(prompt.partAsk('  drum  '), 'About the drum: what is it and what does it do?');
  assert.ok(prompt.partAsk('x'.repeat(200), 'y'.repeat(200)).length < 220);
});

test('a part question reads right whether the title is the subject or the question it was drawn for', () => {
                                                                 
  assert.equal(prompt.partAsk('Ventricles', 'A beating human heart'), 'About the Ventricles in this beating human heart: what is it and what does it do?');
                                                          
  assert.equal(
    prompt.partAsk('Pulmonary artery', 'Show me how a beating human heart works, in 3D please'),
    'About the Pulmonary artery, in the 3D model drawn for "Show me how a beating human heart works, in 3D please": what is it and what does it do?',
  );
  assert.match(prompt.partAsk('Piston', 'How does a car engine work?'), /^About the Piston, in the 3D model drawn for "How does a car engine work\?":/);
                                                                                                   
  const long = prompt.partAsk('Cam', `Show me "exactly" how ${'the valves and the camshaft '.repeat(6)}work`);
  assert.ok(!/"exactly"/.test(long) && long.includes('…"'), long);
});

test('the ask carries the subject and the answer, trimmed', () => {
  assert.equal(sceneAsk('  a  windmill '), 'Subject: a windmill');
  assert.ok(sceneAsk('x', 'y'.repeat(900)).length < 700);
});
