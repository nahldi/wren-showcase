                                                            
  
                                              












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
const { DirectiveStream, parseDirective, CALLOUT_OFF_CARD, isMark, isSheetMark, isPlacedMark } = directives;

const QUESTION = 'Draw me a card of how an F-35 hovers: where its lift comes from.';
const OPEN = 'Here is the F-35B seen from the side. [SHEET:100,70:Three jets lift the F-35B]';
const TAKEAWAY = 'All the push is downward thrust. [TEXT:4,88:Thrust must exceed weight to hover]';
                                                                                                
const CALLOUTS = [
  [27, 33, 'Cockpit'],
  [36, 17.7, 'Lift fan'],
  [45, 48, 'Roll jets'],
  [60, 48, 'Swivel nozzle'],
  [74, 34, 'Main engine'],
];
const callout = ([x, y, label]) => `[CALLOUT:${x},${y}:${label}]`;

                                                                                             
const SIDE = [
  OPEN,
  'The body is a long shape, nose on the left. [SHAPE:ellipse:22,26,60,16]',
  'A shaft drives a fan near the nose. [SHAPE:circle:32,12,8] [LINE:36,12>36,4:Fan air]',
  'Two small nozzles blow down under the wings. [SHAPE:rect:42,44,6,8] [LINE:45,52>45,62]',
  "The engine's exhaust swivels straight down. [SHAPE:rect:56,44,8,8] [LINE:60,52>60,66:Hot gas]",
  `Each part, named where it is. ${CALLOUTS.map(callout).join(' ')}`,
  `${TAKEAWAY} [SHEET:close]`,
];

                                                                                               
                                                                                             
