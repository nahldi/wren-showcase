                                                                                                
                                                            
  
                                      
  
                                                                                                
                                                                                                 
                                                                                               
                           
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const procs = new Map();
const spawned = [];

const rpc = (ch, o) => ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });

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
      const ch = { deliver: callbacks.get(args.onEvent.id), index: 0, req: args.req };
      procs.set(args.req.id, ch);
      setTimeout(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 4242 } }), 5);
                                                                                                 
      if (args.req.args.includes('exec')) setTimeout(() => ch.deliver({ index: ch.index++, message: { t: 'exit', code: 1 } }), 10);
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = procs.get(args.id);
      ch.written = (ch.written ?? '') + String(args.data);
      for (const line of String(args.data).split('\n').filter(Boolean)) {
        const m = JSON.parse(line);
        queueMicrotask(() => {
          if (m.id === 1) rpc(ch, { id: 1, result: {} });
          else if (m.id === 2) rpc(ch, { id: 2, result: { account: { type: 'chatgpt' } } });
          else if (m.id === 3) rpc(ch, { id: 3, result: { thread: { id: 'th1' } } });
          else if (m.id === 4) {
            rpc(ch, { id: 4, result: { turn: { id: 'tu1' } } });
            rpc(ch, { method: 'item/agentMessage/delta', params: { threadId: 'th1', delta: '{"title":"Pump"}\n' } });
            rpc(ch, { method: 'item/agentMessage/delta', params: { threadId: 'th1', delta: '{"part":{"id":"a"}}\n' } });
            rpc(ch, { method: 'turn/completed', params: { turn: { status: 'completed' } } });
          }
        });
      }
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({ cli: 'shared/providers/cli.ts', registry: 'shared/providers/registry.ts' });
const def = registry.defById('chatgpt-plan');
const codex = cli.codexCli({ ...def, stream: false });
const ask = (extra) => ({ system: 'You draw.', model: 'gpt-6.1-sol', effort: 'low', messages: [{ role: 'user', content: [{ type: 'text', text: 'How does a heat pump work?' }] }], ...extra });

test('a live request (the drawing hand) streams through app-server with every isolation flag', async () => {
  const deltas = [];
  const r = await codex.stream(ask({ live: true, noSearch: true }), (t) => deltas.push(t));
  const req = spawned.at(-1);
  assert.equal(req.program, 'codex');
  assert.equal(req.args[0], 'app-server', `the hand went to ${req.args.slice(0, 3).join(' ')}`);
  for (const flag of ['features.hooks=false', 'features.memories=false', 'features.multi_agent=false', 'features.goals=false', 'features.browser_use=false', 'features.computer_use=false', 'features.image_generation=false', 'features.apps=false', 'mcp_servers={}', 'features.shell_tool=false']) {
    assert.ok(req.args.includes(flag), `app-server ran without ${flag}`);
  }
  assert.deepEqual(req.args.filter((a) => /^web_search=/.test(a)), ['web_search=disabled'], 'the drawing hand was given web search');
                                                                                                  
                                                     
  const sent = procs.get(req.id).written ?? '';
  assert.ok(sent.includes('You are the worker for this one request'), 'the hand was not told it does the work itself');
  assert.ok(!sent.includes('use your own web search tool'), 'the hand was told to search with no search tool');
  assert.equal(deltas.length, 2, 'the scene arrived in one piece, so no part could be placed early');
  assert.equal(r.text, '{"title":"Pump"}\n{"part":{"id":"a"}}\n');
});

test('an answer, with no live flag, keeps the one-shot exec', async () => {
  await codex.stream(ask({}), () => {}).catch(() => {});
  const req = spawned.at(-1);
  assert.ok(req.args.includes('exec'), `the answer went to ${req.args.slice(0, 4).join(' ')}`);
  assert.ok(!req.args.includes('app-server'));
                                                                                               
  for (const flag of ['features.multi_agent=false', 'features.memories=false', 'features.hooks=false']) assert.ok(req.args.includes(flag), `exec ran without ${flag}`);
  assert.equal(req.args.at(-1), '-', 'the stdin marker is no longer last');
                                                                                               
                                                                                               
                                                                                              
  const ws = req.args.filter((a) => /^web_search=/.test(a));
  assert.deepEqual(ws, ['web_search=cached'], `the answer's web search: ${ws}`);
                                                                                                 
                                                                                                  
                                                                                          
  const dev = req.args.find((a) => a.startsWith('developer_instructions='));
  assert.ok(dev, 'the answer carried no developer instructions');
  const text = JSON.parse(dev.slice('developer_instructions='.length));
  assert.ok(text.startsWith('You are the worker for this one request'), `instructions open with: ${text.slice(0, 60)}`);
  assert.ok(text.includes('use your own web search tool'), 'the answer was not pointed at its own search');
  assert.ok(text.endsWith('\n\nYou draw.'), 'the self-work line is not ahead of the prompt, a blank line apart');
});
