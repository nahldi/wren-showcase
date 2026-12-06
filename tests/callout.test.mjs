                                                                               
  
                                          








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, directives, prompt } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  directives: 'shared/brain/directives.ts',
  prompt: 'shared/brain/prompt.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'medium' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);
const { parseDirective, DirectiveStream, calloutLabel, CALLOUT_MAX, isMark } = directives;

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const say = (text) => [
  [0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })],
  [20, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text } })],
  [40, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 30 } })],
];

test('C34: the callout parses, by coordinate, by screen item and on another screen', () => {
  assert.deepEqual(parseDirective('[CALLOUT:640,300:Lift fan]'), { type: 'callout', target: { kind: 'xy', x: 640, y: 300 }, label: 'Lift fan' });
  assert.deepEqual(parseDirective('[CALLOUT:#12:Camera]'), { type: 'callout', target: { kind: 'ref', ref: '12' }, label: 'Camera' });
  assert.deepEqual(parseDirective('[CALLOUT:400,220:22-pin end:screen2]'), { type: 'callout', target: { kind: 'xy', x: 400, y: 220, screen: 2 }, label: '22-pin end' });
                                                                                                
  assert.equal(parseDirective('[CALLOUT:640,300,Engine]').label, 'Engine');
  assert.equal(isMark(parseDirective('[CALLOUT:1,1:x]')), true);
});

test('C34: a callout with no name is refused, and a long one is cut at a word', () => {
  assert.equal(parseDirective('[CALLOUT:640,300]'), null);
  assert.equal(parseDirective('[CALLOUT:640,300:   ]'), null);
  assert.equal(CALLOUT_MAX, 24);
  assert.equal(calloutLabel('Downturned exhaust nozzle at the tail'), 'Downturned exhaust');
  assert.equal(calloutLabel('Supercalifragilisticexpialidocious'), 'Supercalifragilisticexpi');
  assert.equal(calloutLabel('  Lift\n fan  '), 'Lift fan');
  for (const s of ['Downturned exhaust nozzle at the tail', 'a, b, c, d, e, f, g, h, i, j, k']) assert.ok(calloutLabel(s).length <= CALLOUT_MAX, calloutLabel(s));
});

test('C34: the stream hands a callout over in order with the words around it', () => {
  const dirs = [];
  let text = '';
  const ds = new DirectiveStream((s) => (s.type === 'text' ? (text += s.text) : dirs.push(s.dir)));
  for (const c of ['The lift fan [CALL', 'OUT:640,300:Lift fan] pushes air down.']) ds.push(c);
  ds.end();
  assert.equal(text.replace(/\s+/g, ' ').trim(), 'The lift fan pushes air down.');
  assert.deepEqual(dirs, [{ type: 'callout', target: { kind: 'xy', x: 640, y: 300 }, label: 'Lift fan' }]);
});

test('C34: a turn draws the callout at the exact point it was written, where a point snaps to the line', async () => {
                                                                                              
                                                                                   
  core.ocr = [{ t: 'Lift fan housing and the doors above it', x: 560, y: 290, w: 320, h: 30 }];
  core.script = say('The lift fan sits behind the cockpit [CALLOUT:640,296:Lift fan] and the nozzle swivels down [POINT:700,296:nozzle].');
  const inks = [];
  const off = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  try {
    await turn.runTurn({ kind: 'typed', text: 'Label the parts of this F-35 for me.' });
  } finally {
    off();
    core.ocr = [];
  }
  const c = inks.find((i) => i.kind === 'callout');
  const p = inks.find((i) => i.kind === 'point');
  assert.ok(c, `no callout reached the overlay: ${JSON.stringify(inks)}`);
  assert.equal(c.label, 'Lift fan');
  assert.equal(c.monitor, 0);
  assert.equal(c.x, 640);
  assert.equal(c.y, 296, `the callout's point moved to ${c.y}`);
  assert.equal(typeof c.id, 'string');
                                                                        
  assert.ok(p && p.y === 305, `the point did not snap: ${JSON.stringify(p)}`);
  assert.equal(inks.filter((i) => i.kind === 'miss').length, 0);
});

test('C34: the answer turn is taught the callout; the drawing hand is taught it on a card only (M34)', () => {
  const sys = prompt.systemPrompt({ coords: 'pixels', memory: [], voice: true });
  assert.match(sys, /\[CALLOUT:x,y:part name\]/);
  assert.match(sys, /at most 24 characters/);
                                                                                             
                                                      
  const hand = prompt.drawingHandPrompt();
  assert.match(hand, /\[CALLOUT:x,y:part name\] names a part of the drawing/);
  assert.doesNotMatch(hand, /\[CALLOUT:#/);
});
