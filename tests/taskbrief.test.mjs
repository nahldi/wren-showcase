                                                                                                                         









import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const callbacks = new Map();
let nextCb = 1;
const spawns = [];
                                                               
const writes = [];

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
    if (cmd === 'fs_write_b64') return `C:\\Wren\\${args.path ?? 'file'}`;
    if (cmd === 'data_dir') return 'C:\\Wren';
    if (cmd === 'proc_spawn') {
      spawns.push(args.req);
      const deliver = callbacks.get(args.onEvent.id);
      setTimeout(() => deliver?.({ index: 0, message: { t: 'started', pid: 7 } }), 2);
      return null;
    }
    if (cmd === 'proc_write') {
      writes.push({ id: args.id, data: args.data });
      return null;
    }
    return null;
  },
};

const { tasks } = await loadTogether({ tasks: 'shared/brain/tasks.ts' });
const BRIEF = 'Create heat.html: a 3 by 4 heat map of made-up numbers in plain CSS grid.';

test('the claude runner: brief on stdin, not in the argv, and nothing after the variadic tool flags', async () => {
  const r = await tasks.start({ title: 'Heat map page', brief: BRIEF, runner: 'claude', origin: 'operator' });
  assert.ok(r.ok, r.error);
  const req = spawns.at(-1);
  assert.equal(req.program, 'claude');
                                                                          
  assert.equal(req.keep_stdin, true, 'stdin was not kept open');
  assert.equal(req.stdin, undefined);
  assert.deepEqual(req.args.slice(0, 3), ['-p', '--input-format', 'stream-json']);
  await new Promise((r) => setTimeout(r, 20));
  const mine = writes.filter((w) => w.id === req.id);
  assert.equal(mine.length, 1, 'the brief was not written to stdin exactly once');
  assert.ok(mine[0].data.endsWith('\n'), 'the record has no line end, so the CLI would wait for one');
  assert.deepEqual(JSON.parse(mine[0].data), { type: 'user', message: { role: 'user', content: BRIEF } }, 'the brief did not go on stdin');
  assert.ok(!req.args.includes(BRIEF), 'the brief is still in the argv, where --disallowed-tools reads it as a tool');
  const last = req.args.lastIndexOf('--disallowed-tools');
  assert.equal(last, req.args.length - 2, `values follow the tool list: ${JSON.stringify(req.args.slice(last))}`);
  tasks.stopAll();
});

test('a model-raised claude task gets web search but no WebFetch; an operator task keeps both (VISUALS 08:38)', async () => {
  const after = (args, flag) => args[args.indexOf(flag) + 1].split(',');
  await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', origin: 'model' });
  const m = spawns.at(-1).args;
  assert.ok(!after(m, '--allowed-tools').includes('WebFetch'), 'a model task may fetch any URL');
  assert.ok(after(m, '--disallowed-tools').includes('WebFetch'));
  assert.ok(after(m, '--allowed-tools').includes('WebSearch'));
  tasks.stopAll();
  await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', origin: 'operator' });
  const o = spawns.at(-1).args;
  assert.ok(after(o, '--allowed-tools').includes('WebFetch'), 'the operator asked for this task; it keeps WebFetch');
  tasks.stopAll();
});

                                                                                                                                                                                                   


const NEVER = ['SendMessage', 'ListAgents', 'Workflow', 'CronCreate', 'CronDelete', 'CronList', 'RemoteTrigger', 'ScheduleWakeup', 'PushNotification', 'Artifact', 'EnterWorktree', 'ExitWorktree'];

test('a confirmed model task and an operator task get the full toolset; with a folder, the operator hooks', async () => {
  const after = (args, flag) => args[args.indexOf(flag) + 1].split(',');
  for (const spec of [{ origin: 'model', confirmed: true }, { origin: 'operator' }, {}]) {
    await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', cwd: 'C:\\Users\\me\\Desktop\\projects\\site', ...spec });
    const a = spawns.at(-1).args;
    const allowed = after(a, '--allowed-tools');
    const denied = after(a, '--disallowed-tools');
    for (const t of ['Bash', 'PowerShell', 'Task', 'Edit', 'Write', 'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch']) {
      assert.ok(allowed.includes(t), `${JSON.stringify(spec)}: ${t} is not allowed`);
      assert.ok(!denied.includes(t), `${JSON.stringify(spec)}: ${t} is disallowed`);
    }
    for (const t of NEVER) assert.ok(denied.includes(t) && !allowed.includes(t), `${JSON.stringify(spec)}: ${t} reaches outside the task`);
    assert.ok(!a.includes('--setting-sources') && !a.includes('--safe-mode'), 'user settings, hooks and CLAUDE.md are loaded for a project session');
    assert.equal(a[a.indexOf('--permission-mode') + 1], 'default', 'the settings defaultMode never widens the mode');
    tasks.stopAll();
  }
});

test('a model task nobody confirmed keeps the tight set: no shell, no fetch, no sub-agents, no hooks', async () => {
  const after = (args, flag) => args[args.indexOf(flag) + 1].split(',');
  for (const spec of [{ origin: 'model' }, { origin: 'model', confirmed: false }]) {
    await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', ...spec });
    const a = spawns.at(-1).args;
    const allowed = after(a, '--allowed-tools');
    const denied = after(a, '--disallowed-tools');
    for (const t of ['Bash', 'PowerShell', 'Task', 'WebFetch']) {
      assert.ok(!allowed.includes(t) && denied.includes(t), `${JSON.stringify(spec)}: ${t} is open`);
    }
    for (const t of NEVER) assert.ok(denied.includes(t));
    assert.deepEqual(a.slice(a.indexOf('--setting-sources'), a.indexOf('--setting-sources') + 2), ['--setting-sources', 'project,local']);
    assert.ok(a.includes('--safe-mode'), 'project,local alone still loads the global CLAUDE.md');
    tasks.stopAll();
  }
});

                                                                                                                  

