                                                                                                    
                                             
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, seedHistory } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

                                               
const PUMP = "Pretend the topic is a bicycle pump diagram; a four-stage card illustrates intake, compression, outlet and valve. This is a fictional fixture with no screen context.";
const DASHBOARD = "The fictional display combines temperature, pressure, flow, volume and speed inputs in five labelled boxes pointing into a sample dashboard. The diagram is generated only for this test.";
const LEARNING = "The sample lesson compares input vs. target in a toy model. An input produces a prediction, a target supplies a reference, and the next diagram connects those concepts.";
const FACTS = "Fictional practice topics include the twelve months, the phases of a toy traffic light, a paper airplane diagram and the difference between circles and triangles.";

test('a synthetic summary stops at its first sentence and fits the compact note', () => {
  const { noteSummary, NOTE_CHARS } = turn;
  assert.equal(NOTE_CHARS, 86, 'the configured note cap changed');
  assert.equal(noteSummary(PUMP), "Pretend the topic is a bicycle pump diagram");
  assert.equal(noteSummary(DASHBOARD), "The fictional display combines temperature, pressure, flow, volume and speed inputs…");
  assert.equal(noteSummary(LEARNING), "The sample lesson compares input vs. target in a toy model");
  assert.equal(noteSummary(FACTS), "Fictional practice topics include the twelve months, the phases of a toy traffic…");
  for (const s of [PUMP, DASHBOARD, LEARNING, FACTS]) assert.ok(noteSummary(s).length <= NOTE_CHARS, `${noteSummary(s).length} characters: ${noteSummary(s)}`);
  assert.equal(noteSummary('Explaining a fictional workflow.'), 'Explaining a fictional workflow');
  assert.equal(noteSummary(null), null);
  assert.equal(noteSummary('   '), null);
});

test('the fallback summary clips a synthetic long question at a word', () => {
  const s = turn.localThreadSummary([{ q: "Draw a card showing how temperature, pressure, flow, volume and speed feed a fictional dashboard" }, { q: "What about flow?" }]);
  assert.equal(s, "You asked about: Draw a card showing how temperature, pressure, flow, volume…; What about flow?.");
  assert.equal(turn.noteSummary(s), "You asked about: Draw a card showing how temperature, pressure, flow, volume…");
});

test('a fictional pump follow-up shows a short note while carrying the whole summary', async () => {
  const MIN = 60_000;
  const now = Date.now();
  const row = (id, minsAgo, question, answer, extra = {}) => ({ id, at: now - minsAgo * MIN, kind: 'typed', question, answer, provider: 'anthropic-key', model: 'claude-sonnet-5-5', ...extra });
  seedHistory(core, [
    row('j1', 50, 'Draw the stages of a bicycle pump moving air into a tire.', 'Intake, compression, outlet and valve.', { timings: { visual: 3000 } }),
    row('j2', 48, 'Draw the stages of a bicycle pump moving air into a tire.', 'A plunger moves air through the outlet valve.', { threadId: 'j1', thread: PUMP, timings: { visual: 3000 } }),
  ]);
  const threads = [];
  const off = turn.on('thread', (e) => threads.push(e));
  turn.closeChat();
  const sent = core.bodies.length;
  try {
    const r = await turn.runTurn({ kind: 'typed', text: 'Can you draw those bicycle pump stages again?' });
    assert.equal(r.threadId, 'j1', 'the follow-up did not return to its fictional chat');
  } finally {
    off();
  }
  assert.equal(threads.length, 1, 'the peek was not told the chat resumed');
  assert.equal(threads[0].summary, "Pretend the topic is a bicycle pump diagram", 'the note received the whole summary');
  const answerBody = core.bodies.slice(sent).map((b) => JSON.stringify(b)).find((b) => !b.includes("Wren's drawing hand"));
  assert.ok(answerBody.includes('This is a fictional fixture with no screen context.'), 'the model lost the rest of the summary');
});
