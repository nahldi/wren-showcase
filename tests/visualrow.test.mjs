                                                                         
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { history } = await loadTogether({ history: 'shared/brain/history.ts' });

test('a scene, a card and a chart are kept as they are', () => {
  const scene = { kind: 'scene3d', v: 1, lines: '{"part":"body"}\n', title: 'How does a lock work?' };
  assert.deepEqual(history.keepVisual(scene), { visual: scene });
  const card = { kind: 'card', v: 1, script: '[SHEET:100,60:Lift] [SHEET:close]' };
  assert.deepEqual(history.keepVisual(card), { visual: card });
  const chart = { kind: 'chart', v: 1, spec: { type: 'bars', bars: [] } };
  assert.deepEqual(history.keepVisual(chart), { visual: chart });
});

test('nothing, or something empty, adds no field; over the cap is dropped whole and said', () => {
  assert.deepEqual(history.keepVisual(null), {});
  assert.deepEqual(history.keepVisual({ kind: 'card', v: 1, script: '' }), {});
  const big = history.keepVisual({ kind: 'scene3d', v: 1, lines: 'x'.repeat(history.VISUAL_CAP + 1), title: 't' });
  assert.equal(big.visual, undefined);
  assert.match(big.visualDropped, /over 32000/);
});
