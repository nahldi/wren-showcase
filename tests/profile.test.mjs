                                                                                                                         








import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = installCore();
const { profile, store } = await loadTogether({ profile: 'shared/brain/profile.ts', store: 'shared/brain/store.ts' });
await store.start();
const FILE = profile.FILE;

                                                    
function disk(p = profile) {
  return p.replay(core.files.get(FILE) ?? '').entries;
}

   
                                                                                            
                                                                                             
                                                                                          
   
let windows = 0;
function secondWindow(swaps = []) {
  return mutantMany(swaps, `window ${++windows}`);
}

                                                                               
function mutant(from, to) {
  return mutantMany([[from, to]], `mutant ${from}`);
}

                                                                                             
                                         
async function mutantMany(swaps, tag = `mutant ${Math.random()}`) {
  const file = path.join(root, 'shared/brain/profile.ts');
  const built = await esbuild.build({
    entryPoints: [file],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'error',
    external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'],
    plugins: [
      {
        name: 'mutant',
        setup(b) {
          b.onLoad({ filter: /profile\.ts$/ }, async (args) => {
            const fs = await import('node:fs/promises');
            let src = await fs.readFile(args.path, 'utf8');
            for (const [from, to] of swaps) {
              assert.ok(src.includes(from), `mutant anchor missing: ${from}`);
              src = src.replace(from, to);
            }
                                                                                                 
            return { contents: `${src}\nexport const TEST_COPY = ${JSON.stringify(tag)};\n`, loader: 'ts' };
          });
        },
      },
    ],
  });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}

   
                                                                                             
                                                                                               
                                                                                              
   
async function withSlowWrites(fn) {
  const real = globalThis.__TAURI_INTERNALS__.invoke;
  globalThis.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
    if ((cmd === 'fs_write' || cmd === 'fs_append') && args?.rel === FILE) await new Promise((r) => setTimeout(r, 20));
    return real(cmd, args);
  };
  try {
    return await fn();
  } finally {
    globalThis.__TAURI_INTERNALS__.invoke = real;
  }
}

                                                                                       
async function reset(p = profile) {
  await p.invalidate();
  core.files.delete(FILE);
  await p.invalidate();
}

test('M41: learns durable things said in ordinary ways', () => {
  const cases = [
    ['Honestly I prefer concise explanations for sample tasks.', 'preference', /Prefers concise explanations/],
    ['I really hate when it repeats the same example', 'preference', /Dislikes when it repeats the same example/],
    ['please always give me the sample result first', 'preference', /Wants Wren to always give them the sample result first/],
    ["I'm building a sample puzzle in Godot for a class.", 'project', /Working on a sample puzzle in Godot for a class/],
    ['My startup is called Example Project.', 'project', /Has a project: Example Project/],
    ['My sister Example is visiting next week', 'person', /Their sister is Example/],
    ["my dog's name is Sample", 'person', /Their dog is Sample/],
    ['You can call me Example.', 'about', /Goes by Example/],
    ["I'm a backend developer at a sample company", 'about', /Is a backend developer/],
    ['I live in Example City these days.', 'about', /Lives in Example City/],
    ['Every morning I inspect the sample board before practice.', 'recurring', /Every morning inspect the sample board/],
    ['I usually review examples on Friday evenings', 'recurring', /Usually review examples on Friday evenings/],
  ];
  for (const [said, kind, want] of cases) {
    const got = profile.extract(said);
    assert.equal(got.length, 1, `${said} gave ${JSON.stringify(got)}`);
    assert.equal(got[0].kind, kind, said);
    assert.match(got[0].text, want, said);
  }
});

test('M41: questions, suppositions, quotes, secrets and small talk teach it nothing', () => {
  for (const said of [
    'Do I prefer tabs or spaces?',
    'What if I live in Tokyo?',
    'If I were building a game, how would I start?',
    'He said "I love pineapple pizza" and left.',
    'my password is hunter22 and I like it',
    'I like it.',
    'I love that.',
    'Can you tell me why my build failed',
    'what is on my screen right now',
    'thanks',
    '',
  ]) {
    assert.deepEqual(profile.extract(said), [], said);
  }
});

