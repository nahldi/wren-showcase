                                                                                               
            
  
                                          
  
                                                                                                
                                                                                                 
                                                                                                 
                                                                                            
                                                                         
                                                                                                 
                                                                        
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

                                                                                       

const callbacks = new Map();
let nextCb = 1;
                                                                                 
let script = { status: 200, chunks: [] };
let lastReq = null;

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
    lastReq = args.req;
    const deliver = callbacks.get(args.onEvent.id);
    const events = [{ t: 'status', status: script.status, headers: [] }, ...script.chunks.map((data) => ({ t: 'chunk', data })), { t: 'done' }];
    queueMicrotask(() => {
      events.forEach((message, index) => deliver({ index, message }));
      deliver({ index: events.length, end: true });
    });
    return null;
  },
};

const { adapters, responses, registry } = await loadTogether({
  adapters: 'shared/providers/adapters.ts',
  responses: 'shared/providers/responses.ts',
  registry: 'shared/providers/registry.ts',
});

const sse = (frames) => frames.map((f) => `event: ${f.type ?? 'message'}\ndata: ${JSON.stringify(f)}\n\n`);
const ask = { system: 'You are a test.', messages: [{ role: 'user', content: [{ type: 'text', text: 'Tell me a long story.' }] }] };
const run = async (provider, opts) => {
  const shown = [];
  const res = await provider.stream({ ...ask, ...opts }, (d) => shown.push(d));
  return { res, shown: shown.join('') };
};
const def = (id) => registry.defById(id);

                                                                                 

const anthropic = adapters.anthropic(def('anthropic-key'), () => ['anthropic']);
const claudeFrames = (text, stop) =>
  sse([
    { type: 'message_start', message: { usage: { input_tokens: 12 } } },
    ...(text ? [{ type: 'content_block_delta', delta: { type: 'text_delta', text } }] : []),
    { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 2048 } },
    { type: 'message_stop' },
  ]);

test('Anthropic: cut off with text returns the text, flagged', async () => {
  script = { status: 200, chunks: claudeFrames('Once upon a time, there was', 'max_tokens') };
  const { res, shown } = await run(anthropic, { model: 'claude-opus-5-5' });
  assert.equal(res.text, 'Once upon a time, there was');
  assert.equal(shown, res.text);
  assert.equal(res.truncated, true);
});

test('Anthropic: a finished answer is not flagged', async () => {
  script = { status: 200, chunks: claudeFrames('The end.', 'end_turn') };
  const { res } = await run(anthropic, { model: 'claude-opus-5-5' });
  assert.equal(res.text, 'The end.');
  assert.equal('truncated' in res, false);
});

