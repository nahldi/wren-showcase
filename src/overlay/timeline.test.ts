                                                     
                                                                                            
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./timeline');
const { TurnTimeline, AUDIO_FLOOR } = (await import(new URL('./timeline.ts', import.meta.url).href)) as Mod;

test('a spoken card turn lists its stages from key-up and names the longest wait', () => {
                                                                                    

  const t = new TurnTimeline('voice', 1000);
  t.mark('heard', 1954);
  t.mark('sent', 2200);
  t.mark('token', 4821);
  t.mark('speech', 4886);
  t.level(0, 5000);
  t.level(0.3, 5400);
  t.mark('card', 41000);
  t.mark('box', 48361);
  t.mark('end', 73091);
  const line = t.line('done', 'kokoro:af_heart', { stt: 954, firstToken: 3821, total: 72091 });
  assert.match(line, /^timeline voice, done: up 0, heard 954, sent 1200, token 3821, speech 3886, audio 4400, card 40000, box 47361, end 72091 ms/);
  assert.match(line, /longest audio to card 35600 ms/);
  assert.match(line, /voice kokoro:af_heart/);
  assert.match(line, /brain stt 954 firstToken 3821 total 72091/);
});

test('a stage keeps its first time, and silence is not audio', () => {
  const t = new TurnTimeline('typed', 0);
  t.mark('token', 100);
  t.mark('token', 900);
  t.level(AUDIO_FLOOR / 2, 50);
  t.level(Number.NaN, 60);
  assert.equal(t.has('audio'), false);
  t.level(AUDIO_FLOOR, 1200);
  const line = t.line('done', 'kokoro:af_heart');
  assert.match(line, /token 100, audio 1200 ms/);
});

test('words per minute come from the words spoken over the time sound was heard', () => {
  const t = new TurnTimeline('voice', 0);
  t.caption('A rocket is built as stacked stages.');
  t.caption('   ');
  t.caption('The hot gas shoots out the nozzle.');
  t.level(0.4, 2000);
  t.level(0.4, 2000 + 12000);
  const line = t.line('done', 'kokoro:af_heart');
                                                                                       
  assert.match(line, /spoke 2 lines, 14 words over 12\.0 s, 70 wpm/);
  assert.match(line, /lines: A rocket is built as stacked stages\. \| The hot gas shoots out the nozzle\./);
});

test('after a close the line says how long sound went on and how many marks still came', () => {
  const t = new TurnTimeline('voice', 0);
  t.level(0.3, 3000);
  t.mark('closed', 5000);
  t.ink(4000);
  t.level(0.3, 5100);
  t.ink(6000);
  t.ink(7000);
  t.level(0.3, 9000);
  t.caption('A fridge moves heat out of the box and dumps it behind the fridge.');
  const line = t.line('done', 'kokoro:af_heart');
  assert.match(line, /after the close: sound for 4000 ms more, marks 2/);
  assert.doesNotMatch(line, /wpm/, 'a reply cut short by the close has no pace');
                                                                        
  assert.doesNotMatch(line, /longest [a-z]+ to closed/);

  const quiet = new TurnTimeline('voice', 0);
  quiet.level(0.3, 3000);
  quiet.mark('closed', 5000);
  assert.match(quiet.line('done', 'kokoro:af_heart'), /after the close: sound none, marks 0/);
});

test('a reply that goes quiet between chunks names each pause it came back from (board B4)', () => {
                                                                                                                                     

  const t = new TurnTimeline('voice', 0);
  t.level(0.3, 1000);
  t.level(0, 1100);
  t.level(0.3, 1300);
  t.level(0, 2500);
  t.level(0, 5000);
  t.level(0.3, 12700);
  t.level(0, 13000);
  t.level(0.3, 13600);
  t.level(0, 20000);
  t.level(0, 25000);
  const line = t.line('done', 'kokoro:af_heart');
  assert.match(line, /pauses over 0\.3 s: 2, longest 10\.2 s \(10\.2, 0\.6\)/);

  const smooth = new TurnTimeline('voice', 0);
  smooth.level(0.3, 1000);
  smooth.level(0, 1100);
  smooth.level(0.3, 1250);
  assert.match(smooth.line('done', 'kokoro:af_heart'), /pauses over 0\.3 s: 0/);
  assert.doesNotMatch(new TurnTimeline('typed', 0).line('done', 'none'), /pauses/, 'a turn with no sound has no pauses to report');
});

test('the Windows voice is named as not measured, and long lines are cut', () => {
  const t = new TurnTimeline('voice', 0);
  t.caption('x '.repeat(80));
  const line = t.line('superseded', 'system:default');
  assert.match(line, /^timeline voice, superseded: up 0 ms/);
  assert.match(line, /voice the Windows voice, not measured by level/);
  assert.match(line, /lines: (x ){30}x\.\.\./);
});