test('H9: a stated answer style is learned however it is put, even as a question', () => {
  const cases = [
    ['keep answers short', 'Wants answers short'],
    ['Can you keep it short from now on?', 'Wants answers short'],
    ['please be more concise', 'Wants answers short'],
    ['your answers are way too long', 'Wants answers short'],
    ['always keep your replies brief', 'Wants answers short'],
    ['Give me the yes or no first.', 'Wants the answer or yes or no first, then the reason'],
    ['bottom line first please', 'Wants the answer or yes or no first, then the reason'],
    ['use simpler words', 'Wants plain words, no jargon'],
    ["explain it like I'm five", 'Wants plain words, no jargon'],
    ['no bullet points', 'Wants answers as prose, no bullet lists'],
    ["don't dumb it down", 'Wants technical answers, no basics'],
    ['From now on, always give more detail', 'Wants answers detailed'],
  ];
  for (const [said, want] of cases) {
    const got = profile.extract(said).filter((c) => c.key.startsWith('style:'));
    assert.equal(got.length, 1, `${said} gave ${JSON.stringify(profile.extract(said))}`);
    assert.equal(got[0].text, want, said);
    assert.equal(profile.extract(said).length, 1, `${said} also made a second entry: ${JSON.stringify(profile.extract(said))}`);
  }
});

test('H9: one-off asks and talk about other things are not an answer style', () => {
  for (const said of [
    'go deeper on that last part',
    'can you give more detail on the compressor',
    'the build takes too long',
    'this video is too long to watch',
    'what if you kept answers short?',
    'He said "keep it short" and hung up.',
    'Is a bullet list better than a table here?',
  ]) {
    assert.deepEqual(profile.extract(said).filter((c) => c.key.startsWith('style:')), [], said);
  }
});

test('H9: the opposite style replaces the old one, and every turn carries it', async () => {
  await reset();
  await profile.learnFrom('keep answers short');
  for (let i = 0; i < 80; i++) await profile.learnFrom(varied(i));
  let lines = await profile.forTurn('How do tides work?', 'voice');
  assert.ok(lines.includes('Wants answers short'), JSON.stringify(lines));
  await profile.learnFrom('Your answers are too short. Keep answers more detailed.');
  const styles = (await profile.list()).filter((e) => e.key === 'style:length');
  assert.equal(styles.length, 1);
  assert.equal(styles[0].text, 'Wants answers detailed');
  lines = await profile.forTurn('Who painted the Night Watch?', 'typed');
  assert.ok(lines.includes('Wants answers detailed'), JSON.stringify(lines));
  assert.ok(!lines.includes('Wants answers short'));
});

                                                                                                         
                                                                                                 
                                                                                           
test('H9: a style request is split from the facts and told as a request to carry out', async () => {
  await reset();
  await profile.learnFrom('keep answers short');
  await profile.learnFrom("I'm a nurse on night shifts");
  const parts = await profile.forTurnParts('How do tides work?', 'typed');
  assert.deepEqual(parts.style, ['Wants answers short']);
  assert.ok(parts.about.length >= 1 && !parts.about.includes('Wants answers short'), JSON.stringify(parts));
  assert.deepEqual([...parts.style, ...parts.about].sort(), (await profile.forTurn('How do tides work?', 'typed')).sort(), 'the two groups are the same lines forTurn gives');

  const { answerStyleBlock, learnedBlock } = (await loadTogether({ prompt: 'shared/brain/prompt.ts' })).prompt;
  const block = answerStyleBlock(parts.style);
  assert.match(block, /^<how_they_asked_to_be_answered>/);
  assert.match(block, /standing request/);
  assert.match(block, /- Wants answers short/);
  assert.match(block, /Short means a few sentences in all/);
  assert.equal(answerStyleBlock([]), '', 'no block when they have asked for nothing');
  assert.doesNotMatch(answerStyleBlock(['Wants answers detailed']), /Short means/, 'the note about short is only for short');
  assert.doesNotMatch(learnedBlock(parts.about), /Wants answers short/, 'the request is not repeated among the facts');
});

                                                                                                                                    

