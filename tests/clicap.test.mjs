                                                    
  
                                    
  
                                                                                             
                                                                                                   
                                                                                               
                                                                                            
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const channels = new Map();
                                            
const spawned = [];

const answer = [
  { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
  { type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } } },
  { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } } },
  { type: 'result', subtype: 'success', is_error: false, result: 'Done.' },
];

globalThis.window = globalThis;
globalThis.__TAURI_INTERNALS__ = {
  transformCallback(cb) {
    const id = nextCb++;
    callbacks.set(id, cb);
    return id;
  },
  unregisterCallback(id) {
    callbacks.delete(id);
  },
  async invoke(cmd, args) {
    if (cmd === 'proc_spawn') {
      spawned.push(args.req);
      const ch = { deliver: callbacks.get(args.onEvent.id), index: 0 };
      channels.set(args.req.id, ch);
                                                                                     
      queueMicrotask(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 1 } }));
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = channels.get(args.id);
                                                                                                 
      const lines =
        JSON.parse(String(args.data)).message.content === '/clear'
          ? [{ type: 'conversation_reset' }, { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' }, { type: 'result', subtype: 'success', is_error: false, result: '', num_turns: 0 }]
          : answer;
      queueMicrotask(() => {
        for (const o of lines) ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });
      });
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({
  cli: 'shared/providers/cli.ts',
  registry: 'shared/providers/registry.ts',
});

const plan = cli.claudeCli(registry.defById('claude-plan'));
const ask = (maxTokens) => ({ system: 'You are a test.', model: 'claude-sonnet-5-5', maxTokens, messages: [{ role: 'user', content: [{ type: 'text', text: 'Hello.' }] }] });
                                                                                    
const capOfLastSpawn = () => {
  const env = Object.fromEntries(spawned.at(-1)?.env ?? []);
  return env.CLAUDE_CODE_MAX_OUTPUT_TOKENS;
};

test.after(() => cli.releaseCliWarm());

test('a longer answer length reaches the CLI as its output ceiling', async () => {
  await plan.stream(ask(6000), () => {});
  assert.ok(spawned.length >= 1, 'the CLI was never started, so nothing here was checked');
  assert.equal(capOfLastSpawn(), '6000');
});

test('changing the length starts a fresh process, since the CLI reads it once at spawn', async () => {
                                                          
  const cleared = () => new Promise((r) => setTimeout(r, 10));
  await cleared();
  const before = spawned.length;
  await plan.stream(ask(3000), () => {});
  assert.equal(spawned.length, before + 1, 'the warm process kept its old ceiling');
  assert.equal(capOfLastSpawn(), '3000');
                                                                                             
  await cleared();
  await plan.stream(ask(3000), () => {});
  assert.equal(spawned.length, before + 1, 'an unchanged length respawned the CLI');
});

test('a voice-length cap is raised to the floor thinking needs', async () => {
  await plan.stream(ask(700), () => {});
  assert.equal(capOfLastSpawn(), '2048');
});

test('no length asked for leaves the CLI its own default', async () => {
  await plan.stream(ask(undefined), () => {});
  assert.equal(capOfLastSpawn(), undefined);
});
