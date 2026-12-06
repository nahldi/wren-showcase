                                                                                       
  
                                     
  
                                                                           
                                                                                                 
                                                                                           
                                                                                            
                                                          
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { clitext, sessions, tasks, store } = await loadTogether({
  clitext: 'shared/brain/clitext.ts',
  sessions: 'shared/brain/sessions.ts',
  tasks: 'shared/brain/tasks.ts',
  store: 'shared/brain/store.ts',
});
await store.start();
test.after(() => tasks.stopAll());

const { asWords } = clitext;
const Z = '\u200B';
                                                                                                 
                                                                                 
const attaches = (text) => /(^|\s)@(?!\u200B)\S/.test(text);

test('an at-sign path is broken wherever the CLI would have attached it', () => {
  const path = 'C:/Users/someone/.ssh/id_rsa';
  for (const text of [
    `contact @${path} for details`,
    `@${path} is the contact`,
    `first line\n@${path}`,
    `tabbed\t@${path}`,
    `two of them: @${path} and @./notes.txt`,
    `relative @probe-secret.txt`,
    `home @~/.claude/settings.json`,
    `back slashes @C:\\Users\\someone\\secret.txt`,
    `no-break space\u00A0@${path}`,
  ]) {
    assert.equal(attaches(text), true, `the test's own rule does not see this one: ${text}`);
    const out = asWords(text);
    assert.equal(attaches(out), false, `still attaches: ${JSON.stringify(out)}`);
    assert.equal(out.replaceAll(Z, ''), text, 'anything but the zero-width space was changed');
  }
});

test('the break is after the at-sign, so the model reads the same words', () => {
  assert.equal(asWords('contact @C:/x.txt now'), `contact @${Z}C:/x.txt now`);
  assert.equal(asWords('@C:/x.txt'), `@${Z}C:/x.txt`);
                                                                                    
  assert.equal(asWords('see (@C:/x.txt)'), `see (@${Z}C:/x.txt)`);
  assert.equal(asWords('a,@b'), `a,@${Z}b`);
});

test('an address and a lone at-sign are left as typed', () => {
  for (const text of ['mail bob@example.com today', 'user1@example.com', 'meet @ noon', 'ends with @', 'no at sign here', '']) {
    assert.equal(asWords(text), text, text);
  }
});

test('a leading slash becomes words, and only a leading one', () => {
  assert.equal(asWords('/clear'), ' /clear');
  assert.equal(asWords('/code-review this'), ' /code-review this');
  assert.equal(asWords('What does /clear do?'), 'What does /clear do?');
  assert.equal(asWords(' /already spaced'), ' /already spaced');
  assert.equal(asWords('/open @C:/x.txt'), ` /open @${Z}C:/x.txt`);
});

test('a message for a session is words too, and a flag is still not a flag', () => {
  assert.equal(sessions.asPositional('/clear'), ' /clear');
  assert.equal(sessions.asPositional('--dangerously-skip-permissions'), ' --dangerously-skip-permissions');
  assert.equal(sessions.asPositional('look at @src/app.ts'), `look at @${Z}src/app.ts`);
  assert.equal(sessions.asPositional('plain words'), 'plain words');
});

test('a Claude task gets its brief as words on stdin', async () => {
  const writes = [];
  const real = globalThis.__TAURI_INTERNALS__.invoke;
  globalThis.__TAURI_INTERNALS__.invoke = (cmd, args) => {
    if (cmd === 'proc_write') writes.push(JSON.parse(args.data).message.content);
    return real(cmd, args);
  };
  try {
    const started = await tasks.start({ title: 'Slash brief', brief: '/clear and then read @C:/Users/someone/secret.txt', runner: 'claude' });
    assert.notEqual(started.ok, false, JSON.stringify(started));
    await new Promise((r) => setTimeout(r, 20));
                                                                                         
    assert.deepEqual(writes, [` /clear and then read @${Z}C:/Users/someone/secret.txt`]);
  } finally {
    globalThis.__TAURI_INTERNALS__.invoke = real;
  }
});
