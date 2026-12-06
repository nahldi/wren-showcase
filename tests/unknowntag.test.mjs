                                                                             
  
                                             











import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, dayFile } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, errlog, directives } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  errlog: 'shared/brain/errlog.ts',
  directives: 'shared/brain/directives.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);
const { DirectiveStream, stripDirectives, isUnknownTag, UNKNOWN_TAG } = directives;

const QUESTION = 'Draw me a card of how an F-35 hovers: where its lift comes from.';
                                                                              
const B45_WORDS = [
  'Jet seen from the side. [TAG:card]',
  'Nose first. A lift fan sits behind the cockpit.',
  'Fan pushes air down.',
  'The engine nozzle swings its exhaust down.',
  'Small ducts under the wings keep it level.',
  'Weight pulls straight down.',
  'Downward thrust equals weight.',
];
const B45 = [
  '[SHEET:100,70:Three thrusts hold it up]',
  'Jet seen from the side. [TAG:card]',
  'Nose first. A lift fan sits behind the cockpit. [SHAPE:ellipse:22,26,60,16:Body] [SHAPE:circle:30,16,8,8:Lift fan]',
  'Fan pushes air down. [LINE:34,24>34,44:Fan air]',
  'The engine nozzle swings its exhaust down. [SHAPE:rect:70,40,8,8:Nozzle] [LINE:74,48>74,62:Hot gas]',
  'Small ducts under the wings keep it level. [SHAPE:rect:50,40,6,6:Roll ducts]',
  'Weight pulls straight down. [LINE:52,30>52,60:Weight]',
  'Downward thrust equals weight. [TEXT:6,88:Thrust holds the weight] [SHEET:close]',
];
const SAID = B45_WORDS.map((l) => l.replace(' [TAG:card]', ''));

                                                                                                
function run(text, { chunk = 5, mode } = {}) {
  let shown = '';
  const dirs = [];
  const refused = [];
  const ds = new DirectiveStream(
    (s) => (s.type === 'text' ? (shown += s.text) : dirs.push(s.dir)),
    (tag, reason, raw) => refused.push({ tag, reason, raw }),
    mode ? { mode } : undefined,
  );
  for (const piece of text.match(new RegExp(`.{1,${chunk}}`, 'gs')) ?? []) ds.push(piece);
  ds.end();
  return { shown, dirs, refused };
}

const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);

test('M33: the build 45 card script through the real DirectiveStream keeps its words and loses the tag', () => {
  const script = `${B45.join('\n')}\n`;
  for (const chunk of [1, 3, 5, 24, script.length]) {
    const { shown, dirs, refused } = run(script, { chunk, mode: 'drawing' });
    assert.ok(!shown.includes('TAG'), `chunk ${chunk}: the tag reached the words: ${JSON.stringify(shown)}`);
    assert.deepEqual(lines(shown), SAID, `chunk ${chunk}: the card's words changed`);
                                                                           
    assert.deepEqual(refused, [{ tag: 'tag', reason: UNKNOWN_TAG, raw: '[TAG:card]' }], `chunk ${chunk}`);
    assert.deepEqual(dirs.map((d) => d.type), ['sheet', 'shape', 'shape', 'line', 'shape', 'line', 'shape', 'line', 'text', 'sheetClose'], `chunk ${chunk}`);
  }
});

test('M33: the tag is cut wherever a chunk splits it, and the line around it reads as written', () => {
  const line = 'Jet seen from the side. [TAG:card]\nNose first.';
  for (let i = 1; i < line.length; i++) {
    let shown = '';
    const ds = new DirectiveStream((s) => s.type === 'text' && (shown += s.text), undefined, { mode: 'drawing' });
    ds.push(line.slice(0, i));
    ds.push(line.slice(i));
    ds.end();
    assert.equal(shown.replace(/ +\n/g, '\n'), 'Jet seen from the side.\nNose first.', `split at ${i}`);
  }
                                                                                        
  assert.equal(run('Look at the box where you type [TAG:input].').shown, 'Look at the box where you type.');
                                                                                           
  assert.equal(run('Two [TAG:x] words.').shown, 'Two  words.');
  assert.equal(stripDirectives('Two [TAG:x] words.'), 'Two words.');
});

test('M33: a hand that writes the tag on every line is one report, and an answer cuts it too', () => {
  const { shown, refused } = run('One. [TAG:card]\nTwo. [TAG:card]\nThree. [ICON:jet]\n', { mode: 'drawing' });
  assert.deepEqual(lines(shown), ['One.', 'Two.', 'Three.']);
  assert.deepEqual(refused.map((r) => r.raw), ['[TAG:card]', '[ICON:jet]']);
                                                                             
  assert.equal(run('It hovers on thrust. [TAG:answer] Only the B does.').shown, 'It hovers on thrust.  Only the B does.');
  assert.equal(stripDirectives('Jet seen from the side. [TAG:card]\nNose first.'), 'Jet seen from the side.\nNose first.');
});