const FIRST = [
  OPEN,
  `The body, with the cockpit at the nose. [SHAPE:ellipse:22,26,60,16] ${callout(CALLOUTS[0])}`,
  `A shaft drives the lift fan. [SHAPE:circle:32,12,8] ${callout(CALLOUTS[1])} [LINE:36,12>36,4:Fan air]`,
  `Roll jets blow down under the wings. ${callout(CALLOUTS[2])} [SHAPE:rect:42,44,6,8] [LINE:45,52>45,62]`,
  `The swivel nozzle turns the exhaust down. [SHAPE:rect:56,44,8,8] ${callout(CALLOUTS[3])} [LINE:60,52>60,66:Hot gas] ${callout(CALLOUTS[4])}`,
  `${TAKEAWAY} [SHEET:close]`,
];

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const stream = (lines, gap = 40) => [
  [100, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
  ...lines.map((line, i) => [200 + i * gap, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${line}\n` } })]),
  [200 + lines.length * gap + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 335 } })],
];
const answer = stream(['Only the F-35B can hover, and its lift comes from three downward thrust sources working together.']);

async function draw(lines, gap, question = QUESTION) {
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

const pills = (inks) => inks.filter((i) => i.kind === 'sheetCallout').map(({ x, y, label }) => [x, y, label]);
const drawnParts = (inks) => inks.filter((i) => i.kind === 'shape' || i.kind === 'line');

                                                                                 

                                                                                              
function drawing(text, n = 4) {
  const dirs = [];
  const refused = [];
  let words = '';
  const ds = new DirectiveStream(
    (s) => (s.type === 'text' ? (words += s.text) : dirs.push(s.dir)),
    (tag, reason, raw) => refused.push({ tag, reason, raw }),
    { mode: 'drawing' },
  );
  for (let i = 0; i < text.length; i += n) ds.push(text.slice(i, i + n));
  ds.end();
  return { dirs, refused, words };
}

test('M34: in a drawing [CALLOUT] is a sheetCallout at the written card point, at any chunk size', () => {
  const line = 'Roll jets blow down under the wings. [SHAPE:rect:42,44,6,8] [CALLOUT:45,48:Roll jets]\n';
  for (const n of [1, 3, 7, 200]) {
    const { dirs, refused, words } = drawing(line, n);
    assert.deepEqual(refused, [], `chunk ${n}`);
    assert.deepEqual(dirs.at(-1), { type: 'sheetCallout', x: 45, y: 48, label: 'Roll jets' }, `chunk ${n}`);
    assert.equal(words.replace(/\s+/g, ' ').trim(), 'Roll jets blow down under the wings.');
  }
                                                                                                    
                                                               
  assert.deepEqual(drawing('[CALLOUT:36,17.7:Lift fan]').dirs, [{ type: 'sheetCallout', x: 36, y: 17.7, label: 'Lift fan' }]);
  assert.deepEqual(drawing('[CALLOUT:60,48,Swivel nozzle]').dirs, [{ type: 'sheetCallout', x: 60, y: 48, label: 'Swivel nozzle' }]);
  assert.deepEqual(drawing('[CALLOUT:60,48:Downturned exhaust nozzle at the tail]').dirs[0].label, 'Downturned exhaust');
  const c = drawing('[CALLOUT:1,1:x]').dirs[0];
  assert.equal(isMark(c), true, 'the claims ledger counts it as a mark');
  assert.equal(isSheetMark(c) && isPlacedMark(c), true, 'a mark of a placed card');
});

test('M34: a drawing callout with a screen place or a point off the card is refused, and said', () => {
  for (const raw of ['[CALLOUT:#12:Camera]', '[CALLOUT:45,48:Roll jets:screen2]', '[CALLOUT:120,48:Roll jets]', '[CALLOUT:45,-2:Roll jets]']) {
    const { dirs, refused, words } = drawing(`Here. ${raw} Then.`);
    assert.deepEqual(dirs, [], raw);
    assert.deepEqual(refused, [{ tag: 'callout', reason: CALLOUT_OFF_CARD, raw }], raw);
    assert.equal(words.replace(/\s+/g, ' ').trim(), 'Here. Then.', `${raw} left words behind`);
  }
                                                           
  assert.deepEqual(parseDirective('[CALLOUT:640,300:Lift fan]'), { type: 'callout', target: { kind: 'xy', x: 640, y: 300 }, label: 'Lift fan' });
  const dirs = [];
  const ds = new DirectiveStream((s) => s.type === 'dir' && dirs.push(s.dir));
  ds.push('The fan [CALLOUT:640,300:Lift fan] pushes.');
  ds.end();
  assert.equal(dirs[0].type, 'callout');
});

                                                                            

test("M34: CORE's side-view card reaches the overlay with its five callouts in card units", async () => {
  const { inks, failures } = await draw(SIDE);
  assert.deepEqual(inks.filter((i) => i.kind === 'miss'), [], 'a mark was refused');
  assert.equal(inks.filter((i) => i.kind === 'callout').length, 0, 'a card callout went to the screen');
  assert.deepEqual(pills(inks), CALLOUTS);
  for (const p of inks.filter((i) => i.kind === 'sheetCallout')) assert.equal(typeof p.id, 'string');
                                                                                          
  assert.ok(inks.filter((i) => i.kind === 'shape').every((s) => s.label === ''), 'a part was named twice');
  assert.deepEqual(inks.filter((i) => i.kind === 'text').map((t) => t.text), ['Thrust must exceed weight to hover']);
                                                                                             
  assert.equal(inks.find((i) => i.kind === 'shape' && i.x === 32)?.h, 11.4);
  assert.deepEqual(
    inks.filter((i) => i.kind === 'line').map(({ x1, y1, x2, y2, label }) => [x1, y1, x2, y2, label]),
    [
      [36, 12, 36, 4, 'Fan air'],
      [45, 52, 45, 62, ''],
      [60, 52, 60, 66, 'Hot gas'],
    ],
  );
  assert.equal(failures.find((f) => f.what === 'visual named a part away from it'), undefined, 'nothing needed moving');
});

test('M34: every callout goes after every part and arrow of its card, in the order written, before the close', async () => {
  for (const [name, lines] of [
    ['as the prompt asks', SIDE],
    ['each on its own line, before the arrow round it', FIRST],
  ]) {
    const { inks } = await draw(lines);
    const order = inks.map((i) => i.kind);
    const lastPart = order.findLastIndex((k) => k === 'shape' || k === 'line');
    const firstPill = order.indexOf('sheetCallout');
    const close = order.indexOf('sheetClose');
    assert.ok(firstPill > lastPart, `${name}: a callout came before a part or an arrow: ${order.join(' ')}`);
    assert.ok(order.lastIndexOf('sheetCallout') < close, `${name}: a callout came after the close: ${order.join(' ')}`);
    assert.deepEqual(pills(inks), CALLOUTS, `${name}: the callouts are not the ones written, in order`);
    assert.equal(inks.filter((i) => i.kind === 'miss').length, 0, name);
  }
});

test('M34: the parts still draw line by line; only the callouts wait for the close', async () => {
                                                                                               
  const { inks } = await draw(FIRST, 250);
  const body = inks.find((i) => i.kind === 'shape' && i.x === 22);
  const close = inks.find((i) => i.kind === 'sheetClose');
  const cockpit = inks.find((i) => i.kind === 'sheetCallout' && i.label === 'Cockpit');
  assert.ok(body && close && cockpit);
  assert.ok(close.at - body.at > 700, `the body waited: drawn at ${Math.round(body.at)} ms, close at ${Math.round(close.at)} ms`);
  assert.ok(cockpit.at >= drawnParts(inks).at(-1).at, 'the cockpit callout went before the last arrow');
});

test('M34: a script that ends with its card open still draws its callouts, then the close', async () => {
  const { inks } = await draw([...SIDE.slice(0, -1), TAKEAWAY]);
  assert.deepEqual(pills(inks), CALLOUTS);
  assert.equal(inks.at(-1)?.kind, 'sheetClose');
  assert.ok(inks.findIndex((i) => i.kind === 'sheetCallout') > inks.findLastIndex((i) => i.kind === 'shape' || i.kind === 'line'));
});

test('M34: a callout on a card that lays itself out is a miss, never drawn', async () => {
  const { inks, failures } = await draw(
    ['A request asks the cache first. [SHEET:auto:A cache answers first]', 'The request, then the cache. [NODE:req:Request] [NODE:cache:Cache] [EDGE:req>cache]', 'The cache is the shortcut. [CALLOUT:50,50:Cache] [SHEET:close]'],
    40,
    'Draw me a card of how a cache answers a request.',
  );
  assert.equal(pills(inks).length, 0);
  assert.equal(inks.filter((i) => i.kind === 'miss').map((m) => m.what).join(), 'sheetCallout on a card that lays itself out');
  assert.ok(failures.some((f) => f.what.startsWith('unplaced sheetCallout on a card that lays itself out')));
});

test('M34: a part the hand names with a loose word and a callout is named once', async () => {
                                                                                          
  const same = SIDE.slice();
  same[3] = `Two small nozzles blow down under the wings. [SHAPE:rect:42,44,6,8] [TEXT:6,56:Roll jets] ${callout(CALLOUTS[2])} [LINE:45,52>45,62]`;
  same[5] = `Each part, named where it is. ${CALLOUTS.filter((c) => c[2] !== 'Roll jets').map(callout).join(' ')}`;
  const a = await draw(same);
  assert.equal(a.inks.find((i) => i.kind === 'shape' && i.x === 42)?.label, '', 'the roll jet box took the loose word too');
  assert.ok(pills(a.inks).some((p) => p[2] === 'Roll jets'), 'the callout lost its name');
  assert.ok(!a.inks.some((i) => i.kind === 'text' && i.text === 'Roll jets'), 'the loose word was drawn');
  assert.match(a.failures.find((f) => f.what === 'visual named a part away from it')?.reason ?? '', /"Roll jets" dropped/);
                                                                                                   
  const early = SIDE.slice();
  early[3] = 'Two small nozzles blow down under the wings. [SHAPE:rect:42,44,6,8] [TEXT:6,56:Roll jets] [LINE:45,52>45,62]';
  const b = await draw(early);
  assert.equal(b.inks.find((i) => i.kind === 'shape' && i.x === 42)?.label, 'Roll jets');
  assert.ok(!pills(b.inks).some((p) => p[2] === 'Roll jets'), 'the roll jets were named twice');
  assert.equal(pills(b.inks).length, 4);
  assert.match(b.failures.find((f) => f.what === 'visual named a part away from it')?.reason ?? '', /"Roll jets" named twice, kept once/);
                                                                                                   
                                                                 
  const later = FIRST.slice();
  later.splice(4, 0, 'They push the wings level. [LINE:50,58>50,66] [TEXT:52,62:Roll jets]');
  const c = await draw(later);
  assert.equal(c.inks.find((i) => i.kind === 'line' && i.x1 === 50)?.label, '', 'the arrow took the roll jets name');
  assert.ok(!c.inks.some((i) => i.kind === 'text' && i.text === 'Roll jets'), 'the loose word was drawn');
  assert.equal(pills(c.inks).filter((p) => p[2] === 'Roll jets').length, 1);
});

                                                                                          

const P = (raw) => directives.cardCallout(parseDirective(raw));
const fit = (marks, before = cardnames.emptyParts(), refused = false) => cardnames.fitNames(marks.map(P), before, refused);
const kinds = (out) => out.marks.map((d) => (d.type === 'text' ? `text ${d.text}` : `${d.type} ${d.label ?? ''}`.trim()));

test('M34 rules: a callout is a placed name: it passes through as written and its part counts as named', () => {
                                                                                          
  const alone = fit(['[SHAPE:rect:42,44,6,8]', '[CALLOUT:45,48:Roll jets]']);
  assert.deepEqual(kinds(alone), ['shape', 'sheetCallout Roll jets']);
  assert.deepEqual(alone.marks[1], { type: 'sheetCallout', x: 45, y: 48, label: 'Roll jets' });
  assert.deepEqual([alone.moved, alone.dropped, alone.doubled], [[], [], []]);
                                                                                                
                                                                                                 
  assert.deepEqual(kinds(fit(['[SHAPE:rect:42,44,6,8]', '[CALLOUT:45,48:Roll jets]', '[TEXT:6,46:Roll jets]'])), ['shape', 'sheetCallout Roll jets']);
                                                                                       
  assert.deepEqual(kinds(fit(['[SHAPE:rect:42,44,6,8]', '[CALLOUT:45,48:Roll jets]', '[TEXT:6,46:Thrusters]'])), ['shape', 'sheetCallout Roll jets']);
                                                                                      
  assert.deepEqual(kinds(fit(['[SHAPE:rect:40,40,12,12]', '[CALLOUT:46,46:Swivel nozzle]', '[TEXT:42,44:Nozzle]'])), ['shape', 'sheetCallout Swivel nozzle']);
                                                                     
  assert.deepEqual(kinds(fit(['[SHAPE:rect:42,44,6,8]', '[TEXT:6,46:Roll jets]'])), ['shape Roll jets']);
});

test("M34 rules: a callout from an earlier line names its part for the card's later lines", () => {
  const before = { shapes: [P('[SHAPE:circle:32,12,8]')], lines: [], callouts: [P('[CALLOUT:36,16:Lift fan]')] };
                                                                             
  assert.deepEqual(kinds(fit(['[SHAPE:rect:42,44,6,8]', '[TEXT:6,46:Lift fan]'], before)), ['shape']);
                                                       
  assert.deepEqual(kinds(fit(['[TEXT:34,14:Fan]'], before)), []);
                                                                                   
  assert.deepEqual(kinds(fit(['[TEXT:4,88:Lift wins]'], before)), ['text Lift wins']);
                                                         
  assert.deepEqual(kinds(fit(['[SHAPE:rect:42,44,6,8]', '[TEXT:6,46:Roll jets]'], { shapes: [], lines: [] })), ['shape Roll jets']);
});

test('M34 rules: a part has its label or a callout, never both', () => {
                                                                                           
  const same = fit(['[SHAPE:rect:42,44,6,8:Roll jets]', '[CALLOUT:45,48:Roll jet]']);
  assert.deepEqual(kinds(same), ['shape', 'sheetCallout Roll jet']);
  assert.deepEqual(same.doubled, ['Roll jet']);
                                                                                   
  const before = { shapes: [P('[SHAPE:rect:56,44,8,8:Rear nozzle]')], lines: [], callouts: [] };
  const later = fit(['[CALLOUT:60,48:Nozzle]'], before);
  assert.deepEqual(kinds(later), []);
  assert.deepEqual(later.doubled, ['Nozzle']);
                                                                                                
  const body = { shapes: [P('[SHAPE:ellipse:22,26,60,16:Body]')], lines: [], callouts: [] };
  assert.deepEqual(kinds(fit(['[CALLOUT:27,33:Cockpit]'], body)), ['sheetCallout Cockpit']);
                                                 
  assert.deepEqual(kinds(fit(['[CALLOUT:90,60:Exhaust]'], before)), ['sheetCallout Exhaust']);
});

                                                                              

test('M34: the hand is taught the card callout: what it is, when to use it, when not, and to write it last', () => {
  const p = prompt.drawingHandPrompt();
  assert.match(p, /\[CALLOUT:x,y:part name\] names a part of the drawing where it is/);
  assert.match(p, /at most 24 characters/);
                                                                               
  assert.match(p, /the lift fan and the roll jets of a jet, the camera connector and the USB ports of a board/);
  assert.match(p, /then one line that names the parts, a \[CALLOUT\] on each/);
                                                                                               
  assert.match(p, /Not for a box on the Pairs or Steps grid, a value, a column head, a step, a small picture or an arrow/);
  assert.match(p, /never on a \[SHEET:auto\] card/);
  assert.match(p, /A part has its shape's label or a callout, never both/);
                                                             
  assert.match(p, /write the callouts after every part and arrow around them/);
  assert.match(p, /body, parts, arrows, then its callouts, then the takeaway/);
  assert.match(p, /At most five on a card/);
  assert.match(p, /edges and callouts included/);
                                            
  assert.doesNotMatch(p, /\[CALLOUT:#/);
});
