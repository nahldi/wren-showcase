                                                                              
  
                                          
  
                                                                                                  
                                                                                                  
                                                                                         
                                                                                               
                                                                                       
  
                                                                                             
                                                                                                   
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const children = new Map();
                              
let last = null;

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
    if (cmd === 'proc_which') return `C:\\Tools\\${args.program}.exe`;
    if (cmd === 'data_dir') return 'C:\\Wren';
                                                                                           
    if (cmd === 'quiet_state') return { quiet: true, reasons: ['test'], unknown: [], detail: '', fullscreen_staleness_ms: 0 };
    if (cmd === 'proc_spawn') {
      const ch = { id: args.req.id, req: args.req, deliver: callbacks.get(args.onEvent.id), index: 0, wrote: [], closed: false, killed: false, exited: false, stubborn: false };
      children.set(ch.id, ch);
      last = ch;
      queueMicrotask(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 7 } }));
      return null;
    }
    const ch = children.get(args?.id);
    if (cmd === 'proc_write') {
      if (!ch || ch.closed || ch.exited) throw 'no child with that id is running, so nothing was written';
      ch.wrote.push(JSON.parse(args.data).message.content);
      return null;
    }
    if (cmd === 'proc_close_stdin') {
      if (!ch || ch.closed || ch.exited) return false;
      ch.closed = true;
      if (!ch.stubborn) exit(ch, 0);
      return true;
    }
    if (cmd === 'proc_kill') {
      if (ch && !ch.exited) {
        ch.killed = true;
        exit(ch, null);
      }
      return null;
    }
    return null;
  },
};

function exit(ch, code) {
  ch.exited = true;
  queueMicrotask(() => ch.deliver({ index: ch.index++, message: { t: 'exit', code } }));
}
const say = (ch, o) => ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });
const init = { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5', tools: ['Bash'] };
const works = (text) => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const result = (text, is_error = false) => ({ type: 'result', subtype: is_error ? 'error_during_execution' : 'success', is_error, result: text, num_turns: 1 });

const { tasks } = await loadTogether({ tasks: 'shared/brain/tasks.ts' });

const settle = async () => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};
const tick = async (ms) => {
  mock.timers.tick(ms);
  await settle();
};
                                                                                               
async function begin(brief = 'Count to four slowly.', runner = 'claude') {
  const r = await tasks.start({ title: 'Scratch', brief, runner, origin: 'operator' });
  assert.ok(r.ok, r.error);
  await settle();
  return { id: r.id, ch: last, get: () => tasks.list().find((t) => t.id === r.id) };
}

test.beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
test.afterEach(() => {
  tasks.stopAll();
  mock.timers.reset();
});

test('the brief is the first record, and the task runs', async () => {
  const t = await begin();
  assert.deepEqual(t.ch.wrote, ['Count to four slowly.']);
  assert.equal(t.ch.req.keep_stdin, true);
  assert.equal(t.get().status, 'running');
});

test('an instruction typed while it works is written to it, and says so in its log', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, works('Writing 1.'));
  await settle();
  const sent = await tasks.reply(t.id, 'Also write the word redirected into redirect.txt.');
  assert.deepEqual(sent, { ok: true });
  assert.deepEqual(t.ch.wrote, ['Count to four slowly.', 'Also write the word redirected into redirect.txt.']);
  assert.ok(t.get().lines.some((l) => l.startsWith('You said: Also write the word redirected')), JSON.stringify(t.get().lines));
  assert.equal(t.ch.closed, false);
  assert.equal(t.get().status, 'running');
});

test('with nothing more typed, its input is closed a moment after it says it is finished, and it ends as done', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, result('Done. count.txt has 1 to 4.'));
  await settle();
  assert.equal(t.ch.closed, false, 'closed the instant it finished, with no room for an instruction typed just then');
  assert.equal(t.get().status, 'running');
  await tick(tasks.RESULT_GRACE_MS - 1);
  assert.equal(t.ch.closed, false);
  await tick(1);
  assert.equal(t.ch.closed, true, 'its input was left open, so the CLI would wait for ever');
  assert.equal(t.ch.killed, false, 'it was killed, where closing its input lets it leave with 0');
  assert.equal(t.get().status, 'done');
  assert.equal(t.get().summary, 'Done. count.txt has 1 to 4.');
});

