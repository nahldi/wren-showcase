                                                                                                  
  
                                           
  
                                                                                    
                                                                                                 
                                                                                               
                                                                                            
                                                                    
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const coreInvoke = globalThis.__TAURI_INTERNALS__.invoke;
                                                                   
const reads = [];
globalThis.__TAURI_INTERNALS__.invoke = (cmd, args) => {
  if (cmd === 'sessions_list') {
    reads.push(args?.limit);
                                                                
    return Promise.resolve(core.indexed.slice(0, args?.limit ?? 40));
  }
  return coreInvoke(cmd, args);
};
const { sessions } = await loadTogether({ sessions: 'shared/brain/sessions.ts' });

core.indexed = Array.from({ length: 150 }, (_, i) => ({
  kind: 'claude',
  id: `s${String(i).padStart(3, '0')}`,
  title: `Session ${i}`,
  cwd: `C:\\work\\p${i}`,
  updated_ms: 1_800_000_000_000 - i * 60_000,
  last_prompt: '',
  path: '',
}));

test('a read answers a later caller only when it holds enough rows, and each gets what it asked for', async () => {
  sessions.invalidate();
  reads.length = 0;
  const turn = await sessions.list(40);
  assert.equal(turn.length, 40, 'a turn that asked for 40 rows was handed more');
  assert.deepEqual(reads, [80], 'a read for 40 did not ask the index for the shared 80');
  assert.equal(turn[0].id, 's000');

  const found = await sessions.list(80);
  assert.equal(found.length, 80);
  assert.deepEqual(reads, [80], 'a caller wanting 80 re-read the list a turn had just read');

  const page = await sessions.list(200);
  assert.deepEqual(reads, [80, 200], 'the page wanting 200 was answered from a list of 80');
  assert.equal(page.length, 150, 'the page did not get every row the index holds');

  const again = await sessions.list(40);
  assert.equal(again.length, 40);
  assert.deepEqual(reads, [80, 200], 'a list of 200 did not answer a caller wanting 40');

  const soon = await sessions.listSoon(600, 40);
  assert.equal(soon.length, 40, 'the turn budgeted list handed over the page 200');
  assert.deepEqual(reads, [80, 200]);
});

test('a session the page lists past the eightieth row is still found when a message is sent to it', async () => {
                                                                                                                 
                                                                                              
                                           
  const t0 = Date.now();
  mock.timers.enable({ apis: ['Date'], now: t0 });
  try {
    sessions.invalidate();
    reads.length = 0;
    const page = await sessions.list(200);
    assert.equal(page.length, 150);
    mock.timers.tick(20_000);
    assert.equal((await sessions.get('s149'))?.id, 's149');
                                                    
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(reads, [200, 200], 'a look at one card re-read the list smaller than the page read it');
    mock.timers.tick(20_000);
    assert.equal((await sessions.get('s148'))?.id, 's148', 'the second card past the eightieth was not found');
    await new Promise((r) => setTimeout(r, 60));
                                                                                             
                                                                                                 
    mock.timers.tick(70_000);
    await sessions.liveOnly();
    assert.equal(reads.at(-1), 80);
    assert.equal((await sessions.get('s140'))?.id, 's140', 'a card past the eightieth was refused after a smaller read');
    assert.equal(reads.at(-1), 200);
    assert.equal(await sessions.get('no-such-session'), null);
  } finally {
    mock.timers.reset();
  }
});

test('a session finishing clears the list, and the next caller reads again', async () => {
  sessions.invalidate();
  reads.length = 0;
  await sessions.list(40);
  sessions.invalidate();
  await sessions.list(40);
  assert.deepEqual(reads, [80, 80]);
});
