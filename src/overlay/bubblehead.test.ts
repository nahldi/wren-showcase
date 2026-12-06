                                                       
                                                                                       
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./bubblehead');
const { bubbleHead } = (await import(new URL('./bubblehead.ts', import.meta.url).href)) as Mod;

const base = { question: '', live: false, thread: [] as Array<{ question: string }>, error: '', detail: '' };
                                                                                         
const chat = [{ question: 'Name one primary colour. One word.' }, { question: 'Why is the sky blue?' }];
const story = 'Write a story of about three hundred words about a lighthouse keeper.';

test('a resumed chat is headed by the question just asked, not the one it began with', () => {
  assert.equal(bubbleHead({ ...base, question: story, thread: chat }), story);
});

test('between exchanges the head names the last question asked', () => {
  assert.equal(bubbleHead({ ...base, thread: chat }), 'Why is the sky blue?');
});

test('while a new question is being said the head says what Wren is doing, not an old question', () => {
  assert.equal(bubbleHead({ ...base, live: true, thread: chat }), 'Listening');
  assert.equal(bubbleHead({ ...base, live: true, thread: chat, detail: 'Hearing you' }), 'Hearing you');
});

test('a single question heads its own bubble, and the old fallbacks hold', () => {
  assert.equal(bubbleHead({ ...base, question: 'What time is it?' }), 'What time is it?');
  assert.equal(bubbleHead({ ...base, error: 'Stopped.' }), 'Escape pressed');
  assert.equal(bubbleHead({ ...base, error: 'Network down' }), 'Something went wrong');
  assert.equal(bubbleHead({ ...base, detail: 'Looking at your screen' }), 'Looking at your screen');
  assert.equal(bubbleHead(base), 'Listening');
});