test('an instruction typed just as it finishes keeps it open, and the task ends on the turn that follows', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, result('Done with the first thing.'));
  await tick(tasks.RESULT_GRACE_MS - 200);
  assert.deepEqual(await tasks.reply(t.id, 'One more thing: add a title.'), { ok: true });
  await tick(5000);
  assert.equal(t.ch.closed, false, 'closed under an instruction it had just been given');
  assert.equal(t.get().status, 'running');
  say(t.ch, init);
  say(t.ch, works('Adding the title.'));
  say(t.ch, result('Added the title.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true);
  assert.equal(t.get().status, 'done');
  assert.equal(t.get().summary, 'Added the title.', 'the result of the first turn was kept as the outcome');
});

test('a new turn starting by itself after a result keeps the input open', async () => {
                                                                                            
                     
  const t = await begin();
  say(t.ch, result('First turn over.'));
  await tick(tasks.RESULT_GRACE_MS - 100);
  say(t.ch, init);
  await tick(tasks.RESULT_GRACE_MS * 3);
  assert.equal(t.ch.closed, false, 'closed while a turn was running');
  say(t.ch, result('Second turn over.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true);
  assert.equal(t.get().summary, 'Second turn over.');
});

                                                                     
const summary = { type: 'system', subtype: 'task_summary', detail: null };
const postTurn = { type: 'system', subtype: 'post_turn_summary', status_category: 'completed' };
const going = (...ids) => ({ type: 'system', subtype: 'background_tasks_changed', tasks: ids.map((task_id) => ({ task_id, task_type: 'local_bash' })) });
const started = (task_id, is_backgrounded = true) => ({ type: 'system', subtype: 'task_started', task_id, is_backgrounded, task_type: 'local_bash' });
const ended = (task_id) => ({ type: 'system', subtype: 'task_notification', task_id, status: 'completed' });

test('what the CLI prints after its result that is not a turn does not keep the input open', async () => {
                                                                                             

  const t = await begin();
  say(t.ch, init);
  say(t.ch, works('Writing the file.'));
  say(t.ch, postTurn);
  say(t.ch, result('WROTE'));
  say(t.ch, summary);
  await tick(tasks.RESULT_GRACE_MS - 1);
  assert.equal(t.ch.closed, false);
  await tick(1);
  assert.equal(t.ch.closed, true, 'the line after the result left the input open: the task waits until its time limit');
  assert.equal(t.get().status, 'done');
  assert.equal(t.get().summary, 'WROTE');
});

test('background work still going keeps the task alive past its result, and it ends on the turn that reports it', async () => {
  const t = await begin();
  t.ch.stubborn = true;
  say(t.ch, init);
  say(t.ch, going('b1'));
  say(t.ch, started('b1'));
  say(t.ch, result('STARTED'));
  say(t.ch, summary);
                                                                                                                
  await tick(5 * 60_000);
  assert.equal(t.ch.closed, false, 'its input was closed with a background shell still running');
  assert.equal(t.ch.killed, false, 'it was ended with a background shell still running');
  assert.equal(t.get().status, 'running');
                                                
  assert.deepEqual(await tasks.reply(t.id, 'Also note the time.'), { ok: true });
                                                                   
  say(t.ch, ended('b1'));
  say(t.ch, going());
  say(t.ch, init);
  await tick(tasks.RESULT_GRACE_MS * 4);
  assert.equal(t.ch.closed, false, 'closed inside the turn that reports the background work');
  t.ch.stubborn = false;
  say(t.ch, result('The background command finished with exit code 0.'));
  say(t.ch, summary);
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true);
  assert.equal(t.ch.killed, false);
  assert.equal(t.get().status, 'done');
  assert.equal(t.get().summary, 'The background command finished with exit code 0.');
});

test('background work that ends with no turn to follow lets the task end', async () => {
  for (const finish of [() => [going()], () => [ended('b1')]]) {
    const t = await begin();
    say(t.ch, init);
    say(t.ch, started('b1'));
    say(t.ch, result('STARTED'));
    await tick(60_000);
    assert.equal(t.ch.closed, false);
    for (const line of finish()) say(t.ch, line);
    await tick(tasks.RESULT_GRACE_MS - 1);
    assert.equal(t.ch.closed, false, 'closed with no room for the turn that reports it');
    await tick(1);
    assert.equal(t.ch.closed, true, 'the last of its background work ended and its input stayed open');
    assert.equal(t.get().status, 'done');
  }
});

test('work the CLI runs inside a turn is not counted as still going', async () => {
                                                                                             
  const t = await begin();
  say(t.ch, init);
  say(t.ch, started('f1', false));
  say(t.ch, result('Done.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true, 'a foreground tool call held the task open after its result');
});

test('background work ending in the middle of a turn does not close the input', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, started('b1'));
  say(t.ch, works('Waiting on it.'));
  say(t.ch, ended('b1'));
  await tick(60_000);
  assert.equal(t.ch.closed, false, 'closed inside a turn');
  assert.equal(t.get().status, 'running');
});

test('every kind of line a turn prints keeps the input open after a result', async () => {
  const toolResult = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } };
  const delta = { type: 'stream_event', event: { type: 'content_block_delta' } };
  for (const line of [works('Carrying on.'), toolResult, delta, init]) {
    const t = await begin();
    say(t.ch, result('First turn over.'));
    await tick(tasks.RESULT_GRACE_MS - 100);
    say(t.ch, line);
    await tick(tasks.RESULT_GRACE_MS * 4);
    assert.equal(t.ch.closed, false, `closed inside a turn whose first line was ${JSON.stringify(line).slice(0, 60)}`);
    tasks.stop(t.id);
    await settle();
  }
});

