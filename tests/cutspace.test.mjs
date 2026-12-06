                                                                                       
  
                                           






import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

const core = installCore();
const { turn, store, registry, directives } = await loadTogether({
  turn: 'shared/brain/turn.ts',
  store: 'shared/brain/store.ts',
  registry: 'shared/providers/registry.ts',
  directives: 'shared/brain/directives.ts',
});
await store.start();
await store.set({ models: { chat: { provider: 'anthropic-key', model: 'claude-sonnet-5-5', effort: 'medium' } }, voice: { speakTyped: false } });
registry.configure(store.get(), ['anthropic_key']);
const { DirectiveStream, stripDirectives } = directives;

                                                                                                  
function words(...chunks) {
  let text = '';
  const dirs = [];
  const ds = new DirectiveStream((s) => (s.type === 'text' ? (text += s.text) : dirs.push(s.dir.type)));
  for (const c of chunks) ds.push(c);
  ds.end();
  return { text, dirs };
}

test('M31: the callout before a period leaves no space before it, in one chunk or split', () => {
  const said = 'Below it is the box where you type [CALLOUT:640,300:Prompt box].';
  assert.equal(words(said).text, 'Below it is the box where you type.');
                                                                                            
  assert.equal(words('Below it is the box where you type ', '[CALLOUT:640,300:Prompt box]', '.').text, 'Below it is the box where you type.');
  assert.equal(words('the box where you type ', '[CALL', 'OUT:640,300:Prompt box]', ', and Send.').text, 'the box where you type, and Send.');
  for (const p of ['.', ',', ';', ':', '!', '?', ')']) assert.equal(words(`it [POINT:1,2:it]${p}`).text, `it${p}`);
});

test('M31: everything else reads as it did', () => {
                                                                                             
  assert.equal(words('Click Export [POINT:812,44:Export] and pick PDF.').text, 'Click Export  and pick PDF.');
  assert.equal(stripDirectives('Click Export [POINT:812,44:Export] and pick PDF.'), 'Click Export and pick PDF.');
                                                                     
  assert.equal(words('an array [1, 2] here.').text, 'an array [1, 2] here.');
  assert.equal(words('the list ', '[1, 2]', '.').text, 'the list [1, 2].');
                                                                         
  assert.equal(words('Hello ', 'world. ', 'Next one.').text, 'Hello world. Next one.');
                                                                                                
                                                                                    
  let early = '';
  const ds = new DirectiveStream((s) => s.type === 'text' && (early += s.text));
  ds.push('Open the File menu. ');
  assert.equal(early, 'Open the File menu. ');
                                                                      
  assert.equal(words('Type ', '. to repeat it').text, 'Type . to repeat it');
                                                                         
  assert.equal(words('Press [POINT:1,2:Run] then type ', '. to repeat it').text, 'Press  then type . to repeat it');
                                        
  assert.deepEqual(words('Here [NOTE:10,20].').text, 'Here.');
  assert.deepEqual(words('Then [POINT:#4:Save].').dirs, ['point']);
});

test('M31: the turn the operator saw shows "type." and still draws its callout', async () => {
  const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
  const deltas = ['Below it is the box where you type ', '[CALLOUT:640,300:Prompt box]', '.'];
  core.script = [
    [0, frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } })],
    ...deltas.map((t, i) => [20 + i * 20, frame({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })]),
    [100, frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 20 } })],
  ];
  let shown = '';
  const inks = [];
  const offP = turn.on('partial', (t) => (shown += t));
  const offI = turn.on('ink', (i) => inks.push(i));
  turn.closeChat();
  let r;
  try {
    r = await turn.runTurn({ kind: 'typed', text: 'Label the main parts of the window in front of me with callouts.' });
  } finally {
    offP();
    offI();
  }
  assert.match(shown, /you type\.$/, `the peek read ${JSON.stringify(shown)}`);
  assert.doesNotMatch(r.answer, / \./, `the answer kept a space before its period: ${JSON.stringify(r.answer)}`);
  assert.equal(inks.filter((i) => i.kind === 'callout').length, 1);
});
