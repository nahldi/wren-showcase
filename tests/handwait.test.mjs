                                                                                                                
  
                                      
  
                                                                                                             
                                                                                                   
                                                                                   
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });
const overdue = turn.handOverdue;

test('a hand that has written nothing gets 30 s', () => {
  assert.equal(overdue(25_400, null), null);
  assert.match(overdue(30_000, null), /no script within 30000 ms/);
});

test('a hand that is writing is kept past the old 20 s limit', () => {
  assert.equal(overdue(37_100, 200), null);
});

test('a hand that stops writing is let go after 10 s of quiet', () => {
  assert.match(overdue(40_000, 10_000), /stopped for 10000 ms/);
});

test('a plan-route hand gets 90 s to its first line and says "Still drawing" from 30 s', () => {
  assert.equal(overdue(45_000, null, true), null, 'a plan hand was given up at 45 s');
  assert.match(overdue(90_000, null, true), /no script within 90000 ms/);
  assert.equal(overdue(120_000, 300, true), null, 'a plan hand still writing was cut before 150 s');
  assert.match(overdue(150_000, 300, true), /not finished within 150000 ms/);
  assert.equal(turn.handStillDrawing(29_000, null, true), false);
  assert.equal(turn.handStillDrawing(30_000, null, true), true);
  assert.equal(turn.handStillDrawing(30_000, null, false), false, 'the key route said Still drawing');
  assert.equal(turn.handStillDrawing(40_000, 100, true), false, 'Still drawing kept after the hand wrote');
});

test('the drawing hand asks for Fast only when the Drawing job does (PANEL 21:59)', () => {
  const def = { id: 'claude-plan', suggested: [{ id: 'claude-opus-5-5', efforts: ['low', 'medium', 'high'] }], efforts: ['low', 'medium', 'high'] };
  const prov = { def };
  const turnChoice = { provider: 'claude-plan', model: 'claude-opus-5-5', def, speed: 'fast' };
                                                                     
  const route = turn.drawingHandRoute(turnChoice, prov);
  assert.equal(route.speed, undefined, 'the drawing took the Answers job\'s Fast switch');
});

test('a stored scene is named by its own title line (PANEL 20:27)', () => {
  assert.equal(turn.sceneTitle('{"title":"Heat pump moves heat"}\n{"view":{"azimuth":-20}}'), 'Heat pump moves heat');
  assert.equal(turn.sceneTitle('\n{"view":{}}\n{"part":{"id":"a"}}'), '');
});

test('a card the answer drew itself is cut out of its text whole', () => {
  const raw = 'New York leads. [SHEET:auto:Five largest cities]\n[NODE:ny:New York 8.8M]\n[SHEET:close] Los Angeles is second.';
  assert.equal(turn.ownCardScript(raw), '[SHEET:auto:Five largest cities]\n[NODE:ny:New York 8.8M]\n[SHEET:close]');
  assert.equal(turn.ownCardScript('[SHEET:auto:Steps]\n[NODE:a:One]'), '[SHEET:auto:Steps]\n[NODE:a:One]');
  assert.equal(turn.ownCardScript('No card here.'), '');
});

test('no hand runs past 75 s', () => {
  assert.match(overdue(75_000, 100), /not finished within 75000 ms/);
});
