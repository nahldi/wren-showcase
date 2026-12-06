                                                                   
  
                                            
import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./scenepick.ts');
const { drawnOut, SETTLED_MS } = (await import(new URL('./scenepick.ts', import.meta.url).href)) as Mod;

test('a scene still being written is left alone, and one whose stream ended can be asked about', () => {
  assert.equal(drawnOut(false, 10_000, 10_100), false, 'a click 100 ms after a line stopped the scene being drawn');
  assert.equal(drawnOut(false, 10_000, 10_000 + SETTLED_MS - 1), false);
  assert.equal(drawnOut(true, 10_000, 10_100), true, 'a finished scene could not be asked about');
});

test('a scene that never got its end can be asked about once it has gone quiet', () => {
                                                        
  assert.equal(drawnOut(false, 10_000, 10_000 + SETTLED_MS), true);
  assert.equal(drawnOut(false, 10_000, 10_000 + 60_000), true);
                                                                                         
  assert.equal(drawnOut(false, 5_000, 5_500), false);
});
