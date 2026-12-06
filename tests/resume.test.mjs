                                                                                                                                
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

const MIN = 60_000;
const now = Date.now();
const row = (id, minsAgo, question, answer, extra = {}) => ({ id, at: now - minsAgo * MIN, kind: 'typed', question, answer, provider: 'anthropic-key', model: 'claude-sonnet-5-5', ...extra });
                                                                                       
seedHistory(core, [
  row('cap1', 170, 'What is the capital of Japan? Use a short sentence.', 'Tokyo is the capital of Japan.'),
  row('sky1', 150, 'In four words or fewer, what colour is a ripe lemon?', 'Yellow.'),
  row('cpu1', 120, 'Briefly describe the job of a computer processor.', 'A processor executes instructions.', { thread: 'A fictional practice session asks about capitals and computer processors.' }),
  row('cpu2', 119, 'And what does a graphics processor do?', 'It performs many parallel calculations.', { threadId: 'cpu1', thread: 'A fictional practice session compares a processor with a graphics processor.' }),
  row('cpu3', 118, 'Sketch a simple diagram of how a mouse click reaches an application.', 'Mouse, input driver, operating system, application.', { threadId: 'cpu1', thread: 'The sample lesson moves from processors to a diagram showing how a mouse click reaches an application.' }),
  row('cpu4', 110, 'List the first twelve counting numbers, one per line.', 'One. Two. Three.', { threadId: 'cpu1', thread: 'The fictional lesson covered processor roles and mouse input, then requested a short counting exercise.' }),
  row('w1', 60, 'How does air pressure affect the boiling point of water? Keep it short.', 'Lower air pressure reduces the boiling temperature.'),
  row('w2', 59, 'And what happens on a high mountain?', 'Water boils at a lower temperature than at sea level.', { threadId: 'w1', thread: 'A fictional science discussion compares boiling points at sea level and on a high mountain.' }),
                                                                           
  row('k1', 100, 'Can you show us a visual of how it works?', 'A sample dashboard combines readings in one display.', { thread: 'A fictional demo mentions Claude Code panes while a sample dashboard displays a tutorial.' }),
  row('k2', 99, 'How does an API access key identify a client?', 'A fictional client includes a sample key with its request.', { threadId: 'k1', thread: 'A fictional demo explains API access keys; no actual account or credential appears.' }),
  row('k3', 98, 'Open the example documentation page.', 'Opening example.com.', { threadId: 'k1', thread: 'A fictional demo explains API access keys and then opens a generic help page.' }),
                                                                                  
  row('h1', 90, 'How can a sample Claude Code hook run a local script?', 'Put a PreToolUse entry in the example settings.json.', { thread: 'Fictional demo: configuring Claude Code hooks with a PreToolUse entry that runs a placeholder script.' }),
]);

const threads = [];
turn.on('thread', (e) => threads.push(e));

async function askAfterClose(text) {
  turn.closeChat();
  threads.length = 0;
  const sent = core.bodies.length;
  const r = await turn.runTurn({ kind: 'typed', text });

  assert.match(r.answer, /^Fine\./, 'the turn did not reach the model and back');
  assert.ok(core.bodies.length > sent, 'no request was sent');
  return { r, body: JSON.stringify(core.bodies.slice(sent)) };
}

test('"Name a secondary colour. Keep it to one word." starts a new chat, not the fruit-colour chat', async () => {
  const { r } = await askAfterClose('Name a secondary colour. Keep it to one word.');
  assert.notEqual(r.threadId, 'sky1', 'it went back to the fruit-colour chat on "colour" and "word"');
  assert.equal(r.resumed, undefined, `it returned to chat ${r.threadId}`);
  assert.equal(r.threadId, r.id, 'a new chat is its own first turn');
  assert.deepEqual(threads, [], 'the peek was told it was continuing an earlier chat');
});

test('"Draw me a simple diagram of how a web page..." starts a new chat, not the mouse-input one', async () => {
  const { r, body } = await askAfterClose('Sketch a simple diagram of how a web page travels from a server to a browser.');
  assert.notEqual(r.threadId, 'cpu1', 'it went back to the mouse-input diagram chat on "draw", "simple" and "diagram"');
  assert.equal(r.resumed, undefined, `it returned to chat ${r.threadId}`);
  assert.equal(body.includes('how a mouse click reaches an application'), false, 'the mouse-input chat was carried into the request');
  assert.deepEqual(threads, []);
});

test('a length asked for is not a topic: "In one brief sentence" alone reopens nothing', async () => {
  const { r } = await askAfterClose('In one brief sentence, how does a bicycle brake work?');
  assert.equal(r.resumed, undefined, `it returned to chat ${r.threadId} on phrasing and sentence length`);
  assert.equal(r.threadId, r.id);
});

test('a product name and a plain verb are not a topic: the session question starts a new chat', async () => {
  const { r, body } = await askAfterClose('Describe the current Claude Code session topic.');
  assert.notEqual(r.threadId, 'k1', 'it went back to the API-keys chat on "Claude", "Code" and "work"');
  assert.equal(r.resumed, undefined, `it returned to chat ${r.threadId}`);
  assert.equal(r.threadId, r.id, 'a new chat is its own first turn');
  assert.equal(body.includes('How does an API access key identify a client'), false, 'the API-keys chat was carried into the request');
  assert.deepEqual(threads, []);
});

test('a follow-up about Claude Code hooks still goes back to the Claude Code chat', async () => {

  const { r } = await askAfterClose('Back to the sample Claude Code hook from earlier, what does it do?');
  assert.equal(r.resumed, true, 'a real return to the hooks chat started a new one');
  assert.equal(r.threadId, 'h1');
});

test('once the hooks chat is warm again, the same topic inside 30 minutes goes back to it', async () => {
  const { r } = await askAfterClose('How can the sample Claude Code hook run before every tool call?');
  assert.equal(r.resumed, true, `a same-topic question minutes after the hooks chat started ${r.threadId}`);
  assert.equal(r.threadId, 'h1');
});

test('the boiling-water follow-up still goes back to its chat, with that chat in the request', async () => {
  const { r, body } = await askAfterClose('And why is the boiling point lower on a high mountain?');
  assert.equal(r.resumed, true, 'a real return to the boiling-water chat started a new one');
  assert.equal(r.threadId, 'w1');
  assert.equal(threads.length, 1, 'the peek was not told it was continuing');
  assert.equal(threads[0].id, 'w1');
  assert.equal(threads[0].resumed, true);
  assert.ok(body.includes('How does air pressure affect the boiling point of water'), 'the earlier exchange was not carried');
  assert.ok(body.includes('high mountain'), 'the earlier exchange was not carried');
});
