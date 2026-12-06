                                                                                                                         





















import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

                                                                                          
const MS_PER_CHAR = 20;
const said = [];
let cancels = 0;
let queue = [];
let speaking = null;
const pump = () => {
  if (speaking || !queue.length) return;
  const u = queue.shift();
  speaking = u;
  setTimeout(() => {
    if (speaking !== u) return;
    const row = { text: u.text, start: performance.now(), end: null };
    said.push(row);
    u.onstart?.();
    setTimeout(() => {
      if (speaking !== u) return;
      row.end = performance.now();
      speaking = null;
      u.onend?.();
      pump();
    }, u.text.length * MS_PER_CHAR);
  }, 20);
};
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) {
    this.text = text;
  }
};
globalThis.speechSynthesis = {
  getVoices: () => [{ name: 'Microsoft Zira Desktop', lang: 'en-US' }],
  speak(u) {
    queue.push(u);
    pump();
  },
  cancel() {
    cancels++;
    const cut = speaking;
    speaking = null;
    queue = [];
    cut?.onend?.();
  },
};

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
const SONNET = { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' };
await store.set({ models: { chat: SONNET }, voice: { speakTyped: true, speak: true, voice: 'system:default', rate: 0 } });
registry.configure(store.get(), ['anthropic_key']);

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const thinksNot = (body) => body.thinking?.type === 'between_tools' || body.thinking?.type === 'disabled';

                                                                                                 
                                                                   
function answerReply(body, text, { quickText = 1929, thinkText = 10367, thinkingTokens = 961 } = {}) {
  const off = thinksNot(body);
  const at = off ? quickText : thinkText;
  const pieces = text.match(/.{1,40}/gs) ?? [];
  return [
    [300, frame({ type: 'message_start', message: { usage: { input_tokens: 6994 } } })],
    ...(off ? [] : [[500, frame({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })]]),
    ...pieces.map((p, i) => [at + i * 30, frame({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: p } })]),
    [at + pieces.length * 30 + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 160, output_tokens_details: { thinking_tokens: off ? 0 : thinkingTokens } } })],
  ];
}

                                                                                                   
                      
