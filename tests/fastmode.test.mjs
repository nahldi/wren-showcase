                                                                                                                            








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { catalog, registry, cli } = await loadTogether({
  catalog: 'shared/providers/catalog.ts',
  registry: 'shared/providers/registry.ts',
  cli: 'shared/providers/cli.ts',
});
const { fastAvailable, fastDefault, fastCost } = catalog;

const settings = (models) => ({ models: { chat: { provider: '', model: '' }, fast: { provider: '', model: '' }, voice: { provider: '', model: '' }, draw: { provider: '', model: '' }, vision: { provider: '', model: '' }, ...models }, providers: {} });

test('Fast mode is offered on the ChatGPT plan and on Claude Opus 5.5 only', () => {
  assert.equal(fastAvailable('chatgpt-plan', 'gpt-6.1-sol'), true);
  assert.equal(fastAvailable('chatgpt-plan', 'gpt-6.1-terra'), true);
  assert.equal(fastAvailable('claude-plan', 'claude-opus-5-5'), true);
                                                                                                  
  assert.equal(fastAvailable('claude-plan', 'claude-fable-5-2'), false);
  assert.equal(fastAvailable('claude-plan', 'claude-sonnet-5-5'), false);
  assert.equal(fastAvailable('anthropic-key', 'claude-opus-5-5'), false);
  assert.equal(fastAvailable('openai-key', 'gpt-6.1-sol'), false);
});

test('never switched, only Drawing on the ChatGPT plan is fast', () => {
  assert.equal(fastDefault('draw', 'chatgpt-plan'), true);
  assert.equal(fastDefault('draw', 'claude-plan'), false);
  assert.equal(fastDefault('chat', 'chatgpt-plan'), false);
  assert.equal(fastDefault('voice', 'chatgpt-plan'), false);
});

test('the switch says what it costs on each route', () => {
  assert.match(fastCost('chatgpt-plan'), /ChatGPT plan/);
  assert.match(fastCost('claude-plan'), /usage credits/);
  assert.equal(fastCost('gemini'), '');
});

test('pick marks the request fast on the job’s own route, by its switch or its default', () => {
  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' }, draw: { provider: 'chatgpt-plan', model: 'gpt-6.1-sol' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, 'fast', 'Drawing on the GPT plan, never switched');
  assert.equal(registry.pick('chat', { quiet: true })?.speed, undefined, 'Answers on Sonnet has no fast mode');

  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' }, draw: { provider: 'chatgpt-plan', model: 'gpt-6.1-sol', fast: false, fastFor: 'chatgpt-plan' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, undefined, 'switched off');

  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-opus-5-5', fast: true, fastFor: 'claude-plan' } }), []);
  assert.equal(registry.pick('chat', { quiet: true })?.speed, 'fast', 'Answers on Opus 5.5, switched on');
  assert.equal(registry.pick('draw', { quiet: true })?.speed, undefined, 'an empty Drawing follows the Answers model but keeps its own switch, which is off');

  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-opus-5-5' }, draw: { provider: '', model: '', fast: true, fastFor: 'claude-plan' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, 'fast', 'an empty Drawing switched on runs the Answers model fast');

  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5', fast: true, fastFor: 'claude-plan' } }), []);
  assert.equal(registry.pick('chat', { quiet: true })?.speed, undefined, 'switched on where the model has none sends nothing');
});

test('the Codex route sends the tier only when the account lists it for the model', () => {
  const live = { tiers: new Map([['gpt-6.1-sol', ['priority']], ['gpt-6-astra', []]]) };
  assert.deepEqual(cli.tierArgs('fast', 'gpt-6.1-sol', live), ['-c', 'service_tier="priority"']);
  assert.deepEqual(cli.tierArgs('fast', 'gpt-6-astra', live), []);
  assert.deepEqual(cli.tierArgs(undefined, 'gpt-6.1-sol', live), []);
  assert.deepEqual(cli.tierArgs('fast', 'gpt-6.1-sol', null), []);
});

test('Claude Code runs fast from the setting on Opus 5.5 only', () => {
  assert.equal(cli.claudeFastModel('claude-opus-5-5'), true);
  assert.equal(cli.claudeFastModel('claude-fable-5-2'), false);
  assert.equal(cli.claudeFastModel('claude-sonnet-5-5'), false);
});

test('a Fast switch given for one route never carries to another (VISUALS 22:19)', () => {
                                                                                                           
  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-opus-5-5' }, draw: { provider: '', model: '', fast: true, fastFor: 'chatgpt-plan' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, undefined, 'empty Drawing follows Answers onto Opus: not fast');
                                                                                                   
  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' }, draw: { provider: 'claude-plan', model: 'claude-opus-5-5', fast: true, fastFor: 'chatgpt-plan' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, undefined, 'Drawing moved to Opus: not fast');
                                                               
  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-opus-5-5', fast: true } }), []);
  assert.equal(registry.pick('chat', { quiet: true })?.speed, undefined, 'no route recorded: ignored');
                                                         
  registry.configure(settings({ chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' }, draw: { provider: 'chatgpt-plan', model: 'gpt-6.1-sol', fast: true, fastFor: 'chatgpt-plan' } }), []);
  assert.equal(registry.pick('draw', { quiet: true })?.speed, 'fast');
});

test('fastOn reads a job the same way the Models page does', () => {
  assert.equal(catalog.fastOn({ fast: true, fastFor: 'claude-plan' }, 'chat', 'claude-plan'), true);
  assert.equal(catalog.fastOn({ fast: true, fastFor: 'chatgpt-plan' }, 'chat', 'claude-plan'), false);
  assert.equal(catalog.fastOn({ fast: false, fastFor: 'chatgpt-plan' }, 'draw', 'chatgpt-plan'), false);
  assert.equal(catalog.fastOn(undefined, 'draw', 'chatgpt-plan'), true);
});
