                                                                                        
  
                                    
  
                                                                                                                     
                                                                                           
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

installCore();
const { turn, store } = await loadTogether({ turn: 'shared/brain/turn.ts', store: 'shared/brain/store.ts' });
await store.start();

test('a kept card is drawn again as marks only', async () => {
  const seen = [];
  const offInk = turn.on('ink', (i) => seen.push(i.kind));
  const offPartial = turn.on('partial', (t) => seen.push(`partial:${JSON.stringify(t)}`));
  const offState = turn.on('state', (s) => seen.push(`state:${s}`));
  await turn.redrawCard('[SHEET:100,65:Five largest US cities]\n[GRAPH:bar:0,0,100,100:Residents:New York=8804190,Los Angeles=3898747]\n[SHEET:close]');
  for (const off of [offInk, offPartial, offState]) if (typeof off === 'function') off();
  assert.deepEqual(seen, ['clear', 'sheet', 'graph', 'sheetClose']);
});