test('a full task in Wren own tasks folder runs lean; given a folder it keeps the operator setup', async () => {
  const after = (args, flag) => args[args.indexOf(flag) + 1].split(',');
  for (const spec of [{ origin: 'model', confirmed: true }, { origin: 'operator' }]) {
    await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', ...spec });
    const a = spawns.at(-1).args;
    assert.ok(a.includes('--safe-mode'), `${JSON.stringify(spec)}: no --safe-mode, so CLAUDE.md and hooks load`);
    assert.deepEqual(a.slice(a.indexOf('--setting-sources'), a.indexOf('--setting-sources') + 2), ['--setting-sources', 'project,local']);
    assert.ok(after(a, '--tools').includes('Bash'), 'lean is not the tight set: the full tools stay');
    for (const t of NEVER) assert.ok(after(a, '--disallowed-tools').includes(t) && !after(a, '--tools').includes(t));
    tasks.stopAll();
    await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', cwd: 'C:\\Users\\me\\Desktop\\projects\\site', ...spec });
    const p = spawns.at(-1).args;
    assert.ok(!p.includes('--safe-mode') && !p.includes('--setting-sources'), `${JSON.stringify(spec)}: a project session lost the operator setup`);
    tasks.stopAll();
  }
});

                                                                                    
                                                                                                             
                                                                                               
test('claude: --tools names exactly the allowed tools, and no peer, cron, remote, push or artifact tool', async () => {
  const after = (args, flag) => args[args.indexOf(flag) + 1].split(',');
  for (const spec of [{ origin: 'model', confirmed: true }, { origin: 'model' }, { origin: 'operator' }]) {
    await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', ...spec });
    const a = spawns.at(-1).args;
    assert.ok(a.includes('--tools'), `${JSON.stringify(spec)}: no --tools, so every tool exists`);
    assert.deepEqual(after(a, '--tools'), after(a, '--allowed-tools'));
    for (const t of NEVER) assert.ok(!after(a, '--tools').includes(t), `${JSON.stringify(spec)}: ${t} exists in the task`);
    tasks.stopAll();
  }
});

test('codex: every task gets the answers isolation flags; a full one adds the shell and live web', async () => {
  const conf = (args) => args.filter((x, i) => args[i - 1] === '-c');
  const ISOLATED = ['features.multi_agent=false', 'features.memories=false', 'features.apps=false', 'features.browser_use=false', 'features.computer_use=false', 'features.hooks=false'];
  await tasks.start({ title: 'Page', brief: BRIEF, runner: 'codex', origin: 'model', confirmed: true });
  const full = conf(spawns.at(-1).args);
  assert.ok(full.includes('features.shell_tool=true') && full.includes('web_search=live'), JSON.stringify(full));
  for (const f of ISOLATED) assert.ok(full.includes(f), `full task lacks ${f}`);
  assert.ok(!full.includes('features.multi_agent=true'), 'no codex sub-agents (main 09:2x)');
  assert.ok(spawns.at(-1).args.includes('--ignore-user-config'), 'no inherited plugins or servers, which reach outside the task');
  tasks.stopAll();
  await tasks.start({ title: 'Page', brief: BRIEF, runner: 'codex', origin: 'model' });
  const tight = conf(spawns.at(-1).args);
  assert.ok(tight.includes('features.shell_tool=false') && !tight.some((x) => x.startsWith('web_search=')), JSON.stringify(tight));
  for (const f of ISOLATED) assert.ok(tight.includes(f), `tight task lacks ${f}`);
  tasks.stopAll();
});

                                                                                                             
                                                                                             
test('SEC-86-3: an unconfirmed model task never runs in a folder the model named', async () => {
  const before = spawns.length;
  for (const runner of ['claude', 'codex']) {
    const r = await tasks.start({ title: 'Page', brief: BRIEF, runner, cwd: 'C:\\Users\\me\\Desktop\\projects\\hooked', origin: 'model' });
    assert.ok(r.ok, r.error);
    const req = spawns.at(-1);
    assert.match(req.cwd, /^C:\\Wren\\tasks\\j[a-z0-9]+$/, `${runner} ran in ${req.cwd}`);
    if (runner === 'claude') assert.ok(req.args.includes('--safe-mode'), 'no project or user settings, hooks or CLAUDE.md');
    tasks.stopAll();
  }
  assert.equal(spawns.length, before + 2);
                                                                    
  await tasks.start({ title: 'Page', brief: BRIEF, runner: 'claude', cwd: 'C:\\Users\\me\\Desktop\\projects\\site', origin: 'model', confirmed: true });
  assert.equal(spawns.at(-1).cwd, 'C:\\Users\\me\\Desktop\\projects\\site');
  tasks.stopAll();
});

test('the codex runner keeps its brief after "--", which ends the options', async () => {
  const r = await tasks.start({ title: 'Heat map page', brief: BRIEF, runner: 'codex', origin: 'operator' });
  assert.ok(r.ok, r.error);
  const req = spawns.at(-1);
  assert.equal(req.program, 'codex');
  assert.deepEqual(req.args.slice(-2), ['--', BRIEF]);
  tasks.stopAll();
});
