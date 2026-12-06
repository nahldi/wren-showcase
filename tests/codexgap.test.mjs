                                                                           
  
                                      
  
                                                                                               
                                                                                                 
                                                                                               
                                                                                           
                                                                     
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const procs = new Map();

const out = (ch, o) => ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });

                                                                 
const EXEC = [
  { type: 'thread.started', thread_id: 't' },
  { type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: 'Let me check the annual average.' } },
  { type: 'item.completed', item: { id: 'i2', type: 'web_search', query: 'gas 2023' } },
  { type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: 'The U.S. average was $3.52 a gallon.' } },
                                                                       
  { type: 'item.completed', item: { id: 'i4', type: 'agent_message', text: ' Source: EIA.' } },
                                                                    
  { type: 'item.completed', item: { id: 'i5', type: 'agent_message', text: '' } },
  { type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } },
];

                                                                                                   
                                                                       
const AS = [
  ['a', 'Let me check the annual aver'],
  ['a', 'age.'],
  ['b', 'The U.S. average was $3.52 a gallon.\n'],
  ['c', 'Source: EIA.'],
                                                                                             
  ['d', '\n'],
  ['d', '\nMore at eia.gov.'],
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
      const ch = { deliver: callbacks.get(args.onEvent.id), index: 0 };
      procs.set(args.req.id, ch);
      setTimeout(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 4242 } }), 2);
      if (args.req.args.includes('exec')) {
        setTimeout(() => {
          for (const o of EXEC) out(ch, o);
          ch.deliver({ index: ch.index++, message: { t: 'exit', code: 0 } });
        }, 5);
      }
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = procs.get(args.id);
      for (const line of String(args.data).split('\n').filter(Boolean)) {
        const m = JSON.parse(line);
        queueMicrotask(() => {
          if (m.id === 1) out(ch, { id: 1, result: {} });
          else if (m.id === 2) out(ch, { id: 2, result: { account: { type: 'chatgpt' } } });
          else if (m.id === 3) out(ch, { id: 3, result: { thread: { id: 'th1' } } });
          else if (m.id === 4) {
            out(ch, { id: 4, result: { turn: { id: 'tu1' } } });
            for (const [itemId, delta] of AS) out(ch, { method: 'item/agentMessage/delta', params: { threadId: 'th1', turnId: 'tu1', itemId, delta } });
            out(ch, { method: 'turn/completed', params: { turn: { status: 'completed' } } });
          }
        });
      }
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({ cli: 'shared/providers/cli.ts', registry: 'shared/providers/registry.ts' });
const codex = cli.codexCli({ ...registry.defById('chatgpt-plan'), stream: false });
const ask = (extra) => ({ system: 'You answer.', model: 'gpt-6.1-terra', effort: 'low', messages: [{ role: 'user', content: [{ type: 'text', text: 'What did gas cost in 2023?' }] }], ...extra });

test('the one-shot puts a line break between messages, inside the spoken paragraph', async () => {
  const deltas = [];
  const r = await codex.stream(ask({}), (t) => deltas.push(t));
  assert.equal(r.text, 'Let me check the annual average.\nThe U.S. average was $3.52 a gallon. Source: EIA.');
                                                                                             
  assert.ok(r.text.split('\n\n')[0].includes('$3.52'), 'the answer after the search is past the first paragraph, so it is never spoken');
  assert.equal(deltas.join(''), r.text, 'what was shown differs from the answer');
});

test('app-server breaks on a new itemId, never inside one message', async () => {
  const deltas = [];
  const r = await codex.stream(ask({ live: true }), (t) => deltas.push(t));
  assert.equal(r.text, 'Let me check the annual average.\nThe U.S. average was $3.52 a gallon.\nSource: EIA.\nMore at eia.gov.');
  assert.ok(!r.text.includes('\n\n'), 'a blank line at a joint, where speech stops');
  assert.ok(r.text.split('\n\n')[0].includes('$3.52'), 'the answer after the search is past the first paragraph, so it is never spoken');
  assert.equal(deltas.join(''), r.text, 'what was shown differs from the answer');
});

test('messageGap', () => {
  assert.equal(cli.messageGap('', 'a', true), 'a', 'the first message got a break');
  assert.equal(cli.messageGap('end.', 'Next', true), '\nNext');
  assert.equal(cli.messageGap('end. ', 'Next', true), 'Next');
  assert.equal(cli.messageGap('end.', ' Next', true), ' Next');
                                                               
  assert.equal(cli.messageGap('end.\n', '\nNext', true), 'Next');
  assert.equal(cli.messageGap('end.', '\n\nNext', true), '\nNext');
  assert.equal(cli.messageGap('end. ', '\n\nNext', true), '\nNext');
  for (const [a, b] of [['end.\n', '\nNext'], ['end.', '\n\nNext'], ['end. ', '\n \nNext'], ['end.', 'Next']]) {
    assert.ok(!(a + cli.messageGap(a, b, true)).includes('\n\n'), `a blank line at the joint of ${JSON.stringify(a)} and ${JSON.stringify(b)}`);
  }
  assert.equal(cli.messageGap('end.', 'more', false), 'more');
});
