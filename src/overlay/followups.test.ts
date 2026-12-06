                                                      
                                                                                         
                                                                                              
                                                                                
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./followups');
const { pickFollowUps, MAX_FOLLOW_UPS } = (await import(new URL('./followups.ts', import.meta.url).href)) as Mod;

test('the brain\'s own list comes through in order, trimmed', () => {
  assert.deepEqual(pickFollowUps({ followUps: ['  Save it as a PDF ', 'Show me the shortcut'] }), ['Save it as a PDF', 'Show me the shortcut']);
});

test('without the list, next directives are the source and other directives are ignored', () => {
  const r = { directives: [{ type: 'point', target: {}, label: 'x' }, { type: 'next', text: 'Undo that' }, { type: 'next', text: 'Why?' }] };
  assert.deepEqual(pickFollowUps(r), ['Undo that', 'Why?']);
});

test('at most three, the first three', () => {
  const r = { followUps: ['one chip', 'two chip', 'three chip', 'four chip'] };
  assert.equal(pickFollowUps(r).length, MAX_FOLLOW_UPS);
  assert.deepEqual(pickFollowUps(r), ['one chip', 'two chip', 'three chip']);
});

test('malformed chips are dropped, never drawn', () => {
  const r = { followUps: ['', ' ', 'a', 42, null, 'x'.repeat(81), '[NEXT:leaked tag]', 'fine one'] };
  assert.deepEqual(pickFollowUps(r), ['fine one']);
});

test('duplicates collapse, case blind, and whitespace runs are one space', () => {
  assert.deepEqual(pickFollowUps({ followUps: ['Open  it', 'open it', 'OPEN IT', 'Close it'] }), ['Open it', 'Close it']);
});

test('nothing in, nothing out', () => {
  assert.deepEqual(pickFollowUps(undefined), []);
  assert.deepEqual(pickFollowUps(null), []);
  assert.deepEqual(pickFollowUps({}), []);
  assert.deepEqual(pickFollowUps({ followUps: 'not a list' }), []);
});
