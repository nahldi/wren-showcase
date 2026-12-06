                                                       
  
                                              
  
                                                                                              
                                                                                           
                                                                                                 
                                                                                               
                                                          
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const files = new Map();
const writes = [];
let settings = { privacy: { history: false, keepScreensInHistory: true } };

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) {
    if (v === null) delete out[k];
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = merge(out[k], v);
    else out[k] = v;
  }
  return out;
};

globalThis.window = globalThis;
globalThis.__TAURI_INTERNALS__ = {
  transformCallback: () => 1,
  unregisterCallback() {},
  async invoke(cmd, args) {
    switch (cmd) {
      case 'settings_get':
        return settings;
      case 'settings_set':
        settings = merge(settings, args.patch);
        return settings;
      case 'secret_names':
        return [];
      case 'fs_read':
        if (!files.has(args.rel)) throw new Error('The system cannot find the file specified. (os error 2)');
        return files.get(args.rel);
      case 'fs_write':
        writes.push(args.rel);
        files.set(args.rel, args.text);
        return null;
      case 'fs_write_b64':
        writes.push(args.rel);
        files.set(args.rel, '<jpeg>');
        return args.rel;
      case 'fs_list': {
        const dir = `${args.rel}/`;
        return [...files.keys()].filter((k) => k.startsWith(dir) && !k.slice(dir.length).includes('/')).map((k) => k.slice(dir.length));
      }
      case 'fs_remove':
        files.delete(args.rel);
        return null;
      default:
        return null;                           
    }
  },
};

const { history, store } = await loadTogether({
  history: 'shared/brain/history.ts',
  store: 'shared/brain/store.ts',
});
await store.start();

const turn = (id, at, q) => ({ id, at, kind: 'typed', question: q, answer: `answer to ${q}`, provider: 'anthropic-key', model: 'claude-opus-5-5' });
const now = Date.now();

test('off: neither the turn nor its screenshot is written, and Chat still shows it', async () => {
  await history.append(turn('a1', now - 60_000, 'first'), 'base64-jpeg');
  await history.append(turn('a2', now - 30_000, 'second'));
  assert.deepEqual(writes, [], `wrote ${writes.join(', ')}`);
  const listed = await history.list(10);
  assert.deepEqual(listed.map((t) => t.id), ['a2', 'a1']);
  assert.equal(listed[1].shot, undefined, 'no picture was kept for a turn that was not kept');
});

test('off: a follow-up still has its thread', async () => {
  const th = await history.thread({ maxTurns: 4, maxChars: 4000, idleMs: 30 * 60_000 });
  assert.deepEqual(th.turns.map((t) => t.id), ['a1', 'a2']);
});

test('off: deleting a turn held in memory touches no file', async () => {
  await history.remove('a1');
  assert.deepEqual((await history.list(10)).map((t) => t.id), ['a2']);
  assert.deepEqual(writes, []);
});

test('on again: turns go to the day file, and the ones held this run are still listed', async () => {
  await store.set({ privacy: { history: true } });
  await history.append(turn('b1', now, 'third'), 'base64-jpeg');
  assert.equal(writes.length, 2, `wrote ${writes.join(', ')}`);
  assert.ok(writes.some((w) => /^history\/\d{4}-\d{2}-\d{2}\.jsonl$/.test(w)));
  assert.ok(writes.some((w) => w === 'history/shots/b1.jpg'));
  const day = [...files.entries()].find(([k]) => k.endsWith('.jsonl'))[1];
  assert.match(day, /"id":"b1"/);
  assert.doesNotMatch(day, /"id":"a2"/, 'a turn from while it was off is never written later');
  assert.deepEqual((await history.list(10)).map((t) => t.id), ['b1', 'a2']);
});

test('clearing history clears the held turns too', async () => {
  await history.clear();
  assert.deepEqual(await history.list(10), []);
});
