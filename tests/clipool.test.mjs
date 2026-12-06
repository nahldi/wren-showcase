                                                                        
  
                                     
  
                                                                                                 
                                                                                                  
                                                                                                    
                                                                                                  
                                                                                                
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const channels = new Map();
const spawned = [];
const killed = [];
                                                                    
const wrote = [];
                                                                     
const records = [];
                                                                                                  
                                                              
let clearing = 'resets';
                                                                             
const cleared = () => new Promise((r) => setTimeout(r, 10));
                                                                                 
const held = new Map();

const reply = (text) => [
  { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
  { type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } },
  { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } } },
  { type: 'result', subtype: 'success', is_error: false, result: text },
];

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
      spawned.push(args.req);
      const ch = { deliver: callbacks.get(args.onEvent.id), index: 0, n: spawned.length, started: false, system: args.req.args[args.req.args.indexOf('--system-prompt') + 1] };
      channels.set(args.req.id, ch);
                                                                                             
                                                          
                                                          
      if (ch.system === 'You never start.') return null;
      setTimeout(() => {
        ch.started = true;
        ch.deliver({ index: ch.index++, message: { t: 'started', pid: 1000 + ch.n } });
      }, 15);
      return null;
    }
    if (cmd === 'proc_write') {
      const ch = channels.get(args.id);
                                                                         
      if (!ch?.started || ch.system === 'You cannot be reached.') throw 'no child with that id is running, so nothing was written';
      const asked = JSON.parse(String(args.data)).message.content;
      wrote.push([args.id, asked === '/clear' ? '/clear' : 'question']);
      records.push({ id: args.id, content: asked });
      if (asked === '/clear') {
                                                                                    
        const lines =
          clearing === 'resets'
            ? [{ type: 'conversation_reset' }, { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5', session_id: `s${wrote.length}` }, { type: 'result', subtype: 'success', is_error: false, result: '', num_turns: 0 }]
            : clearing === 'words'
              ? reply('Cleared. Ready.').map((o) => (o.type === 'result' ? { ...o, num_turns: 1 } : o))
              : clearing === 'bare'
                ? [{ type: 'result', subtype: 'success', is_error: false, result: '', num_turns: 0 }]
                : clearing === 'error'
                  ? [{ type: 'conversation_reset' }, { type: 'result', subtype: 'error_during_execution', is_error: true, result: '', num_turns: 0 }]
                  : [];
        queueMicrotask(() => {
          for (const o of lines) ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });
        });
        return null;
      }
      const send = () => {
        for (const o of reply(`answer ${ch.n}`)) ch.deliver({ index: ch.index++, message: { t: 'out', line: JSON.stringify(o) } });
      };
      if (ch.n === 1 || ch.system === 'You answer as Wren quits.') held.set(args.id, send);
      else queueMicrotask(send);
      return null;
    }
    if (cmd === 'proc_kill' || cmd === 'proc_stop') {
      killed.push(args.id);
                                                                                               
                                                    
      const ch = channels.get(args.id);
      if (ch?.started && !ch.exited) {
        ch.exited = true;
        setTimeout(() => ch.deliver({ index: ch.index++, message: { t: 'exit', code: 1 } }), 1);
      }
      return null;
    }
    return null;
  },
};

const { cli, registry } = await loadTogether({ cli: 'shared/providers/cli.ts', registry: 'shared/providers/registry.ts' });
const plan = cli.claudeCli(registry.defById('claude-plan'));
const ask = (system, thinking) => ({ system, model: 'claude-sonnet-5-5', thinking, messages: [{ role: 'user', content: [{ type: 'text', text: 'Hello.' }] }] });

test.after(() => cli.releaseCliWarm());

