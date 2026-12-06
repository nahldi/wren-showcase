                                                                                                                      








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { catalog, registry, adapters, cont } = await loadTogether({
  catalog: 'shared/providers/catalog.ts',
  registry: 'shared/providers/registry.ts',
  adapters: 'shared/providers/adapters.ts',
  cont: 'shared/brain/continue.ts',
});
const { describeModel, describeModels, claudeParts, gptName, plainName, priceWords, effortWord, EFFORT_WORD, ROLE_WORDS, MAKERS, makerOf, byMaker } = catalog;

                                                                                           
const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

   
                                                                                                          
   
const ANTHROPIC_LIVE = [
  ['claude-fable-5-1', 'Claude Fable 5.1'],
  ['claude-opus-5-5', 'Claude Opus 5.5'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5'],
  ['claude-fable-5', 'Claude Fable 5'],
  ['claude-opus-5', 'Claude Opus 5'],
  ['claude-sonnet-5', 'Claude Sonnet 5'],
  ['claude-opus-4-8', 'Claude Opus 4.8'],
  ['claude-opus-4-7', 'Claude Opus 4.7'],
  ['claude-opus-4-6', 'Claude Opus 4.6'],
  ['claude-sonnet-4-6', 'Claude Sonnet 4.6'],
  ['claude-haiku-4-5-20251001', 'Claude Haiku 4.5'],
  ['claude-opus-4-1-20250805', 'Claude Opus 4.1'],
  ['claude-sonnet-4-20250514', 'Claude Sonnet 4'],
].map(([id, label]) => ({ id, label }));

                                                                         

test('every Anthropic model gets its own exact name, matching what Anthropic calls it', () => {
  const cards = ANTHROPIC_LIVE.map((m) => describeModel('anthropic-key', m.id, m));
  for (let i = 0; i < cards.length; i++) assert.equal(cards[i].name, ANTHROPIC_LIVE[i].label, ANTHROPIC_LIVE[i].id);
  assert.equal(new Set(cards.map((c) => c.name)).size, cards.length, 'two models share a name');
});

test('a dated id is never read as a minor version', () => {
  assert.deepEqual(claudeParts('claude-sonnet-4-20250514'), { family: 'sonnet', version: '4' });
  assert.deepEqual(claudeParts('claude-haiku-4-5-20251001'), { family: 'haiku', version: '4.5' });
  assert.deepEqual(claudeParts('claude-3-7-sonnet-latest'), { family: 'sonnet', version: '3.7' });
  assert.equal(claudeParts('not-a-claude'), null);
});

test('the current generation leads, the rest fold under older, newest first', () => {
  const cards = describeModels('anthropic-key', ANTHROPIC_LIVE);
  const current = cards.filter((c) => !c.older).map((c) => c.name);
                                                                                            
  assert.deepEqual(current, ['Claude Sonnet 5.5', 'Claude Opus 5.5', 'Claude Haiku 5.5']);
  const older = cards.filter((c) => c.older).map((c) => c.name);
  assert.equal(older.length, 11);
  assert.ok(older.includes('Claude Fable 5.1'));
  assert.equal(older.at(-1), 'Claude Sonnet 4');
  assert.ok(older.indexOf('Claude Opus 4.8') < older.indexOf('Claude Opus 4.1'));
                                                                                  
  const firstOlder = cards.findIndex((c) => c.older);
  assert.ok(cards.slice(firstOlder).every((c) => c.older));
});

test('a duplicate id from the route is listed once', () => {
  const cards = describeModels('anthropic-key', [...ANTHROPIC_LIVE, { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }]);
  assert.equal(cards.filter((c) => c.id === 'claude-opus-5-5').length, 1);
});

test('every current Claude says what it is for in one plain line, with a speed and a price', () => {
  for (const id of ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2']) {
    const c = describeModel('anthropic-key', id);
    assert.ok(c.blurb.length > 10 && c.blurb.length <= 80, `${id} blurb "${c.blurb}"`);
    assert.ok(!DASH.test(c.blurb), `${id} has a dash`);
    assert.ok(c.speed, id);
    assert.ok(c.price, id);
  }
  assert.deepEqual(describeModel('anthropic-key', 'claude-opus-5-5').price, { input: 4, output: 20, cacheRead: 0.2 });
  assert.equal(priceWords({ input: 0.1, output: 0.5 }), '$0.10 in, $0.50 out per million tokens');
  assert.equal(priceWords({ input: 4, output: 20 }), '$4 in, $20 out per million tokens');
});

test('Fable 5.2 is current at its own price, and Fable 5.1 folds at the old one', () => {
  const f52 = describeModel('anthropic-key', 'claude-fable-5-2');
  assert.equal(f52.name, 'Claude Fable 5.2');
  assert.ok(!f52.older);
  assert.deepEqual(f52.price, { input: 8, output: 40, cacheRead: 0.2 });
  const f51 = describeModel('claude-plan', 'claude-fable-5-1');
  assert.ok(f51.older);
  assert.deepEqual(f51.price, { input: 10, output: 50, cacheRead: 0.25 });
});

test('the picker shows the operator defaults, one key per model across routes', () => {
  const { pickerKey, isShown, DEFAULT_SHOWN, SHOWN_CHOICES } = catalog;
  assert.equal(pickerKey('claude-opus-5-5'), 'claude opus 5.5');
  assert.equal(pickerKey('anthropic/claude-opus-5-5'), 'claude opus 5.5');
  assert.equal(pickerKey('gpt-6.1-sol'), 'gpt-6.1-sol');
  assert.equal(pickerKey('openai/GPT-6-Astra-latest'), 'gpt-6-astra');
  assert.equal(pickerKey('qwen2.5vl:7b'), null);
                                                      
  const shownByDefault = ['claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-6-astra', 'gpt-6.1-sol', 'gpt-6.1-terra'];
  for (const id of shownByDefault) assert.ok(isShown(id, undefined), id);
  for (const id of ['claude-haiku-5-5', 'claude-fable-5-1', 'gpt-6-luna', 'gpt-6-sol']) assert.ok(!isShown(id, undefined), id);
                                                                                             
  assert.ok(isShown('qwen2.5vl:7b', []));
  assert.ok(isShown('claude-haiku-5-5', ['claude haiku 5.5']));
  assert.ok(!isShown('claude-opus-5-5', ['claude haiku 5.5']));
  assert.ok(!isShown('claude-opus-5-5', []), 'an empty list hides them all');
  assert.ok(isShown('claude-opus-5-5', 'nonsense'));
                                                                             
  for (const k of DEFAULT_SHOWN) assert.ok(SHOWN_CHOICES.some((c) => c.key === k), k);
  for (const c of SHOWN_CHOICES) assert.ok(c.key === pickerKey(c.key.startsWith('claude ') ? `claude-${c.key.slice(7).replace(' ', '-').replace('.', '-')}` : c.key), c.key);
});

test('on Anthropic and OpenAI routes every model follows the shown list, named or not', () => {
  const { isShownOn } = catalog;
                                                                                                   
  assert.ok(!isShownOn('chatgpt-plan', 'daybreak-blue', undefined));
  assert.ok(isShownOn('chatgpt-plan', 'gpt-6.1-sol', undefined));
  assert.ok(isShownOn('chatgpt-plan', 'daybreak-blue', ['daybreak-blue']));
  assert.ok(!isShownOn('anthropic-key', 'claude-haiku-5-5', undefined));
  assert.ok(isShownOn('chatgpt-web', 'current', []), 'the window default always leads');
                                                                                           
  assert.ok(isShownOn('ollama', 'qwen2.5vl:7b', []));
  assert.ok(!isShownOn('openrouter', 'anthropic/claude-haiku-5-5', undefined));
});

test('GPT ids read as names, and an unknown id falls back to the route label', () => {
  assert.equal(gptName('gpt-6.1-sol'), 'GPT-6.1 Sol');
  assert.equal(gptName('gpt-6.1-terra'), 'GPT-6.1 Terra');
  assert.equal(gptName('gpt-5.4-mini'), 'GPT-5.4 mini');
  assert.equal(gptName('gpt-6-sol-latest'), 'GPT-6 Sol');
  assert.equal(gptName('gpt-daybreak-blue-latest'), null);
  const blue = describeModel('chatgpt-plan', 'gpt-daybreak-blue-latest', { id: 'gpt-daybreak-blue-latest', label: 'Daybreak Blue', note: 'Latest frontier agentic coding model for broad defensive cybersecurity work.' });
  assert.equal(blue.name, 'Daybreak Blue');
  assert.equal(blue.older, false);
  assert.match(blue.blurb, /^Latest frontier/);
  assert.equal(describeModel('openai-key', 'gpt-4o').older, true);
  assert.equal(describeModel('chatgpt-plan', 'gpt-5.6-sol').older, true);
  assert.equal(describeModel('chatgpt-plan', 'gpt-6.1-sol').older, undefined);
});

test('local ids become readable names, and a status tag is not shown as a description', () => {
  assert.equal(plainName('qwen2.5vl:7b'), 'Qwen 2.5 VL 7B');
  assert.equal(plainName('llama3.2-vision:11b'), 'Llama 3.2 Vision 11B');
  assert.equal(plainName('meta-llama/llama-4-scout:free'), 'Llama 4 Scout');
  const local = describeModel('ollama', 'qwen2.5vl:7b', { id: 'qwen2.5vl:7b', label: 'qwen2.5vl:7b', vision: true, note: 'installed' });
  assert.equal(local.name, 'Qwen 2.5 VL 7B');
  assert.equal(local.blurb, 'Runs on this PC and can see your screen.');
  assert.equal(local.free, true);
});

                                                                                     

test('connections are grouped by maker, both Claude routes first, then the three OpenAI ones', () => {
  const ids = registry.CATALOG.map((d) => d.id);
  assert.deepEqual(ids.slice(0, 5), ['claude-plan', 'anthropic-key', 'chatgpt-plan', 'chatgpt-web', 'openai-key']);
                                        
  const makers = ids.map(makerOf);
  for (const m of new Set(makers)) {
    const first = makers.indexOf(m);
    const last = makers.lastIndexOf(m);
    assert.ok(makers.slice(first, last + 1).every((x) => x === m), `${m} is split`);
  }
                                                                                                  
  const placed = new Set(MAKERS.flatMap((m) => m.routes));
  for (const id of ids) if (makerOf(id) === 'custom') assert.ok(placed.has(id) || id === 'custom', `${id} has no maker`);
});

test('byMaker keeps the incoming order for ids it does not know', () => {
  const out = byMaker([{ id: 'zeta' }, { id: 'ollama' }, { id: 'alpha' }, { id: 'claude-plan' }]).map((x) => x.id);
  assert.deepEqual(out, ['claude-plan', 'ollama', 'zeta', 'alpha']);
});

                                                                          

const ANTHROPIC_ACCEPTS = ['low', 'medium', 'high', 'xhigh', 'max'];

test('the Anthropic key offers effort per model, exactly where the request carries it', async () => {
  const cases = {
    'claude-opus-5-5': ['low', 'medium', 'high', 'xhigh', 'max'],
    'claude-sonnet-5-5': ['low', 'medium', 'high', 'xhigh', 'max'],
    'claude-haiku-5-5': ['low', 'medium', 'high', 'xhigh', 'max'],
    'claude-fable-5-1': ['low', 'medium', 'high', 'xhigh', 'max'],
    'claude-opus-4-7': ['low', 'medium', 'high', 'xhigh', 'max'],
    'claude-opus-4-6': ['low', 'medium', 'high', 'max'],
    'claude-sonnet-4-6': ['low', 'medium', 'high', 'max'],
    'claude-haiku-4-5-20251001': [],
    'claude-opus-4-1-20250805': [],
    'claude-sonnet-4-20250514': [],
  };
  for (const [model, want] of Object.entries(cases)) {
    const got = await registry.efforts('anthropic-key', model);
    assert.deepEqual(got.list, want, model);
    assert.equal(got.def, want.length ? 'low' : undefined, `${model} default`);
    assert.deepEqual(adapters.anthropicEfforts(model), want, `${model} adapter`);
    for (const e of want) assert.ok(ANTHROPIC_ACCEPTS.includes(e), `${model} offers ${e}`);
  }
});

test('Gemini offers effort only where it becomes a thinking budget', async () => {
  assert.deepEqual((await registry.efforts('gemini', 'gemini-2.5-flash')).list, ['low', 'medium', 'high']);
  assert.deepEqual((await registry.efforts('gemini', 'gemini-2.5-flash-lite')).list, ['low', 'medium', 'high']);
  const pro = await registry.efforts('gemini', 'gemini-2.5-pro');
  assert.deepEqual(pro.list, []);
  assert.equal(pro.def, undefined);
});

test('choosing a model keeps the effort on the same route, and null clears it', () => {
  const settings = { models: { chat: { provider: 'anthropic-key', model: 'claude-opus-5-5', effort: 'high' } } };
  registry.configure(settings, []);
  registry.choose('chat', 'anthropic-key', 'claude-haiku-5-5');
  assert.equal(settings.models.chat.effort, 'high');
  assert.equal(settings.models.chat.model, 'claude-haiku-5-5');
  registry.choose('chat', 'anthropic-key', 'claude-sonnet-4-20250514', null);
  assert.equal(settings.models.chat.effort, undefined);
  registry.choose('chat', 'anthropic-key', 'claude-opus-5-5', 'medium');
  registry.choose('chat', 'claude-plan', 'claude-sonnet-5-5');
  assert.equal(settings.models.chat.effort, undefined, 'an effort does not follow the model to another route');
});

test('effort words are plain, and no raw level reaches the screen', () => {
  assert.equal(effortWord('xhigh'), 'Extra high');
  assert.equal(effortWord('none'), 'Off');
  assert.equal(effortWord(undefined), '');
  for (const w of Object.values(EFFORT_WORD)) assert.match(w, /^[A-Z][a-z]+( [a-z]+)?$/);
});

                                                                         

test('the page offers no vision role, because nothing reads one', () => {
                                                                                        
  assert.deepEqual(Object.keys(ROLE_WORDS).sort(), ['agent', 'chat', 'draw', 'fast', 'voice']);
  for (const r of Object.values(ROLE_WORDS)) {
    assert.ok(!DASH.test(r.title + r.sub));
    assert.ok(!/\b(chat|fast|vision)\b/i.test(r.title), `"${r.title}" repeats the internal word`);
  }
});

                                                                                      

test('a request is priced on all four meters, in whole numbers', () => {
  const opus = describeModel('anthropic-key', 'claude-opus-5-5').price;
                                                                                              
                                                                                                
  assert.equal(catalog.costNano(opus, { input: 1000, cacheWrite: 2000, cacheRead: 10000, output: 500 }), 26_000_000);
                                                                      
  const haiku = describeModel('anthropic-key', 'claude-haiku-5-5').price;
  assert.equal(catalog.costNano(haiku, { cacheRead: 1_000_000 }), 10_000_000);
                                   
  assert.equal(catalog.costNano(opus, { input: -5, output: Number.NaN }), 0);
});

test("today's spend counts only today's answers on that route, and says when it is a floor", () => {
  const now = Date.UTC(2026, 9, 31, 20);
  const since = now - 12 * 3600_000;
  const rows = [
    { at: now, provider: 'anthropic-key', model: 'claude-opus-5-5', usage: { input: 1000, cacheWrite: 2000, cacheRead: 10000, output: 500 } },
    { at: now, provider: 'anthropic-key', model: 'claude-opus-5-5', usage: { input: 1000, cacheWrite: 2000, cacheRead: 10000, output: 500 } },
    { at: now, provider: 'anthropic-key', model: 'claude-opus-5-5' },
    { at: now, provider: 'anthropic-key', model: 'claude-opus-5-5', usage: { input: 99999 }, error: 'Claude rate limited us' },
    { at: now, provider: 'claude-plan', model: 'claude-opus-5-5', usage: { input: 99999 } },
    { at: since - 1, provider: 'anthropic-key', model: 'claude-opus-5-5', usage: { input: 99999 } },
  ];
  assert.deepEqual(catalog.spendSince(rows, 'anthropic-key', since), { answers: 3, priced: 2, full: 2, cents: 5 });
                                                                                           
  const old = [{ at: now, provider: 'anthropic-key', model: 'claude-opus-5-5', usage: { input: 4758, output: 393 } }];
  assert.deepEqual(catalog.spendSince(old, 'anthropic-key', since), { answers: 1, priced: 1, full: 0, cents: 3 });
  assert.equal(catalog.centsWords(5), '$0.05');
  assert.equal(catalog.centsWords(1230), '$12.30');
  assert.equal(catalog.centsWords(0), 'under 1 cent');
});

                                                                            

test('continuing a cut-off answer quotes where it stopped, briefly', () => {
  const answer = `${'word '.repeat(200)}and the last  line\nends here`;
  const q = cont.continueQuestion(answer);
  assert.match(q, /^Continue your last answer from exactly where it stopped, without repeating it\./);
  assert.ok(q.endsWith('and the last line ends here"'), q);
  assert.ok(q.length < 260, `${q.length} chars`);
});
