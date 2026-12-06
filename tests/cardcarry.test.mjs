                                                                                                                                                                                             
  
                                            













import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore, seedHistory, timed } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, history } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  history: 'shared/brain/history.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'high' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);

const JET = 'Draw the steps a jet engine goes through to make thrust.';
const LEAD = 'A jet engine makes thrust by squeezing incoming air, burning fuel in it, and blasting the hot gas out the back much faster than it came in. Here is the path the air takes through the engine.';
const ROW_1 = `${LEAD}\n\n\n\nAir flows through five stages, so a chain fits best: five nodes, four edges, and a caption on the last node as the takeaway. That makes ten marks, within the fourteen allowed.\n\nWren has already told the story, so each line only names what appears.\n\nTitle: "Squeeze, burn, blast: air becomes thrust" is too long at seven words, so I'll use "Air in, faster gas out".\n\nLabels are at most 16 characters: Air intake, Compressor, Combustor, Turbine, Nozzle.\n\nEdge labels are one or two words: "squeeze", "add fuel", "hot gas", "accelerate".\n\n\nAir enters the intake first.\n\nThe compressor squeezes that air.\n\nThe combustor burns fuel in it.\n\nThe turbine takes energy to drive the compressor.\n\nThe nozzle speeds the exhaust out the back.`;
const ROW_2 = `${LEAD}\n\n\n\n\nChain layout, five nodes, four edges, one caption on last node as takeaway. Marks: sheet excluded; 5 nodes + 4 edges + 1 caption = 10, plus maybe a group (11).\n\n\nAir enters the engine at the front.\n\nThe compressor squeezes that air.\n\nFuel burns in the squeezed air.\n\nThe turbine takes energy from the hot gas.\n\n\nThe nozzle blasts the gas out the back.`;

const isHand = (body) => JSON.stringify(body.system ?? '').includes("Wren's drawing hand");
const CARD = '[SHEET:auto:Air in, faster gas out]\nAir comes in the front. [NODE:in:Intake]\nThe compressor squeezes it. [NODE:comp:Compressor] [EDGE:in>comp:squeeze]\n[SHEET:close]';

                                                                                             
                                                                        
async function ask(question, hand = CARD) {
  core.script = (body) => (isHand(body) ? timed([[5, hand]]) : timed([[5, 'Air goes in, gets squeezed and burned, and leaves faster than it came.']]));
  const inks = [];
  const threads = [];
  const offInk = turn.on('ink', (i) => inks.push(i));
  const offThread = turn.on('thread', (t) => threads.push(t));
  const from = core.bodies.length;
  turn.closeChat();
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    offInk();
    offThread();
  }
  const answerBody = core.bodies.slice(from).find((b) => !isHand(b));
  const carried = answerBody.messages.slice(0, -1).filter((m) => m.role === 'assistant').map((m) => m.content[0].text);
  return { carried, inks, answer: r.answer, resumed: threads.some((t) => t.resumed) };
}

test('M18: the jet engine chat carries what Wren said, not the hand planning its card', async () => {
  const now = Date.now();
  seedHistory(core, [
    { id: 'jet1', at: now - 25 * 60_000, kind: 'typed', question: JET, answer: ROW_1, provider: 'anthropic-key', model: 'claude-sonnet-5-5', timings: { visual: 4329 }, threadId: 'jet1' },
    { id: 'jet2', at: now - 20 * 60_000, kind: 'typed', question: JET, answer: ROW_2, provider: 'anthropic-key', model: 'claude-sonnet-5-5', timings: { visual: 10101 }, thread: 'They asked for a drawing of the steps a jet engine goes through to make thrust.', threadId: 'jet1' },
  ]);
                                                                              
  const { carried, resumed } = await ask('Can you draw those jet engine steps again?');
  assert.equal(resumed, true, 'the question did not go back to its chat, so this test proves nothing');
  assert.equal(carried.length, 2, `carried ${carried.length} answers`);
  for (const a of carried) {
    for (const planning of ['five nodes', 'fourteen allowed', 'Chain layout', 'Labels are at most', 'Edge labels', 'Title:', '= 10']) {
      assert.equal(a.includes(planning), false, `a carried answer still holds the hand's planning "${planning}": ${JSON.stringify(a.slice(0, 200))}`);
    }
    assert.ok(a.startsWith(LEAD), 'the answer itself was lost from the carry');
    assert.ok(a.includes('The compressor squeezes that air.'), 'the card\'s spoken lines were lost from the carry');
  }
});

test('an answer that drew no card is carried as it was, nodes and edges and all', () => {
  const graph = 'A tree with five nodes has four edges.\nEvery title and label on the chart is yours to change.';
  assert.equal(history.carriedAnswer({ answer: graph }), graph);
  assert.equal(history.carriedAnswer({ answer: graph, timings: { firstToken: 900 } }), graph);
                                                                                                   
  assert.equal(history.carriedAnswer({ answer: 'Five nodes, four edges.', timings: { visual: 3000 } }), '(Wren drew a card here.)');
});

test('M18: planning written inside the card is not said, kept or carried; its lines are', async () => {
  const { answer, inks } = await ask(
    'Draw me a card of how a fridge keeps food cold.',
    '[SHEET:auto:Move heat out, keep food cold]\nChain layout, four nodes, three edges, one caption as takeaway.\nCold liquid takes heat from the food. [NODE:evap:Evaporator]\nMarks so far: 1 node, so 13 marks left.\nThe compressor pushes the heat out. [NODE:comp:Compressor] [EDGE:evap>comp:warm gas]\n[SHEET:close]',
  );
  assert.ok(inks.some((i) => i.kind === 'node'), 'the card itself was not drawn');
  assert.equal(answer.includes('Chain layout'), false, `the hand's planning went into what Wren said: ${JSON.stringify(answer)}`);
  assert.equal(answer.includes('13 marks left'), false, `the hand's planning went into what Wren said: ${JSON.stringify(answer)}`);
  assert.ok(answer.includes('Cold liquid takes heat from the food.'), 'a line of the card was lost');
  assert.ok(answer.includes('The compressor pushes the heat out.'), 'a line of the card was lost');
});

test('M19: a script that ends without [SHEET:close] closes its card when it ends', async () => {
  const open = await ask(
    'Draw me a card explaining what an input and its target are when you train a neural network.',
    '[SHEET:auto:Input in, target checks the guess]\nThe input goes in. [NODE:in:Input]\nThe network guesses. [NODE:net:Network] [EDGE:in>net:photo]\nThe target scores it. [CAPTION:net:Target never goes in]',
  );
  const kinds = open.inks.map((i) => i.kind);
  assert.equal(kinds.filter((k) => k === 'sheetClose').length, 1, `the card was left open: ${kinds.join(' ')}`);
  assert.equal(kinds[kinds.length - 1], 'sheetClose', `the close came before the card's last mark: ${kinds.join(' ')}`);

  const closed = await ask('Draw me a simple diagram of how a dishwasher cleans plates.', '[SHEET:auto:Spray, scrub, rinse, dry]\nWater sprays up. [NODE:spray:Spray]\nThen it drains. [NODE:drain:Drain] [EDGE:spray>drain:-]\n[SHEET:close]');
  const k2 = closed.inks.map((i) => i.kind);
  assert.equal(k2.filter((k) => k === 'sheetClose').length, 1, `a script that closed its own card was closed twice: ${k2.join(' ')}`);
});
