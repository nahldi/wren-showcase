                                                                                                                  








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const files = new Map();
let settings = {};
const callbacks = new Map();
let nextCb = 1;
                                                                       
const requests = [];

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
const win = { title: 'Console', process: 'msedge.exe', exe: 'C:\\Apps\\msedge.exe', hwnd: 7 };
const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const words = (text) => frame({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
const start = frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } });
const stop = frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } });

const answerScript = [start, words('Updates come from the server to you. [VISUAL:how an update reaches you] '), words('That is the whole path.'), stop];
let cardScript = [start, words('The server sends it. [SHEET:auto:An update reaches you] [NODE:srv:Server] [NODE:you:You] [EDGE:srv>you:] [SHEET:close]'), stop];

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
      case 'fs_list':
        return [];
      case 'capture_take':
      case 'capture_now':
        return [shot];
      case 'monitors':
        return [monitor];
      case 'active_window':
        return win;
      case 'smart_context_take':
        return { window: win, monitor, cursor: { x: 10, y: 10 }, ocr: [], elements: [], cached: false, ms: 3 };
      case 'http_stream': {
        const body = JSON.parse(args.req.body ?? '{}');
        requests.push(body);
        const card = JSON.stringify(body).includes("Wren's drawing hand");
        const deliver = callbacks.get(args.onEvent.id);
        const played = [{ t: 'status', status: 200, headers: [] }, ...(card ? cardScript : answerScript).map((data) => ({ t: 'chunk', data }))];
        played.forEach((message, index) => setTimeout(() => deliver({ index, message }), 5 * index));
        setTimeout(() => {
          deliver({ index: played.length, message: { t: 'done' } });
          deliver({ index: played.length + 1, end: true });
        }, 5 * played.length + 5);
        return null;
      }
      default:
        return null;
    }
  },
};

const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();

const isCard = (b) => JSON.stringify(b).includes("Wren's drawing hand");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (pred, ms = 5000) => {
  const end = Date.now() + ms;
  while (!pred()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await sleep(5);
  }
};

async function cardFor(chatEffort) {
  requests.length = 0;
  await store.set({
    models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: chatEffort }, fast: { provider: 'anthropic-key', model: 'claude-haiku-5-5' } },
    voice: { speakTyped: false },
  });
  registry.configure(store.get(), ['anthropic_key']);
  await turn.runTurn({ kind: 'typed', text: 'how does an update reach me', role: 'fast' }).catch(() => {});
  await until(() => requests.some(isCard));
  return { answer: requests.find((b) => !isCard(b)), card: requests.find(isCard) };
}

test('a fast-role turn still draws its card on the Answers model, with room to think', async () => {
  const { answer, card } = await cardFor('high');
  assert.equal(answer.model, 'claude-haiku-5-5', 'the control: the turn itself ran on the fast role');
  assert.equal(card.model, 'claude-sonnet-5-5', 'the card was drawn on the fast model, not the Answers model');
  assert.equal(card.output_config?.effort, 'medium', 'the Answers effort was not capped at medium for the card');
  assert.ok(card.max_tokens >= 4000, `the card had ${card.max_tokens} tokens, too few for a thinking model`);
});

test('a card whose first mark comes before any [SHEET] opens its own card instead of losing the marks', async () => {
                                                                                  
                                                                                                
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  cardScript = [start, words('Here is the answer. [LINE:10,20>60,20:answer back] [TEXT:6,6:Reply] [SHEET:close] [TEXT:6,40:after]'), stop];
  try {
    await cardFor('high');
    await until(() => inks.some((i) => i.kind === 'text'), 5000);
  } finally {
    off();
    cardScript = [start, words('The server sends it. [SHEET:auto:An update reaches you] [NODE:srv:Server] [NODE:you:You] [EDGE:srv>you:] [SHEET:close]'), stop];
  }
  const kinds = inks.map((i) => i.kind).filter((k) => k !== 'clear');
  const sheetAt = kinds.indexOf('sheet');
  assert.ok(sheetAt >= 0, `no card was opened: ${kinds.join(',')}`);
  assert.ok(sheetAt < kinds.indexOf('line'), 'the card opened after its first mark');
  assert.equal(inks.filter((i) => i.kind === 'text').length, 1, 'a mark after the card closed was drawn');
});

test('an Answers effort below the cap is kept as chosen', async () => {
  const { card } = await cardFor('low');
  assert.equal(card.model, 'claude-sonnet-5-5');
  assert.equal(card.output_config?.effort, 'low');
});
