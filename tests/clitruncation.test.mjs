                                                                        
  
                                             
  
                                                                                               
                                                                                               
                                                                                                   
                                                                                                  
                                                                                   
                                                                                                 
                                  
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

const { cli, registry } = await loadTogether({
  cli: 'shared/providers/cli.ts',
  registry: 'shared/providers/registry.ts',
});

const plan = cli.claudeCli(registry.defById('claude-plan'));
const ask = { system: 'You are a test.', model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: [{ type: 'text', text: 'Tell me a long story.' }] }] };

                                                                                           
const lines = (text, stop) => [
  { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
  { type: 'stream_event', event: { type: 'message_start', message: { usage: { input_tokens: 12 } } } },
  ...(text ? [{ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } }] : []),
  { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 2048 } } },
  { type: 'stream_event', event: { type: 'message_stop' } },
  { type: 'result', subtype: 'success', is_error: false, result: text, stop_reason: stop },
];

                                                                                               
                                       
test.after(() => cli.releaseCliWarm());

   
                                                                                                                                                                                              
   
const recordedCutOff = (chunks) => [
  { type: 'system', subtype: 'init', model: 'claude-haiku-5-5' },
  ...chunks.flatMap((text, i) => [
    { type: 'stream_event', event: { type: 'message_start', message: { usage: { input_tokens: 4 } } } },
    { type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } },
    { type: 'assistant', message: { content: [{ type: 'text', text }], stop_reason: null } },
    { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 40 } } },
    ...(i < chunks.length - 1 ? [{ type: 'user', message: { content: [{ type: 'text', text: 'Output token limit hit. Resume directly, no apology, no recap of what you were doing.' }] } }] : []),
  ]),
  { type: 'assistant', message: { content: [{ type: 'text', text: "API Error: Claude's response exceeded the 40 output token maximum. To configure this behavior, set the CLAUDE_CODE_MAX_OUTPUT_TOKENS environment variable." }], stop_reason: 'stop_sequence' } },
  { type: 'result', subtype: 'success', is_error: true, stop_reason: 'stop_sequence', num_turns: chunks.length, result: "API Error: Claude's response exceeded the 40 output token maximum. To configure this behavior, set the CLAUDE_CODE_MAX_OUTPUT_TOKENS environment variable." },
];

const run = async () => {
  const shown = [];
  const res = await plan.stream(ask, (d) => shown.push(d));
  return { res, shown: shown.join('') };
};

test('an answer stopped at its output limit keeps its words and is flagged', async () => {
  script = lines('Once upon a time there was a', 'max_tokens');
  const { res, shown } = await run();
  assert.ok(spawned.length >= 1, 'the CLI was never started, so nothing here was checked');
  assert.ok(spawned[0].args.includes('--include-partial-messages'), 'without partial messages the CLI never reports a stop reason');
  assert.equal(res.text, 'Once upon a time there was a');
  assert.equal(shown, 'Once upon a time there was a', 'the partial words were shown as they came');
  assert.equal(res.truncated, true);
});

test('the CLI\'s real cut-off, resumed three times and then an error, keeps every word and is flagged', async () => {
  const chunks = ['1 2 3 4 5 ', '6 7 8 9 10 ', '11 12 13 14 15 ', '16 17 18 19 20'];
  script = recordedCutOff(chunks);
  const { res, shown } = await run();
  assert.equal(res.text, chunks.join(''), 'the words already shown were thrown away');
  assert.equal(shown, chunks.join(''));
  assert.equal(res.truncated, true);
  assert.ok(!/API Error/.test(res.text), 'the CLI\'s own error line was passed off as the answer');
});

test('an error that is not a cut-off still fails the turn', async () => {
  script = [
    { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
    { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Something else went wrong.' },
  ];
  await assert.rejects(run(), /Something else went wrong/);
});

test('an answer that finished is not flagged', async () => {
  script = lines('The end.', 'end_turn');
  const { res } = await run();
  assert.equal(res.text, 'The end.');
  assert.equal(res.truncated, undefined);
});

test('a cut-off with no words at all is not offered as a partial answer', async () => {
  script = lines('', 'max_tokens');
  const { res } = await run();
  assert.equal(res.truncated, undefined);
});
