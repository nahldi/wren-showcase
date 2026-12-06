                                                                                                                                                                                     
  
                                            












import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, timed } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");

                                                                                               
                                               
async function draw(script) {
  core.script = (body) => (isHand(body) ? timed([[5, script]]) : timed([[5, 'HWiNFO64 gathers every sensor reading in one window.']]));
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: 'Draw me a card of what feeds HWiNFO64: CPU, GPU, memory, drives and fans.' });
  } finally {
    off();
  }
  return { inks, answer: r.answer };
}

const texts = (inks) => inks.filter((i) => i.kind === 'text' || i.kind === 'caption').map((i) => i.text);

test('M16: the pairs card from build 19 does not end on its own title again', async () => {
  const { inks } = await draw(
    '[SHEET:100,64:One window, every live sensor]\n' +
      'Each part on the left, what HWiNFO64 shows on the right. [TEXT:6,6:PC part] [TEXT:62,6:HWiNFO64 shows]\n' +
      'The CPU first. [SHAPE:rect:6,18,32,14:CPU] [LINE:40,25>60,25] [SHAPE:rect:62,18,32,14:Temps, clocks]\n' +
      'All of it in one place. [TEXT:6,88:One window shows every live sensor]\n[SHEET:close]',
  );
  assert.ok(inks.some((i) => i.kind === 'shape'), 'the card itself was not drawn');
  assert.deepEqual(texts(inks), ['PC part', 'HWiNFO64 shows'], 'the takeaway that restates the title was drawn, or a column head was lost');
});

test('M16: a recorded chain card does not close on a caption that says its title again', async () => {
  const { inks } = await draw(
    '[SHEET:auto:Five sensors feed one window]\nHWiNFO64 sits in the middle. [NODE:hw:HWiNFO64]\n' +
      'The CPU comes in with its temperatures. [NODE:cpu:CPU] [EDGE:cpu>hw:Temps]\n' +
      'So every sensor ends up in one place. [CAPTION:hw:One window shows every sensor] [SHEET:close]',
  );
  assert.ok(inks.some((i) => i.kind === 'node'), 'the card itself was not drawn');
  assert.deepEqual(texts(inks), [], 'the caption that restates the title was drawn');
});

test('a takeaway that adds a fact is drawn', async () => {
  const { inks } = await draw(
    '[SHEET:auto:Five sensors feed one window]\nHWiNFO64 sits in the middle. [NODE:hw:HWiNFO64]\n' +
      'Fans report their speed. [NODE:fans:Fans] [EDGE:fans>hw:RPM]\n' +
      'Watch the fans under load. [CAPTION:hw:Fans past 2000 RPM mean heavy load] [SHEET:close]',
  );
  assert.deepEqual(texts(inks), ['Fans past 2000 RPM mean heavy load']);
});

test('reasoning written before the card is not read out; a short first line before it is', async () => {
  const reasoning =
    'Chain layout fits: five sensors feeding one hub. But the chain format has edges between neighbours, and here all five feed HWiNFO64. A star works in auto layout: five edges into one node.';
  const { answer, inks } = await draw(`${reasoning}\n\n[SHEET:auto:Five sources feed HWiNFO64]\nFive sensor sources, one monitor. [NODE:cpu:CPU] [NODE:hw:HWiNFO64] [EDGE:cpu>hw:temps]\n[SHEET:close]`);
  assert.ok(inks.some((i) => i.kind === 'node'), 'the card itself was not drawn');
  assert.equal(answer.includes('Chain layout fits'), false, 'the hand\'s reasoning went into what Wren said');
  assert.ok(answer.includes('Five sensor sources, one monitor.'), 'the card\'s own line was lost');

  const first = await draw('Everything flows into HWiNFO64, so it goes in the middle first. [SHEET:auto:Five sensors feed one window] [NODE:hw:HWiNFO64]\nThe CPU sends temperatures. [NODE:cpu:CPU] [EDGE:cpu>hw:Temps] [SHEET:close]');
  assert.ok(first.answer.includes('Everything flows into HWiNFO64, so it goes in the middle first.'), 'a first line written before [SHEET] was dropped');
});

test('a script with blank lines between its lines is said as one paragraph, so every line is spoken', async () => {
  const { answer } = await draw(
    '[SHEET:auto:Five sensors, one window]\n\nHWiNFO64 is the box everything flows into. [NODE:hw:HWiNFO64]\n\n' +
      'The CPU and GPU report first. [NODE:cpu:CPU] [NODE:gpu:GPU] [EDGE:cpu>hw:temps] [EDGE:gpu>hw:clocks]\n\n' +
      'Memory sends its timings. [NODE:mem:Memory] [EDGE:mem>hw:timings]\n\n[SHEET:close]',
  );
                                                                                              
                                                                                            
  const paragraphs = answer.split(/\n\s*\n/).filter((p) => p.trim());
  assert.equal(paragraphs.length, 2, `the card's words came in ${paragraphs.length - 1} paragraphs: ${JSON.stringify(answer)}`);
  assert.ok(paragraphs[1].includes('Memory sends its timings.'));
});
