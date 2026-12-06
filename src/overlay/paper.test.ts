                                                  
                                                                                       
                                           
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./paper');
const { paperWant, PaperGrowth } = (await import(new URL('./paper.ts', import.meta.url).href)) as Mod;

                                                                                                    
                                                                                       
const card = { pad: 14, titleLine: 22, drawTop: 44, noteFoot: 0, full: 44 + 470 + 14, done: false };
const foot = (row: number) => 14 + row * 92 + 44 + 14;

test('an open card with nothing landed is its title between its paddings', () => {
  assert.equal(paperWant({ ...card, reach: 0 }), 50);
});

test('the paper reaches the foot of the lowest box landed, then the whole card at its close', () => {
  const seen = [paperWant({ ...card, reach: 0 })];
  for (let row = 0; row < 5; row++) seen.push(paperWant({ ...card, reach: foot(row) }));
  seen.push(paperWant({ ...card, reach: foot(4), done: true }));
  assert.deepEqual(seen, [50, 130, 222, 314, 406, 498, 528]);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], `grows at step ${i}`);
});

test('it never runs past the card before the close', () => {
  assert.equal(paperWant({ ...card, reach: 900 }), card.full);
});

test('a note under the title holds the paper to its foot once it lands', () => {
  assert.equal(paperWant({ ...card, drawTop: 70, noteFoot: 58, reach: 0 }), 72);
});

test('a card re-laid shorter does not shrink its paper', () => {
  const g = new PaperGrowth();
  assert.equal(g.grownTo('m1', 314), 314);
  assert.equal(g.grownTo('m1', 240), 314);
  assert.equal(g.grownTo('m1', 406), 406);
                                            
  assert.equal(g.grownTo('m2', 50), 50);
});

test('only the last few cards are remembered', () => {
  const g = new PaperGrowth(2);
  g.grownTo('a', 300);
  g.grownTo('b', 300);
  g.grownTo('c', 300);
  assert.equal(g.grownTo('a', 50), 50);
});
