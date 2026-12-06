                                                                                                                                                                                     
  
                                            













import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, dayFile } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, hand, errlog } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  hand: 'shared/brain/hand.ts',
  errlog: 'shared/brain/errlog.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const QUESTION = 'Draw me a card of what feeds HWiNFO64: CPU, GPU, memory, drives and fans, each in its own box, with labelled arrows.';
const script = (title) => [
  `[SHEET:auto:${title}]`,
  '[NODE:cpu:CPU] [NODE:gpu:GPU] [NODE:hw:HWiNFO64]',
  '[EDGE:cpu>hw:temps] [EDGE:gpu>hw:clocks]',
  '[SHEET:close]',
];

                                                                                              
function handReply(ttfb, text, title, thinkingTokens) {
  const lines = script(title);
  return [
    [ttfb, frame({ type: 'message_start', message: { usage: { input_tokens: 2900, cache_read_input_tokens: 0 } } })],
    [ttfb + 5, frame({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })],
    [text - 5, frame({ type: 'content_block_stop', index: 0 })],
    ...lines.map((line, i) => [text + i * 60, frame({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: `${line}\n` } })]),
    [text + lines.length * 60 + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 400, output_tokens_details: { thinking_tokens: thinkingTokens } } })],
  ];
}
const answer = [[0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })], [300, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'HWiNFO64 reads the sensors on every part of your PC.' } })], [320, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } })]];

