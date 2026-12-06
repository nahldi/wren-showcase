                                                                                                                                                                                                                                                                                                     
  
                                               









import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
let script = [];
const channels = new Map();
const spawned = [];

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
      const lines = script.map((o) => JSON.stringify(o));
      queueMicrotask(() => {
        for (const line of lines) ch.deliver({ index: ch.index++, message: { t: 'out', line } });
      });
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({ cli: 'shared/providers/cli.ts', registry: 'shared/providers/registry.ts' });
const plan = cli.claudeCli(registry.defById('claude-plan'));
const ask = (extra) => ({ system: 'You answer.', model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: [{ type: 'text', text: 'What did gas cost in 2023?' }] }], ...extra });

const ev = (event) => ({ type: 'stream_event', event });
const words = (text) => ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
                                                                                                
const searched = [
  { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
  ev({ type: 'message_start', message: { usage: { input_tokens: 10 } } }),
  words('Let me look that up.'),
  ev({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }),
  ev({ type: 'message_stop' }),
  ev({ type: 'message_start', message: { usage: { input_tokens: 900 } } }),
  words('It averaged $3.52 a gallon.'),
  ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } }),
  ev({ type: 'message_stop' }),
  { type: 'result', subtype: 'success', is_error: false, result: 'It averaged $3.52 a gallon.' },
];

test.after(() => cli.releaseCliWarm());

const after = (args, flag) => args[args.indexOf(flag) + 1];

                                                              
const names = (v) => String(v).split(/[,\s]+/).filter(Boolean);

test('an answer runs with web search alone, and WebFetch disallowed', async () => {
  script = searched;
  const deltas = [];
  const r = await plan.stream(ask({}), (t) => deltas.push(t));
  const args = spawned.at(-1).args;
  assert.equal(after(args, '--allowed-tools'), 'WebSearch');
  const off = names(after(args, '--disallowed-tools'));
  assert.ok(!off.includes('WebSearch'), `the answer disallowed search: ${off}`);
  assert.ok(off.includes('WebFetch'), `the answer may fetch: ${off}`);
  for (const t of ['Bash', 'Edit', 'Write', 'Read', 'Task']) assert.ok(off.includes(t), `the answer may run ${t}`);
                                                                                                                      

  assert.deepEqual(names(after(args, '--tools')), ['WebSearch'], 'the answer has more than web search');
  assert.ok(!args.some((a) => names(a).includes('WebFetch') && a !== after(args, '--disallowed-tools')), 'WebFetch is offered somewhere');
  assert.equal(after(args, '--permission-mode'), 'dontAsk');
  assert.deepEqual(JSON.parse(after(args, '--settings')), { disableAllHooks: true });
  assert.equal(args.filter((a) => a === '--settings').length, 1, 'two --settings, so one replaced the other');
                                                                                                 
                                                                                                                    
  assert.equal(r.text, 'Let me look that up.\nIt averaged $3.52 a gallon.');
  assert.ok(r.text.split('\n\n')[0].includes('$3.52'), 'the answer after the search is past the first paragraph, so it is never spoken');
  assert.equal(deltas.join(''), r.text);
});

test('a new message whose line breaks come in two deltas makes no blank line (VISUALS 01:50)', async () => {
  script = [
    { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
    ev({ type: 'message_start', message: { usage: { input_tokens: 10 } } }),
    words('Let me look that up.'),
    ev({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }),
    ev({ type: 'message_start', message: { usage: { input_tokens: 900 } } }),
    words('\n'),
    words('\nIt averaged $3.52 a gallon.'),
    ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } }),
    { type: 'result', subtype: 'success', is_error: false, result: 'It averaged $3.52 a gallon.' },
  ];
  const r = await plan.stream(ask({}), () => {});
  assert.equal(r.text, 'Let me look that up.\nIt averaged $3.52 a gallon.');
});

test('the drawing hand (noSearch) runs with neither', async () => {
  script = searched;
  await plan.stream(ask({ noSearch: true, fresh: true }), () => {});
  const req = spawned.find((s) => after(s.args, '--allowed-tools') === '');
  assert.ok(req, 'no request spawned with nothing allowed');
  const off = names(after(req.args, '--disallowed-tools'));
  assert.ok(off.includes('WebSearch') && off.includes('WebFetch'), `the hand was given search or fetch: ${off}`);
  assert.equal(after(req.args, '--tools'), '', 'the hand has tools');
  assert.ok(!names(after(req.args, '--allowed-tools')).includes('WebFetch'));
  assert.equal(after(req.args, '--permission-mode'), 'dontAsk');
  assert.deepEqual(JSON.parse(after(req.args, '--settings')), { disableAllHooks: true });
});

test('fast mode merges into the one --settings, hooks still off', async () => {
  script = searched;
  await plan.stream(ask({ model: 'claude-opus-5-5', speed: 'fast' }), () => {});
  const args = spawned.at(-1).args;
  assert.equal(args.filter((a) => a === '--settings').length, 1, 'two --settings, so one replaced the other');
  assert.deepEqual(JSON.parse(after(args, '--settings')), { disableAllHooks: true, fastMode: true });
  assert.equal(after(args, '--tools'), 'WebSearch');
  assert.equal(after(args, '--permission-mode'), 'dontAsk');
});

test('the two do not share a warm process', () => {
  const sigs = spawned.map((s) => after(s.args, '--allowed-tools'));
  assert.ok(sigs.includes('WebSearch') && sigs.includes(''), `spawned: ${sigs}`);
});
