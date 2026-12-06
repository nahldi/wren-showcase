                                                                                               
  
                                     
  
                                                                                               
                                                                                                    
                                                                                                    
                                                                                            
                                                                                
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const procs = new Map();
let spawns = 0;
                                                                      
let dying = 0;
const failures = [];

const out = (ch, o) => ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });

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
      spawns++;
      const ch = { deliver: callbacks.get(args.onEvent.id), index: 0 };
      procs.set(args.req.id, ch);
      setTimeout(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 4000 + spawns } }), 2);
      if (dying > 0) {
        dying--;
        ch.dead = true;
        setTimeout(() => {
          ch.deliver({ index: ch.index++, message: { t: 'err', line: 'Error: failed to bind the session store' } });
          ch.deliver({ index: ch.index++, message: { t: 'exit', code: 1 } });
        }, 5);
      }
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = procs.get(args.id);
                                                           
      if (ch.dead) return null;
      for (const line of String(args.data).split('\n').filter(Boolean)) {
        const m = JSON.parse(line);
        queueMicrotask(() => {
          if (m.id === 1) out(ch, { id: 1, result: {} });
          else if (m.id === 2) out(ch, { id: 2, result: { account: { type: 'chatgpt' } } });
          else if (m.id === 3) out(ch, { id: 3, result: { thread: { id: 'th1' } } });
          else if (m.id === 4) {
            out(ch, { id: 4, result: { turn: { id: 'tu1' } } });
            out(ch, { method: 'item/agentMessage/delta', params: { threadId: 'th1', itemId: 'a', delta: '[SCENE3D]\n{"title":"Volcano"}\n' } });
            out(ch, { method: 'turn/completed', params: { turn: { status: 'completed' } } });
          }
        });
      }
      return null;
    }
    if (cmd === 'log_error' || cmd === 'errlog_append') failures.push(args);
    return null;
  },
};

const { cli, registry } = await loadTogether({ cli: 'shared/providers/cli.ts', registry: 'shared/providers/registry.ts' });
const codex = cli.codexCli({ ...registry.defById('chatgpt-plan'), stream: false });
const ask = (extra) => ({ system: 'You draw.', model: 'gpt-6.1-sol', effort: 'low', live: true, noSearch: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'How does a volcano erupt?' }] }], ...extra });

test('one that dies before its first word is started once more, and the second answers', async () => {
  spawns = 0;
  dying = 1;
  const r = await codex.stream(ask(), () => {});
  assert.equal(spawns, 2, `started ${spawns} times`);
  assert.match(r.text, /Volcano/);
});

test('one that dies twice fails, with the exit code and its stderr in the reason', async () => {
  spawns = 0;
  dying = 2;
  await assert.rejects(codex.stream(ask(), () => {}), (e) => {
    assert.match(e.message, /exit 1/);
    assert.match(e.message, /failed to bind the session store/);
    return true;
  });
  assert.equal(spawns, 2, 'it was retried more than once');
});

test('one stopped on purpose is not started again', async () => {
  spawns = 0;
  dying = 1;
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(codex.stream(ask({ signal: ctrl.signal }), () => {}));
  assert.ok(spawns <= 1, `started ${spawns} times after an abort`);
});
