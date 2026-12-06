                                                                                                               







import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window ??= globalThis;
const { history } = await loadTogether({ history: 'shared/brain/history.ts' });

const MIN = 60_000;
const now = 10_000 * MIN;
const opts = { maxTurns: 6, maxChars: 6000, idleMs: 30 * MIN, withinMs: 4 * 60 * MIN, now };
const turn = (id, minsAgo, question, answer, extra = {}) => ({ id, at: now - minsAgo * MIN, kind: 'voice', question, answer, provider: 'p', model: 'm', ...extra });

                                                                                                  
                               
const hwinfo = [
  turn('h2', 85, 'why does HWiNFO need admin rights at startup', 'It reads sensors through a driver.', { threadId: 'h1' }),
  turn('h1', 90, 'how do I start HWiNFO automatically with Windows', 'Use Task Scheduler with highest privileges.'),
];
const recipe = [turn('r1', 20, 'how long do I boil an egg', 'About nine minutes for hard boiled.')];
const all = [...recipe, ...hwinfo];

test('a chat still going continues, whatever the question', () => {
  const c = history.conversationOf(all, 'and a soft one?', opts);
  assert.equal(c.resumed, null);
  assert.equal(c.thread.id, 'r1');
  assert.deepEqual(c.thread.turns.map((t) => t.id), ['r1']);
});

test('after the chat is closed, a follow-up naming an earlier topic goes back to that chat with its context', () => {
                                                                                             
  const c = history.conversationOf(all, 'going back to HWiNFO from earlier, can it start without the admin prompt', { ...opts, closedAt: now - 10 * MIN });
  assert.ok(c.resumed, 'the HWiNFO question started a new chat');
  assert.equal(c.thread.id, 'h1');
  assert.deepEqual(c.thread.turns.map((t) => t.id), ['h1', 'h2'], 'the resumed chat lost its earlier exchanges');
  assert.ok(c.resumed.shared.includes('hwinfo'));
  assert.equal(c.resumed.shape, 'strong');
});

test('a new question on a topic from past 30 minutes ago starts fresh (MAIN 01:5x)', () => {
  const c = history.conversationOf(hwinfo, 'does HWiNFO startup need admin every time', opts);
  assert.equal(c.resumed, null, `it returned to ${c.thread.id} on ${c.resumed?.shared}`);
});

test('a plain follow-up on an old topic past the hour starts fresh; one that names it returns', () => {
                                                                                             
  assert.equal(history.conversationOf(hwinfo, 'and does HWiNFO need admin every time', opts).resumed, null);
  assert.equal(history.conversationOf(hwinfo, 'what you said about HWiNFO last time, does it need admin every time', opts).thread.id, 'h1');
});

test('an unrelated question after a close starts fresh, never merged', () => {
  const c = history.conversationOf(all, 'what is the weather in Chicago tomorrow', { ...opts, closedAt: now - 10 * MIN });
  assert.equal(c.resumed, null);
  assert.equal(c.thread.id, null);
  assert.equal(c.thread.turns.length, 0);
});

test('one shared word is not a topic', () => {
  const c = history.conversationOf(hwinfo, 'what does startup mean in a business plan', opts);
  assert.equal(c.resumed, null, 'one shared word merged two unrelated conversations');
});

test('a resumed chat keeps its whole context on the next follow-up, not only the newest turn', () => {
                                                                                               
                                                                           
  const resumedTurn = turn('h3', 2, 'can HWiNFO start without the admin prompt', 'Yes, with a scheduled task.', { threadId: 'h1' });
  const c = history.conversationOf([resumedTurn, ...all], 'and does it survive an update', { ...opts, closedAt: now - 10 * MIN });
  assert.equal(c.resumed, null);
  assert.equal(c.thread.id, 'h1');
  assert.deepEqual(c.thread.turns.map((t) => t.id), ['h1', 'h2', 'h3']);
});

test('an answer cut off by a new hold is carried and marked as cut off', () => {
  const cut = turn('c1', 1, 'explain API keys', 'An API key is a password for programs', { interrupted: true });
  const c = history.conversationOf([cut], 'so where do I keep mine', opts);
  assert.match(c.thread.turns[0].a, /password for programs \(they spoke again here/);
});

test('topic words stem the forms of one word together', () => {
  const w = history.topicWords('Updating updates, the updated update. Processes process.');
  assert.deepEqual([...w].sort(), ['process', 'updat']);
});
