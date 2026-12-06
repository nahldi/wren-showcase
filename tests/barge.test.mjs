                                                                                                                                             












import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const files = new Map();
let settings = {};
const callbacks = new Map();
let nextCb = 1;
                                                                                            
let script = [];
                                                    
const bodies = [];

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

                                                                                                  
                                                                                          
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...rest) => {
  const t = realSetTimeout(fn, ms, ...rest);
  if (ms >= 10_000) t.unref?.();
  return t;
};
globalThis.window = globalThis;
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
                                                                          
Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise(() => {}) } });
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
                                                                                           
        return [...files.keys()].filter((k) => k.startsWith(`${args.rel}/`)).map((k) => k.slice(args.rel.length + 1)).filter((k) => !k.includes('/'));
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
        bodies.push(JSON.parse(args.req.body ?? '{}'));
        const deliver = callbacks.get(args.onEvent.id);
        const played = [[0, { t: 'status', status: 200, headers: [] }], ...script.map(([ms, data]) => [ms, { t: 'chunk', data }])];
        const last = Math.max(...played.map(([ms]) => ms));
        played.forEach(([ms, message], index) => setTimeout(() => deliver({ index, message }), ms));
        setTimeout(() => {
          deliver({ index: played.length, message: { t: 'done' } });
          deliver({ index: played.length + 1, end: true });
        }, last + 5);
        return null;
      }
      default:
        return null;
    }
  },
};