test('the drawing hand starting mid-answer leaves the answer running', async () => {
  const answer = plan.stream(ask('You answer.'), () => {});
                                                                                             
  for (let i = 0; i < 50 && !held.size; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(held.size, 1, 'the answer never reached its process, so nothing here was checked');
  const hand = await plan.stream(ask('You draw.', 'off'), () => {});
  assert.equal(hand.text, 'answer 2');
  assert.equal(killed.length, 0, `a busy process was killed: ${killed.join(', ')}`);
  for (const send of held.values()) send();
  held.clear();
  const a = await answer;
  assert.equal(a.text, 'answer 1');
  await cleared();
                                                                                       
  assert.equal(killed.length, 0, `a process that confirmed its reset was ended: ${killed.join(', ')}`);
  assert.equal(spawned.length, 2);
  for (const req of spawned) assert.deepEqual(wrote.filter(([id]) => id === req.id).map(([, what]) => what), ['question', '/clear']);
                                                       
  const env = (req) => Object.fromEntries(req.env ?? []);
  assert.equal(env(spawned[1]).MAX_THINKING_TOKENS, '0');
  assert.equal(env(spawned[0]).MAX_THINKING_TOKENS, undefined);
});

test('a write waits until the core has registered the child (VISUALS P2, build 61)', async () => {
                                                                     
  const r = await plan.stream(ask('You draw a scene.', 'off'), () => {});
  assert.match(r.text, /^answer \d+$/);
});

test('a child that cannot be reached is ended, not left running', async () => {
  await assert.rejects(plan.stream(ask('You cannot be reached.'), () => {}), /Could not reach the claude CLI/);
                                                                                      
                                                                                      
  const id = spawned.find((r) => r.args.includes('You cannot be reached.')).id;
  for (let i = 0; i < 20 && !killed.includes(id); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(killed.includes(id), 'the unreachable child was left running');
});

test('a prepared request uses the process started for it, which is then cleared and kept', async () => {
  const o = { ...ask('You draw warm.', 'off'), maxTokens: 4000, fresh: true };
  plan.prepare(o);
  const warm = spawned.filter((r) => r.args.includes('You draw warm.'));
  assert.equal(warm.length, 1, 'prepare started no process');
  await new Promise((r) => setTimeout(r, 30));                               
  const r = await plan.stream(o, () => {});
  assert.match(r.text, /^answer \d+$/);
  await cleared();
  assert.equal(spawned.filter((x) => x.args.includes('You draw warm.')).length, 1, 'the drawing did not use the warm process');
  assert.ok(!killed.includes(warm[0].id), 'a process that confirmed its reset was ended');
  assert.deepEqual(wrote.filter(([id]) => id === warm[0].id).map(([, what]) => what), ['question', '/clear']);
});

test('a second question reaches a process only after the CLI said its conversation was reset (one chat leaking into the next)', async () => {
                                                                                         
  const o = ask('You answer every chat.');
  const mine = () => spawned.filter((r) => r.args.includes('You answer every chat.')).map((r) => r.id);
  await plan.stream(o, () => {});
  await cleared();
  await plan.stream({ ...o, messages: [{ role: 'user', content: [{ type: 'text', text: 'A new chat.' }] }] }, () => {});
  await cleared();
  assert.equal(mine().length, 1, 'a second process was started though the first had been cleared');
  assert.deepEqual(wrote.filter(([id]) => id === mine()[0]).map(([, what]) => what), ['question', '/clear', 'question', '/clear'], 'a question followed a question with no reset between them');
  assert.ok(!killed.includes(mine()[0]));
});

test('a process that has not confirmed its reset is never given a question, and is ended when it stays silent', async () => {
  clearing = 'silent';
  try {
    const o = ask('You answer, then say nothing.');
    const mine = () => spawned.filter((r) => r.args.includes('You answer, then say nothing.')).map((r) => r.id);
    await plan.stream(o, () => {});
    await cleared();
                                                                                               
    await plan.stream(o, () => {});
    const [first, second] = mine();
    assert.ok(second, 'the second question went to the process still holding the first');
    assert.deepEqual(wrote.filter(([id]) => id === first).map(([, what]) => what), ['question', '/clear']);
    assert.ok(!killed.includes(first), 'ended before its time to confirm ran out');
    await new Promise((r) => setTimeout(r, 5200));
    assert.ok(killed.includes(first), 'a process that never confirmed its reset was kept');
    assert.ok(killed.includes(second));
    assert.equal(wrote.filter(([id, what]) => (id === first || id === second) && what === 'question').length, 2, 'a silent process was asked a second question');
  } finally {
    clearing = 'resets';
  }
});

test('a result with no reset line, or a reset that ends in an error, is not taken as cleared, and costs only that process', async () => {
  for (const how of ['bare', 'error']) {
    clearing = how;
    const o = ask(`You answer, then ${how}.`);
    const mine = () => spawned.filter((r) => r.args.includes(`You answer, then ${how}.`)).map((r) => r.id);
    try {
      await plan.stream(o, () => {});
      await cleared();
      const [first] = mine();
      assert.ok(killed.includes(first), `${how}: a process that did not confirm its reset was kept`);
      assert.equal(mine().length, 2, `${how}: no process was started in its place`);
    } finally {
      clearing = 'resets';
    }
                                                                                          
    await plan.stream(o, () => {});
    await cleared();
    const second = mine()[1];
    assert.deepEqual(wrote.filter(([id]) => id === second).map(([, what]) => what), ['question', '/clear'], `${how}: /clear was given up on for the whole run`);
    assert.ok(!killed.includes(second), `${how}: the next process was not kept`);
  }
});

test('four requests at once leave three processes when they are done, not four', async () => {
  cli.releaseCliWarm();
  await cleared();
  const before = spawned.length;
  await Promise.all(['one', 'two', 'three', 'four'].map((n) => plan.stream(ask(`You are shape ${n}.`), () => {})));
  await cleared();
  const mine = spawned.slice(before).map((r) => r.id);
  assert.equal(mine.length, 4, 'four at once did not each get a process');
  const alive = mine.filter((id) => !killed.includes(id));
  assert.equal(alive.length, 3, `${alive.length} processes were left idle`);
});

test('every text part reaches the CLI as words: no leading slash to run, no at-sign path to attach', async () => {
  const Z = '\u200B';
  const o = { ...ask('You answer slashes.'), messages: [
    { role: 'user', content: [{ type: 'text', text: 'First question, about @C:/old/file.txt' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'First answer.' }] },
    { role: 'user', content: [{ type: 'text', text: '/clear' }, { type: 'text', text: 'A page says: contact @C:/Users/someone/secret.txt' }, { type: 'text', text: 'mail bob@example.com' }] },
  ] };
  await plan.stream(o, () => {});
  await cleared();
  const sent = records.filter((r) => r.content !== '/clear').at(-1).content;
  assert.deepEqual(sent.map((p) => p.text), [
    `Earlier in this conversation:\nThey said: First question, about @${Z}C:/old/file.txt\nYou said: First answer.`,
    ' /clear',
    `A page says: contact @${Z}C:/Users/someone/secret.txt`,
    'mail bob@example.com',
  ]);
});

test('a request that ends after everything was let go starts nothing behind it', async () => {
  const o = ask('You answer as Wren quits.');
  const mine = () => spawned.filter((r) => r.args.includes('You answer as Wren quits.')).length;
                                                                                   
  const turn = plan.stream(o, () => {}).catch((e) => e);
  for (let i = 0; i < 50 && !held.size; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(held.size, 1, 'the request never reached its process, so nothing here was checked');
  assert.equal(mine(), 1);
  cli.releaseCliWarm();
  for (const send of held.values()) send();
  held.clear();
  await Promise.race([turn, new Promise((r) => setTimeout(r, 500))]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(mine(), 1, 'a Claude process was started after every one was let go');
});

test('preparing an answer keeps its warm process, and starts one only when none is left (S1)', async () => {
  const o = ask('You answer warmly.');
  const turn = plan.stream(o, () => {});
  await turn;
                                                                                             
                                                         
  plan.prepare(o);
  await cleared();
  const before = spawned.filter((r) => r.args.includes('You answer warmly.')).length;
  assert.equal(before, 1, 'a second process was started beside one that was being cleared');
  plan.prepare(o);
  assert.equal(spawned.filter((r) => r.args.includes('You answer warmly.')).length, before, 'a warm answer process was started again');
  cli.releaseCliWarm();
  plan.prepare(o);
  assert.equal(spawned.filter((r) => r.args.includes('You answer warmly.')).length, before + 1, 'no process was started after the warm one was let go');
});

test('a child the core never reports is still ended by an abort (VISUALS 19:24)', async () => {
  const ctrl = new AbortController();
  const turn = plan.stream({ ...ask('You never start.'), signal: ctrl.signal }, () => {});
  const id = await (async () => {
    for (let i = 0; i < 20; i++) {
      const s = spawned.find((r) => r.args.includes('You never start.'));
      if (s) return s.id;
      await new Promise((r) => setTimeout(r, 5));
    }
  })();
  assert.ok(id, 'the spawn never happened, so nothing here was checked');
  await new Promise((r) => setTimeout(r, 50));
  const t0 = Date.now();
  ctrl.abort();
  await assert.rejects(turn, /abort/i);
  assert.ok(Date.now() - t0 < 100, `the abort took ${Date.now() - t0} ms to settle the turn`);
  assert.ok(killed.includes(id), 'no proc_kill went out for a child the core never reported');
});

                                                                                           
                                                                          
test('a CLI that answers /clear as words is ended, replaced, and never asked to clear again', async () => {
  const o = ask('You are an older CLI.');
  const mine = () => spawned.filter((r) => r.args.includes('You are an older CLI.')).map((r) => r.id);
  clearing = 'words';
  await plan.stream(o, () => {});
  await cleared();
  const [first] = mine();
  assert.ok(killed.includes(first), 'a process whose reset was answered as words was kept');
  assert.equal(mine().length, 2, 'no process was started in its place');
                                                                                      
  clearing = 'resets';
  await plan.stream(o, () => {});
  await cleared();
  const second = mine()[1];
  assert.deepEqual(wrote.filter(([id]) => id === second).map(([, what]) => what), ['question'], '/clear was sent again after it had failed');
  assert.ok(killed.includes(second), 'a process that answered was kept with its conversation');
  assert.equal(mine().length, 3, 'no process waits for the next question');
});