test('Anthropic: the cache meters are kept beside the uncached input, for pricing', async () => {
  script = {
    status: 200,
    chunks: sse([
      { type: 'message_start', message: { usage: { input_tokens: 412, cache_read_input_tokens: 5800, cache_creation_input_tokens: 0 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Canberra.' } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 15 } },
    ]),
  };
  const { res } = await run(anthropic, { model: 'claude-opus-5-5' });
  assert.deepEqual(res.usage, { input: 412, cacheRead: 5800, cacheWrite: 0, output: 15 });
});

test('Anthropic: cut off before any text is still an error, with the reason', async () => {
  script = { status: 200, chunks: claudeFrames('', 'max_tokens') };
  await assert.rejects(run(anthropic, { model: 'claude-opus-5-5' }), /whole answer budget thinking/);
});

test('Anthropic: the effort the picker offers is the effort the request carries', async () => {
  script = { status: 200, chunks: claudeFrames('ok', 'end_turn') };
  for (const model of ['claude-opus-5-5', 'claude-haiku-5-5', 'claude-opus-4-6', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001', 'claude-sonnet-4-20250514']) {
    const offered = adapters.anthropicEfforts(model);
    if (!offered.length) {
      await run(anthropic, { model, effort: 'high' });
      assert.equal(JSON.parse(lastReq.body).output_config, undefined, `${model} must carry no effort`);
      continue;
    }
    for (const effort of offered) {
      await run(anthropic, { model, effort });
      assert.equal(JSON.parse(lastReq.body).output_config?.effort, effort, `${model} ${effort}`);
    }
  }
                                                                                          
  await run(anthropic, { model: 'claude-opus-4-6', effort: 'xhigh' });
  assert.equal(JSON.parse(lastReq.body).output_config.effort, 'high');
                                                                             
  assert.equal(Object.fromEntries(lastReq.headers)['x-api-key'], `{{secret:${def('anthropic-key').secret}}}`);
  assert.match(Object.fromEntries(lastReq.headers)['x-api-key'], /^\{\{secret:[a-z_]+\}\}$/);
});

                                                                                                                   

const groq = adapters.openaiCompat(def('groq'), () => ['groq_key']);
const chatFrames = (text, finish) => [
  ...sse([{ choices: [{ delta: { content: text } }] }, { choices: [{ delta: {}, finish_reason: finish }] }]),
  'data: [DONE]\n\n',
];

test('OpenAI-compatible: finish_reason length flags the answer', async () => {
  script = { status: 200, chunks: chatFrames('Partly written', 'length') };
  const { res } = await run(groq, { model: 'meta-llama/llama-4-scout-17b-16e-instruct' });
  assert.equal(res.text, 'Partly written');
  assert.equal(res.truncated, true);
});

test('OpenAI-compatible: finish_reason stop does not', async () => {
  script = { status: 200, chunks: chatFrames('Done.', 'stop') };
  const { res } = await run(groq, { model: 'meta-llama/llama-4-scout-17b-16e-instruct' });
  assert.equal('truncated' in res, false);
});

                                                                          

const ollama = adapters.ollama(def('ollama'));

test('Ollama: done_reason length flags the answer, stop does not', async () => {
  const nd = (reason) => [JSON.stringify({ message: { content: 'Some words' }, done: false }) + '\n', JSON.stringify({ message: { content: '' }, done: true, done_reason: reason }) + '\n'];
  script = { status: 200, chunks: nd('length') };
  assert.equal((await run(ollama, { model: 'qwen2.5vl:7b' })).res.truncated, true);
  script = { status: 200, chunks: nd('stop') };
  assert.equal('truncated' in (await run(ollama, { model: 'qwen2.5vl:7b' })).res, false);
});

                                                                          

const gemini = adapters.gemini(def('gemini'), () => ['gemini_key']);

test('Gemini: MAX_TOKENS flags the answer, STOP does not', async () => {
  const g = (reason) => sse([{ candidates: [{ content: { parts: [{ text: 'Half an answer' }] } }] }, { candidates: [{ content: { parts: [] }, finishReason: reason }] }]);
  script = { status: 200, chunks: g('MAX_TOKENS') };
  const cut = (await run(gemini, { model: 'gemini-2.5-flash' })).res;
  assert.equal(cut.text, 'Half an answer');
  assert.equal(cut.truncated, true);
  script = { status: 200, chunks: g('STOP') };
  assert.equal('truncated' in (await run(gemini, { model: 'gemini-2.5-flash' })).res, false);
});

                                                                                              

const openai = responses.openaiResponses(def('openai-key'), () => ['openai_key']);
const respFrames = (text, terminal) =>
  sse([
    ...(text ? [{ type: 'response.output_text.delta', delta: text }] : []),
    terminal,
  ]);

test('Responses: incomplete for max_output_tokens with text returns it flagged', async () => {
  script = { status: 200, chunks: respFrames('The first half', { type: 'response.incomplete', response: { model: 'gpt-6.1-sol', incomplete_details: { reason: 'max_output_tokens' }, usage: { input_tokens: 9, output_tokens: 1400 } } }) };
  const { res } = await run(openai, { model: 'gpt-6.1-sol' });
  assert.equal(res.text, 'The first half');
  assert.equal(res.truncated, true);
  assert.equal(res.usage.output, 1400);
});

test('Responses: any other incomplete still fails, and so does a length stop with no text', async () => {
  script = { status: 200, chunks: respFrames('Some text', { type: 'response.incomplete', response: { incomplete_details: { reason: 'content_filter' } } }) };
  await assert.rejects(run(openai, { model: 'gpt-6.1-sol' }), /stopped early \(content_filter\)/);
  script = { status: 200, chunks: respFrames('', { type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' } } }) };
  await assert.rejects(run(openai, { model: 'gpt-6.1-sol' }), /stopped early \(max_output_tokens\)/);
});

test('Responses: completed is not flagged', async () => {
  script = { status: 200, chunks: respFrames('All of it.', { type: 'response.completed', response: { model: 'gpt-6.1-sol', usage: {} } }) };
  const { res } = await run(openai, { model: 'gpt-6.1-sol' });
  assert.equal('truncated' in res, false);
});