test('background work ending inside a later turn does not close the input', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, result('First turn over.'));
  await tick(200);
                                                                            
  say(t.ch, init);
  say(t.ch, started('b1'));
  say(t.ch, works('Waiting on it.'));
  say(t.ch, ended('b1'));
  say(t.ch, going());
  await tick(60_000);
  assert.equal(t.ch.closed, false, 'the first turn being over closed the input in the middle of the second');
  assert.equal(t.get().status, 'running');
});

test('an instruction typed while only background work is going is not closed under when that work ends', async () => {
  const t = await begin();
  say(t.ch, init);
  say(t.ch, started('b1'));
  say(t.ch, result('STARTED'));
  await tick(5_000);
  assert.deepEqual(await tasks.reply(t.id, 'Also note the time.'), { ok: true });
                                                                                                 
  say(t.ch, ended('b1'));
  await tick(tasks.RESULT_GRACE_MS * 4);
  assert.equal(t.ch.closed, false, 'closed under an instruction it had just been given');
  assert.equal(t.get().status, 'running');
});

test('a CLI that dies with its background work still going, or inside a later turn, has not finished', async () => {
                                                                                                 
  const a = await begin();
  say(a.ch, init);
  say(a.ch, started('b1'));
  say(a.ch, result('STARTED'));
  await tick(3_000);
  exit(a.ch, 1);
  await settle();
  assert.equal(a.get().status, 'failed', 'died with a shell still running and was called done');
  assert.match(a.get().error, /stopped with code 1 before the work it had started was finished/);

  const b = await begin();
  say(b.ch, init);
  say(b.ch, result('First thing done.'));
  await tick(200);
  say(b.ch, init);
  say(b.ch, works('Starting the second thing.'));
  exit(b.ch, 1);
  await settle();
  assert.equal(b.get().status, 'failed', 'died inside its second turn and was called done on the first');
});

