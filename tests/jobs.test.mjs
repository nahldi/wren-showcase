                                                                                                           









import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { registry } = await loadTogether({ registry: 'shared/providers/registry.ts' });

const ANSWERS = { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' };
const EMPTY = { provider: '', model: '' };

function settings(models) {
  return { models: { chat: ANSWERS, fast: EMPTY, voice: EMPTY, draw: EMPTY, vision: EMPTY, agent: { runner: 'claude', model: '' }, ...models } };
}

test('M38: empty spoken-question and drawing jobs run the Answers route, model and effort', () => {
  registry.configure(settings({}), ['anthropic_key']);
  for (const job of ['voice', 'draw']) {
    const got = registry.pick(job);
    assert.equal(got?.provider, 'anthropic-key', job);
    assert.equal(got?.model, 'claude-sonnet-5-5', `${job} ran ${got?.model}`);
    assert.equal(got?.effort, 'high', job);
  }
});

test('M38: a spoken-question job they chose keeps its own model and leaves the others alone', () => {
  registry.configure(settings({ voice: { provider: 'anthropic-key', model: 'claude-haiku-5-5', effort: 'low' } }), ['anthropic_key']);
  assert.equal(registry.pick('voice')?.model, 'claude-haiku-5-5');
  assert.equal(registry.pick('voice')?.effort, 'low');
  assert.equal(registry.pick('draw')?.model, 'claude-sonnet-5-5');
  assert.equal(registry.pick('chat')?.model, 'claude-sonnet-5-5');
});

test('M38: which models see is read from the catalogue, and an unknown local model does not', () => {
  assert.equal(registry.sees('anthropic-key', 'claude-sonnet-5-5'), true);
  assert.equal(registry.sees('anthropic-key', 'claude-haiku-5-5'), true);
  assert.equal(registry.sees('gemini', 'gemini-3-flash'), true);
  assert.equal(registry.sees('ollama', 'llama3.2'), false);
  assert.equal(registry.sees('', ''), false);
});

test('M38: a job whose model sees needs no reader and the page says nothing under it', () => {
  registry.configure(settings({ voice: { provider: 'anthropic-key', model: 'claude-haiku-5-5' } }), ['anthropic_key']);
  assert.equal(registry.visionBackup('voice'), null);
  assert.equal(registry.visionNote('voice'), '');
  assert.equal(registry.visionNote('chat'), '');
});

test('M38: a job whose model cannot see gets Answers as its reader, and the page names both', () => {
  registry.configure(settings({ draw: { provider: 'ollama', model: 'llama3.2' } }), ['anthropic_key']);
  assert.equal(registry.pick('draw')?.provider, 'ollama');
  const reader = registry.visionBackup('draw');
  assert.equal(reader?.provider, 'anthropic-key');
  assert.equal(reader?.model, 'claude-sonnet-5-5');
  const note = registry.visionNote('draw');
  assert.match(note, /cannot see pictures/);
  assert.match(note, /Claude Sonnet 5\.5 reads the screen for it/);
});

test('M38: when nothing connected can see, the page says so instead of naming a reader', () => {
  registry.configure({ models: { chat: { provider: 'ollama', model: 'llama3.2' }, fast: EMPTY, voice: EMPTY, draw: EMPTY, vision: EMPTY, agent: { runner: 'claude', model: '' } } }, []);
  assert.equal(registry.visionBackup('voice'), null);
  assert.match(registry.visionNote('voice'), /no connected model can read the screen for it/);
});

test('M38: the reader gets the pictures and the question, and its words come back', async () => {
  registry.configure(settings({ draw: { provider: 'ollama', model: 'llama3.2' } }), ['anthropic_key']);
  const bodies = [];
  const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
  core.script = (body) => {
    bodies.push(body);
    return [
      [5, frame({ type: 'message_start', message: { model: body.model, usage: { input_tokens: 900 } } })],
      [10, frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A terminal, bottom left, shows "error TS2367" on line 81.' } })],
      [15, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 20 } })],
    ];
  };
  const reader = registry.visionBackup('draw');
  const words = await registry.readPictures(reader, [{ mime: 'image/jpeg', data: 'AAAA' }], 'Why does the build fail?');
  assert.equal(words, 'A terminal, bottom left, shows "error TS2367" on line 81.');
  assert.equal(bodies.length, 1);
  const sent = bodies[0];
  assert.equal(sent.model, 'claude-sonnet-5-5');
  const parts = sent.messages[0].content;
  assert.ok(parts.some((p) => p.type === 'image'), 'the reader was not sent the picture');
  assert.ok(parts.some((p) => p.type === 'text' && /Why does the build fail\?/.test(p.text)), 'the reader was not told the question');
});
