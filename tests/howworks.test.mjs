                                                                                            
                                                                                                                
  
                                      
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });

test('how-a-thing-works questions start the hand', () => {
  for (const q of ['How does a pin tumbler lock work?', 'how do heat pumps warm a house', 'How does a ceiling fan move air?', 'What happens inside a jet engine?', 'How is a car engine built?'])
    assert.equal(turn.wantsEarlyCard(q), true, q);
});

test('other questions and questions about the screen do not', () => {
  for (const q of ['What is two plus two?', 'Name the capital of Japan.', 'How are you?', 'How does this page work?', 'how does the thing on my screen work'])
    assert.equal(turn.wantsEarlyCard(q), false, q);
});
