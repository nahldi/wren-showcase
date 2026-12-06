                                             
  
                                            












import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, dayFile } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, prompt, errlog } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  prompt: 'shared/brain/prompt.ts',
  errlog: 'shared/brain/errlog.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const stream = (lines) => [
  [100, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
  ...lines.map((line, i) => [200 + i * 40, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${line}\n` } })]),
  [200 + lines.length * 40 + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 400 } })],
];
const answer = stream(['The code makes each input and the answer it should give.']);

async function draw(question, lines) {
  core.script = (body) => (isHand(body) ? stream(lines) : answer);
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  const before = errlog.recentFailures().length;
  try {
    await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    off();
  }
  return { inks, failures: errlog.recentFailures().slice(before) };
}

                                                                                               
                                                                                            
const PAIRS = [
  'Make a question and its answer [SHEET:100,64:Make a question and its answer]',
  'The input, the known answer [TEXT:6,6:Input tensor] [TEXT:62,6:Target: known answer]',
  'One number in, the next out [SHAPE:rect:6,18,32,14:18] [LINE:40,25>60,25] [SHAPE:rect:62,18,32,14:47]',
  'Two in, the third out [SHAPE:rect:6,40,32,14:18, 47] [LINE:40,47>60,47] [SHAPE:rect:62,40,32,14:56]',
  'The model guesses and learns [SHAPE:circle:6,62,4,4] [SHAPE:circle:14,60,4,4] [SHAPE:circle:14,68,4,4] [LINE:10,64>14,62:-] [LINE:10,64>14,70:-] [TEXT:22,64:Guess → Compare → Adjust]',
  'Every row is practice [TEXT:6,88:Thousands of rows, one per position]',
  '[SHEET:close]',
];

test('M30: a pairs card with values, heads, a small network and a text flow reaches the overlay whole', async () => {
  const { inks, failures } = await draw('Draw me a card explaining what an input and its target are.', PAIRS);
  const kinds = inks.map((i) => i.kind);
  const misses = inks.filter((i) => i.kind === 'miss');
  assert.deepEqual(misses, [], `marks were refused: ${JSON.stringify(misses)}`);
  assert.equal(failures.filter((f) => /unplaced|refused|reasoning/.test(f.what ?? '')).length, 0, JSON.stringify(failures));
  const shapes = inks.filter((i) => i.kind === 'shape');
  const lines = inks.filter((i) => i.kind === 'line');
  const texts = inks.filter((i) => i.kind === 'text');
  console.log(`marks ${inks.filter((i) => !['sheet', 'sheetClose', 'miss'].includes(i.kind)).length}: ${kinds.join(' ')}`);
  assert.equal(shapes.length, 7);
  assert.equal(lines.length, 4);
  assert.equal(texts.length, 4);
                                        
  assert.deepEqual(shapes.slice(0, 4).map((s) => s.label), ['18', '47', '18, 47', '56']);
                                                           
  const circles = shapes.filter((s) => s.shape === 'ellipse' && !s.label);
  assert.equal(circles.length, 3);
                                                                                     
  for (const c of circles) assert.equal(c.h, 6.3, `a circle 4 wide came out ${c.h} tall, an ellipse`);
                                                                       
  assert.ok(lines.slice(2).every((l) => l.arrow === false));
  assert.equal(texts[2].text, 'Guess → Compare → Adjust');
});

test('M30: an ellipse keeps the height it was given; a circle on a square card stays square', async () => {
  const { inks } = await draw('Draw me a card of two kinds of shape.', [
    'Two kinds [SHEET:100,100:Round on any card]',
    'An oval [SHAPE:ellipse:10,10,30,15:Oval] and a circle [SHAPE:circle:60,10,20,20:Circle]',
    '[SHEET:close]',
  ]);
  const shapes = inks.filter((i) => i.kind === 'shape');
  assert.equal(shapes[0].h, 15, 'an ellipse was reshaped');
  assert.equal(shapes[1].h, 20);
});

test('M30: the steps grid gives each step a short box and a result beside it', async () => {
  const { inks } = await draw('Draw me a card of how to connect a camera to a Pi 5.', [
    'Four steps to a working camera [SHEET:100,70:Connect a camera to Pi 5]',
    'Power off [SHAPE:ellipse:4,10,8,12:1] [SHAPE:rect:16,10,44,12:Power off, unplug] [LINE:62,16>72,16] [SHAPE:rect:74,10,22,12:No power]',
    'Open the latch [SHAPE:ellipse:4,30,8,12:2] [SHAPE:rect:16,30,44,12:Lift the latch] [LINE:62,36>72,36] [SHAPE:rect:74,30,22,12:Port open]',
    'Cable in [SHAPE:ellipse:4,50,8,12:3] [SHAPE:rect:16,50,44,12:Insert, lock latch] [LINE:62,56>72,56] [SHAPE:rect:74,50,22,12:22-pin end]',
    'Boot it [SHAPE:ellipse:4,70,8,12:4] [SHAPE:rect:16,70,44,12:Boot, run hello] [LINE:62,76>72,76] [SHAPE:rect:74,70,22,12:Preview]',
    '[SHEET:close]',
  ]);
  assert.deepEqual(inks.filter((i) => i.kind === 'miss'), []);
  const rects = inks.filter((i) => i.kind === 'shape' && i.shape === 'rect');
  assert.equal(rects.length, 8);
                                                                                                         
  assert.ok(rects.every((r) => r.w <= 44), JSON.stringify(rects.map((r) => r.w)));
});

test('M30: the hand is asked for the kinds the renderer draws, within twenty marks', () => {
  const p = prompt.drawingHandPrompt();
  for (const want of [/value inside its box/i, /head over each column/i, /small picture/i, /\[SHAPE:circle:/, /text flow/i, /side view/i, /at most twenty marks/i, /at most twelve of them are shapes or nodes/i]) {
    assert.match(p, want);
  }
  assert.doesNotMatch(p, /fourteen marks/);
                                                                                        
                                                                                     
  assert.doesNotMatch(p, /decide silently|never write your reasoning/i);
  assert.match(p, /Your reply starts with the card/);
});