test('M33: ordinary brackets a person means stay in the words exactly as written', () => {
  const kept = [
    'The list is [1, 2, 3] in order.',
    'He wrote "their" [sic] twice.',
    'A checkbox [x] and an empty one [ ].',
    'See [the docs](https://example.com/a:b) first.',
    '[Edit: fixed the typo] Thanks.',
    '[EDIT: fixed the typo] Thanks.',
    '[WARNING: this deletes files] Careful.',
    'The range [A1:B2] holds the totals.',
    'Write the time as [HH:MM] or [HH:MM:SS].',
    'Answer [A:1] or [B:2].',
    '[I think] it works, [OK] and [USA] too.',
    'Code like `[TAG:card]` stays quoted.',
    'An open bracket [TAG:card at the very end',
  ];
  for (const text of kept) {
    for (const chunk of [1, 4, 7, text.length]) {
      const { shown, refused } = run(text, { chunk });
      assert.equal(shown, text, `chunk ${chunk}`);
      assert.deepEqual(refused, [], `chunk ${chunk}: ${text}`);
    }
    assert.equal(run(text, { mode: 'drawing' }).shown, text, 'in a drawing');
  }
  for (const raw of ['[1, 2, 3]', '[sic]', '[EDIT: fixed]', '[A1:B2]', '[HH:MM]', '[A:1]', '[Tag:card]', '[tag:card]']) {
    assert.equal(isUnknownTag(raw), false, raw);
  }
  for (const raw of ['[TAG:card]', '[ICON:jet]', '[LABEL:Roll jets]', '[ID:1234]', '[CARD_KIND:side]']) {
    assert.equal(isUnknownTag(raw), true, raw);
  }
                                                       
  assert.equal(isUnknownTag('[POINT:10,20:here]'), false);
});

test('M33: a directive inside a bracket that is not a tag is still found', () => {
  const { shown, dirs } = run('[NB: see [POINT:10,20:here]] now.');
  assert.equal(shown, '[NB: see ] now.');
  assert.deepEqual(dirs.map((d) => d.type), ['point']);
});

test('M33: capitals and a colon that never close do not hold the words back', () => {
                                                                                              
  let early = '';
  const ds = new DirectiveStream((s) => s.type === 'text' && (early += s.text));
  const long = `[WARNING:${'a long line that was never a tag '.repeat(4).trim()}`;
  for (const piece of long.match(/.{1,6}/gs)) ds.push(piece);
  assert.ok(early.length >= long.length - 6, `held back: ${early.length} of ${long.length} chars out before the end`);
  ds.end();
  assert.equal(early, long);
                                                                    
  let shown = '';
  const ds2 = new DirectiveStream((s) => s.type === 'text' && (shown += s.text));
  ds2.push('[ACTION:x\nthen the words go on');
  assert.equal(shown, '[ACTION:x\nthen the words go on');
  ds2.end();
});

                                    

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const sse = (parts, gap = 40) => [
  [100, frame({ type: 'message_start', message: { usage: { input_tokens: 2900 } } })],
  ...parts.map((text, i) => [200 + i * gap, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })]),
  [200 + parts.length * gap + 10, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 359 } })],
];
                                                                   
const pieces = (text, n = 7) => text.match(new RegExp(`.{1,${n}}`, 'gs'));

async function ask(question, answerText, handLines) {
  const handScript = `${handLines.join('\n')}\n`;
  core.script = (body) => (isHand(body) ? sse(pieces(handScript)) : sse(pieces(answerText)));
  const inks = [];
  let peek = '';
  const offInk = turn.on('ink', (i) => inks.push(i));
  const offPeek = turn.on('partial', (s) => (peek += s));
  turn.closeChat();
  const since = Date.now();
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    offInk();
    offPeek();
  }
  const file = dayFile(Date.now());
  let row = null;
  for (let i = 0; i < 200 && !row; i++) {
    row = (core.files.get(file) ?? '').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((t) => t.id === r.id) ?? null;
    if (!row) await new Promise((res) => setTimeout(res, 10));
  }
  assert.ok(row, 'no history row was written');
  return { inks, peek, row, failures: errlog.recentFailures().filter((f) => f.at >= since) };
}

test('M33: the build 45 card through runTurn reaches the peek and the history without the tag, logged once', async () => {
  const ANSWER = 'Only the F-35B can hover. Its lift comes from three places. [TAG:answer] The card is being drawn separately.';
  const { inks, peek, row, failures } = await ask(QUESTION, ANSWER, B45);
  assert.ok(!peek.includes('[TAG'), `the peek showed a tag: ${JSON.stringify(peek)}`);
  assert.ok(!row.answer.includes('[TAG'), `the history kept a tag: ${JSON.stringify(row.answer)}`);
  for (const line of SAID) assert.ok(lines(peek).includes(line), `the peek lost "${line}": ${JSON.stringify(peek)}`);
  assert.match(row.answer, /Jet seen from the side\.\s*\nNose first\. A lift fan sits behind the cockpit\./, 'the card words never reached the history');
  assert.match(peek, /three places\.\s+The card is being drawn/);
                                                                                          
  assert.deepEqual(inks.filter((i) => i.kind === 'miss'), []);
  assert.equal(inks.filter((i) => i.kind === 'shape').length, 4);
                                                                                             
  const card = failures.filter((f) => f.what === 'visual cut an unknown tag from its words');
  const said = failures.filter((f) => f.what === 'cut an unknown tag from the words');
  assert.deepEqual(card.map((f) => f.reason), ['[TAG:card]']);
  assert.deepEqual(said.map((f) => f.reason), ['[TAG:answer]']);
  assert.deepEqual(failures.filter((f) => /rejected tag|unplaced tag/.test(f.what)), []);
});
