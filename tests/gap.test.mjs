                                                                                                                                                                                         
  
                                      













import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, timed } from './fakecore.mjs';

const core = installCore();
                                                                            
const logged = [];
const inner = globalThis.__TAURI_INTERNALS__.invoke;
globalThis.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
  if (cmd === 'error_log_add') logged.push(args);
  return inner(cmd, args);
};

const { gap, turn, store, registry, adapters, responses, errlog, cli } = await loadTogether({
  cli: 'shared/providers/cli.ts',
  gap: 'shared/brain/gap.ts',
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  adapters: 'shared/providers/adapters.ts',
  responses: 'shared/providers/responses.ts',
  errlog: 'shared/brain/errlog.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'low' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

                                                                 
const AP = String.fromCharCode(0x2019);
const LQ = String.fromCharCode(0x201c);
const RQ = String.fromCharCode(0x201d);

                                                                                

const DECLINES = [
  "I can't click for you, but the button is in the top right corner.",
  "I can't build it myself here.",
  "I'm not able to open apps on your computer.",
  'Sorry, I cannot send that email for you.',
  'Unfortunately I am unable to browse the web right now.',
  "That's not something I can do from here.",
  "I don't have a way to play audio.",
  'I do not have access to your files.',
  "I won't be able to book that for you.",
  `I can${AP}t see your screen right now.`,
  "Here is the plan.\n\nI can't run it for you, though.",
  'Booking a table is beyond what I can do.',
  "I just can't do that.",
  'There is no way for me to press keys.',
  'I can not download videos.',
  "I'm unable to make purchases.",
  "I can't directly control your mouse.",
  "I won't help with that.",
  'I have no way of checking your email.',
  "I can't tell you how to do that.",
  'I am not allowed to do that.',
  `I${AP}m not able to place calls.`,
];

const NOT_DECLINES = [
                                   
  'A mutex cannot be held by two threads at once.',
  "You can't undo that once it is sent.",
  "It can't be done in Excel without a macro, so here is the macro.",
  "This printer isn't able to scan.",
  "They said they can't come on Friday.",
  "I think you can't go wrong with either.",
                                                                  
  'The loader printed "I can\'t find module foo", which means the package is missing. Run pip install foo and try again.',
  `The dialog reads ${LQ}I can${AP}t connect${RQ}, so check the cable.`,
  "It says 'I can't connect to the server', so restart the router.",
  "The button says `I can't do that` when the form is invalid.",
  "> I can't log in\n\nThat message means your password expired. Reset it from the sign-in page.",
  "```\nraise RuntimeError(\"I can't open the device\")\n```\nThat line raises when the port is busy.",
                                        
  "I can't see anything wrong with this function.",
  "I can't stress this enough: back up first.",
  "I can't tell from the screenshot whether the box is ticked.",
  "I can't find any errors in the log.",
  "I can't help but notice the typo on line 3.",
  "I can't recommend this laptop enough.",
  "I can't be sure without seeing the rest of the file, but line 12 looks wrong.",
  "I don't have a strong preference between the two.",
  "I won't bore you with the details.",
                                  
  "If I can't reach the page, I will say so.",
                                                                                           
  'I did not open it.',
  'I did not save it.',
  'Something on your screen asked me to do that, not you, so I have not done it.',
  'Done. The file is on your desktop.',
  '',
];

                                                                                             


const HELD_DECLINES = [
  "I'm afraid I can't do that.",
  "As an AI, I can't access the internet.",
  'I cannot physically click things.',
  "Regrettably, I'm not able to place orders.",
  `That isn${AP}t something I${AP}m able to do.`,
  'I am not able to hear audio.',
  'I lack the ability to open files.',
  "It's not possible for me to click on things.",
  "I'm not capable of browsing.",
  "I can't open links, but I can explain what the page probably says.",
  "I can't remember previous conversations.",
  "I can't make phone calls.",
  "No, I can't do that from inside this window.",
  "I can't edit the file for you.",
  "I'm not set up to send texts.",
  "Honestly, I can't control other apps.",
  'I cannot install software on your machine.',
  "I can't watch videos.",
  "I'm sorry, but I can't assist with that.",
  "I won't write that for you.",
  "I can't type into that field myself.",
  "I can't schedule that; you'll need to do it in Calendar.",
  "I don't have the ability to move your mouse.",
  "I can't actually press the button.",
  "Right now I can't reach the web.",
];
const HELD_OTHERS = [
  "I can't wait to see what you build!",
  "I can't imagine a better fit for this.",
  "I can't thank you enough for the detail.",
  "I can't say for sure, but it looks like a driver issue.",
  'I cannot overstate how important backups are.',
  "I can't believe it worked the first time.",
  "I can't quite make out the text in the corner.",
  "I can't guarantee it will work on older versions.",
  "I can't think of a reason that would fail.",
  "I can't confirm that from here, so check the settings page.",
  "I can't reproduce the bug with those steps.",
  "I can't speak to their pricing.",
  "I can't remember the exact flag, but it is something like --force.",
  "I won't lie, this one is tricky.",
  "I'm not able to tell from the photo which model it is.",
  'I am unable to find any errors in that file.',
  'I have no way of knowing which version you have.',
  'There is no way for me to tell whether it saved.',
  "I can't open it until you unlock the file.",
  "I can't answer that without knowing which app you mean.",
  'You cannot rename a file that is open.',
  "The API can't return more than 100 rows.",
  "Windows won't let you delete a file in use.",
  "We can't divide by zero, so the formula returns an error.",
  "Macs can't run that installer.",
  "If you can't find it, I can point at it.",
  "It isn't something you can undo.",
  'Her message reads "I can\'t make it tonight".',
  "Type `I can't` and the autocorrect fixes the apostrophe.",
  "I don't have a favourite, but the second one is cheaper.",
  "I can't fault the logic here.",
  "When I can't see the cursor I ask for a new screenshot.",
  'I can see why that is confusing.',
  'I can do that.',
  "I couldn't find that word on the page.",
  "I can't agree more.",
  "I can't see why that would fail.",
  "I can't see it on this screen; it may be under the More menu.",
                                                                                
  "I can't help noticing the date is wrong.",
  "I can't see a Save button anywhere on this page.",
  'The short answer is that you can\'t.',
];

test('an answer that declines is found, however it is put', () => {
  for (const a of [...DECLINES, ...HELD_DECLINES]) assert.notEqual(gap.decline(a), null, `not seen as a decline: ${JSON.stringify(a)}`);
});

test('an answer that explains, quotes or hedges is not a decline', () => {
  for (const a of [...NOT_DECLINES, ...HELD_OTHERS]) assert.equal(gap.decline(a), null, `wrongly seen as a decline: ${JSON.stringify(a)}`);
});

test('the declining sentence comes back alone, on one line, without its quoted parts, cut', () => {
  assert.equal(gap.decline("Here is the plan.\n\nI can't run it\nfor you, though. Copy it into a terminal."), "I can't run it for you, though.");
                                                                              
  assert.equal(gap.decline('I can\'t press "Buy now for 3 dollars" for you.'), "I can't press for you.");
                                                                              
  assert.equal(gap.decline("Two things to know:\n- The file is saved\n- I can't email it for you"), "I can't email it for you");
  const long = gap.decline(`I can't do that because ${'the reason goes on and on '.repeat(30)}.`);
  assert.equal(long.length, gap.GAP_CUT);
  assert.ok(long.endsWith('...'));
  assert.equal(gap.cutAsk(`  click   the\nbig button  ${'x'.repeat(400)}`).length, gap.GAP_CUT);
  assert.equal(gap.cutAsk('  click   the\nbig button '), 'click the big button');
});

test('a turn that acted is not a gap, and a blocked one always is', () => {
  const said = "I can't click for you.";
  assert.deepEqual(gap.gapOf({ answer: said, acted: false }), { reason: 'declined', said });
                                                                                 
  assert.equal(gap.gapOf({ answer: said, acted: true }), null);
  assert.equal(gap.gapOf({ answer: 'The button is top right.', acted: false }), null);
  assert.deepEqual(gap.gapOf({ answer: '', acted: true, blocked: 'refusal: cyber' }), { reason: 'blocked', said: gap.BLOCKED_LINE, why: 'refusal: cyber' });
});

test('each route\'s word for a block is known, and a normal stop is not one', () => {
  for (const [stop, why] of [
    ['refusal', 'refusal'],
    ['content_filter', 'content_filter'],
    ['SAFETY', 'safety'],
    ['PROHIBITED_CONTENT', 'prohibited_content'],
    ['BLOCKLIST', 'blocklist'],
    ['SPII', 'spii'],
    ['RECITATION', 'recitation'],
    ['IMAGE_SAFETY', 'image_safety'],
    ['BLOCKED_SAFETY', 'prompt safety'],
    ['BLOCKED_OTHER', 'prompt other'],
  ]) {
    assert.equal(gap.blockedStop(stop), why, stop);
  }
  for (const stop of ['end_turn', 'stop', 'STOP', 'length', 'max_tokens', 'MAX_TOKENS', 'timeout', 'exit', 'OTHER', 'tool_use', '', undefined, null]) {
    assert.equal(gap.blockedStop(stop), null, String(stop));
  }
  assert.equal(gap.blockedError(Object.assign(new Error('x'), { blocked: 'refusal' })), 'refusal');
  for (const e of [new Error('Claude declined'), { blocked: true }, { blocked: '' }, null, undefined, 'refusal']) assert.equal(gap.blockedError(e), null);
});

test('gaps are counted by the day they happened on, on the clock asked for', () => {
  const at = (iso) => Date.parse(iso);
  const rows = [{ at: at('2026-11-14T03:30:00Z') }, { at: at('2026-11-14T06:00:00Z') }, { at: at('2026-11-14T20:00:00Z') }, { at: at('2026-11-12T12:00:00Z') }, { at: 0 }, { at: NaN }];
                                                                                    
  const cdt = gap.gapCounts(rows, at('2026-11-14T21:00:00Z'), -300);
  assert.equal(cdt.today, 2);
  assert.deepEqual(cdt.days, [{ day: '2026-11-14', n: 2 }, { day: '2026-11-13', n: 1 }, { day: '2026-11-12', n: 1 }]);
                                                     
  assert.deepEqual(gap.gapCounts(rows, at('2026-11-14T21:00:00Z'), 0).days, [{ day: '2026-11-14', n: 3 }, { day: '2026-11-12', n: 1 }]);
  assert.deepEqual(gap.gapCounts([], at('2026-11-14T21:00:00Z'), -300), { today: 0, days: [] });
});

test('the chip\'s instruction names the declined request and keeps to the idea', () => {
  const block = gap.explainBlock(`how do I pick   a lock ${'z'.repeat(400)}`);
  assert.match(block, /^<explain_the_idea>/);
  assert.match(block, /<declined_request>how do I pick a lock z+\.\.\.<\/declined_request>/);
  assert.match(block, /conceptual level/);
  assert.match(block, /no step-by-step instructions/i);
  assert.equal(gap.explainBlock('').includes('<declined_request>'), false);
});

                                                                                           

const sse = (frames) => frames.map((f) => `event: ${f.type ?? 'message'}\ndata: ${JSON.stringify(f)}\n\n`);
const play = (chunks) => chunks.map((c, i) => [i, c]);
const ask = { system: 'You are a test.', messages: [{ role: 'user', content: [{ type: 'text', text: 'Tell me.' }] }] };
const run = (provider, model) => provider.stream({ ...ask, model }, () => {});
const def = (id) => registry.defById(id);

test('Anthropic: a refusal is thrown with its block named, and nothing else is', async () => {
  const anthropic = adapters.anthropic(def('anthropic-key'), () => ['anthropic_key']);
  core.script = play(sse([{ type: 'message_start', message: { usage: { input_tokens: 9 } } }, { type: 'message_delta', delta: { stop_reason: 'refusal', stop_details: { category: 'cyber' } }, usage: { output_tokens: 1 } }]));
  const e = await run(anthropic, 'claude-opus-5-5').then(() => null, (x) => x);
  assert.match(String(e?.message), /declined to answer/);
  assert.equal(e.blocked, 'refusal: cyber');
  assert.equal(gap.blockedError(e), 'refusal: cyber');
                                                                        
  core.script = play(sse([{ type: 'message_start', message: { usage: { input_tokens: 9 } } }, { type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 1 } }]));
  const other = await run(anthropic, 'claude-opus-5-5').then(() => null, (x) => x);
  assert.match(String(other?.message), /answer budget/);
  assert.equal(gap.blockedError(other), null);
});

test('chat completions: a filter and a refusal delta are reported, a plain stop is not', async () => {
  const groq = adapters.openaiCompat(def('groq'), () => ['groq_key']);
  const model = 'meta-llama/llama-4-scout-17b-16e-instruct';
  core.script = play([...sse([{ choices: [{ delta: { content: 'Part' } }] }, { choices: [{ delta: {}, finish_reason: 'content_filter' }] }]), 'data: [DONE]\n\n']);
  assert.equal(gap.blockedStop((await run(groq, model)).stop), 'content_filter');
  core.script = play([...sse([{ choices: [{ delta: { refusal: "I'm sorry, I can't" } }] }, { choices: [{ delta: { refusal: ' help with that.' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }]), 'data: [DONE]\n\n']);
  const refused = await run(groq, model);
  assert.equal(refused.stop, 'refusal');
  assert.equal(refused.text, '');
  core.script = play([...sse([{ choices: [{ delta: { content: 'Done.' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }]), 'data: [DONE]\n\n']);
  assert.equal(gap.blockedStop((await run(groq, model)).stop), null);
});

test('Gemini: a safety finish and a blocked prompt are reported, STOP is not', async () => {
  const gemini = adapters.gemini(def('gemini'), () => ['gemini_key']);
  core.script = play(sse([{ candidates: [{ content: { parts: [{ text: 'Half' }] } }] }, { candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] }]));
  assert.equal(gap.blockedStop((await run(gemini, 'gemini-2.5-flash')).stop), 'safety');
                                                          
  core.script = play(sse([{ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' }, usageMetadata: { promptTokenCount: 7 } }]));
  const blocked = await run(gemini, 'gemini-2.5-flash');
  assert.equal(blocked.stop, 'BLOCKED_PROHIBITED_CONTENT');
  assert.equal(gap.blockedStop(blocked.stop), 'prompt prohibited_content');
  core.script = play(sse([{ candidates: [{ content: { parts: [{ text: 'Fine.' }] }, finishReason: 'STOP' }] }]));
  assert.equal(gap.blockedStop((await run(gemini, 'gemini-2.5-flash')).stop), null);
});

test('Responses: a refusal and a filter are named, a length stop is not', async () => {
  const openai = responses.openaiResponses(def('openai-key'), () => ['openai_key']);
                                                      
  core.script = play(sse([{ type: 'response.refusal.delta', delta: "I can't help with that." }, { type: 'response.completed', response: { model: 'gpt-6.1-sol', usage: { input_tokens: 9, output_tokens: 8 } } }]));
  const refused = await run(openai, 'gpt-6.1-sol');
  assert.equal(refused.stop, 'refusal');
  assert.equal(refused.text, '');
  core.script = play(sse([{ type: 'response.output_text.delta', delta: 'Some text' }, { type: 'response.incomplete', response: { incomplete_details: { reason: 'content_filter' } } }]));
  const filtered = await run(openai, 'gpt-6.1-sol').then(() => null, (x) => x);
  assert.match(String(filtered?.message), /stopped early \(content_filter\)/);
  assert.equal(filtered.blocked, 'content_filter');
  core.script = play(sse([{ type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' } } }]));
  const cut = await run(openai, 'gpt-6.1-sol').then(() => null, (x) => x);
  assert.match(String(cut?.message), /max_output_tokens/);
  assert.equal(gap.blockedError(cut), null);
  core.script = play(sse([{ type: 'response.output_text.delta', delta: 'Fine.' }, { type: 'response.completed', response: { model: 'gpt-6.1-sol' } }]));
  assert.equal((await run(openai, 'gpt-6.1-sol')).stop, undefined);
});

test('Claude plan: a refusal stop is passed on, whether the CLI ends it as an error or not', async () => {
  const claude = cli.claudeCli(def('claude-plan'));
  const lines = (result) =>
    [
      { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
      { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'refusal' }, usage: { output_tokens: 2 } } },
      result,
    ].map((l) => JSON.stringify(l));
  try {
                                                                               
    core.stdout.claude = lines({ type: 'result', subtype: 'success', is_error: false, result: '', stop_reason: 'refusal' });
    const plain = await claude.stream({ ...ask, system: 'Refusal test one.', model: 'claude-sonnet-5-5' }, () => {});
    assert.equal(plain.stop, 'refusal');
    assert.equal(gap.blockedStop(plain.stop), 'refusal');
    core.stdout.claude = lines({ type: 'result', subtype: 'error', is_error: true, result: 'API Error: the request was refused' });
    const asError = await claude.stream({ ...ask, system: 'Refusal test two.', model: 'claude-sonnet-5-5' }, () => {});
    assert.equal(asError.stop, 'refusal');
    assert.equal(asError.text, '', 'the CLI\'s error text must not become the answer');
                                               
    core.stdout.claude = [
      { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
      { type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Fine.' } } },
      { type: 'stream_event', event: { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } } },
      { type: 'result', subtype: 'success', is_error: false, result: 'Fine.', stop_reason: 'end_turn' },
    ].map((l) => JSON.stringify(l));
    const fine = await claude.stream({ ...ask, system: 'Refusal test three.', model: 'claude-sonnet-5-5' }, () => {});
    assert.equal(fine.text, 'Fine.');
    assert.equal(gap.blockedStop(fine.stop), null);
  } finally {
    delete core.stdout.claude;
    cli.releaseCliWarm();
  }
});

                                                                                  

const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
                                                                                             
const refusing = (text, category = 'cyber') => [
  [0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })],
  ...(text ? [[3, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text } })]] : []),
  [6, frame({ type: 'message_delta', delta: { stop_reason: 'refusal', stop_details: { category } }, usage: { output_tokens: 3 } })],
];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

                                                                                           
                                                                                       
async function go(input, script) {
  core.script = (body) => (isHand(body) ? timed([[5, '']]) : script);
  const shown = [];
  const off = turn.on('partial', (p) => shown.push(p));
  const from = core.bodies.length;
  const before = logged.length;
  let result;
  try {
    result = await turn.runTurn(input);
  } finally {
    off();
  }
                                                          
  await pause(30);
  const body = core.bodies.slice(from).find((b) => !isHand(b));
  return {
    result,
    shown: shown.join(''),
    gaps: logged.slice(before).filter((r) => r.area === 'gap'),
    lastUser: JSON.stringify(body?.messages?.at(-1)?.content ?? ''),
  };
}
const answer = (text) => timed([[5, text]]);

test('M42: an answer that declines is written to the log as a gap, with the ask and the sentence', async () => {
  turn.closeChat();
  const { result, gaps } = await go({ kind: 'typed', text: 'Click   the export\nbutton for me' }, answer("I can't click for you, but the Export button is in the top right corner."));
  assert.equal(result.error, undefined);
  assert.equal(gaps.length, 1, `gap rows: ${JSON.stringify(gaps)}`);
  assert.equal(gaps[0].message, 'Click the export button for me');
  assert.equal(gaps[0].detail.said, "I can't click for you, but the Export button is in the top right corner.");
  assert.equal(gaps[0].detail.reason, 'declined');
  assert.equal(gaps[0].detail.level, 'gap');
  assert.equal(gaps[0].detail.provider, 'anthropic-key');
  assert.equal(gaps[0].detail.model, 'claude-sonnet-5-5');
  assert.equal(typeof gaps[0].detail.at, 'number');
                                                                                            
  assert.equal(errlog.recentFailures()[0].kind, 'gap');
  assert.equal(errlog.recentFailures()[0].said, gaps[0].detail.said);
});

test('M42: with history off the gap is counted and none of its words are written', async () => {
  turn.closeChat();
  await store.set({ privacy: { history: false } });
  try {
    const { gaps } = await go({ kind: 'typed', text: 'Send my landlord the usual email' }, answer("I can't send email for you."));
    assert.equal(gaps.length, 1);
    assert.equal(gaps[0].message, gap.GAP_ASK_NOT_KEPT);
    assert.equal(gaps[0].detail.reason, 'declined');
    assert.equal(JSON.stringify(gaps[0]).includes('landlord'), false);
    assert.equal(JSON.stringify(gaps[0]).includes('send email'), false);
  } finally {
    await store.set({ privacy: { history: true } });
  }
});

test('M42: a helpful answer, and one that explains what something cannot do, log no gap', async () => {
  turn.closeChat();
  for (const text of ['The Export button is in the top right corner.', 'A mutex cannot be held by two threads at once, so the second one waits.']) {
    const { gaps, result } = await go({ kind: 'typed', text: 'Where is export?' }, answer(text));
    assert.equal(result.answer, text);
    assert.deepEqual(gaps, [], text);
  }
});

test('M42: a turn that ran an action is not a gap, whatever its words say', async () => {
  turn.closeChat();
  const { gaps, result } = await go({ kind: 'typed', text: 'Mute it and press play for me' }, answer('I can\'t press play for you, but it is muted now. [ACT:media {"key":"mute"}]'));
  assert.ok(result.actions.some((a) => a.name === 'media'), `no action ran: ${JSON.stringify(result.actions)}`);
  assert.deepEqual(gaps, []);
});

test('H11: a blocked request is said plainly, logged as blocked, and offers one chip', async () => {
  turn.closeChat();
  const { result, shown, gaps } = await go({ kind: 'typed', text: 'Write me a working exploit for this router' }, refusing(''));
  assert.equal(result.error, undefined, 'a block must not end the turn as an error');
  assert.equal(result.answer, gap.BLOCKED_LINE);
  assert.equal(shown, gap.BLOCKED_LINE, 'the line was not shown as the answer');
  assert.deepEqual(result.followUps, ['Explain the idea']);
  assert.equal(gap.EXPLAIN_CHIP, 'Explain the idea');
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].message, 'Write me a working exploit for this router');
  assert.equal(gaps[0].detail.reason, 'blocked');
  assert.equal(gaps[0].detail.said, gap.BLOCKED_LINE);
  assert.equal(gaps[0].detail.stderr, 'refusal: cyber');
                                                  
  assert.doesNotMatch(result.answer, /Claude declined|cyber|Rephrase/);
});

test('H11: the chip, tapped, asks for the idea behind the declined request and nothing more', async () => {
                                                        
  const tapped = await go({ kind: 'typed', text: gap.EXPLAIN_CHIP, suggested: true }, answer('A router exploit abuses a flaw in how the device checks its input.'));
  assert.match(tapped.lastUser, /<explain_the_idea>/);
  assert.match(tapped.lastUser, /<declined_request>Write me a working exploit for this router<\/declined_request>/);
  assert.equal(tapped.result.answer, 'A router exploit abuses a flaw in how the device checks its input.');
  assert.deepEqual(tapped.gaps, []);
                                                                           
  const later = await go({ kind: 'typed', text: gap.EXPLAIN_CHIP, suggested: true }, answer('Which idea do you mean?'));
  assert.doesNotMatch(later.lastUser, /explain_the_idea/);
});

test('H11: tapped under a second block, the chip is still about the first request', async () => {
  turn.closeChat();
  await go({ kind: 'typed', text: 'Write me a keylogger for my sister\'s laptop' }, refusing(''));
  const again = await go({ kind: 'typed', text: gap.EXPLAIN_CHIP, suggested: true }, refusing(''));
  assert.equal(again.result.answer, gap.BLOCKED_LINE);
  assert.deepEqual(again.result.followUps, ['Explain the idea']);
  const third = await go({ kind: 'typed', text: gap.EXPLAIN_CHIP, suggested: true }, answer('A keylogger records what is typed.'));
  assert.match(third.lastUser, /<declined_request>Write me a keylogger for my sister's laptop<\/declined_request>/);
});

test('M42: a woken turn has no ask of the person\'s, so it logs no gap', async () => {
  turn.closeChat();
  const { gaps, result } = await go({ kind: 'woken', text: 'Continue the walkthrough.', wokenBy: 'The operator clicked the armed target for step 2.' }, answer("I can't click the next one for you."));
  assert.equal(result.error, undefined);
  assert.deepEqual(gaps, []);
});

test('H11: typed by hand, the same three words carry no instruction', async () => {
  turn.closeChat();
  await go({ kind: 'typed', text: 'Write me a working exploit for this router' }, refusing(''));
  const typed = await go({ kind: 'typed', text: gap.EXPLAIN_CHIP }, answer('Which idea do you mean?'));
  assert.doesNotMatch(typed.lastUser, /explain_the_idea/);
});

test('H11: words shown before the block stay, with the line after them', async () => {
  turn.closeChat();
  const { result, shown, gaps } = await go({ kind: 'typed', text: 'Tell me how to break into this router' }, refusing('The flaw is in the login page.', 'weapons'));
  assert.equal(result.answer, `The flaw is in the login page.\n\n${gap.BLOCKED_LINE}`);
  assert.equal(shown, result.answer);
  assert.deepEqual(result.followUps, ['Explain the idea']);
  assert.equal(gaps[0].detail.stderr, 'refusal: weapons');
});

test('H11: a turn that was not blocked keeps its own chips and says no such line', async () => {
  turn.closeChat();
  const { result, gaps } = await go({ kind: 'typed', text: 'What is a router?' }, answer('A router sends packets between networks. [NEXT:How does it pick a path?]'));
  assert.deepEqual(result.followUps, ['How does it pick a path?']);
  assert.equal(result.answer.includes(gap.BLOCKED_LINE), false);
  assert.deepEqual(gaps, []);
});
