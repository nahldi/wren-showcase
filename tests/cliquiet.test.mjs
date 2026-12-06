                                                                                    
  
                                           












import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const channels = new Map();
                                                                      
let last = null;
const killed = [];

const out = (ch, o) => ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });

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
      const ch = { id: args.req.id, deliver: callbacks.get(args.onEvent.id), index: 0 };
      channels.set(args.req.id, ch);
      last = ch;
      queueMicrotask(() => ch.deliver({ index: ch.index++, message: { t: 'started', pid: 1 } }));
      return null;
    }
    if (cmd === 'proc_kill') {
      killed.push(args.id);
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = channels.get(args.id);
      for (const line of String(args.data).split('\n').filter(Boolean)) {
        let m;
        try {
          m = JSON.parse(line);
        } catch {
          continue;
        }
        queueMicrotask(() => {
                                                                                                  
          if (m.type === 'user' && m.message?.content === '/clear') {
            out(ch, { type: 'conversation_reset' });
            out(ch, { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
            out(ch, { type: 'result', subtype: 'success', is_error: false, result: '', num_turns: 0 });
          } else if (m.id === 1 && m.method === 'initialize') out(ch, { id: 1, result: {} });
          else if (m.id === 2) out(ch, { id: 2, result: { account: { type: 'chatgpt' } } });
          else if (m.id === 3) out(ch, { id: 3, result: { thread: { id: 'th1' } } });
          else if (m.id === 4) out(ch, { id: 4, result: { turn: { id: 'tu1' } } });
        });
      }
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({
  cli: 'shared/providers/cli.ts',
  registry: 'shared/providers/registry.ts',
});

const claude = cli.claudeCli(registry.defById('claude-plan'));
const codex = cli.codexCli({ ...registry.defById('chatgpt-plan'), stream: false });
                                                                                     
const claudeAsk = (n) => ({ system: `You are test ${n}.`, model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: [{ type: 'text', text: 'Write a long essay.' }] }] });
const codexAsk = () => ({ system: 'You answer.', model: 'gpt-6.1-terra', effort: 'low', live: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'Write a long essay.' }] }] });

                                                                                                       
const settle = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const tick = async (ms) => {
  mock.timers.tick(ms);
  await settle();
};
const say = (o) => out(last, o);
const exit = (code) => last.deliver({ index: last.index++, message: { t: 'exit', code } });

                  
const words = (text) => ({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } });
const thinking = () => ({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '...' } } });
const end = (text) => [
  { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5000 } } },
  { type: 'result', subtype: 'success', is_error: false, result: text, stop_reason: 'end_turn' },
];
                            
const delta = (text) => ({ method: 'item/agentMessage/delta', params: { threadId: 'th1', turnId: 'tu1', itemId: 'a', delta: text } });
const reasoning = () => ({ method: 'item/reasoning/summaryTextDelta', params: { threadId: 'th1', turnId: 'tu1', delta: '...' } });
const completed = () => ({ method: 'turn/completed', params: { turn: { status: 'completed' } } });

                                                                   
const start = async (provider, request) => {
  const shown = [];
  const t = { shown, res: null, err: null, over: false, proc: null };
  provider.stream(request, (d) => shown.push(d)).then(
    (r) => Object.assign(t, { res: r, over: true }),
    (e) => Object.assign(t, { err: e, over: true }),
  );
                                                                                                   
  await settle();
  await tick(3_000);
  await settle();
  t.proc = last;
  return t;
};

test.beforeEach(() => {
  killed.length = 0;
  last = null;
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
});
test.afterEach(() => {
  cli.releaseCliWarm();
  mock.timers.reset();
});

test('the limits are what the comments say', () => {
  assert.equal(cli.TURN_QUIET_MS, 180_000);
  assert.equal(cli.TURN_CEILING_MS, 600_000);
});

                       

