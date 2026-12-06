                                                        
                                                                                               
                                                                                         
                            
  
                                      
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });

test('synthetic pasted and quoted cases are not their own words', () => {
  for (const s of [
    'can you fix this paragraph\nMy name is Example Person and I live in Example City. I am a designer.',
    'Summarize this email for me: I prefer plain text summaries.',
    'look at this ```// I always use tabs```',
    'The article says I prefer cats.',
    'He told me I am a designer in the game.',
    'Translate this: I love Paris in the spring.',
    'Translate I love Paris in the spring',
    'She wrote "I am moving to Lisbon" in the chat',
    'x'.repeat(281),
    '',
  ]) assert.equal(turn.ownWords(s), false, s.slice(0, 60));
});

test('plain sentences about themselves are', () => {
  for (const s of ['I prefer short answers.', "I'm based in Monterrey.", 'My name is Sam', 'I usually work in Figma', 'What is two plus two?'])
    assert.equal(turn.ownWords(s), true, s);
});

                                                                             
test('a suggestion they clicked is asked as theirs and never learned as theirs', () => {
  const s = 'I prefer short answers, show me more';
  assert.equal(turn.learnable({ kind: 'typed' }, s), true);
  assert.equal(turn.learnable({ kind: 'voice' }, s), true);
  assert.equal(turn.learnable({ kind: 'typed', suggested: false }, s), true);
  assert.equal(turn.learnable({ kind: 'typed', suggested: true }, s), false);
  assert.equal(turn.learnable({ kind: 'woken' }, s), false);
  assert.equal(turn.learnable({ kind: 'typed' }, 'Summarize this email for me: I prefer plain text summaries.'), false);
});
