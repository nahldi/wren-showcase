                                                  
                                                                                   
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./leave');
const { LeaveIntent, headingBack, FOLD_MS } = (await import(new URL('./leave.ts', import.meta.url).href)) as Mod;

                                                                                                                 
const PEEK = { left: 1072, top: 0, right: 1488, bottom: 411 };

test('a move toward the panel from below, straight or diagonal, heads back; a move away does not', () => {
  assert.equal(headingBack({ x: 1280, y: 520 }, { x: 1280, y: 500 }, PEEK), true);
  assert.equal(headingBack({ x: 1600, y: 500 }, { x: 1560, y: 470 }, PEEK), true, 'diagonal toward the near corner');
  assert.equal(headingBack({ x: 1280, y: 500 }, { x: 1280, y: 520 }, PEEK), false);
  assert.equal(headingBack({ x: 1600, y: 500 }, { x: 1700, y: 480 }, PEEK), false, 'sideways and away');
  assert.equal(headingBack({ x: 1280, y: 500 }, { x: 1281, y: 499 }, PEEK), false, 'a twitch says nothing');
                                                                            
  assert.equal(headingBack({ x: 1000, y: 200 }, { x: 1030, y: 210 }, PEEK), true);
  assert.equal(headingBack({ x: 1000, y: 200 }, { x: 990, y: 260 }, PEEK), false);
});

test('leaving folds after the dwell; a diagonal return before it never folds', () => {
  const l = new LeaveIntent();
                                                                  
  const at = l.outside({ x: 1280, y: 430 }, 1000, PEEK);
  l.outside({ x: 1290, y: 480 }, 1100, PEEK);
  l.outside({ x: 1300, y: 560 }, 1200, PEEK);
  assert.equal(at, 1000 + FOLD_MS);
  assert.equal(l.due(1000 + FOLD_MS - 1), false);
  assert.equal(l.due(1000 + FOLD_MS), true);

                                                                                              
  const m = new LeaveIntent();
  m.outside({ x: 1510, y: 420 }, 0, PEEK);
  m.outside({ x: 1540, y: 440 }, 120, PEEK);
  const t1 = m.outside({ x: 1520, y: 428 }, 300, PEEK);
  const t2 = m.outside({ x: 1500, y: 418 }, 420, PEEK);
  assert.equal(t1, 300 + FOLD_MS);
  assert.equal(t2, 420 + FOLD_MS);
  assert.equal(m.due(500), false);
  m.inside();
  assert.equal(m.due(10_000), false, 'back inside, nothing pending');

                                                                                             
  const e = new LeaveIntent();
  e.outside({ x: 1100, y: 425 }, 0, PEEK);
  for (let i = 1; i <= 5; i++) e.outside({ x: 1100 + i * 60, y: 425 }, i * 100, PEEK);
  assert.equal(e.due(FOLD_MS), true);
});