test('claude: a turn that is still printing at 180 s is not given up', async () => {
  const t = await start(claude, claudeAsk(1));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
                                                                                                  
  for (let i = 0; i < 3; i++) {
    await tick(50_000);
    say(thinking());
  }
  for (const w of ['One ', 'two ', 'three ', 'four ', 'five.']) {
    await tick(50_000);
    assert.equal(t.over, false, 'the turn was ended while it was still printing');
    say(words(w));
  }
  for (const l of end('One two three four five.')) say(l);
  await settle();
  assert.equal(t.err, null);
  assert.equal(t.res?.text, 'One two three four five.');
  assert.equal(t.res?.truncated, undefined, 'a finished answer is not flagged');
  assert.equal(t.shown.join(''), 'One two three four five.');
                                                             
  assert.ok(!killed.includes(t.proc.id), 'a finished turn killed its process');
  assert.equal(last.id, t.proc.id, 'a second process was started though the first was cleared');
                                                                                             
  await tick(200_000);
  assert.ok(!killed.includes(t.proc.id), 'the finished turn\'s timer killed the warm process later');
});

test('claude: a CLI that prints nothing for 180 s fails the turn and is stopped', async () => {
  const t = await start(claude, claudeAsk(2));
  await tick(176_000);
  assert.equal(t.over, false, 'given up before the quiet limit');
  await tick(1_000);
  assert.equal(t.over, true);
  assert.match(String(t.err?.message), /did not answer in time/);
  assert.ok(killed.includes(t.proc.id), 'the silent process was left running');
});

test('claude: silence after some words keeps the words, says why, and stops the process', async () => {
  const t = await start(claude, claudeAsk(3));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  await tick(20_000);
  say(words('The first half of the answer'));
  await tick(179_000);
  assert.equal(t.over, false);
  await tick(1_000);
  assert.equal(t.err, null, 'words already shown were thrown away');
  assert.equal(t.res?.text, 'The first half of the answer');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'timeout');
  assert.ok(killed.includes(t.proc.id), 'the silent process was left running');
});

test('claude: blank text is not words in hand', async () => {
  const t = await start(claude, claudeAsk(4));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  say(words('\n \n'));
  await tick(180_000);
  assert.equal(t.over, true);
  assert.equal(t.res, null, 'a blank answer was offered as a partial one');
  assert.match(String(t.err?.message), /did not answer in time/);
});

test('claude: a turn that never stops printing ends at the ceiling with its words', async () => {
  const t = await start(claude, claudeAsk(5));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
                                                                            
  for (let i = 0; i < 59; i++) {
    await tick(10_000);
    say(words('x '));
  }
  assert.equal(t.over, false, 'ended before the ceiling');
  await tick(10_000);
  assert.equal(t.over, true, 'still running past the ceiling');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'timeout');
  assert.equal(t.res?.text.length, 59 * 2);
});

test('claude: a process that ends under an answer keeps the words', async () => {
  const t = await start(claude, claudeAsk(6));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  say(words('Half an answer'));
  await settle();
  exit(1);
  await settle();
  assert.equal(t.err, null, 'the words were thrown away');
  assert.equal(t.res?.text, 'Half an answer');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'exit');
});

test('claude: a process that ends under a blank answer still fails', async () => {
  const t = await start(claude, claudeAsk(7));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  say(words(' \n'));
  await settle();
  exit(1);
  await settle();
  assert.equal(t.res, null, 'a blank answer was offered as a partial one');
  assert.ok(t.err, 'the turn neither failed nor answered');
});

test('claude: a stop asked for is a stop, whatever was written', async () => {
  const ac = new AbortController();
  const t = await start(claude, { ...claudeAsk(8), signal: ac.signal });
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  say(words('Half an answer'));
  await settle();
  ac.abort();
  await settle();
  exit(null);
  await settle();
  assert.equal(t.res, null, 'a stopped turn came back as a partial answer');
  assert.equal(t.err?.name, 'AbortError');
});

test('claude: a cut by length is not called a cut by time', async () => {
  const t = await start(claude, claudeAsk(9));
  say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' });
  say(words('Once upon a time there was a'));
  say({ type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 2048 } } });
  say({ type: 'result', subtype: 'success', is_error: false, result: 'Once upon a time there was a', stop_reason: 'max_tokens' });
  await settle();
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, undefined, 'a length cut was tagged with a reason that hides the longer-answers offer');
});

                                    

