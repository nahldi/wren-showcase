                                                                                    
  
                                             
import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./visualspot.ts');
const { fitSpot, dragSpot, readSpots, loadSpot, saveSpot, KEEP_ON } = (await import(new URL('./visualspot.ts', import.meta.url).href)) as Mod;

const WIN = { w: 560, h: 448 };
const SCREEN = { w: 2560, h: 1440 };
const BAR = 28;

                                                                       
function fakeStore(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

test('a drag moves the window by the travel of the pointer, wherever on the bar it was pressed', () => {
  const at = dragSpot({ x: 1104, y: 653 }, { x: 1300, y: 660 }, { x: 500, y: 240 }, WIN, SCREEN, BAR);
  assert.deepEqual(at, { x: 304, y: 233 });
                        
  assert.deepEqual(dragSpot({ x: 1104, y: 653 }, { x: 1300, y: 660 }, { x: 1300, y: 660 }, WIN, SCREEN, BAR), { x: 1104, y: 653 });
});

test('the bar can never be dragged out of reach', () => {
                                                                
  assert.equal(fitSpot({ x: 400, y: -300 }, WIN, SCREEN, BAR).y, 0);
                                                          
  assert.equal(fitSpot({ x: 400, y: 5000 }, WIN, SCREEN, BAR).y, SCREEN.h - BAR);
                                                                         
  assert.equal(fitSpot({ x: -5000, y: 100 }, WIN, SCREEN, BAR).x, KEEP_ON - WIN.w);
  assert.equal(fitSpot({ x: 9000, y: 100 }, WIN, SCREEN, BAR).x, SCREEN.w - KEEP_ON);
                                                      
  assert.deepEqual(fitSpot({ x: 1700.4, y: 320.6 }, WIN, SCREEN, BAR), { x: 1700, y: 321 });
});

test('a spot kept on a large screen opens on screen on a small one', () => {
  const small = { w: 1280, h: 720 };
  const at = fitSpot({ x: 1900, y: 1300 }, WIN, small, BAR);
  assert.ok(at.x + KEEP_ON <= small.w, `x ${at.x} leaves less than ${KEEP_ON} px on a ${small.w} px screen`);
  assert.ok(at.y + BAR <= small.h, `y ${at.y} puts the bar under a ${small.h} px screen`);
                                                
  const tiny = { w: 80, h: 60 };
  assert.equal(fitSpot({ x: -500, y: 10 }, tiny, small, BAR).x, 0);
  assert.equal(fitSpot({ x: 5000, y: 10 }, tiny, small, BAR).x, small.w - tiny.w);
});

test('a spot is kept per monitor, and forgotten with null', () => {
  const s = fakeStore();
  assert.equal(loadSpot('mon-a', s), null);
  saveSpot('mon-a', { x: 304.2, y: 233.7 }, s);
  saveSpot('mon-b', { x: 10, y: 20 }, s);
  assert.deepEqual(loadSpot('mon-a', s), { x: 304, y: 234 });
  assert.deepEqual(loadSpot('mon-b', s), { x: 10, y: 20 });
  saveSpot('mon-a', null, s);
  assert.equal(loadSpot('mon-a', s), null, 'a double click on the bar did not hand the placement back');
  assert.deepEqual(loadSpot('mon-b', s), { x: 10, y: 20 }, 'forgetting one monitor forgot another');
});

test('a spot at 0,0 is a spot: falsy is not absent', () => {
  const s = fakeStore();
  saveSpot('mon-a', { x: 0, y: 0 }, s);
  assert.deepEqual(loadSpot('mon-a', s), { x: 0, y: 0 });
});

test('what is not a spot is not read as one, and a broken store only forgets', () => {
  assert.deepEqual(readSpots({ a: { x: 1, y: 2 }, b: { x: 'no', y: 2 }, c: null, d: { x: Infinity, y: 0 }, e: 7 }), { a: { x: 1, y: 2 } });
  assert.deepEqual(readSpots(null), {});
  assert.deepEqual(readSpots('text'), {});
  assert.equal(loadSpot('mon-a', fakeStore({ 'wren.visual.spots': '{not json' })), null);
  assert.equal(loadSpot('mon-a', null), null);
  assert.equal(loadSpot('', fakeStore()), null, 'an unknown monitor was given a spot');
  const refuses = {
    getItem: () => '{}',
    setItem: () => {
      throw new Error('quota');
    },
  };
  assert.doesNotThrow(() => saveSpot('mon-a', { x: 1, y: 1 }, refuses));
                                                                        
  const broken = fakeStore({ 'wren.visual.spots': '{not json' });
  saveSpot('mon-a', { x: 5, y: 6 }, broken);
  assert.deepEqual(loadSpot('mon-a', broken), { x: 5, y: 6 }, 'an unreadable store stayed unreadable after a save');
});
