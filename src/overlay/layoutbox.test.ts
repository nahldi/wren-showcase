                                                      
                                                                                    
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./layoutbox');
const { layoutBox } = (await import(new URL('./layoutbox.ts', import.meta.url).href)) as Mod;

test("the bubble's box is its layout box, whatever scale it is drawn at", () => {
                                                                                                                       

  const root = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const el = { offsetLeft: 976, offsetTop: 401, offsetWidth: 420, offsetHeight: 466, offsetParent: root };
  assert.deepEqual(layoutBox(el), { left: 976, top: 401, width: 420, height: 466 });
});

test('the offset parent is counted, and no element is no box', () => {
  const parent = { getBoundingClientRect: () => ({ left: 1920, top: 12 }) };
  assert.deepEqual(layoutBox({ offsetLeft: 10, offsetTop: 20, offsetWidth: 30, offsetHeight: 40, offsetParent: parent }), { left: 1930, top: 32, width: 30, height: 40 });
  assert.deepEqual(layoutBox({ offsetLeft: 10, offsetTop: 20, offsetWidth: 30, offsetHeight: 40, offsetParent: null }), { left: 10, top: 20, width: 30, height: 40 });
  assert.equal(layoutBox(null), null);
});
