                                                                       
  
                                         
  
                                                                                             
                                                                                                
                                                                                             
                                                                                             
                                 
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window ??= globalThis;
const { d } = await loadTogether({ d: 'shared/brain/directives.ts' });

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const highs = [-7.7, -2.3, 3.2, 11, 22, 23.7, 27, 25.6, 21.2, 13.4, 5.6, -1.9, -4.9, -1.2, 2.9, 12.8, 19.9, 24.1, 27, 25.3, 23.8, 14.6, 6.1, 0.4];
const series = highs.map((v, i) => `${2022 + Math.floor(i / 12)} ${months[i % 12]}=${v}`).join(', ');
const BRIEF = `heat map, Montreal average monthly daily high, degrees Celsius; ${series}`;

test('the brief keeps all 24 cells of a two-year monthly grid', () => {
  assert.ok(BRIEF.length > 200, `the fixture is ${BRIEF.length} characters, too short to prove anything`);
  const r = d.validateCard('VISUAL', BRIEF);
  assert.equal(r.dir?.type, 'visual');
  assert.equal(r.dir.brief, BRIEF, 'the brief was cut');
  assert.ok(r.dir.brief.includes('2023 Dec=0.4'), 'the last cell is missing');
});

test('through the answer stream, the parsed [VISUAL] carries the whole series', () => {
  const dirs = [];
  const s = new d.DirectiveStream((seg) => seg.type === 'dir' && dirs.push(seg.dir));
  const text = `Here is the heat map. [VISUAL:${BRIEF}] July was warmest in both years.`;
  for (let i = 0; i < text.length; i += 37) s.push(text.slice(i, i + 37));
  s.end();
  const v = dirs.find((x) => x.type === 'visual');
  assert.ok(v, 'no visual directive came through');
  assert.equal(v.brief, BRIEF);
});

test('a brief past the cap is cut at it, never refused', () => {
  const long = `chart, test; ${'x=1, '.repeat(400)}`;
  const r = d.validateCard('VISUAL', long);
  assert.equal(r.dir.brief.length, d.VISUAL_BRIEF_MAX);
});
