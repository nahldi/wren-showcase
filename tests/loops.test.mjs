                                             
                                                                                                                                                                        







import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });
const { askedFor, loopsState, stopLoops } = turn;

                                                                                           

test('a walkthrough needs the user to have asked for one, in their own words', () => {
  for (const said of [
    'how do I export this as a PDF',
    'walk me through setting up the printer',
    'show me how to change my password',
    'guide me through it',
    'talk me through this form',
    'what do I click next',
    'help me set up the scanner',
  ]) {
    assert.equal(askedFor('guide', said), true, said);
  }
                                                                                 
  assert.equal(askedFor('guide', 'is this the send button or the stop button'), false);
  for (const said of [
    'what does this say',
    'summarise this page',
    'stop',
    'what is the capital of Portugal',
    'read me the error',
    'is that the right file',
  ]) {
    assert.equal(askedFor('guide', said), false, said);
  }
});

test('a watch needs the user to have asked to be told', () => {
  for (const said of [
    'tell me when the build finishes',
    'let me know when it is done',
    'notify me when that appears',
    'ping me when the download completes',
    'watch for the dialog',
    'keep an eye on this',
    'say when it stops',
  ]) {
    assert.equal(askedFor('watch', said), true, said);
  }
  for (const said of ['what is on my screen', 'open spotify', 'is it finished', 'this is done']) {
    assert.equal(askedFor('watch', said), false, said);
  }
});

test('a walkthrough already running continues on the ask that started it', () => {
                                                                                               
                                                                                 
  assert.equal(askedFor('guide', 'Continue the walkthrough.', { woken: true, guiding: true }), true);
                                                                                
  assert.equal(askedFor('guide', 'Continue the walkthrough.', { woken: true, guiding: false }), false);
                                                                                             
  assert.equal(askedFor('guide', 'tell me when the export finishes'), true);
});

                                                                                       

test('stopping reaches everything, and says whether there was anything to stop', () => {
  assert.deepEqual(loopsState(), { guide: null, watch: null, plan: null }, 'nothing runs at rest');
  assert.equal(stopLoops(), false, 'nothing to stop is not a failure, it is a no-op');
                                                                                               
                                                                         
  const s = loopsState();
  assert.ok('guide' in s && 'watch' in s && 'plan' in s);
});