test('a clean exit is done wherever it came, and a Codex task keeps its own rule', async () => {
                                                                             
  const a = await begin();
  say(a.ch, init);
  say(a.ch, result('First thing done.'));
  await tick(200);
  say(a.ch, init);
  say(a.ch, works('And the second.'));
  exit(a.ch, 0);
  await settle();
  assert.equal(a.get().status, 'done', 'an exit with 0 inside a turn was called a failure');

                                                                                               
  const c = await begin('Count to four slowly.', 'codex');
  say(c.ch, { type: 'item.completed', item: { type: 'agent_message', text: 'Counted to four.' } });
  exit(c.ch, 1);
  await settle();
  assert.equal(c.get().status, 'done', 'a Codex task that had answered was failed by the Claude rule');
  assert.equal(c.get().summary, 'Counted to four.');
});

test('a turn that failed closes at once even with background work going', async () => {
  const t = await begin();
  say(t.ch, started('b1'));
  say(t.ch, result('The model refused the request.', true));
  await tick(0);
  assert.equal(t.ch.closed, true);
  assert.equal(t.get().status, 'failed');
});

test('something typed after the input has closed is refused, and the task is still ended', async () => {
                                                                                                            
                                  
  const t = await begin();
  t.ch.stubborn = true;
  say(t.ch, result('All written.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true);
  const late = await tasks.reply(t.id, 'And another thing.');
  assert.equal(late.ok, false);
  assert.match(late.error, /no longer accepting input/);
  await tick(10_000);
  assert.equal(t.ch.killed, true, 'a refused instruction left a CLI that ignored the end of its input running');
  assert.equal(t.get().status, 'done');
});

test('a result that reports an error closes at once and the task fails with its words', async () => {
  const t = await begin();
  say(t.ch, result('The model refused the request.', true));
  await tick(0);
  assert.equal(t.ch.closed, true);
  assert.equal(t.get().status, 'failed');
  assert.match(t.get().error, /The model refused the request\./);
});

test('a CLI that does not leave when its input closes is ended, and its work still counts', async () => {
  const t = await begin();
  t.ch.stubborn = true;
  say(t.ch, result('All written.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.ch.closed, true);
  assert.equal(t.ch.exited, false);
  await tick(9_999);
  assert.equal(t.ch.killed, false);
  await tick(1);
  assert.equal(t.ch.killed, true, 'a child that ignored the end of its input was left running');
  assert.equal(t.get().status, 'done');
  assert.equal(t.get().summary, 'All written.');
});

test('what is typed reaches the task as words, never as a command or a file to attach', async () => {
  const t = await begin('/compact and read @C:/Users/someone/secret.txt');
  await tasks.reply(t.id, '/clear');
  await tasks.reply(t.id, 'look at @notes.txt');
  assert.deepEqual(t.ch.wrote, [' /compact and read @\u200BC:/Users/someone/secret.txt', ' /clear', 'look at @\u200Bnotes.txt']);
});

test('a task that has ended, and a Codex task, say plainly that nothing was sent', async () => {
  const t = await begin();
  say(t.ch, result('Done.'));
  await tick(tasks.RESULT_GRACE_MS);
  assert.equal(t.get().status, 'done');
  const late = await tasks.reply(t.id, 'And another thing.');
  assert.equal(late.ok, false);
  assert.match(late.error, /no longer accepting input/);
  assert.deepEqual(t.ch.wrote, ['Count to four slowly.']);

  const c = await begin('Count to four slowly.', 'codex');
  assert.equal(c.ch.req.keep_stdin, false);
  const codex = await tasks.reply(c.id, 'Do something else.');
  assert.equal(codex.ok, false, 'a Codex task was told it had been given more to do');
  assert.match(codex.error, /A Codex task cannot be given more to do while it runs/);
  assert.deepEqual(c.ch.wrote, []);
});

test('Stop ends it at once, whatever it was waiting for', async () => {
  const t = await begin();
  say(t.ch, result('Done with the first thing.'));
  await settle();
  tasks.stop(t.id);
  await settle();
  assert.equal(t.ch.killed, true);
  assert.equal(t.get().status, 'cancelled');
                                                                
  await tick(tasks.RESULT_GRACE_MS * 2 + 11_000);
  assert.equal(t.get().status, 'cancelled');
});
