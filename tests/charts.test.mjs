                                                                                                                                                                      



import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { chart, draw } = await loadTogether({ chart: 'src/charts/chart.ts', draw: 'src/charts/draw.ts' });
const { validateChart, levelsOf, daysToGrid, RAMPS } = chart;
const { drawChart, toSvg } = draw;

const grid52 = () => {
  const values = [];
  for (let c = 0; c < 52; c++) for (let r = 0; r < 7; r++) values.push(c * 7 + r < 358 ? ((c * 7 + r) * 37) % 9 : null);
  return { kind: 'heatmap', title: 'Token activity', rows: 7, values, colLabels: [{ at: 0, text: 'Dec' }, { at: 5, text: 'Jan' }] };
};

test('a heatmap, a bar chart and a line chart in the shapes the model writes are accepted', () => {
  assert.ok(validateChart(grid52()).ok);
  assert.ok(validateChart({ kind: 'heatmap', days: { start: '2025-12-01', values: Array.from({ length: 330 }, (_, i) => i % 11) }, legend: true }).ok);
  assert.ok(validateChart({ kind: 'bars', title: 'Tokens by model', bars: [{ label: 'Opus', value: 4.2 }, { label: 'Sonnet', value: 9.1 }], unit: 'M', highlight: 1 }).ok);
  assert.ok(validateChart({ kind: 'line', x: ['Jun', 'Jul', 'Aug'], series: [{ name: 'Tokens', values: [1, null, 3] }] }).ok);
});

test('a malformed chart is refused with one counted reason per fault', () => {
  const cases = [
    ['no kind', { values: [1] }, 'chart.kind'],
    ['unknown field', { ...grid52(), script: 'x' }, 'chart.script'],
    ['both grid and days', { ...grid52(), days: { start: '2025-01-01', values: [1] } }, 'chart'],
    ['a value that is not a number', { kind: 'heatmap', rows: 7, values: [1, '2'] }, 'chart.values[1]'],
    ['a bar value that is not a number', { kind: 'bars', bars: [{ label: 'a', value: 'x' }] }, 'chart.bars[0].value'],
    ['bad date', { kind: 'heatmap', days: { start: '2025-13-40', values: [1] } }, 'chart.days.start'],
    ['too many cells', { kind: 'heatmap', rows: 7, values: new Array(1201).fill(1) }, 'chart.values'],
    ['ramp as CSS', { ...grid52(), ramp: ['url(x)', '#fff', '#fff', '#fff', '#fff'] }, 'chart.ramp'],
    ['highlight off the end', { kind: 'bars', bars: [{ label: 'a', value: 1 }], highlight: 3 }, 'chart.highlight'],
    ['series of the wrong length', { kind: 'line', x: ['a', 'b'], series: [{ name: 's', values: [1] }] }, 'chart.series[0].values'],
    ['label with a bidi override', { kind: 'bars', bars: [{ label: 'a‮', value: 1 }] }, 'chart.bars[0].label'],
  ];
  for (const [what, spec, path] of cases) {
    const r = validateChart(spec);
    assert.equal(r.ok, false, what);
    assert.equal(r.count, r.reasons.length, `${what}: counted`);
    assert.ok(r.reasons.some((x) => x.path === path), `${what}: reason at ${path}, got ${JSON.stringify(r.reasons)}`);
  }
});

test('steps: nothing is 0, the busiest is the top step, null stays a gap, equal values share a step', () => {
  assert.deepEqual(levelsOf([0, 1, 2, 3, 4], 5, 'linear'), [0, 1, 2, 3, 4]);
  const r = levelsOf([0, 5, 5, 10, 1000, null], 5, 'rank');
  assert.equal(r[0], 0);
  assert.equal(r[1], r[2]);
  assert.equal(r[4], 4);
  assert.equal(r[5], null);
                                                                        
  const lin = levelsOf([1, 2, 3, 4, 1000], 5, 'linear');
  const rank = levelsOf([1, 2, 3, 4, 1000], 5, 'rank');
  assert.equal(new Set(lin.slice(0, 4)).size, 1);
  assert.ok(new Set(rank.slice(0, 4)).size >= 3);
});

