                                                                                     
                                                 
  
                                        
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn, prompt } = await loadTogether({ turn: 'shared/brain/turn.ts', prompt: 'shared/brain/prompt.ts' });

test('the first line picks the chart, and waits while it could still be the mark', () => {
  assert.equal(turn.choseChart('[CH'), null);
  assert.equal(turn.choseChart('[CHART]'), true);
  assert.equal(turn.choseChart('\n[CHART]\n{"kind"'), true);
  assert.equal(turn.choseChart('[SCENE3D]\n'), false);
  assert.equal(turn.choseChart('[SHEET:auto:Steps]'), false);
  assert.equal(turn.choseChart(''), null);
});

test('a chart object validates whole or is refused', () => {
  const bars = { kind: 'bars', title: 'Five largest cities, millions', bars: [{ label: 'New York', value: 8.8 }, { label: 'Los Angeles', value: 3.9 }] };
  assert.deepEqual(turn.chartSpec(`\n${JSON.stringify(bars)}\n`), bars);
  assert.deepEqual(turn.chartSpec('```json\n' + JSON.stringify(bars) + '\n```'), bars, 'a fence around it was not tolerated');
  assert.equal(turn.chartSpec('{"kind":"bars","title":"x","bars":[]}'), null, 'an empty chart was drawn');
  assert.equal(turn.chartSpec('{"kind":"bars", "title":'), null, 'half an object was drawn');
  assert.equal(turn.chartTitle(bars), 'Five largest cities, millions');
});

test('a unit too long for the chart is dropped, not the chart (build 75, the gas price line)', () => {
  const line = { kind: 'line', title: 'US gasoline price', x: ['2010', '2011'], series: [{ name: 'Price, US dollars per gallon', values: [2.8, 3.5] }], unit: 'US dollars per gallon' };
  const got = turn.chartSpec(JSON.stringify(line));
  assert.ok(got, 'the chart was refused for its unit');
  assert.equal(got.unit, undefined);
  assert.equal(got.series[0].values[1], 3.5);
  assert.match(turn.chartWhyNot('{"kind":"pie"}'), /kind must be/);
});

test('only the first whole object is the chart: a brace in a later sentence does not refuse it', () => {
  const bars = { kind: 'bars', title: 'Say "{hi}" here', bars: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] };
  const got = turn.chartSpec(`${JSON.stringify(bars)}\nNote: values are {approximate}.`);
  assert.deepEqual(got, bars);
  assert.equal(turn.firstObject('{"a":"}"} tail }'), '{"a":"}"}');
  assert.equal(turn.firstObject('{"a":1'), '');
});

test('the hand is taught the chart form, ahead of the scene rule', () => {
  const p = prompt.drawingHandPrompt();
  assert.ok(p.indexOf('[CHART]') >= 0 && p.indexOf('[CHART]') < p.indexOf('Choose the form before you draw'), 'the chart rule does not come first');
  assert.match(p, /## The chart format/);
  assert.match(p, /more than 20 values/);
});
