                                                                                                                                                                                                 
  
                                            















import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTogether } from './load.mjs';
import { installCore, timed } from './fakecore.mjs';

const SCALE = Number(process.env.CARDSPEED_SCALE ?? 0.25);
const TTFB = 500;
const rec = JSON.parse(readFileSync(new URL('./cardspeed.fixture.json', import.meta.url), 'utf8'));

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
const scaled = (deltas, offset = 0) => deltas.map(([ms, text]) => [Math.round((ms + offset) * SCALE), text]);

const BRIEF = "five fictional inputs named Alpha, Beta, Gamma, Delta and Epsilon, each a box with a labelled arrow into one sample panel";
const answer = [
  [4300, "The sample panel combines five labelled inputs in one display."],
  [4700, " Here is how the signals connect."],
  [4900, ` [VISUAL:${BRIEF}]`],
  [5500, "\n[NEXT:What does each input represent?] [NEXT:How are the signals labelled?]"],
  [5800, ""]
];

                                                                                          
async function firstBox(question) {
  core.script = (body) => {
    if (!isHand(body)) return timed(scaled(answer));
                                                                                  
    const asked = JSON.stringify(body.messages ?? '');
    const which = asked.includes('Wren said:') ? rec.tag : rec.early;
    return timed(scaled(which.deltas, TTFB));
  };
  const seen = [];
  const t0 = performance.now();
  let boxAt = null;
  const off = turn.on('ink', (i) => {
    seen.push(i.kind);
    if (boxAt == null && (i.kind === 'node' || i.kind === 'shape')) boxAt = performance.now() - t0;
  });
  turn.closeChat();
  try {
    await turn.runTurn({ kind: 'typed', text: question });
  } finally {
    off();
  }
  assert.ok(boxAt != null, `no box was drawn: ${seen.join(',')}`);
  return Math.round(boxAt / SCALE);
}

test('asked for a card in so many words: the first box lands within 7 s, not after the answer and its whole script', async () => {
  const ms = await firstBox("Draw a card showing how Alpha, Beta, Gamma, Delta and Epsilon feed a sample panel, with each input in a box and labelled arrows.");
  console.log(`first box, card asked for: ${ms} ms`);
                                                                                                                                                                   

  assert.ok(ms < 7000, `the first box took ${ms} ms`);
});

test('a card the answer chose to draw: the first box is drawn as the script is written, not when it ends', async () => {
  const ms = await firstBox("How does the sample panel receive its inputs?");
  console.log(`first box, card from the answer's [VISUAL]: ${ms} ms`);
                                                                                                                

  const end = 4900 + TTFB + rec.tag.deltas[rec.tag.deltas.length - 1][0];
  assert.ok(ms < end - 700, `the first box took ${ms} ms, against ${end} ms for the whole script`);
});

test('which questions start the card at once: their own card questions do, marks on the screen do not', () => {
                                                                                                                         
  const early = [
  "Draw a card showing how Alpha, Beta, Gamma, Delta and Epsilon feed a sample panel.",
  "Sketch a simple diagram of how a mouse click reaches a desktop application.",
  "Draw a card explaining training samples and expected labels in a toy learning model.",
  "Draw the stages of a bicycle pump moving air into a tire.",
  "Circle the Sample Monitor shortcut and draw a card showing what a generic sensor display reads.",
  "Can you show us in a visual how access keys identify a toy client?",
  "Sketch the stages of a sample release checklist as one line and mark the current step."
];
  const waits = [
  "Point at the italic button and outline the entire toolbar.",
  "List three search methods. Draw nothing on the screen.",
  "Can you show us in a visual how it works?",
  "How does this text move from the editor to a file when Save is pressed? Sketch it for us.",
  "Draw a diagram of this function.",
  "Explain what this diagram shows.",
  "Enlarge the current card."
];
  for (const q of early) assert.equal(turn.wantsEarlyCard(q), true, q);
  for (const q of waits) assert.equal(turn.wantsEarlyCard(q), false, q);
});
