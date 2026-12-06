                                                                             
  
                                               
  
                                                                                                   
                                                                                              
                                                                                                  
                                                                                              
                                                                                                   
                                                                                                
                                                                                           
  
                                                                                          
                                                                        
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, errlog } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  errlog: 'shared/brain/errlog.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

                                                                                             
const QUESTION = 'How does an F-35 hover? Where does its lift come from?';
const OPEN = 'Only the F-35B hovers, on three jets pushing down. [SHEET:100,70:Three jets lift the F-35B]';
const TAKEAWAY = 'All the push is downward thrust. [TEXT:4,88:Thrust must exceed weight to hover]';
const CALLOUTS = [
  [27, 33, 'Cockpit'],
  [36, 17.7, 'Lift fan'],
  [45, 48, 'Roll jets'],
  [60, 48, 'Swivel nozzle'],
  [74, 34, 'Main engine'],
];
const callout = ([x, y, label]) => `[CALLOUT:${x},${y}:${label}]`;

                                                                                                 
const CARD = [
  OPEN,
  `The body, with the cockpit at the nose. [SHAPE:ellipse:22,26,60,16] ${callout(CALLOUTS[0])}`,
  `A shaft drives the lift fan. [SHAPE:circle:32,12,8] ${callout(CALLOUTS[1])} [LINE:36,12>36,4:Fan air]`,
  `Roll jets blow down under the wings. ${callout(CALLOUTS[2])} [SHAPE:rect:42,44,6,8] [LINE:45,52>45,62]`,
  `The swivel nozzle turns the exhaust down. [SHAPE:rect:56,44,8,8] ${callout(CALLOUTS[3])} [LINE:60,52>60,66:Hot gas] ${callout(CALLOUTS[4])}`,
  `${TAKEAWAY} [SHEET:close]`,
];

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
                                                                        
