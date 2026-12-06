                                                       
                                                                                 
                                                                                              
                                                                                                 
                                                                                           
                                                                                                   
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Evt = { t: string; [k: string]: unknown };
const callbacks = new Map<number, (m: unknown) => void>();
let nextCb = 1;
let chunks: string[] = [];
let status = 200;
const notes: { area: string; message: string }[] = [];

const g = globalThis as unknown as Record<string, unknown>;
g.window = globalThis;
g.__TAURI_INTERNALS__ = {
  transformCallback(cb: (m: unknown) => void) {
    const id = nextCb++;
    callbacks.set(id, cb);
    return id;
  },
  unregisterCallback(id: number) {
    callbacks.delete(id);
  },
  async invoke(cmd: string, args: { onEvent?: { id: number }; area?: string; message?: string }) {
    if (cmd === 'log_note') {
      notes.push({ area: String(args.area), message: String(args.message) });
      return null;
    }
    if (cmd !== 'http_stream') return null;
    const deliver = callbacks.get(args.onEvent!.id)!;
    const events: Evt[] = [{ t: 'status', status, headers: [] }, ...chunks.map((data) => ({ t: 'chunk', data })), { t: 'done' }];
    queueMicrotask(() => {
      events.forEach((message, index) => deliver({ index, message }));
      deliver({ index: events.length, end: true });
    });
    return null;
  },
};

type Ipc = typeof import('../../shared/ipc');
const { loadTogether } = (await import(new URL('../../tests/load.mjs', import.meta.url).href)) as { loadTogether: (m: Record<string, string>) => Promise<{ ipc: Ipc }> };
const { ipc } = await loadTogether({ ipc: 'shared/ipc.ts' });

                                                                                             
                                
function anthropic(pieces: string[]): string[] {
  const f = (o: object) => `event: x\ndata: ${JSON.stringify(o)}\n\n`;
  return [
    f({ type: 'message_start', message: { id: 'm', usage: { input_tokens: 9 } } }),
    f({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '[SHEET:close] is how a card ends' } }),
    ...pieces.map((text) => f({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text } })),
    f({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 40 } }),
    f({ type: 'message_stop' }),
  ];
}

async function play(frames: string[]): Promise<string[]> {
  notes.length = 0;
  chunks = [];
                                                         
  const all = frames.join('');
  for (let i = 0; i < all.length; i += 37) chunks.push(all.slice(i, i + 37));
  let seen = '';
  await ipc.httpStream({ url: 'https://example.test/v1/messages', body: '{}' }, (s) => (seen += s));
  assert.equal(seen, all, 'the reply still reaches the caller whole');
  await new Promise((r) => setTimeout(r, 0));
  return notes.filter((n) => n.area === 'card').map((n) => n.message);
}

test('a drawing script that forgot its close is said so in one card line, counts only', async () => {
  const lines = await play(anthropic(['[SHE', 'ET:auto:Air in, hot', ' gas out]\nStart with the air.', ' [NODE:in:Intake]\n[NODE:co:Compressor] [EDGE:in:co:air]\n']));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^drawing script ended: \d+ chars, 1 card opened, 0 closed by the script, so the brain closes it$/);
  assert.ok(!/Intake|Compressor|air/.test(lines[0]), 'no word of the reply is logged');
});

test('a script that closed its card itself says so, and thinking does not count as a close', async () => {
  const lines = await play(anthropic(['[SHEET:auto:Air in]\n[NODE:in:Intake]\n[SHE', 'ET: clo', 'se]\n']));
  assert.deepEqual(lines.map((l) => l.replace(/\d+ chars/, 'N chars')), ['drawing script ended: N chars, 1 card opened, 1 closed by the script']);
});

test('a reply that drew no card writes nothing, nor does a failed request', async () => {
  assert.deepEqual(await play(anthropic(['A jet engine pulls in air and throws it out faster.'])), []);
  status = 500;
  await assert.rejects(play(anthropic(['[SHEET:auto:x]'])));
  status = 200;
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(notes.filter((n) => n.area === 'card').length, 0);
});

test('the text is read from the OpenAI chat and Responses shapes too', () => {
  const chat = ['data: {"choices":[{"delta":{"content":"[SHEET:auto:t]"}}]}', 'data: {"choices":[{"delta":{"content":" [SHEET:close]"}}]}', 'data: [DONE]'].join('\n');
  assert.equal(ipc.streamedText(chat), '[SHEET:auto:t] [SHEET:close]');
  const resp = ['data: {"type":"response.output_text.delta","delta":"[SHEET:100,60:t]"}', 'data: {"type":"response.completed"}'].join('\n');
  assert.equal(ipc.streamedText(resp), '[SHEET:100,60:t]');
  assert.deepEqual(ipc.scriptCards('[SHEET:100,60:t] [BOX:1,1,2,2] [SHEET:auto:u] [SHEET:close]'), { opened: 2, closed: 1 });
});
