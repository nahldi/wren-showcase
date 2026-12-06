                                                                                  
                           
  
                                        
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });
const is = turn.isJankReport;

test('a remark that Wren looked wrong is a jank report', () => {
  for (const q of ['That was janky', 'that was so laggy.', 'Wren is glitchy', 'this is really choppy', 'janky again', 'so laggy', 'you were stuttering', 'Save that.', 'that looked jittery']) {
    assert.equal(is(q), true, q);
  }
});

test('a question, or a long sentence that mentions lag, is not', () => {
  for (const q of ['Why is my game laggy?', 'is it laggy', 'How do I fix a janky animation in CSS', 'My internet has been laggy all evening and I want to know what to check first', 'What is jank', '', 'Draw a heat pump']) {
    assert.equal(is(q), false, q);
  }
});