test('F1: pasted, quoted, reported and transformed text teaches nothing', () => {
  for (const said of [
    'can you fix this paragraph: My name is Example Person and I live in Example City. I am a designer.',
    'can you fix this paragraph\nMy name is Example Person and I live in Example City. I am a designer.',
    'Summarize this email for me: Hi team, I prefer plain text summaries. Thanks, Example',
    'what does this do\n```js\n// I always use tabs\nconst a = 1;\n```',
    'The article says I prefer cats.',
    'He told me I am a designer in the game.',
    'Translate this: I love Paris in the spring.',
    'reply to this for me, I love the new office and I am a designer',
    'Proofread: I am working on a novel about dragons.',
    `I'm working on ${'a very long pasted description '.repeat(10)}`,
  ]) {
    assert.deepEqual(profile.extract(said), [], said);
  }
});

test('F1: a name changes only when the message opens by giving it', () => {
  assert.deepEqual(profile.extract('Hey, my name is Ravi.').map((c) => c.text), ['Goes by Ravi']);
  assert.deepEqual(profile.extract('Call me Dee.').map((c) => c.text), ['Goes by Dee']);
  assert.deepEqual(profile.extract('I prefer metric units and my name is Ravi.').filter((c) => c.key === 'about:name'), []);
});

                                                           
test('F2: ordinary sentences that are not facts about them teach nothing', () => {
  for (const said of [
    'My boss Tuesday meeting got moved.',
    'I am building a list for the team, can you help',
    'never give up lol',
    'I usually would not ask but what time is it in Tokyo',
    'I like how this looks.',
    'I prefer not to say.',
  ]) {
    assert.deepEqual(profile.extract(said), [], `${said} gave ${JSON.stringify(profile.extract(said))}`);
  }
  assert.deepEqual(profile.extract("I'm based in Monterrey.").map((c) => c.text), ['Lives in Monterrey']);
});

                                                                                
test('F3: a torn line no longer stops folding; the file stays bounded and the line is kept', async () => {
  await reset();
  core.files.set(FILE, '{"put":{"id":"torn","kind":"pref\n');
  await profile.invalidate();
  let peak = 0;
  for (let turn = 0; turn < 1200; turn++) {
    await profile.learnFrom(varied(turn % 400, true));
    if (turn % 50 === 49) {
      await profile.flush();
      peak = Math.max(peak, Buffer.byteLength(core.files.get(FILE), 'utf8'));
    }
  }
  await profile.flush();
  const text = core.files.get(FILE);
  assert.ok(peak <= profile.JOURNAL_MAX + 16 * 1024, `journal peaked at ${peak} bytes`);
  assert.ok(text.startsWith('{"put":{"id":"torn","kind":"pref\n'), 'the torn line was not kept as it was');
  assert.ok(profile.unreadableLines() >= 1);
  await reset();
});

test('F3: the bound fails when a torn line stops the fold again (mutant)', async () => {
  const stuck = await mutant('if (!j || !mayWrite(state)) return;', 'if (!j || !mayWrite(state) || malformed > 0) return;');
  await reset(stuck);
  core.files.set(FILE, '{"put":{"id":"torn","kind":"pref\n');
  await stuck.invalidate();
  for (let turn = 0; turn < 1200; turn++) await stuck.learnFrom(varied(turn % 400, true));
  await stuck.flush();
  const bytes = Buffer.byteLength(core.files.get(FILE), 'utf8');
  assert.ok(bytes > profile.JOURNAL_MAX + 16 * 1024, `the stuck fold stayed at ${bytes} bytes, so the F3 check proves nothing`);
  await reset();
});

test('M41: one message can teach several things, each once', () => {
  const got = profile.extract("My name is Ravi. I'm working on a budgeting app. I prefer dark themes; my brother Arjun helps me test.");
  assert.deepEqual(got.map((c) => c.kind).sort(), ['about', 'person', 'preference', 'project']);
});

test('M41: saying the same thing again merges into one entry and counts it', async () => {
  await reset();
  await profile.learnFrom('I prefer short answers.');
  await profile.learnFrom('Like I said, I prefer short answers!');
  await profile.learnFrom('I prefer really short answers');
  const l = await profile.list();
  assert.equal(l.length, 1, JSON.stringify(l));
  assert.equal(l[0].hits, 3);
  await profile.flush();
  assert.equal(disk().length, 1);
});

test('M41: a changed fact replaces the old one instead of piling up', async () => {
  await reset();
  await profile.learnFrom('My name is Sam.');
  await profile.learnFrom('Actually, call me Samantha.');
  const l = await profile.list();
  assert.equal(l.length, 1);
  assert.equal(l[0].text, 'Goes by Samantha');
});

                                                                                              
                                                                                                 