const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");

                                                                                                
async function ask(mediumText, question = QUESTION, answerReply = answer, spareReply = handReply(200, 400, 'Five parts feed HWiNFO64 (spare)', 0)) {
  const efforts = [];
  core.script = (body) => {
    if (!isHand(body)) return answerReply;
    const effort = body.output_config?.effort;
    efforts.push(effort);
    return effort === 'low' ? spareReply : handReply(500, mediumText, 'Five parts feed HWiNFO64', 700);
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
  const sheets = inks.filter((i) => i.kind === 'sheet');
  return { r, row, boxAt, efforts, title: sheets[0]?.title, sheets: sheets.length };
}

test('a quick hand: its request is in the row, timed, with no spare', async () => {
  const { row, efforts, boxAt } = await ask(900);
  assert.deepEqual(efforts, ['medium'], 'a spare started for a hand that wrote within the time');
  const h = row.hand;
  console.log(`quick hand: ${JSON.stringify(h)}; first box ${boxAt} ms`);
  assert.ok(h, 'the history row says nothing about the drawing hand');
  assert.equal(h.model, 'claude-sonnet-5-5');
  assert.equal(h.effort, 'medium');
  assert.equal(h.spare, undefined);
  assert.equal(h.spareAt, undefined);
                                                                                             
  assert.ok(h.firstByte >= 450 && h.firstByte < 800, `first byte ${h.firstByte}`);
  assert.ok(h.thinking >= h.firstByte && h.thinking < h.firstText, `thinking ${h.thinking}, first word ${h.firstText}`);
  assert.ok(h.firstText >= 850 && h.firstText < 1300, `first word ${h.firstText}`);
  assert.equal(h.chars, script('Five parts feed HWiNFO64').join('\n').length + 1);
  assert.deepEqual(h.usage, { input: 2900, cacheRead: 0, output: 400, thinking: 700 });
  assert.equal(h.stop, 'end_turn');
  assert.ok(row.timings.visualDrawn >= h.firstText, 'the first mark came before the first word');
  assert.ok(boxAt < 2000, `first box at ${boxAt} ms`);
});

test('the 9.7 s hand: a spare at low starts at 2 s and draws the card', async () => {
  const { row, efforts, boxAt, title, sheets } = await ask(9756);
  assert.equal(sheets, 1, 'both requests drew a card');
  assert.deepEqual(efforts, ['medium', 'low'], 'no spare started for a hand that wrote nothing for 2 s');
  const h = row.hand;
  console.log(`slow hand: ${JSON.stringify(h)}; first box ${boxAt} ms; visualDrawn ${row.timings.visualDrawn}`);
  assert.equal(h.spare, true, 'the slow request drew the card');
  assert.equal(h.effort, 'low');
                                                                                  
  assert.ok(h.spareAt >= 1950 && h.spareAt < 2300, `spare started at ${h.spareAt}`);
  assert.ok(h.firstText >= h.spareAt + 350 && h.firstText < h.spareAt + 700, `first word ${h.firstText}`);
  assert.ok(h.firstByte >= h.spareAt + 150, `the spare's first byte is timed from the hand's request: ${h.firstByte}`);
  assert.match(String(title), /spare/, 'the card was not drawn from the spare script');
                                                                                                
  assert.ok(boxAt < 4000, `first box at ${boxAt} ms`);
  const rows = errlog.recentFailures().filter((f) => f.reason === 'hand-spare');
  assert.equal(rows.length, 1, 'the spare left no row in errors.jsonl');
  assert.equal(rows[0].what, 'drawing hand wrote nothing in 2000 ms, so a second one started at low effort');
});

test('a hand that starts writing after the spare started still draws the card it began', async () => {
                                                                                            
  const { row, efforts, title, sheets } = await ask(2200);
  assert.deepEqual(efforts, ['medium', 'low']);
  assert.equal(sheets, 1, 'both requests drew a card');
  assert.equal(row.hand.spare, undefined, 'the spare took a card the first request was already writing');
  assert.equal(row.hand.effort, 'medium');
  assert.ok(row.hand.spareAt >= 1950, `spare at ${row.hand.spareAt}`);
  assert.doesNotMatch(String(title), /spare/);
});

test('a card the answer asked for, which starts late, gets its spare at 1.5 s', async () => {
  const visualAnswer = [
    [0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })],
    [300, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'HWiNFO64 reads the sensors on every part of your PC. [VISUAL:what feeds HWiNFO64: CPU, GPU and drives, each a box with a labelled arrow into HWiNFO64]' } })],
    [340, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 40 } })],
  ];
  const { row, efforts, sheets } = await ask(9756, 'How does HWiNFO64 get its readings?', visualAnswer);
  assert.ok(row.timings.visualStart >= 250, `the control: the card started from the answer, at ${row.timings.visualStart} ms`);
  assert.deepEqual(efforts, ['medium', 'low'], 'no spare for a late card that wrote nothing');
  assert.equal(row.hand.spare, true);
  assert.ok(row.hand.spareAt >= 1450 && row.hand.spareAt < 1800, `spare started at ${row.hand.spareAt}, not 1.5 s into a card that started late`);
  assert.equal(sheets, 1);
});

test('only a streaming HTTP route at more than low effort gets a spare', () => {
  const def = (extra) => ({ def: { id: 'x', label: 'x', kind: 'anthropic', auth: 'key', transport: 'http', defaultModel: 'm', suggested: [], blurb: '', ...extra } });
  const all = ['low', 'medium', 'high'];
  assert.equal(hand.handSpare(def({}), all, 'medium'), 'low');
  assert.equal(hand.handSpare(def({}), all, 'low'), null, 'a spare at the same effort');
  assert.equal(hand.handSpare(def({}), all, undefined), null);
  assert.equal(hand.handSpare(def({}), [], 'medium'), null, 'a model that takes no effort');
  assert.equal(hand.handSpare(def({ transport: 'cli', auth: 'claude-cli' }), all, 'medium'), null, 'a second CLI process on their plan');
  assert.equal(hand.handSpare(def({ auth: 'web-session', kind: 'chatgpt-web' }), all, 'medium'), null, 'a second request in a signed-in page');
  assert.equal(hand.handSpare(def({ local: true }), all, 'medium'), null, 'two requests on one local GPU');
  assert.equal(hand.handSpare(def({ oneShot: true }), all, 'medium'), null, 'a route with no first word to wait for');
});

                                                                                                          
                                                                                                