const stream = (lines, gap = 40, start = 200) => [
  [100, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
  ...lines.map((line, i) => [start + i * gap, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${line}\n` } })]),
  [start + lines.length * gap + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 335 } })],
];

                                                                                 
async function ask(lines, { question = QUESTION, hand = null, gap = 40, start = 200 } = {}) {
  core.script = (body) => (isHand(body) ? stream(hand ?? ['I could not draw that.']) : stream(lines, gap, start));
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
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
const screenCallouts = (inks) => inks.filter((i) => i.kind === 'callout');
const order = (inks) => inks.map((i) => i.kind);
const lastPart = (inks) => order(inks).findLastIndex((k) => k === 'shape' || k === 'line' || k === 'text');

                                                                                         

test("M35: the answer's own card draws its callouts on the card, in card units, after its parts and before its close", async () => {
  const { inks } = await ask(CARD);
  assert.deepEqual(screenCallouts(inks), [], `a card callout went to the screen: ${JSON.stringify(screenCallouts(inks))}`);
  assert.deepEqual(pills(inks), CALLOUTS, 'the callouts are not the ones written, at their card points, in order');
  for (const p of inks.filter((i) => i.kind === 'sheetCallout')) assert.equal(typeof p.id, 'string');
  assert.deepEqual(inks.filter((i) => i.kind === 'miss'), [], 'a mark was refused');
                                                                                                
  assert.equal(inks.filter((i) => i.kind === 'shape').length, 4);
  assert.equal(inks.filter((i) => i.kind === 'line').length, 3);
  const o = order(inks);
  assert.ok(o.indexOf('sheetCallout') > lastPart(inks), `a callout came before a part or an arrow: ${o.join(' ')}`);
  assert.ok(o.lastIndexOf('sheetCallout') < o.indexOf('sheetClose'), `a callout came after the close: ${o.join(' ')}`);
  assert.equal(o.filter((k) => k === 'sheetClose').length, 1);
});

test("M35: an answer that leaves its card open still draws the card's callouts, after its last part", async () => {
  const { inks } = await ask([...CARD.slice(0, -1), TAKEAWAY]);
  assert.deepEqual(screenCallouts(inks), []);
  assert.deepEqual(pills(inks), CALLOUTS);
  assert.ok(order(inks).indexOf('sheetCallout') > lastPart(inks), order(inks).join(' '));
});

test("M35: a second card lets the first card's callouts go before the first card's close", async () => {
  const { inks } = await ask([
    OPEN,
    `A shaft drives the lift fan. [SHAPE:circle:32,12,8] ${callout(CALLOUTS[1])} [LINE:36,12>36,4:Fan air]`,
    'And the plain jet beside it. [SHEET:100,60:A plain jet]',
    'One engine, pushing back. [SHAPE:rect:40,30,20,10] [CALLOUT:50,35:Engine] [SHEET:close]',
  ]);
  assert.deepEqual(screenCallouts(inks), []);
  const o = order(inks);
  const fan = inks.findIndex((i) => i.kind === 'sheetCallout' && i.label === 'Lift fan');
  const engine = inks.findIndex((i) => i.kind === 'sheetCallout' && i.label === 'Engine');
  const closes = o.flatMap((k, i) => (k === 'sheetClose' ? [i] : []));
  const sheets = o.flatMap((k, i) => (k === 'sheet' ? [i] : []));
  assert.equal(closes.length, 2, o.join(' '));
  assert.ok(fan >= 0 && fan < closes[0] && fan < sheets[1], `the first card's callout did not go before its close: ${o.join(' ')}`);
  assert.ok(engine > sheets[1] && engine < closes[1], `the second card's callout is not on it: ${o.join(' ')}`);
  assert.deepEqual(pills(inks), [[36, 17.7, 'Lift fan'], [50, 35, 'Engine']]);
});

test("M35: a callout with its point off the answer's card is a miss, never a screen mark", async () => {
  const { inks, failures } = await ask([OPEN, 'The roll jets. [SHAPE:rect:42,44,6,8] [CALLOUT:120,48:Roll jets] [SHEET:close]']);
  assert.deepEqual(screenCallouts(inks), []);
  assert.deepEqual(pills(inks), []);
  assert.deepEqual(inks.filter((i) => i.kind === 'miss').map((m) => [m.what, m.label]), [['callout with its point off the card', 'Roll jets']]);
  assert.ok(failures.some((f) => f.what === 'unplaced callout with its point off the card mark: Roll jets' && f.reason === 'with its point off the card'));
});

test("M35: a callout on the answer's own card that lays itself out is the hand's miss", async () => {
  const { inks } = await ask(['A request asks the cache first. [SHEET:auto:A cache answers first]', 'The request, then the cache. [NODE:req:Request] [NODE:cache:Cache] [EDGE:req>cache]', 'The cache is the shortcut. [CALLOUT:50,50:Cache] [SHEET:close]'], {
    question: 'Why does a cache make a request faster?',
  });
  assert.deepEqual(screenCallouts(inks), []);
  assert.deepEqual(pills(inks), []);
  assert.equal(inks.filter((i) => i.kind === 'miss').map((m) => m.what).join(), 'sheetCallout on a card that lays itself out');
});

test('M35: a callout held for a card that is then cleared is never drawn', async () => {
  const { inks } = await ask([OPEN, `The fan. [SHAPE:circle:32,12,8] ${callout(CALLOUTS[1])} [CLEAR]`, 'Never mind the drawing.']);
  assert.ok(order(inks).includes('clear'), order(inks).join(' '));
  assert.deepEqual(pills(inks), []);
  assert.deepEqual(screenCallouts(inks), []);
});

                                                                                                   

test('M35: a callout with no card open is the screen callout C34 shipped, at its exact point', async () => {
  const screen = (inks) => screenCallouts(inks).map(({ monitor, x, y, label }) => [monitor, x, y, label]);
                    
  const a = await ask(['The lift fan sits behind the cockpit [CALLOUT:640,296:Lift fan] and pushes air down.']);
  assert.deepEqual(screen(a.inks), [[0, 640, 296, 'Lift fan']]);
  assert.deepEqual(pills(a.inks), []);
  assert.deepEqual(a.inks.filter((i) => i.kind === 'miss'), []);
                                                                                                 
  const b = await ask([OPEN, `A shaft drives the lift fan. [SHAPE:circle:32,12,8] [SHEET:close]`, 'On your screen, the real one. [CALLOUT:40,50:Lift fan]']);
  assert.deepEqual(screen(b.inks), [[0, 40, 50, 'Lift fan']]);
  assert.deepEqual(pills(b.inks), []);
  assert.ok(order(b.inks).indexOf('callout') > order(b.inks).indexOf('sheetClose'));
                                                                                  
  const c = await ask([OPEN, 'The fan. [SHAPE:circle:32,12,8] [CALLOUT:640,296:Lift fan:screen1] [SHEET:close]']);
  assert.deepEqual(screen(c.inks), [[0, 640, 296, 'Lift fan']]);
  assert.deepEqual(pills(c.inks), []);
});

test("M35: beside the hand's silent card, still drawing, the answer's callout stays the screen's", async () => {
                                                                                                 
                                                                            
  const hand = [
    'Here is the F-35B seen from the side. [SHEET:100,70:Three jets lift the F-35B]',
    'The body. [SHAPE:ellipse:22,26,60,16]',
    'The fan. [SHAPE:circle:32,12,8]',
    'The roll jets. [SHAPE:rect:42,44,6,8]',
    'The nozzle. [SHAPE:rect:56,44,8,8]',
    `${TAKEAWAY} [SHEET:close]`,
  ];
  core.script = (body) => (isHand(body) ? stream(hand, 300) : stream(['The lift fan on your screen is here [CALLOUT:640,296:Lift fan] and it pushes air down.'], 40, 900));
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  try {
    await turn.runTurn({ kind: 'typed', text: 'Draw me a card of how an F-35 hovers: where its lift comes from.' });
  } finally {
    off();
  }
  const o = order(inks);
  const c = inks.findIndex((i) => i.kind === 'callout');
  assert.ok(c > o.indexOf('sheet') && c < o.indexOf('sheetClose'), `the hand's card was not open when the callout landed: ${o.join(' ')}`);
  assert.deepEqual(screenCallouts(inks).map(({ monitor, x, y, label }) => [monitor, x, y, label]), [[0, 640, 296, 'Lift fan']]);
  assert.deepEqual(pills(inks), []);
});