test('codex: a turn that is still printing at 120 s is not given up', async () => {
  const t = await start(codex, codexAsk());
  assert.ok(t.proc, 'the app-server was never started, so nothing here was checked');
  for (let i = 0; i < 2; i++) {
    await tick(100_000);
    say(reasoning());
  }
  for (const w of ['One ', 'two ', 'three.']) {
    await tick(100_000);
    assert.equal(t.over, false, 'the turn was ended while it was still printing');
    say(delta(w));
  }
  say(completed());
  await settle();
  assert.equal(t.err, null);
  assert.equal(t.res?.text, 'One two three.');
  assert.equal(t.res?.truncated, undefined);
});

test('codex: 120 s of silence fails a turn with nothing to show', async () => {
  const t = await start(codex, codexAsk());
  await tick(116_000);
  assert.equal(t.over, false, 'given up before the quiet limit');
  await tick(1_000);
  assert.equal(t.over, true);
  assert.match(String(t.err?.message), /did not answer in time/);
});

test('codex: silence after some words keeps them, and a late line is not shown', async () => {
  const t = await start(codex, codexAsk());
  await tick(10_000);
  say(delta('First half'));
  await tick(120_000);
  assert.equal(t.err, null, 'words already shown were thrown away');
  assert.equal(t.res?.text, 'First half');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'timeout');
                                                        
  say(delta(' and more'));
  await settle();
  assert.deepEqual(t.shown, ['First half'], 'a line after the turn settled reached the stream');
});

test('codex: a give-up stops the process, and blank text is not words in hand', async () => {
  const t = await start(codex, codexAsk());
  say(delta('\n '));
  await tick(120_000);
  assert.equal(t.over, true);
  assert.equal(t.res, null, 'a blank answer was offered as a partial one');
  assert.match(String(t.err?.message), /stopped partway|did not answer in time/);
  assert.ok(killed.includes(t.proc.id), 'the silent app-server was left running');
});

test('codex: a turn that never stops printing ends at the ceiling with its words', async () => {
  const t = await start(codex, codexAsk());
                                                                            
  for (let i = 0; i < 5; i++) {
    await tick(100_000);
    say(delta('x '));
  }
  await tick(90_000);
  assert.equal(t.over, false, 'ended before the ceiling');
  say(delta('x '));
  await tick(10_000);
  assert.equal(t.over, true, 'still running past the ceiling');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'timeout');
  assert.equal(t.res?.text.length, 6 * 2);
  assert.ok(killed.includes(t.proc.id), 'the app-server was left running past the ceiling');
});

test('codex: a process that ends under a blank answer still fails', async () => {
  const t = await start(codex, codexAsk());
  say(delta(' \n'));
  await settle();
                                                                      
  await tick(6_000);
  exit(1);
  await settle();
  await tick(3_000);
  assert.equal(t.res, null, 'a blank answer was offered as a partial one');
  assert.ok(t.err, 'the turn neither failed nor answered');
});

test('codex: a stop asked for is a stop, whatever was written', async () => {
  const ac = new AbortController();
  const t = await start(codex, { ...codexAsk(), signal: ac.signal });
  say(delta('Half an answer'));
  await settle();
  ac.abort();
  await settle();
  exit(null);
  await settle();
  assert.equal(t.res, null, 'a stopped turn came back as a partial answer');
  assert.equal(t.err?.name, 'AbortError');
});

test('codex: a process that ends under an answer keeps the words', async () => {
  const t = await start(codex, codexAsk());
  say(delta('Half an answer'));
  await settle();
  exit(1);
  await settle();
  assert.equal(t.err, null, 'the words were thrown away');
  assert.equal(t.res?.text, 'Half an answer');
  assert.equal(t.res?.truncated, true);
  assert.equal(t.res?.stop, 'exit');
});