function varied(i, long = false) {
  const things = ['ramen', 'jazz', 'rust', 'hiking', 'chess', 'vim', 'sci-fi books', 'lofi', 'tea', 'cycling', 'kotlin', 'board games', 'anime', 'sushi', 'synthwave'];
                                                                                               
  const tail = long ? ` ${Array.from({ length: 30 },(_, k) => `w${i}k${k}`).join(' ')}` : '';
  const t = `${things[i % things.length]} number ${i}${tail}`;
  switch (i % 5) {
    case 0: return `I really like ${t}.`;
    case 1: return `I'm working on project ${t} lately`;
    case 2: return `Every weekend I play ${t}`;
    case 3: return `What do you think about ${t}?`;
    default: return `please never mention ${t}`;
  }
}

for (const long of [false, true]) test(`M41: the profile stays under its caps over 400 turns (${long ? 'long' : 'short'} sentences)`, async () => {
  await reset();
  let peak = 0;
  for (let turn = 0; turn < 400; turn++) {
    await profile.learnFrom(varied(turn % 250, long));
    if (turn % 25 === 24) {
      await profile.flush();
      peak = Math.max(peak, Buffer.byteLength(core.files.get(FILE) ?? '', 'utf8'));
    }
  }
  await profile.flush();
  const onDisk = core.files.get(FILE);
  const entries = disk();
  assert.ok(entries.length <= profile.MAX_ENTRIES, `${entries.length} entries`);
                                                                                               
                                                    
  const ceiling = profile.JOURNAL_MAX + 8 * 1024;
  assert.ok(Buffer.byteLength(onDisk, 'utf8') <= ceiling, `${Buffer.byteLength(onDisk, 'utf8')} bytes on disk`);
  assert.ok(peak <= ceiling, `peak ${peak}`);
                                                   
  assert.ok(entries.length > 50, `${entries.length} entries`);
  const s = await profile.size();
  assert.ok(s.bytes <= s.maxBytes, `${s.bytes} bytes of profile`);
  await profile.invalidate();
  assert.ok((await profile.size()).bytes <= profile.MAX_BYTES, 'the profile read back from disk is over the byte cap');
});

test('M41: each cap check fails when its cap is taken out (mutants)', async () => {
  const noBytes = await mutant('export const MAX_BYTES = 16 * 1024;', 'export const MAX_BYTES = 16 * 1024 * 1024;');
  await reset(noBytes);
  for (let turn = 0; turn < 400; turn++) await noBytes.learnFrom(varied(turn % 250, true));
  await noBytes.flush();
  const bytes = (await noBytes.size()).bytes;
  assert.ok(bytes > profile.MAX_BYTES, `without the byte cap it stayed at ${bytes} bytes, so that check proves nothing`);

                                                                                               
                                                                                               
  await reset(noBytes);
  for (let turn = 0; turn < 400; turn++) await noBytes.learnFrom(varied(turn % 250));
  await noBytes.flush();
  const held = disk(noBytes).length;
  assert.ok(held <= profile.MAX_ENTRIES, `the entry cap alone let ${held} through`);
  assert.ok(held > 100, `only ${held} learned, so the entry cap was never reached`);

  const both = await mutantMany([
    ['export const MAX_ENTRIES = 150;', 'export const MAX_ENTRIES = 100000;'],
    ['export const MAX_BYTES = 16 * 1024;', 'export const MAX_BYTES = 16 * 1024 * 1024;'],
  ]);
  await reset(both);
  for (let turn = 0; turn < 400; turn++) await both.learnFrom(varied(turn % 250));
  await both.flush();
  const n = disk(both).length;
  assert.ok(n > profile.MAX_ENTRIES, `without either cap it kept ${n}, so the entry check proves nothing`);
  await reset();
});

