                                                                                                          
                                                                                               
                                                                                               
                                                                                           
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/scene3d/prompt.ts', import.meta.url), 'utf8');
const page = src.slice(src.indexOf('export const SCENE3D_FORMAT'), src.indexOf('export const SCENE_MARK'));

test('the 3D page no longer tells the model to prefer few parts', () => {
  assert.ok(page.length > 1000);
  assert.doesNotMatch(page, /prefer a few/i);
  assert.match(page, /well shaped never means few/);
});

test('pills hold still while a part moves under them, laid out again when the view changes (gate b105 R3)', () => {
  const r = readFileSync(new URL('../src/scene3d/render.ts', import.meta.url), 'utf8');
                                                                                              
  assert.match(r, /placed = holdPills\(userView, placed\);/);
  assert.doesNotMatch(r, /holdPills\(pose,/);
  const view = r.slice(r.indexOf('const userView ='), r.indexOf('placed = holdPills(userView'));
  assert.match(view, /dragAz/);
  assert.match(view, /userZoom/);
  assert.doesNotMatch(view, /sway/);
                                                                        
  const body = r.slice(r.indexOf('function holdPills'), r.indexOf('function draw('));
  assert.match(body, /holdLayout\(held, key, fresh\.outs, HOLD_REACH\)/);
});

test('the 3D page asks for at least 20 part lines and no plan before them', () => {
  assert.match(page, /fewer than 20 part lines is wrong/);
                                                                                       
                                                                                                           
  assert.doesNotMatch(page, /list to yourself/);
  assert.match(page, /Write no list or plan before the parts/);
                                                                                                 
                                                                                            
                                                         
  assert.doesNotMatch(page, /from its first line/);
  assert.match(page, /after the \[SCENE3D\] line come the JSON Lines/);
});
