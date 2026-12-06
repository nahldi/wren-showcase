                                                                   
  
                                            















import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, errlog, cardnames, directives, prompt } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  errlog: 'shared/brain/errlog.ts',
  cardnames: 'shared/brain/cardnames.ts',
  directives: 'shared/brain/directives.ts',
  prompt: 'shared/brain/prompt.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const QUESTION = 'Draw me a card of how an F-35 hovers: where its lift comes from.';
const FAN = '[SHAPE:circle:32,12,8]';
const b46 = (fan = FAN) => [
  'Here is the F-35B seen from the side. [SHEET:100,70:Three jets lift the F-35B]',
  'The body is a long shape with the nose on the left. [SHAPE:ellipse:22,26,60,16] [TEXT:44,30:Body]',
  "The engine's exhaust is turned straight down. [SHAPE:rect:56,44,8,8:Rear nozzle] [LINE:60,52>60,66:Hot gas]",
  `A shaft drives a fan near the nose. ${fan} [TEXT:12,6:Lift fan] [LINE:36,12>36,4:Fan air]`,
  'Two small nozzles blow down under the wings. [SHAPE:rect:42,44,6,8] [TEXT:6,56:Roll jets] [LINE:45,52>45,62:Roll jet]',
  'All the push is downward thrust, with no wing lift. [TEXT:4,88:Thrust must exceed weight to hover] [SHEET:close]',
];

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const stream = (lines, gap = 40) => [
  [100, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
  ...lines.map((line, i) => [200 + i * gap, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${line}\n` } })]),
  [200 + lines.length * gap + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 335 } })],
];
const answer = stream(['Only the F-35B can hover, and its lift comes from three downward thrust sources working together.']);

async function draw(question, lines, gap) {
  core.script = (body) => (isHand(body) ? stream(lines, gap) : answer);
  const inks = [];
  const t0 = performance.now();
  const off = turn.on('ink', (i) => inks.push({ ...i, at: performance.now() - t0 }));
  turn.closeChat();
                                                                                        
  const since = Date.now();
  try {
    await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    off();
  }
  return { inks, failures: errlog.recentFailures().filter((f) => f.at >= since) };
}

const PART_NAMES = ['Body', 'Lift fan', 'Roll jets', 'Rear nozzle'];
const freeTexts = (inks) => inks.filter((i) => i.kind === 'text').map((i) => i.text);
const shapeAt = (inks, x, y) => inks.find((i) => i.kind === 'shape' && i.x === x && i.y === y);

test('M32: the build 46 F-35 script reaches the overlay with every part named in its part', async () => {
  const lines = b46();
  console.log(`script ${lines.join('\n').length + 1} chars (the hand wrote 626)`);
  const { inks, failures } = await draw(QUESTION, lines);
  assert.deepEqual(inks.filter((i) => i.kind === 'miss'), [], 'a mark was refused');
                                                                                
  const texts = freeTexts(inks);
  for (const name of PART_NAMES) assert.ok(!texts.includes(name), `"${name}" was drawn as free text: ${JSON.stringify(texts)}`);
  assert.deepEqual(texts, ['Thrust must exceed weight to hover']);
                                                                                      
  assert.equal(shapeAt(inks, 22, 26)?.label, 'Body');
  assert.equal(shapeAt(inks, 56, 44)?.label, 'Rear nozzle');
  assert.equal(shapeAt(inks, 32, 12)?.label, 'Lift fan');
  assert.equal(shapeAt(inks, 42, 44)?.label, 'Roll jets', 'the roll jet box was left empty');
                                                                                                                 
                                                                 
  assert.deepEqual(
    inks.filter((i) => i.kind === 'line').map(({ x1, y1, x2, y2, label }) => [x1, y1, x2, y2, label]),
    [
      [60, 52, 60, 66, 'Hot gas'],
      [36, 12, 36, 4, 'Fan air'],
      [45, 52, 45, 62, ''],
    ],
  );
  const row = failures.find((f) => f.what === 'visual named a part away from it');
  assert.ok(row, `no log row for the names: ${JSON.stringify(failures.map((f) => f.what))}`);
  assert.match(row.reason, /"Roll jets" into its part/);
});

test('M32: with the lift fan refused, its name is left out rather than drawn across the card', async () => {
  const { inks, failures } = await draw(QUESTION, b46('[SHAPE:fan:32,12,8,8]'));
  const texts = freeTexts(inks);
  assert.ok(!texts.includes('Lift fan'), `"Lift fan" was drawn with no fan: ${JSON.stringify(texts)}`);
  assert.equal(shapeAt(inks, 42, 44)?.label, 'Roll jets');
  assert.equal(inks.filter((i) => i.kind === 'miss').length, 1);
                                                                                       
  const refused = failures.find((f) => f.what === 'rejected shape directive in a drawing');
  assert.match(refused?.reason ?? '', /invalid arguments: \[SHAPE:fan:32,12,8,8\]/);
  assert.match(failures.find((f) => f.what === 'visual named a part away from it')?.reason ?? '', /"Lift fan" dropped/);
});

test("M32: a line's marks go when the line ends, not when the card closes", async () => {
                                                                                           
  const { inks } = await draw(QUESTION, b46(), 250);
  const body = inks.find((i) => i.kind === 'shape' && i.label === 'Body');
  const close = inks.find((i) => i.kind === 'sheetClose');
  assert.ok(body && close);
  assert.ok(close.at - body.at > 700, `the body waited for the close: drawn at ${Math.round(body.at)} ms, close at ${Math.round(close.at)} ms`);
});

test('M32: heads, a text flow and the takeaway stay where they were written', async () => {
  const { inks } = await draw('Draw me a card explaining what an input and its target are.', [
    'Make a question and its answer [SHEET:100,64:Make a question and its answer]',
    'The input, the known answer [TEXT:6,6:Input] [TEXT:62,6:Target]',
    'One number in, the next out [SHAPE:rect:6,18,32,14:18] [LINE:40,25>60,25] [SHAPE:rect:62,18,32,14:47]',
    'The model guesses and learns [SHAPE:circle:6,62,4,4] [SHAPE:circle:14,60,4,4] [SHAPE:circle:14,68,4,4] [LINE:10,64>14,62:-] [LINE:10,64>14,70:-] [TEXT:22,64:Guess, Compare, Adjust]',
    'Every row is practice [TEXT:6,88:Thrust wins]',
    '[SHEET:close]',
  ]);
  assert.deepEqual(freeTexts(inks), ['Input', 'Target', 'Guess, Compare, Adjust', 'Thrust wins']);
  assert.ok(inks.filter((i) => i.kind === 'shape' && i.shape === 'ellipse').every((c) => c.label === ''), 'a picture took a label');
});

test('M32 rules: a short takeaway under an arrow of the same word is the takeaway, not a name', () => {
  const before = { shapes: [P('[SHAPE:ellipse:20,30,60,14:Body]')], lines: [P('[LINE:50,44>50,70:Thrust]')] };
  const out = fit(['[TEXT:4,88:Thrust wins]'], before);
  assert.deepEqual(kinds(out), ['text Thrust wins']);
});

                                                 
const P = directives.parseDirective;
const fit = (marks, before = cardnames.emptyParts(), refused = false) => cardnames.fitNames(marks.map(P), before, refused);
const kinds = (out) => out.marks.map((d) => (d.type === 'text' ? `text ${d.text}` : `${d.type} ${d.label ?? ''}`.trim()));

test('M32 rules: a name beside its part with no arrow goes into it', () => {
  const out = fit(['[SHAPE:ellipse:24,18,10,6]', '[TEXT:8,10:Cockpit]']);
  assert.deepEqual(kinds(out), ['shape Cockpit']);
  assert.deepEqual(out.moved, ['Cockpit']);
});

test("M32 rules: a name that repeats a part's label is dropped", () => {
  const before = { shapes: [P('[SHAPE:rect:56,44,8,8:Rear nozzle]')], lines: [] };
  const out = fit(['[LINE:60,52>60,66:Hot gas]', '[TEXT:70,40:Nozzle]'], before);
  assert.deepEqual(kinds(out), ['line Hot gas']);
  assert.deepEqual(out.dropped, ['Nozzle']);
});

test("M32 rules: a force's word beside its bare arrow becomes the arrow's label", () => {
  const out = fit(['[LINE:50,60>50,90]', '[TEXT:54,74:Weight]']);
  assert.deepEqual(kinds(out), ['line Weight']);
});

test('M32 rules: a name over the body it sits on goes to its own part, not the body', () => {
  const before = { shapes: [P('[SHAPE:ellipse:10,30,80,20:Body]')], lines: [] };
  const out = fit(['[SHAPE:rect:40,34,8,8]', '[TEXT:30,36:Engine]'], before);
  assert.deepEqual(kinds(out), ['shape Engine']);
});

test("M32 rules: a name that shares an arrow's word goes to the part at the arrow's foot, or nowhere", () => {
                                                                                  
  const out = fit(['[SHAPE:rect:20,44,6,8]', '[SHAPE:rect:42,44,6,8]', '[LINE:45,52>45,62:Roll jet]', '[TEXT:6,56:Roll jets]']);
  assert.deepEqual(kinds(out), ['shape', 'shape Roll jets', 'line']);
  assert.deepEqual(out.cleared, ['Roll jet']);
                                                                                     
  const bare = fit(['[LINE:36,12>36,4:Fan air]', '[TEXT:12,6:Lift fan]']);
  assert.deepEqual(kinds(bare), ['line Fan air']);
  assert.deepEqual(bare.dropped, ['Lift fan']);
});

test("M32 rules: a name on a line whose shape was refused goes with it", () => {
  const before = { shapes: [P('[SHAPE:ellipse:22,26,60,16:Body]')], lines: [] };
  assert.deepEqual(kinds(fit(['[TEXT:12,6:Lift fan]'], before, true)), []);
  assert.deepEqual(kinds(fit(['[TEXT:12,6:Lift fan]'], before, false)), ['text Lift fan']);
});

test('M32: a script that ends on a mark, with no close and no last line end, still draws it', async () => {
  const lines = b46().slice(0, 5);
  lines[4] = 'Two small nozzles blow down under the wings. [SHAPE:rect:42,44,6,8] [TEXT:6,56:Roll jets] [LINE:45,52>45,62:Roll jet]';
  core.script = (body) => (isHand(body) ? stream(lines).map(([ms, f], i, all) => (i === all.length - 2 ? [ms, f.replace('Roll jet]\\n', 'Roll jet]')] : [ms, f])) : answer);
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  try {
    await turn.runTurn({ kind: 'typed', text: QUESTION });
  } finally {
    off();
  }
  const last = inks.findLast((i) => i.kind === 'line');
  assert.deepEqual([last?.x1, last?.y1], [45, 52], 'the last line of marks was never drawn');
  assert.equal(shapeAt(inks, 42, 44)?.label, 'Roll jets');
  assert.equal(inks.at(-1)?.kind, 'sheetClose');
});

test('M32 rules: what is not a name is never touched', () => {
  for (const t of ['Thrust must exceed weight to hover', 'Guess → Compare → Adjust', 'Guess, Compare, Adjust', '18, 47', 'Lift equals weight.']) {
    assert.equal(cardnames.isPartName(t), false, t);
  }
  for (const t of ['Lift fan', 'Roll jets', 'Body', 'Rear nozzle']) assert.equal(cardnames.isPartName(t), true, t);
});

test('M32 parser: a circle takes one size, and a label after a comma is still its label', () => {
  assert.deepEqual(P('[SHAPE:circle:32,12,8]'), { type: 'shape', shape: 'ellipse', x: 32, y: 12, w: 8, h: 8, label: '', round: true });
  assert.deepEqual(P('[SHAPE:rect:30,14,12,8,Lift fan]'), { type: 'shape', shape: 'rect', x: 30, y: 14, w: 12, h: 8, label: 'Lift fan' });
  assert.deepEqual(P('[SHAPE:rect:56,44,8,8:Rear nozzle]'), { type: 'shape', shape: 'rect', x: 56, y: 44, w: 8, h: 8, label: 'Rear nozzle' });
                                         
  assert.equal(P('[SHAPE:rect:30,14,12]'), null);
});

test("M32: the hand is asked for a part's name in its own label, never as a text beside it", () => {
  const p = prompt.drawingHandPrompt();
  assert.doesNotMatch(p, /part names as \[TEXT\]/);
  assert.match(p, /A part's name is its own label/);
                                                                                             
  assert.match(p, /the shapes with no labels/);
  assert.match(p, /then one line that names the parts, a \[CALLOUT\] on each/);
  assert.match(p, /The only \[TEXT\] on a side view is the takeaway/);
  assert.match(p, /never the name of a shape or a line/);
});
