                                                                    
                                                                                                
                                                           
                                       
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { sp, cp, dr } = await loadTogether({ sp: 'src/scene3d/prompt.ts', cp: 'src/charts/prompt.ts', dr: 'src/charts/draw.ts' });
const { choseForm, choseScene, CHART_MARK, SCENE_MARK, FORM_RULE, SCENE_ROUTE_RULE } = sp;
const { readChartReply, CHART_FORMAT, CHART_HAND_FORMAT } = cp;

const line = { kind: 'line', title: 'Test series', x: ['2000', '2001', '2002'], series: [{ name: 'units', values: [1, 2.5, 2] }], caption: 'It rises, then dips.' };

test('the first line picks the form, and waits while it could still be a mark', () => {
  assert.equal(choseForm(`${CHART_MARK}\n{"kind":"bars"`), 'chart');
  assert.equal(choseForm(`  \n${CHART_MARK}{"kind":"bars"}`), 'chart', 'JSON on the mark line still counts');
  assert.equal(choseForm(`${SCENE_MARK}\n{"title":"x"}`), 'scene');
  assert.equal(choseForm('[SHEET:100,64]\n[BOX:'), 'card');
  assert.equal(choseForm('[CARD]\n'), 'card');
  assert.equal(choseForm('A dishwasher\n'), 'card');
  assert.equal(choseForm(''), null);
  for (const partial of ['[', '[C', '[CH', '[CHAR', '[S', '[SCENE']) assert.equal(choseForm(partial), null, partial);
  assert.equal(choseForm('[CA'), 'card', 'cannot become either mark');
  assert.equal(choseForm('[SH'), 'card');
                                                                      
  assert.equal(choseScene(`${CHART_MARK}\n{}`), false);
});

test('a chart reply is read the moment its object closes, not before', () => {
  const full = `${CHART_MARK}\n${JSON.stringify(line)}`;
  const cut = full.slice(0, full.length - 3);
  assert.deepEqual(readChartReply(cut), { done: false });
  const r = readChartReply(full);
  assert.equal(r.done, true);
  assert.equal(r.ok, true);
  assert.equal(r.chart.kind, 'line');
  assert.deepEqual(r.spec, line);
                                                                           
  const end = readChartReply(cut, true);
  assert.equal(end.done && !end.ok, true);
  assert.match(end.reasons[0].message, /ended before/);
});

test('braces inside strings, a code fence and stray words do not confuse the reader', () => {
  const tricky = { ...line, title: 'Costs {per year}', caption: 'A "quoted" } brace' };
  const r = readChartReply(`${CHART_MARK}\nHere it is:\n\`\`\`json\n${JSON.stringify(tricky)}\n\`\`\`\nDone.`);
  assert.equal(r.ok, true);
  assert.equal(r.chart.title, 'Costs {per year}');
  assert.equal(r.chart.caption, 'A "quoted" } brace');
});

test('a reply that is not a chart says why, and nothing is drawn from it', () => {
  const notJson = readChartReply(`${CHART_MARK}\n{"kind": bars}`);
  assert.equal(notJson.done && !notJson.ok, true);
  assert.match(notJson.reasons[0].message, /not JSON/);
  const wrong = readChartReply(`${CHART_MARK}\n{"kind":"pie","slices":[1,2]}`);
  assert.equal(wrong.done && !wrong.ok, true);
  const empty = readChartReply(`${CHART_MARK}\nNo figures were given.`, true);
  assert.equal(empty.done && !empty.ok, true);
  assert.deepEqual(readChartReply(`${CHART_MARK}\nNo figures`), { done: false }, 'still waiting while it streams');
});

test('a one-series line names what it measures over its axis; several are named in the legend', () => {
  const one = dr.drawChart({ kind: 'line', title: 'US GDP', x: ['2000', '2013', '2026'], series: [{ name: 'GDP, trillion US dollars', values: [10.2, 16.8, 30.1] }] }, { theme: 'paper' });
  const texts = one.shapes.filter((s) => s.t === 'text');
  const label = texts.find((s) => s.text === 'GDP, trillion US dollars');
  assert.ok(label, 'the series name is drawn');
  const ticks = texts.filter((s) => s.anchor === 'end' && /^\d/.test(s.text));
  assert.ok(ticks.every((t) => t.y > label.y + 4), 'above every tick, not on one');
  assert.ok(label.x >= 0 && label.x < 44, 'at the axis, inside the chart');
  const two = dr.drawChart({ kind: 'line', x: ['a', 'b'], series: [{ name: 'first', values: [1, 2] }, { name: 'second', values: [2, 1] }] }, { theme: 'paper' });
  assert.equal(two.shapes.filter((s) => s.t === 'text' && s.text === 'first').length, 1, 'once, in the legend');
});

test('the hand carries a rule with three forms and a page for the chart', () => {
  assert.ok(FORM_RULE.includes(CHART_MARK) && FORM_RULE.includes(SCENE_MARK));
  assert.match(FORM_RULE, /3D in words/);
  assert.match(FORM_RULE, /at most 20 bars/);
  assert.match(FORM_RULE, /real numbers/);
                                                              
  for (const example of ['heat pump', 'GDP', 'jet engine', 'Raspberry']) assert.equal(FORM_RULE.toLowerCase().includes(example.toLowerCase()), false, example);
                                                                        
  assert.ok(CHART_FORMAT.startsWith('You turn data into one chart, written as a single JSON object and nothing else: no prose, no code fence.\n\nPick the kind'));
  assert.ok(CHART_HAND_FORMAT.startsWith(`After ${CHART_MARK} on its own line`));
  assert.equal(CHART_HAND_FORMAT.slice(CHART_HAND_FORMAT.indexOf('Pick the kind')), CHART_FORMAT.slice(CHART_FORMAT.indexOf('Pick the kind')));
                                                       
  assert.equal(SCENE_ROUTE_RULE.includes(CHART_MARK), false);
});

test('the hand is shown a table grid\'s order with an example, and that numbers may be negative (CORE 01:31)', () => {
                                                                                                                                   

  assert.match(CHART_HAND_FORMAT, /"rows":2, "cols":12, "rowLabels":\["2022","2023"\]/);
  assert.match(CHART_HAND_FORMAT, /\[Jan 2022, Jan 2023\],\[Feb 2022, Feb 2023\]/);
  assert.match(CHART_HAND_FORMAT, /below zero too/);
  assert.match(CHART_HAND_FORMAT, /never a number you were not given/);
                                                                                
  assert.match(CHART_HAND_FORMAT, /Use every number you were handed, each in its own place: never drop one, and never write null for a value you have\./);
  assert.match(CHART_HAND_FORMAT, /values below zero allowed/);
  assert.equal(/0 or more/.test(CHART_HAND_FORMAT), false, 'the page still says 0 or more somewhere');
                                                                 
  const ex = { kind: 'heatmap', rows: 2, cols: 3, values: [[-0.6, 1.2], [1.9, 0.4], [8.1, 9.0]], rowLabels: ['2022', '2023'] };
  assert.ok(readChartReply(`${CHART_MARK}\n${JSON.stringify(ex)}`).ok);
});