test('M23: the request that lost is in the row, stopped, with how far it got', async () => {
  const { row } = await ask(9756);
  const h = row.hand;
  console.log(`M23 slow hand, tries: ${JSON.stringify(h.tries)}; winner chunks ${h.chunks} from ${h.firstChunk} to ${h.lastChunk}`);
  assert.equal(h.spare, true);
  assert.equal(h.tries?.length, 1, 'the medium request that lost is not in the row');
  const lost = h.tries[0];
  assert.equal(lost.end, 'stopped');
  assert.equal(lost.effort, 'medium');
  assert.equal(lost.spare, undefined);
  assert.ok(lost.at < 50, `the first request started at ${lost.at}`);
                                                                                             
  assert.ok(lost.firstChunk >= 450 && lost.firstChunk < 900, `its first chunk at ${lost.firstChunk}`);
  assert.ok(lost.firstByte >= lost.firstChunk, `its first event at ${lost.firstByte}`);
  assert.ok(lost.thinking >= lost.firstByte, `its thinking block at ${lost.thinking}`);
  assert.equal(lost.chunks, 2, 'it had two chunks when it was stopped');
                                                                                             
  assert.ok(h.firstChunk >= h.spareAt + 150 && h.firstChunk < h.spareAt + 500, `the spare's first chunk at ${h.firstChunk}`);
  assert.equal(h.chunks, 8, 'the spare reply is eight chunks');
  assert.ok(h.lastChunk >= h.firstText, `last chunk ${h.lastChunk}, first word ${h.firstText}`);
});

test('M23: a spare that fails is in the row as failed, with its error, and the first request still draws', async () => {
  const overloaded = [[150, frame({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })]];
  const { row, title, sheets } = await ask(4200, QUESTION, answer, overloaded);
  const h = row.hand;
  console.log(`M23 failed spare: ${JSON.stringify(h)}`);
  assert.equal(sheets, 1);
  assert.doesNotMatch(String(title), /spare/);
  assert.equal(h.spare, undefined, 'the failed spare drew the card');
  assert.equal(h.effort, 'medium');
  assert.equal(h.tries?.length, 1);
  assert.equal(h.tries[0].end, 'failed');
  assert.equal(h.tries[0].spare, true);
  assert.equal(h.tries[0].effort, 'low');
  assert.match(String(h.tries[0].error), /Overloaded/);
  assert.ok(h.tries[0].at >= 1950, `the spare started at ${h.tries[0].at}`);
});

test('M23: a quick hand has no tries, and its own chunks are counted', async () => {
  const { row } = await ask(900);
  const h = row.hand;
  assert.equal(h.tries, undefined, 'a hand with one request listed another');
  assert.equal(h.chunks, 8);
  assert.ok(h.firstChunk >= 450 && h.firstChunk <= h.firstByte, `first chunk ${h.firstChunk}, first event ${h.firstByte}`);
});

test('M23: every streamed request asks for its body uncompressed', async () => {
  const internals = globalThis.__TAURI_INTERNALS__;
  const real = internals.invoke;
  const seen = [];
  internals.invoke = (cmd, args, ...rest) => {
    if (cmd === 'http_stream') seen.push(Object.fromEntries((args.req.headers ?? []).map(([k, v]) => [k.toLowerCase(), v])));
    return real.call(internals, cmd, args, ...rest);
  };
  try {
    await ask(900);
  } finally {
    internals.invoke = real;
  }
  assert.ok(seen.length >= 2, `only ${seen.length} streamed requests were seen`);
  for (const h of seen) assert.equal(h['accept-encoding'], 'identity', `a stream asked for ${h['accept-encoding']}`);
                                                           
  assert.ok(seen.every((h) => /^\{\{secret:/.test(h['x-api-key'] ?? '')), 'a stream carried its key as a value');
});
