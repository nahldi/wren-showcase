                                                                                                                                                              
  
                                               













import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, dayFile } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const thinkingOff = (body) => body.thinking?.type === 'between_tools';

const SCRIPT = ['Input in, target checks it [SHEET:100,64:Input in, target checks it]', 'The input [SHAPE:rect:6,18,32,14:18, 47]', 'its answer [LINE:40,25>60,25] [SHAPE:rect:62,18,32,14:56]', '[SHEET:close]'];

                                                                                                 
                                                                             
function reply(body, { ttfb = 500, thinkText, quickText = 900, thinkingTokens = 400, tag = '' }) {
  const off = thinkingOff(body);
  const text = off ? quickText : thinkText;
  const lines = SCRIPT.map((l, i) => (i === 0 && tag ? l.replace(']', ` ${tag}]`) : l));
  return [
    [ttfb, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
    ...(off ? [] : [[ttfb + 5, frame({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })]]),
    ...lines.map((line, i) => [text + i * 60, frame({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: `${line}\n` } })]),
    [text + lines.length * 60 + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 300, output_tokens_details: { thinking_tokens: off ? 0 : thinkingTokens } } })],
  ];
}
const answer = [[0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })], [300, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'The input goes in and the target scores the guess.' } })], [320, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } })]];

                                                                                                  
                                                           
async function ask(question, hand) {
  const handBodies = [];
  const answerBodies = [];
  core.script = (body) => {
    if (!isHand(body)) {
      answerBodies.push(body);
      return answer;
    }
    handBodies.push(body);
    return hand(body);
  };
  const inks = [];
  const t0 = performance.now();
  let boxAt = null;
  const off = turn.on('ink', (i) => {
    inks.push(i);
    if (boxAt == null && (i.kind === 'node' || i.kind === 'shape')) boxAt = Math.round(performance.now() - t0);
  });
  turn.closeChat();
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    off();
  }
  const file = dayFile(Date.now());
  let row = null;
  for (let i = 0; i < 200 && !row; i++) {
    row = (core.files.get(file) ?? '').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((t) => t.id === r.id) ?? null;
    if (!row) await new Promise((res) => setTimeout(res, 10));
  }
  assert.ok(row, 'no history row was written');
  return { row, boxAt, handBodies, answerBodies, sheets: inks.filter((i) => i.kind === 'sheet') };
}

                                                                                                                 
                                             
const SLOW = [
  { at: '10:57', q: 'Draw me a card of what feeds HWiNFO64: CPU, GPU, memory, drives and fans, with labelled arrows.', firstText: 5108, thinking: 452 },
  { at: '12:14', q: 'Draw me a card explaining what an input and its target are in training a model.', firstText: 4742, thinking: 377 },
  { at: '12:15', q: 'Draw me a card of how an F-35 hovers: where the lift comes from.', firstText: 6498, thinking: 587 },
  { at: '12:35', q: 'Draw me a card of how an F-35 hovers: where the lift comes from, again.', firstText: 5505, thinking: 446 },
];

test('M29: both hand requests ask Sonnet 5.5 for no thinking, and the answer keeps its own', async () => {
                                                                                                    
  const { row, handBodies, answerBodies, sheets } = await ask(SLOW[1].q, (body) => reply(body, { ttfb: 2900, thinkText: 6000, quickText: body.output_config?.effort === 'low' ? 2300 : 3100 }));
  assert.equal(sheets.length, 1);
  assert.equal(handBodies.length, 2, 'the spare did not start');
  for (const b of handBodies) {
    assert.deepEqual(b.thinking, { type: 'between_tools' }, `a hand request at ${b.output_config?.effort} asked to think: ${JSON.stringify(b.thinking)}`);
    assert.ok(['low', 'medium', 'high'].includes(b.output_config?.effort), `between_tools is refused at ${b.output_config?.effort}`);
  }
  assert.ok(answerBodies.length >= 1);
  for (const b of answerBodies) assert.equal(b.thinking, undefined, 'the answer request lost its thinking');
  assert.equal(row.hand.thinkingOff, true, 'the row does not say the hand wrote with thinking off');
  assert.equal(row.hand.tries?.[0]?.thinkingOff, true, 'the spare that lost does not say how it was sent');
});

test('M29: their four thinking cards, replayed, write their first word where the quick ones did', async () => {
  const out = [];
  for (const c of SLOW) {
    const { row, boxAt } = await ask(c.q, (body) => reply(body, { thinkText: c.firstText, thinkingTokens: c.thinking }));
    out.push(`${c.at} before firstText ${c.firstText} (${c.thinking} thinking tokens), after firstText ${row.hand.firstText}, first box ${boxAt} ms, spare ${row.hand.spareAt ?? 'none'}`);
    assert.ok(row.hand.firstText < 1300, `${c.at}: first word ${row.hand.firstText} ms, the hand thought first`);
    assert.equal(row.hand.usage?.thinking, 0, `${c.at}: the hand spent thinking tokens`);
    assert.equal(row.hand.spareAt, undefined, `${c.at}: a spare started for a hand that wrote in time`);
    assert.ok(boxAt < 1800, `${c.at}: first box at ${boxAt} ms`);
  }
  console.log(out.join('\n'));
});

test('M29: a model that cannot turn thinking off is asked as before', async () => {
  await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5', effort: 'medium' } } });
  registry.configure(store.get(), ['anthropic_key']);
  try {
    const { row, handBodies } = await ask(SLOW[1].q, (body) => reply(body, { thinkText: 1000 }));
                                                                                                
    for (const b of handBodies) assert.equal(b.thinking, undefined, `Opus 5.5 was sent ${JSON.stringify(b.thinking)}`);
    assert.equal(row.hand.thinkingOff, undefined);
  } finally {
    await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } } });
    registry.configure(store.get(), ['anthropic_key']);
  }
});

test('M29: a refused setting is sent again with thinking on, and the card is still drawn', async () => {
  const refused = { status: 400, body: JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: '"thinking.type.between_tools" is not supported for this model.' } }) };
  const { row, handBodies, sheets } = await ask(SLOW[1].q, (body) => (body.thinking ? refused : reply(body, { thinkText: 1100 })));
  assert.equal(sheets.length, 1, 'no card after the refusal');
  assert.equal(handBodies.length, 2);
  assert.deepEqual(handBodies[0].thinking, { type: 'between_tools' });
  assert.equal(handBodies[1].thinking, undefined, 'the second try asked for the refused setting again');
  assert.equal(row.hand.thinkingOff, false, 'the row does not say the setting was refused');
});

test('M29: thinking stays on above high, where Sonnet 5.5 refuses to turn it off', async () => {
  const prov = registry.makeProvider('anthropic-key');
  const sent = [];
  core.script = (body) => {
    sent.push(body);
    return reply(body, { thinkText: 50, quickText: 50 });
  };
  for (const effort of ['xhigh', 'max', 'medium']) {
    await prov.stream({ model: 'claude-sonnet-5-5', system: 'x', messages: [{ role: 'user', content: [{ type: 'text', text: 'y' }] }], effort, thinking: 'off' }, () => {});
  }
  assert.equal(sent[0].thinking, undefined, 'between_tools sent at xhigh');
  assert.equal(sent[1].thinking, undefined, 'between_tools sent at max');
  assert.deepEqual(sent[2].thinking, { type: 'between_tools' });
});