test('days become week columns with Sunday on top and every month named once, in order, apart', () => {
  const g = daysToGrid('2025-12-01', new Array(365).fill(1));
  assert.equal(g.rows, 7);
                                                                                  
  assert.equal(g.values[0], null);
  assert.equal(g.values[1], 1);
  assert.equal(g.cols, Math.ceil((1 + 365) / 7));
  assert.deepEqual(g.colLabels.map((l) => l.text), ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']);
  for (let i = 1; i < g.colLabels.length; i++) assert.ok(g.colLabels[i].at - g.colLabels[i - 1].at >= 3);
});

test('the dark heatmap is the real grid: 52 by 7, 12 px cells on a 14 px pitch, its five colours', () => {
  const d = drawChart(grid52(), { theme: 'dark' });
  assert.equal(d.grid.cols, 52);
  assert.equal(d.grid.rows, 7);
  assert.equal(d.grid.cell, 12);
  assert.equal(d.grid.pitch, 14);
  const cells = d.shapes.filter((s) => s.t === 'rect' && s.level !== undefined);
  assert.equal(cells.length, 358, 'one square per day, none for the days not come');
  const used = new Set(cells.map((s) => s.fill));
                                                                                              
                                                                
  for (const c of used) assert.ok(RAMPS.dark.accent.includes(c));
  assert.deepEqual(RAMPS.dark.violet, ['#5a5b5b', '#7443bc', '#be6bff', '#ff8fff', '#ffffff']);
                                                  
  const xs = [...new Set(cells.map((s) => s.x))].sort((a, b) => a - b);
  assert.equal(xs.length, 52);
  assert.ok(xs.every((x, i) => i === 0 || x - xs[i - 1] === 14));
                                                                      
  const lum = (h) => {
    const n = parseInt(h.slice(1), 16);
    return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  };
  const p = RAMPS.paper.violet.map(lum);
  for (let i = 1; i < p.length; i++) assert.ok(p[i] < p[i - 1], `paper step ${i} darker`);
});

test('a narrow card shrinks the cells to fit, never under 6 px', () => {
  const d = drawChart(grid52(), { theme: 'paper', maxWidth: 400 });
  assert.ok(d.width <= 400, `width ${d.width}`);
  assert.ok(d.grid.cell >= 6);
});

test('bars: one in the accent when one is highlighted; a line: one path per series', () => {
  const b = drawChart({ kind: 'bars', bars: [{ label: 'a', value: 1 }, { label: 'b', value: 3 }, { label: 'c', value: 2 }], highlight: 1 }, { theme: 'paper' });
  const rects = b.shapes.filter((s) => s.t === 'rect');
                                                                                     
  assert.equal(rects.filter((r) => r.fill === '#735700').length, 1);
  const tallest = rects.reduce((a, r) => (r.h > a.h ? r : a));
  assert.equal(tallest.fill, '#735700');
                                                                                     
  const plain = drawChart({ kind: 'bars', bars: [{ label: 'a', value: 1 }, { label: 'b', value: -5 }, { label: 'c', value: 2 }] }, { theme: 'dark' });
  const fills = plain.shapes.filter((s) => s.t === 'rect').map((r) => r.fill);
  assert.deepEqual(fills, ['#918f88', '#ffd426', '#918f88']);
                                            
  const faces = new Set(plain.shapes.filter((s) => s.t === 'text').map((s) => `${/^-?[\d.,]/.test(s.text) ? 'num' : 'word'}:${s.face}`));
  assert.deepEqual([...faces].sort(), ['num:mono', 'word:sans']);
  const l = drawChart({ kind: 'line', x: ['a', 'b', 'c', 'd'], series: [{ name: 's1', values: [1, 2, 3, 4] }, { name: 's2', values: [2, null, 1, 0] }] }, { theme: 'paper' });
  const paths = l.shapes.filter((s) => s.t === 'path' && s.sw >= 1.75);
  assert.equal(paths.length, 2);
                                                                            
  assert.equal((paths[1].d.match(/M/g) ?? []).length, 2);
                                                                                                
                                                                                               
  for (const theme of ['paper', 'dark']) {
    const four = drawChart({ kind: 'line', x: ['a', 'b', 'c'], series: [1, 2, 3, 4].map((k) => ({ name: `s${k}`, values: [k, k + 1, k] })) }, { theme });
    const lines = four.shapes.filter((s) => s.t === 'path' && s.sw >= 1.75);
    assert.equal(lines.length, 4);
    assert.deepEqual(lines.map((p) => p.dash ?? ''), ['', '', '6 4', '1.5 4'], theme);
    for (const p of lines.slice(1)) assert.ok(!['#2a5cc4', '#1b8446', '#5a94e8', '#3fb97f'].includes(p.stroke), `${theme} ${p.stroke}`);
    assert.equal(four.shapes.filter((s) => s.t === 'path' && s.sw < 1.75 && s.dash).length, 2, 'two dashed swatches');
    assert.match(toSvg(four), /stroke-dasharray="6 4"/);
  }
});

test('a grid can come as columns, and a column longer than rows is refused rather than shifting every cell after it', () => {
                                                                                      
  const cols = Array.from({ length: 52 }, (_, c) => Array.from({ length: 7 }, (_, r) => (c * 7 + r) % 5));
  cols[51] = [1, 2];
  const ok = validateChart({ kind: 'heatmap', rows: 7, cols: 52, values: cols, levels: 5, scale: 'linear' });
  assert.ok(ok.ok, JSON.stringify(!ok.ok && ok.reasons));
  const d = drawChart(ok.chart, { theme: 'dark' });
  assert.equal(d.grid.cols, 52);
  assert.equal(d.shapes.filter((s) => s.t === 'rect' && s.level !== undefined).length, 51 * 7 + 2, 'a short last column leaves gaps, not cells');
  const long = cols.map((c) => c.slice());
  long[3] = [...long[3], 4, 4];
  const bad = validateChart({ kind: 'heatmap', rows: 7, cols: 52, values: long });
  assert.equal(bad.ok, false);
  assert.ok(bad.reasons.some((r) => r.path === 'chart.values[3]'));
  const wrongCols = validateChart({ kind: 'heatmap', rows: 7, cols: 50, values: cols });
  assert.ok(!wrongCols.ok && wrongCols.reasons.some((r) => r.path === 'chart.cols'));
});

test('no text runs past the chart: a last month label ends at the grid, long titles and captions wrap', () => {
  const est = (s) => [...s.text].length * s.size * (s.weight ? 0.52 : 0.5);
  const inside = (d, what) => {
    for (const s of d.shapes.filter((x) => x.t === 'text')) {
      const left = s.anchor === 'end' ? s.x - est(s) : s.anchor === 'middle' ? s.x - est(s) / 2 : s.x;
      assert.ok(left >= -0.5 && left + est(s) <= d.width + 0.5, `${what}: "${s.text}" from ${left.toFixed(1)} to ${(left + est(s)).toFixed(1)} in ${d.width}`);
    }
  };
  const g = grid52();
  g.colLabels = [...g.colLabels, { at: 49, text: 'Oct' }, { at: 51, text: 'Nov' }];
  const d = drawChart(g, { theme: 'dark' });
  inside(d, 'token grid');
  assert.ok(d.shapes.some((s) => s.t === 'text' && s.text === 'Nov' && s.anchor === 'end'), 'Nov ends at the grid');
  const narrow = drawChart({ kind: 'heatmap', title: 'Meetings by weekday and hour over the last quarter', rows: 5, values: new Array(50).fill(1), caption: 'Meetings pile up at ten and two every day of the week, and Friday is the lightest' }, { theme: 'paper', maxWidth: 360 });
  inside(narrow, 'narrow grid');
  assert.ok(narrow.width <= 360);
  const b = drawChart({ kind: 'bars', title: 'A title long enough that it cannot possibly sit on one line of a card this narrow', bars: [{ label: 'a', value: 1 }], caption: 'And a caption that also goes on for long enough that it must wrap onto a second line at least' }, { maxWidth: 300 });
  inside(b, 'bars');
});

test('a line chart\'s axis runs on round steps', () => {
  const d = drawChart({ kind: 'line', x: ['Jan', 'Feb', 'Mar'], series: [{ name: 't', values: [-1, 17, 36] }], unit: 'C' }, { theme: 'paper' });
  const ticks = d.shapes.filter((s) => s.t === 'text' && s.anchor === 'end' && /C$/.test(s.text)).map((s) => s.text);
  assert.deepEqual(ticks, ['-10 C', '0 C', '10 C', '20 C', '30 C', '40 C']);
});

                                                                                                       
                                                                                     
const chicago = () => ({
  kind: 'heatmap',
  title: 'Chicago average daily high, C',
  rows: 2,
  cols: 12,
  values: [[-0.6, 1.2], [1.9, 0.4], [8.1, 9.0], [13.9, 14.4], [21.0, 20.2], [26.8, 27.1], [28.9, 29.3], [27.9, 28.1], [24.2, 24.9], [16.9, 17.6], [9.3, 8.4], [2.1, -1.4]],
  rowLabels: ['2022', '2023'],
  colLabels: [{ at: 0, text: 'Jan' }, { at: 6, text: 'Jul' }, { at: 11, text: 'Dec' }],
  legend: true,
});

test('a heat map with values under zero is accepted and coloured cool below zero, warm above', () => {
  assert.ok(validateChart(chicago()).ok, JSON.stringify(validateChart(chicago()).reasons));
  assert.deepEqual(chart.divergingOf([-10, -5, 0, 5, 10, null], 2), [-2, -1, 0, 1, 2, null]);
                                                             
  assert.deepEqual(chart.divergingOf([-3, 3, 30], 4), [-1, 1, 4]);
  for (const theme of ['paper', 'dark']) {
    const d = drawChart(chicago(), { theme });
                                                                             
    const ramp = chart.divergingRamp(chicago(), theme, 4);
    assert.equal(ramp.length, 9);
    const cells = d.shapes.filter((s) => s.t === 'rect' && s.level !== undefined && s.y < d.grid.y0 + d.grid.rows * d.grid.pitch);
    assert.equal(cells.length, 24, `${theme}: every month of both years is drawn`);
                                                                                             
    const at = (col, row) => cells.find((s) => s.x === d.grid.x0 + col * d.grid.pitch && s.y === d.grid.y0 + row * d.grid.pitch);
    assert.ok(at(0, 0).level < 4, `${theme}: Jan 2022 is on the cool side`);
    assert.equal(at(6, 1).level, 8, `${theme}: Jul 2023 is the warmest step`);
    assert.ok(at(11, 1).level < 4, `${theme}: Dec 2023 is on the cool side`);
                                                                                    
    assert.notEqual(at(1, 0).level, at(3, 0).level);
    assert.ok(ramp.slice(0, 4).every((c) => chart.DIVERGING[theme].cool.includes(c)) && ramp.slice(5).every((c) => chart.DIVERGING[theme].warm.includes(c)));
                                                                       
    const texts = d.shapes.filter((s) => s.t === 'text').map((s) => s.text);
    assert.ok(texts.includes('-29.3') && texts.includes('29.3'), `${theme}: legend ${texts.slice(-4)}`);
  }
                                                                        
  const counts = drawChart(grid52(), { theme: 'dark' });
  assert.ok(counts.shapes.some((s) => s.t === 'rect' && s.fill === RAMPS.dark.accent[4]));
});

test('bars under zero hang below a zero line, labels stay clear', () => {
  const spec = { kind: 'bars', title: 'Quarterly result, million US dollars', bars: [{ label: 'Q1', value: 12 }, { label: 'Q2', value: -8 }, { label: 'Q3', value: 3 }, { label: 'Q4', value: -15 }], unit: 'M' };
  assert.ok(validateChart(spec).ok);
  const d = drawChart(spec, { theme: 'paper' });
  const rects = d.shapes.filter((s) => s.t === 'rect');
  const zero = d.shapes.find((s) => s.t === 'path');
  const zy = Number(/M0 ([\d.]+)/.exec(zero.d)[1]);
  assert.ok(Math.abs(rects[0].y + rects[0].h - zy) < 0.6, 'a positive bar stands on the zero line');
  assert.ok(Math.abs(rects[1].y - zy) < 0.6 && rects[1].h > 0, 'a negative bar hangs from the zero line');
  assert.ok(rects[3].h > rects[1].h, 'the deeper loss is longer');
                                                              
  assert.ok(Math.abs(rects[3].h / rects[0].h - 15 / 12) < 0.02);
  const texts = d.shapes.filter((s) => s.t === 'text');
  const val = texts.find((s) => s.text === '-15 M');
  const lab = texts.find((s) => s.text === 'Q4');
  assert.ok(val.y > zy && val.y < lab.y - 12, `the value sits under its bar and above the label (${val.y}, ${lab.y})`);
  assert.ok(d.height >= lab.y, 'the label is inside the chart');
                                                                                          
  const plain = drawChart({ kind: 'bars', bars: [{ label: 'a', value: 1 }, { label: 'b', value: 2 }] });
  const pr = plain.shapes.filter((s) => s.t === 'rect');
  assert.ok(Math.abs(pr[0].y + pr[0].h - (pr[1].y + pr[1].h)) < 0.01);
                                                 
  const allNeg = drawChart({ kind: 'bars', bars: [{ label: 'a', value: -1 }, { label: 'b', value: -2 }] });
  const an = allNeg.shapes.filter((s) => s.t === 'rect');
  assert.ok(Math.abs(an[0].y - an[1].y) < 0.01 && an[1].h > an[0].h);
});

test('SVG text is escaped, so a label cannot become markup', () => {
  const spec = { kind: 'bars', title: '<script>alert(1)</script>', bars: [{ label: '"><img src=x onerror=y>', value: 1 }] };
  assert.ok(validateChart(spec).ok);
  const svg = toSvg(drawChart(spec));
  assert.equal(svg.includes('<script'), false);
  assert.equal(svg.includes('<img'), false);
  assert.ok(svg.includes('&lt;script&gt;'));
});