const { turn, store, registry, speech } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  speech: 'shared/brain/speech.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5' }, fast: { provider: 'anthropic-key', model: 'claude-haiku-5-5' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

                                                                            
const heard = [];
for (const ev of ['partial', 'state', 'done', 'caption', 'ink', 'action']) turn.on(ev, (...a) => heard.push({ ev, a }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (pred, ms = 3000) => {
  const end = Date.now() + ms;
  while (!pred()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await sleep(5);
  }
};

test('a new hold silences the answer on its way: no words, no state, no "Stopped." while they talk', async () => {
                                                                        
  script = [[0, start], [10, words('API keys are secrets. ')], [200, words('ANSWER-A-LATE one. ')], [400, words('ANSWER-A-LATE two.')], [420, stop]];
  const first = turn.runTurn({ kind: 'typed', text: 'how do API keys work' });
  first.catch(() => {});
  await until(() => heard.some((h) => h.ev === 'partial' && String(h.a[0]).includes('secrets')));

  heard.length = 0;
  void turn.beginListening().catch(() => {});
  await sleep(600);                                                                       

  const late = heard.filter((h) => h.ev === 'partial');
  assert.deepEqual(late.map((h) => h.a[0]), [], 'the old answer kept streaming while they held the key');
  assert.equal(heard.filter((h) => h.ev === 'done').length, 0, 'the old turn painted a finished or "Stopped." turn during the hold');
  const states = heard.filter((h) => h.ev === 'state').map((h) => h.a[0]);
  assert.deepEqual(states, ['listening'], `the notch left listening during the hold: ${states.join(', ')}`);
  await assert.rejects(first, /Stopped/);

                                                                                               
                                                                                    
  turn.cancelListening();
  heard.length = 0;
  script = [[0, start], [5, words('A key is a badge.')], [10, stop]];
  const second = await turn.runTurn({ kind: 'typed', text: 'show me how' });
  assert.equal(second.answer, 'A key is a badge.');
  const shown = heard.filter((h) => h.ev === 'partial').map((h) => h.a[0]).join('');
  assert.equal(shown.includes('ANSWER-A-LATE'), false, 'words of the first answer reached the second');
  assert.equal(heard.filter((h) => h.ev === 'done').length, 1, 'exactly one turn finished on screen');

                                                                                       
                                                                                    
  const follow = bodies[bodies.length - 1];
  const carriedText = JSON.stringify(follow.messages.slice(0, -1));
  assert.ok(carriedText.includes('how do API keys work'), 'the interrupted question did not reach the follow-up');
  assert.ok(carriedText.includes('API keys are secrets') && carriedText.includes('they spoke again'), 'the part of the answer they heard was not carried, or not marked cut off');
  assert.equal(carriedText.includes('ANSWER-A-LATE'), false, 'words they never heard were carried');
                                                                                           
  const before = follow.messages[follow.messages.length - 2];
  assert.deepEqual(before.content[before.content.length - 1].cache_control, { type: 'ephemeral' });
  assert.equal(second.threadId != null, true, 'the turn did not say which conversation it belongs to');
});

test('asking again while an answer streams replaces it without a "Stopped." flash', async () => {
  script = [[0, start], [10, words('First answer begins. ')], [300, words('FIRST-LATE.')], [320, stop]];
  const first = turn.runTurn({ kind: 'typed', text: 'first' });
  first.catch(() => {});
  await until(() => heard.some((h) => h.ev === 'partial' && String(h.a[0]).includes('First answer')));
  heard.length = 0;
  script = [[0, start], [50, words('Second answer.')], [400, stop]];
  const second = await turn.runTurn({ kind: 'typed', text: 'second' });
  assert.equal(second.answer, 'Second answer.');
  const done = heard.filter((h) => h.ev === 'done').map((h) => h.a[0]);
  assert.equal(done.length, 1, 'the replaced turn also reported itself finished');
  assert.equal(done[0].answer, 'Second answer.');
  assert.equal(heard.some((h) => h.ev === 'state' && h.a[0] === 'error'), false);
  const shown = heard.filter((h) => h.ev === 'partial').map((h) => h.a[0]).join('');
  assert.equal(shown.includes('FIRST-LATE'), false);
});

                                                                                                
                                                                                                
                                                                 
const fakeSpeaker = (made) => () => {
  made.count++;
  return { text() {}, end() {}, stop() {}, done: Promise.resolve(), result: { status: 'spoken' } };
};

test('a task finishing while they hold the key says nothing over them, and speaks once they are done', async () => {
  const made = { count: 0 };
  const cfg = { speak: true, voice: 'system:default', volunteered: true };
  void turn.beginListening().catch(() => {});
  await until(() => turn.isListening());
  const held = await speech.say('The build finished.', cfg, fakeSpeaker(made), async () => null);
  assert.equal(held, false, 'a held line must report false so the queue keeps it');
  assert.equal(made.count, 0, 'a volunteered line was spoken while they held the talk key');
  turn.cancelListening();
  const said = await speech.say('The build finished.', cfg, fakeSpeaker(made), async () => null);
  assert.equal(said, true);
  assert.equal(made.count, 1, 'the line was not spoken once the hold ended');
});

test('a held announcement waits for the conversation to end, then is delivered', async () => {
  let conversing = true;
  const delivered = [];
  const quiet = { reasons: [], fullscreen_staleness_ms: 0 };
  const q = new turn.QuietAnnouncementQueue(async () => quiet, async (t) => { delivered.push(t); }, Date.now, () => {}, () => conversing);
  await q.offer('t1', 'Your export is ready.');
  assert.deepEqual(delivered, [], 'the queue delivered over a hold or an answer');
  assert.equal(q.pendingCount(), 1);
  conversing = false;
  await q.recheck();
  assert.deepEqual(delivered, ['Your export is ready.']);
  q.dispose();
});

test('Escape still says the turn stopped', async () => {
  script = [[0, start], [10, words('Going on. ')], [300, words('more')], [320, stop]];
  const first = turn.runTurn({ kind: 'typed', text: 'third' });
  first.catch(() => {});
  await until(() => heard.some((h) => h.ev === 'partial' && String(h.a[0]).includes('Going on')));
  heard.length = 0;
  turn.cancel();
  await assert.rejects(first, /Stopped/);
  assert.equal(heard.filter((h) => h.ev === 'done').length, 1, 'a cancelled turn no longer reports that it stopped');
});
