                                                                   
  
                                                   








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
let reply = [];
const requests = [];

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
    if (cmd !== 'http_stream') return null;
    requests.push(args.req);
    const deliver = callbacks.get(args.onEvent.id);
    const events = [{ t: 'status', status: 200, headers: [] }, ...reply.map((data) => ({ t: 'chunk', data })), { t: 'done' }];
    queueMicrotask(() => {
      events.forEach((message, index) => deliver({ index, message }));
      deliver({ index: events.length, end: true });
    });
    return null;
  },
};

const { dictation, registry, adapters } = await loadTogether({
  dictation: 'shared/brain/dictation.ts',
  registry: 'shared/providers/registry.ts',
  adapters: 'shared/providers/adapters.ts',
});

const sse = (frames) => frames.map((f) => `event: ${f.type ?? 'message'}\ndata: ${JSON.stringify(f)}\n\n`);
                                                                        
const caret = async () => ({ found: true, kind: 'field', host: 'mail.example.com', title: 'New message', process: 'msedge.exe', before: 'Dear Sam,', after: '', selected: '', selection: 'empty', ms: 4 });
const said = 'thanks for the notes i will read them tonight';
const tidy = 'Thanks for the notes. I will read them tonight.';

test('on the Anthropic key, the quick Claude is asked without a temperature and its words are typed', async () => {
                                                                                                                                                                                                        


  registry.configure({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5', effort: 'high' }, fast: { provider: '', model: '' } } }, ['anthropic_key']);
  reply = sse([
    { type: 'message_start', message: { usage: { input_tokens: 80 } } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: tidy } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 20 } },
  ]);
  requests.length = 0;
  const out = await dictation.cleanup(said, caret);
  assert.equal(requests.length, 1, 'one request reached the route');
  const body = JSON.parse(requests[0].body);
  assert.equal(body.model, 'claude-opus-5-5', 'an empty quick job ran a model other than the Answers one');
  assert.equal('temperature' in body, false, 'a current Claude answers 400 to any temperature');
  assert.match(body.messages[0].content[0].text, /<caret_context>[\s\S]*Host: mail\.example\.com[\s\S]*Before: Dear Sam,/);
  assert.equal(out.text, ` ${tidy}`, 'the tidied words, with the space the caret needs');
});

test('on the OpenAI key, the request is sent at all, and its words are typed', async () => {
  registry.configure({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5' }, fast: { provider: 'openai-key', model: 'gpt-6.1-sol' } } }, ['openai_key']);
  reply = sse([
    { type: 'response.output_text.delta', delta: tidy },
    { type: 'response.completed', response: { model: 'gpt-6.1-sol', usage: { input_tokens: 80, output_tokens: 20 } } },
  ]);
  requests.length = 0;
  const out = await dictation.cleanup(said, caret);
  assert.equal(requests.length, 1, 'refused before sending: the route rejects a temperature');
  assert.equal(out.text, ` ${tidy}`);
});

test('a reply that changes the words is thrown away and the spoken words are kept', async () => {
  registry.configure({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5' }, fast: { provider: '', model: '' } } }, ['anthropic_key']);
  reply = sse([
    { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Thanks for the notes. I will read them this evening.' } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
  ]);
  const out = await dictation.cleanup(said, caret);
  assert.equal(out.text, said);
});

test('the Anthropic key sends a temperature only to the models that take one', () => {
  const takes = ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5-20251001', 'claude-sonnet-4-5', 'claude-opus-4-1-20250805', 'claude-sonnet-4-20250514'];
  const refuses = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-1', 'claude-fable-5', 'claude-opus-5', 'claude-sonnet-5', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-mythos-5-1'];
  for (const m of takes) assert.equal(adapters.anthropicTakesTemperature(m), true, m);
  for (const m of refuses) assert.equal(adapters.anthropicTakesTemperature(m), false, m);
});
