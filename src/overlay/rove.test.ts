                                
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./rove.ts');
const { arrowStep } = (await import(new URL('./rove.ts', import.meta.url).href)) as Mod;

test('right and down go to the next row, left and up to the one before', () => {
  assert.equal(arrowStep(0, 3, 'ArrowRight'), 1);
  assert.equal(arrowStep(1, 3, 'ArrowDown'), 2);
  assert.equal(arrowStep(2, 3, 'ArrowLeft'), 1);
  assert.equal(arrowStep(1, 3, 'ArrowUp'), 0);
});

test('the ends do not wrap', () => {
  assert.equal(arrowStep(2, 3, 'ArrowRight'), null);
  assert.equal(arrowStep(0, 3, 'ArrowLeft'), null);
});

test('nothing moves for another key, one row, or no row in focus', () => {
  assert.equal(arrowStep(0, 3, 'Enter'), null);
  assert.equal(arrowStep(0, 3, 'a'), null);
  assert.equal(arrowStep(0, 1, 'ArrowRight'), null);
  assert.equal(arrowStep(-1, 3, 'ArrowRight'), null);
  assert.equal(arrowStep(3, 3, 'ArrowLeft'), null);
});
