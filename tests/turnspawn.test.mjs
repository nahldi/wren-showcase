                                                
  
                                            










import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

                                                                      
core.stdout.claude = [JSON.stringify([
  { pid: 4242, cwd: 'C:\\Users\\op\\Desktop\\projects\\DTHelper', kind: 'interactive', sessionId: 'sess-wren-1', name: 'Wren notch polish', status: 'busy' },
                                                                                           
  { pid: 4343, cwd: 'C:\\Users\\op\\Desktop\\projects\\DTHelper', kind: 'interactive', sessionId: 'sess-no-transcript', name: 'dthelper-80', status: 'busy' },
])];
core.transcripts = { 'sess-wren-1': [{ role: 'user', text: 'Polish the notch', at_ms: 1 }] };

async function ask(text) {
  const spawned = core.spawns.length;
  const sent = core.bodies.length;
  const r = await turn.runTurn({ kind: 'typed', text });
  assert.equal(r.answer, 'Fine.', 'the turn did not reach the model and back');
  assert.ok(core.bodies.length > sent, 'no request was sent');
  return { spawns: core.spawns.slice(spawned), body: JSON.stringify(core.bodies.slice(sent)) };
}

test('a typed question that is not about sessions starts no codex and no claude', async () => {
  const { spawns } = await ask('Name one primary colour. One word.');
  assert.deepEqual(spawns.map((s) => `${s.program} ${s.args.slice(0, 2).join(' ')}`), [], 'a plain question started processes');
});

test('a question about their sessions still lists them, and the model sees the names', async () => {
  const { spawns, body } = await ask('What is my Claude Code session working on?');
  const programs = spawns.map((s) => `${s.program} ${s.args.slice(0, 2).join(' ')}`);
  assert.ok(programs.includes('claude agents --json'), `no live Claude list: ${programs.join('; ')}`);
  assert.ok(programs.includes('codex app-server --stdio'), `no Codex thread list: ${programs.join('; ')}`);
  assert.ok(body.includes('their_sessions') && body.includes('Wren notch polish'), 'the session list did not reach the model');
  assert.ok(!body.includes('dthelper-80'), 'a live claude with no transcript was listed (board C54)');
});

test('the next plain question keeps the names it saw and still starts nothing', async () => {
                                                                                             
  await new Promise((r) => setTimeout(r, 5_200));
  const { spawns, body } = await ask('How many legs does a spider have?');
  assert.deepEqual(spawns, [], 'a plain question started processes');
  assert.ok(body.includes('Wren notch polish'), 'the names seen last were dropped from the context');
});

test('a voice-style ask to message a session by its job is treated as about sessions', () => {
  for (const q of ['tell the Wren one to run the tests', 'send a message to the one working on the notch', 'is codex done yet', 'which agents are running']) {
    assert.equal(turn.ABOUT_SESSIONS.test(q), true, q);
  }
  for (const q of ['what colour is the sky', 'draw me a diagram of a web request', 'how long do I boil an egg', 'summarise this page']) {
    assert.equal(turn.ABOUT_SESSIONS.test(q), false, q);
  }
});