test('M41: a turn gets who they are, then what matches the question, inside a small budget', async () => {
  await reset();
  await profile.learnFrom('Call me Jo.');
  for (let i = 0; i < 60; i++) await profile.learnFrom(varied(i));
  await profile.learnFrom("I'm building a weather station with an ESP32.");
  const typed = await profile.forTurn('Why does my ESP32 keep resetting?', 'typed');
  assert.equal(typed[0], 'Goes by Jo');
  assert.ok(typed.some((l) => /ESP32/.test(l)), JSON.stringify(typed));
  assert.ok(typed.length <= 12);
  const voice = await profile.forTurn('Why does my ESP32 keep resetting?', 'voice');
  assert.ok(voice.length <= 6);
  assert.ok(voice.join('').length <= 700);
  assert.ok(voice.some((l) => /ESP32/.test(l)), JSON.stringify(voice));
});

test('M41: two windows learning at once keep both changes', async () => {
  await reset();
  const other = await secondWindow();
  await profile.learnFrom('I prefer metric units.');
  await other.learnFrom('My cat Miso sits on my keyboard.');
  await withSlowWrites(() => Promise.all([profile.flush(), other.flush()]));
  await profile.invalidate();
  const texts = (await profile.list()).map((e) => e.text).sort();
  assert.deepEqual(texts, ['Prefers metric units', 'Their cat is Miso']);
});

test('M41: the two-window check fails when the journal is written over instead of appended (mutant)', async () => {
  const swap = [['await ipc.fsAppend(FILE, text);', 'await ipc.fsWrite(FILE, text);']];
  const once = await secondWindow(swap);
  const twin = await secondWindow(swap);
  await reset(once);
  await reset(twin);
  await once.learnFrom('I prefer metric units.');
  await twin.learnFrom('My cat Miso sits on my keyboard.');
  await withSlowWrites(() => Promise.all([once.flush(), twin.flush()]));
  const texts = disk().map((e) => e.text);
  assert.ok(texts.length < 2, `written over, both still survived (${texts}), so that check proves nothing`);
  await reset();
});

test('M41: forget, edit and clear reach the file', async () => {
  await reset();
  await profile.learnFrom('I prefer vim keybindings. My boss Elena runs standup.');
  await profile.flush();
  let l = await profile.list();
  const boss = l.find((e) => e.kind === 'person');
  assert.equal((await profile.edit(boss.id, 'Their boss is Elena, who runs standup')).ok, true);
  const pref = l.find((e) => e.kind === 'preference');
  assert.equal(await profile.forget(pref.id), true);
  assert.deepEqual(disk().map((e) => e.text), ['Their boss is Elena, who runs standup']);
  assert.equal((await profile.edit(boss.id, 'my api key is sk-abcdefghijklmnopqrstuv')).ok, false);
  assert.equal((await profile.clear()).ok, true);
  assert.deepEqual(disk(), []);
});

test('M41: a journal line that will not parse is counted and kept, never folded away', async () => {
  await reset();
  core.files.set(FILE, '{ not json\n');
  await profile.invalidate();
  await profile.list();
  assert.equal(profile.unreadableLines(), 1);
                                                      
  for (let turn = 0; turn < 400; turn++) await profile.learnFrom(varied(turn % 250, true));
  await profile.flush();
  const text = core.files.get(FILE);
  assert.ok(text.startsWith('{ not json\n'), 'the unreadable line was written over');
  assert.ok(disk().length > 0);
  await reset();
});

test('M41: a profile file that cannot be read is never written to', async () => {
  await reset();
  const real = globalThis.__TAURI_INTERNALS__.invoke;
  core.files.set(FILE, 'kept');
  globalThis.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
                                                                                             
    if (cmd === 'fs_read' && args?.rel === FILE) throw new Error('Access is denied. (os error 5)');
    if (cmd === 'fs_list') throw new Error('Access is denied. (os error 5)');
    return real(cmd, args);
  };
  try {
    await profile.invalidate();
    assert.deepEqual(await profile.learnFrom('I prefer light mode.'), []);
    assert.notEqual(profile.problem(), '');
    assert.equal(core.files.get(FILE), 'kept');
  } finally {
    globalThis.__TAURI_INTERNALS__.invoke = real;
  }
  await reset();
});

test('M41: the learn switch off means nothing is learned', async () => {
  await reset();
  await store.set({ profile: { learn: false } });
  try {
    assert.deepEqual(await profile.learnFrom('I prefer light mode.'), []);
    assert.equal((await profile.list()).length, 0);
  } finally {
    await store.set({ profile: { learn: true } });
  }
});
