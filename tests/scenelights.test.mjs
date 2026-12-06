                                                                                         
                                                                                        
                                                                                                 
                                                                                                                       
                                                                                     
  
                                         
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadTogether } from './load.mjs';

const { render } = await loadTogether({ render: 'src/scene3d/render.ts' });

                                                                                        
function counts(s3) {
  const c = { point: 0, directional: 0 };
  s3.traverse((o) => {
    if (o.isPointLight) c.point++;
    if (o.isDirectionalLight) c.directional++;
  });
  return c;
}

test('a light line lights a spare, so the light count stays the same', () => {
  const s3 = new THREE.Scene();
  const root = new THREE.Group();
  s3.add(root);
  const part = new THREE.Group();
  root.add(part);
  const slots = render.lightSlots(THREE, root, s3);
  slots.makeSpares();
  const before = counts(s3);
  assert.deepEqual(before, { point: 2, directional: 1 });
  const glow = slots.light({ kind: 'point', color: '#ff8a3d', intensity: 2, range: 300, at: [0, 10, 0] }, part);
  const sun = slots.light({ kind: 'sun', intensity: 0.8, at: [1, 2, 1] }, null);
  const glow2 = slots.light({ kind: 'point', intensity: 1 }, null);
  assert.deepEqual(counts(s3), before, 'a light line changed the light count');
                                                                                        
  assert.equal(glow.intensity, 2);
  assert.equal(glow.distance, 300);
  assert.equal(glow.color.getHexString(), 'ff8a3d');
  assert.equal(glow.parent, part);
  assert.deepEqual(glow.position.toArray(), [0, 10, 0]);
  assert.equal(sun.intensity, 0.8);
  assert.deepEqual(sun.position.toArray(), [1, 2, 1]);
  assert.equal(glow2.parent, root);
                                                                                       
  slots.light({ kind: 'point', intensity: 1 }, null);
  assert.deepEqual(counts(s3), { point: 3, directional: 1 });
});

test('spares are made once, and only when asked (a stored scene gets none)', () => {
  const s3 = new THREE.Scene();
  const root = new THREE.Group();
  s3.add(root);
  const slots = render.lightSlots(THREE, root, s3);
  assert.deepEqual(counts(s3), { point: 0, directional: 0 });
  slots.makeSpares();
  slots.makeSpares();
  assert.deepEqual(counts(s3), { point: 2, directional: 1 });
                                   
  s3.traverse((o) => {
    if (o.isLight) assert.equal(o.intensity, 0);
  });
});
