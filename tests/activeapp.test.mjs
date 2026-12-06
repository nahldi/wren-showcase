                                                                                     
  
                                         
  
                                                                                                   
                                                                                                
                                                                                                 
                                                                                                
                                                                                       
  
                                                                                               
                                                                                                  
                                                                 
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

                                                                                    
const TITLE = 'Harrier ledger for the board';
const PROCESS = 'canaryapp.exe';
const PREV_APP = 'canaryprev.exe';
const PAGE = 'The quarterly figures rose by four percent against the spring forecast.';

const files = new Map();
let settings = {};
const outbound = [];
const callbacks = new Map();
let nextCb = 1;

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) {
    if (v === null) delete out[k];
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = merge(out[k], v);
    else out[k] = v;
  }
  return out;
};

const monitor = { id: 0, x: 0, y: 0, w: 1280, h: 720, scale: 1, hz: 60, primary: true, name: 'test' };
const shot = { jpeg_b64: 'AAAA', width: 1280, height: 720, monitor, src_x: 0, src_y: 0, src_w: 1280, src_h: 720 };
const win = { title: TITLE, process: PROCESS, exe: `C:\\Apps\\${PROCESS}`, hwnd: 42 };
const sse = (frames) => frames.map((f) => `event: ${f.type ?? 'message'}\ndata: ${JSON.stringify(f)}\n\n`);
let reply = [];

                                                                                                  
                                                                                          
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...rest) => {
  const t = realSetTimeout(fn, ms, ...rest);
  if (ms >= 10_000) t.unref?.();
  return t;
};
globalThis.window = globalThis;
                                                                                       
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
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
    if (/^http/.test(cmd)) outbound.push({ cmd, text: JSON.stringify(args ?? {}) });
    switch (cmd) {
      case 'settings_get':
        return settings;
      case 'settings_set':
        settings = merge(settings, args.patch);
        return settings;
      case 'secret_names':
        return ['anthropic_key'];
      case 'fs_read':
        if (!files.has(args.rel)) throw new Error('The system cannot find the file specified. (os error 2)');
        return files.get(args.rel);
      case 'fs_write':
        files.set(args.rel, args.text);
        return null;
      case 'fs_write_b64':
        files.set(args.rel, '<jpeg>');
        return args.rel;
      case 'fs_list': {
        const dir = `${args.rel}/`;
        return [...files.keys()].filter((k) => k.startsWith(dir) && !k.slice(dir.length).includes('/')).map((k) => k.slice(dir.length));
      }
      case 'capture_take':
      case 'capture_now':
        return [shot];
      case 'monitors':
        return [monitor];
      case 'active_window':
        return win;
      case 'smart_context_take':
        return { window: win, monitor, cursor: { x: 10, y: 10 }, ocr: [], elements: [], cached: false, ms: 3 };
      case 'foreground_text':
        return { kind: 'page', url: null, title: TITLE, process: PROCESS, text: PAGE, chars: PAGE.length, truncated: false, ms: 4, detail: null };
      case 'http_stream': {
        const deliver = callbacks.get(args.onEvent.id);
        const events = [{ t: 'status', status: 200, headers: [] }, ...reply.map((data) => ({ t: 'chunk', data })), { t: 'done' }];
        queueMicrotask(() => {
          events.forEach((message, index) => deliver({ index, message }));
          deliver({ index: events.length, end: true });
        });
        return null;
      }
      default:
        return null;
    }
  },
};

const { turn, store, registry, history, dictation } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  history: 'shared/brain/history.ts',
  dictation: 'shared/brain/dictation.ts',
});
await store.start();

const MODELS = { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5' }, fast: { provider: 'anthropic-key', model: 'claude-haiku-5-5' } };

                                                                                                
async function askWith(knowApp) {
  await store.set({ models: MODELS, smartContext: { activeWindow: knowApp }, voice: { speakTyped: false } });
  registry.configure(store.get(), ['anthropic_key']);
  const at = Date.now() - 60_000;
  await history.append({ id: `prev-${knowApp}`, at, kind: 'typed', question: 'what is the date', answer: 'It is Sunday.', provider: 'anthropic-key', model: 'claude-opus-5-5', app: PREV_APP });
  reply = sse([
    { type: 'message_start', message: { usage: { input_tokens: 80 } } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: 'The figures rose by four percent.' } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } },
  ]);
  outbound.length = 0;
  const result = await turn.runTurn({ kind: 'typed', text: 'summarize this page' });
  const sent = outbound.filter((o) => o.cmd === 'http_stream').map((o) => o.text).join('\n');
  return { result, sent, all: outbound.map((o) => o.text).join('\n') };
}

test('off: the question reaches the model with the page, and no title or app name goes with it', async () => {
  const { result, sent, all } = await askWith(false);
  assert.ok(sent.length > 0, 'no request reached the route, so nothing here was checked');
  assert.match(result.answer ?? '', /four percent/, 'the turn did not finish with the model answer');
                                                                                                
                                                                                           
  assert.ok(sent.includes('summarize this page'), 'the question was not sent');
  assert.ok(sent.includes('quarterly figures rose'), 'the foreground page was not sent');
  assert.ok(sent.includes('what is the date'), 'the earlier exchange was not sent');
  for (const leak of [TITLE, 'Harrier ledger', PROCESS, 'canaryapp', PREV_APP, 'canaryprev']) {
    assert.equal(all.includes(leak), false, `"${leak}" reached an HTTP command with Know the active app off`);
  }
});

test('on: the same turn tells the model the title and the app, so the check above can fail', async () => {
  const { sent } = await askWith(true);
  assert.ok(sent.includes(TITLE), 'the title was not sent with the switch on');
  assert.ok(sent.includes('canaryapp'), 'the app name was not sent with the switch on');
  assert.ok(sent.includes('canaryprev'), 'the earlier turn\'s app was not sent with the switch on');
});

                                                                                          
const caret = async () => ({ found: true, kind: 'field', host: 'mail.example.com', title: TITLE, process: PROCESS, before: 'Dear Sam,', after: '', selected: '', selection: 'empty', ms: 4 });
const said = 'thanks for the notes i will read them tonight';
const tidy = 'Thanks for the notes. I will read them tonight.';

async function tidyWith(knowApp) {
  await store.set({ models: MODELS, smartContext: { activeWindow: knowApp } });
  registry.configure(store.get(), ['anthropic_key']);
  reply = sse([
    { type: 'content_block_delta', delta: { type: 'text_delta', text: tidy } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
  ]);
  outbound.length = 0;
  const out = await dictation.cleanup(said, caret);
  return { out, sent: outbound.filter((o) => o.cmd === 'http_stream').map((o) => o.text).join('\n') };
}

test('off: dictation\'s tidy-up keeps the words around the caret and leaves out the title and app', async () => {
  const { out, sent } = await tidyWith(false);
  assert.ok(sent.includes('Dear Sam,'), 'the tidy-up was not sent with its caret context');
  assert.equal(sent.includes('Harrier ledger'), false, 'the window title went to the tidy-up model');
  assert.equal(sent.includes('canaryapp'), false, 'the app name went to the tidy-up model');
  assert.equal(out.text, ` ${tidy}`);
});

test('on: dictation\'s tidy-up is told the app and the title', async () => {
  const { sent } = await tidyWith(true);
  assert.ok(sent.includes('Harrier ledger'), 'the title was not sent with the switch on');
  assert.ok(sent.includes('canaryapp'), 'the app name was not sent with the switch on');
});