const SCRIPT = [
  'A rocket is stages stacked on stages [SHEET:100,64:Stages burn one after another]',
  'The tanks [SHAPE:rect:6,20,24,16:Fuel and oxidiser]',
  'feed the pumps [LINE:30,28>40,28] [SHAPE:rect:40,20,20,16:Pumps]',
  'which feed the engine [LINE:60,28>70,28] [SHAPE:rect:70,20,24,16:Engine]',
  '[SHEET:close]',
];
const handReply = () => [
  [1254, frame({ type: 'message_start', message: { usage: { input_tokens: 111 } } })],
  ...SCRIPT.map((l, i) => [1300 + i * 420, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${l}\n` } })]),
  [3000, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 218 } })],
];

                                                                                               
async function ask(question, answerText, opts = {}) {
  const answerBodies = [];
  const handBodies = [];
  core.script = (body) => {
    if (isHand(body)) {
      handBodies.push(body);
      return handReply();
    }
    answerBodies.push(body);
    return answerReply(body, answerText, opts);
  };
  said.length = 0;
  cancels = 0;
  const t0 = performance.now();
  let boxAt = null;
  const inks = [];
  const off = turn.on('ink', (i) => {
    const at = Math.round(performance.now() - t0);
    inks.push({ kind: i.kind, at });
    if (boxAt == null && (i.kind === 'node' || i.kind === 'shape')) boxAt = at;
  });
                                                       
  let cancelledAt = null;
  const stopper = opts.cancelAt != null ? setTimeout(() => {
    cancelledAt = Math.round(performance.now() - t0);
    turn.cancel();
  }, opts.cancelAt) : 0;
  turn.closeChat();
                                                                                                   
                                                             
  const hold = setInterval(() => {}, 500);
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: question }).catch((e) => ({ error: e }));
                                                                                      
    if (opts.cancelAt != null) await new Promise((res) => setTimeout(res, 1500));
  } finally {
    clearTimeout(stopper);
    clearInterval(hold);
    off();
  }
  const rel = (n) => (n == null ? null : Math.round(n - t0));
  return { r, boxAt, inks, cancelledAt, answerBodies, handBodies, said: said.map((s) => ({ text: s.text, start: rel(s.start), end: rel(s.end) })), cancels };
}

const ANSWER = 'A rocket is built as stacked stages. Tanks of fuel and oxidiser feed pumps, which push them into an engine where they burn. The hot gas shoots out of the nozzle, and that push is the thrust.';

test('B2: a spoken answer asks for no thinking and speaks at the quick first word; a read one still thinks', async () => {
  const spoken = await ask('Why is the sky blue?', 'Sunlight scatters off the air, and blue scatters most. So the sky looks blue.');
  assert.equal(spoken.answerBodies.length, 1);
  assert.deepEqual(spoken.answerBodies[0].thinking, { type: 'between_tools' }, 'the spoken answer was sent with thinking on');
  assert.equal(spoken.answerBodies[0].output_config?.effort, 'high', 'their effort was changed');
  const { firstToken, firstWord } = spoken.r.timings;
  assert.ok(firstToken >= 1929 && firstToken < 2400, `first token at ${firstToken} ms`);
  assert.ok(firstWord < 2600, `first word at ${firstWord} ms, against 10367 ms of thinking before`);
  console.log(`spoken: firstToken ${firstToken} ms, firstWord ${firstWord} ms, usage.thinking ${spoken.r.usage?.thinking ?? 0}`);

  await store.set({ voice: { speakTyped: false } });
  try {
    const read = await ask('Why is the sky blue?', 'Sunlight scatters off the air, and blue scatters most.', { thinkText: 3474, thinkingTokens: 213 });
    assert.equal(read.answerBodies[0].thinking, undefined, 'a typed answer that is only read lost its thinking');
    assert.equal(read.said.length, 0, 'an unspoken answer was spoken');
  } finally {
    await store.set({ voice: { speakTyped: true } });
  }
});

test('B2: the rule, by kind and voice', () => {
  assert.equal(turn.answerThinking('voice', true), 'off');
  assert.equal(turn.answerThinking('voice', false), 'off', 'a question asked out loud and shown only still waits on the first word');
  assert.equal(turn.answerThinking('typed', true), 'off');
  assert.equal(turn.answerThinking('woken', true), 'off');
  assert.equal(turn.answerThinking('typed', false), 'model');
  assert.equal(turn.answerThinking('woken', false), 'model');
});

test('B2: Claude Haiku 5.5 is asked with thinking disabled, Opus 5.5 as before', async () => {
  try {
    await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-haiku-5-5', effort: 'medium' } } });
    registry.configure(store.get(), ['anthropic_key']);
    const h = await ask('Why is the sky blue?', 'Blue light scatters most.', { thinkText: 2812, thinkingTokens: 347, quickText: 737 });
    assert.deepEqual(h.answerBodies[0].thinking, { type: 'disabled' });
    assert.equal(h.answerBodies[0].output_config?.effort, 'medium');
    assert.ok(h.r.timings.firstToken < 1000, `Haiku first token at ${h.r.timings.firstToken} ms`);

    await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5', effort: 'medium' } } });
    registry.configure(store.get(), ['anthropic_key']);
    const o = await ask('Why is the sky blue?', 'Blue light scatters most.', { thinkText: 900 });
    assert.equal(o.answerBodies[0].thinking, undefined, `Opus 5.5 was sent ${JSON.stringify(o.answerBodies[0].thinking)}, a 400 there`);
  } finally {
    await store.set({ models: { chat: SONNET } });
    registry.configure(store.get(), ['anthropic_key']);
  }
});

test('B2: a spoken card draws as its script arrives, while the answer is still being said', async () => {
  const q = 'Draw me a card of how rockets are made, the stages and the engine.';
  assert.ok(turn.wantsEarlyCard(q), 'the question no longer starts the hand early');
  const c = await ask(q, ANSWER);
  assert.equal(c.handBodies.length, 1, 'the hand did not run once');
  const answerEnd = Math.max(...c.said.filter((s) => ANSWER.includes(s.text.trim())).map((s) => s.end ?? 0));
  assert.ok(answerEnd > 4000, `the answer's speech ended at ${answerEnd} ms; the replay is not long enough to show the wait`);
  assert.ok(c.boxAt != null, 'no box was drawn');
  assert.ok(c.boxAt < 4000, `first box at ${c.boxAt} ms, the answer's speech ended at ${answerEnd} ms`);
  assert.ok(c.boxAt < answerEnd, 'the card waited for the answer to be said');
  assert.ok(Math.abs(c.r.timings.visualFirstBox - c.boxAt) <= 5, `the row says the first box went at ${c.r.timings.visualFirstBox} ms, drawn at ${c.boxAt}`);
                                                                                                
               
  assert.equal(c.cancels, 0, `the voice was cancelled ${c.cancels} times during the turn`);
  const firstCardLine = c.said.findIndex((s) => /stages stacked on stages/i.test(s.text));
  const lastAnswerLine = c.said.map((s) => ANSWER.includes(s.text.trim())).lastIndexOf(true);
  assert.ok(firstCardLine > lastAnswerLine && lastAnswerLine >= 0, `the card's words were not said after the answer's: ${JSON.stringify(c.said.map((s) => s.text.slice(0, 30)))}; answer ends ${JSON.stringify(c.r.answer.slice(-160))}`);
  assert.ok(c.said.every((s) => s.end != null), 'a line was cut off');
  assert.match(c.r.answer, /stages stacked on stages/i, "the card's words are not in the answer");
  console.log(`spoken card: firstWord ${c.r.timings.firstWord} ms, visualStart ${c.r.timings.visualStart}, first box ${c.boxAt} ms, answer said until ${answerEnd} ms, card words from ${c.said[firstCardLine].start} ms`);
});

test('B2 with B3: closing the chat while the answer is said stops the card and says nothing more', async () => {
                                                                                               
                                                                   
  const c = await ask('Draw me a card of how rockets are made, the stages and the engine.', ANSWER, { cancelAt: 2600 });
  assert.equal(c.cancelledAt != null && c.cancelledAt >= 2600, true, 'the close did not happen');
  assert.ok(c.boxAt != null && c.boxAt < c.cancelledAt, 'the card had not started before the close; the test shows nothing');
  const after = c.inks.filter((i) => i.at > c.cancelledAt + 5 && i.kind !== 'clear');
  assert.deepEqual(after, [], `marks after the close: ${JSON.stringify(after)}`);
  const laterWords = c.said.filter((s) => s.start > c.cancelledAt + 5);
  assert.deepEqual(laterWords.map((s) => s.text), [], 'words were said after the close');
  assert.ok(!c.said.some((s) => /could not|stages stacked on stages/i.test(s.text)), `the card spoke: ${JSON.stringify(c.said.map((s) => s.text))}`);
});

                                                                                                                    
                                                                                                   
                                                                                                      
const CLAIMS = 'I started a task to build that heatmap for you, and it will open on its own once it is ready.';

test('B7: an answer left to finish adds its correction line, so the close below is tested on a turn that has one', async () => {
  const c = await ask('Make me a heatmap of my week.', CLAIMS);
  assert.ok(c.said.some((s) => /never|did not|didn't|no task/i.test(s.text) && !s.text.startsWith('I started')), `no correction was said: ${JSON.stringify(c.said.map((s) => s.text))}`);
});

test('B7: closing the chat while the answer is said ends the turn there: no correction, no notice, nothing said after it', async () => {
                                                                           
  const c = await ask('Make me a heatmap of my week.', CLAIMS, { cancelAt: 2600 });
  assert.ok(c.cancelledAt != null && c.said.some((s) => s.start < c.cancelledAt), 'nothing was being said at the close; the test shows nothing');
  const laterWords = c.said.filter((s) => s.start > c.cancelledAt + 5);
  assert.deepEqual(laterWords.map((s) => s.text), [], 'words were said after the close');
  assert.ok(c.r?.error, 'the closed turn ended as if it had finished');
});
