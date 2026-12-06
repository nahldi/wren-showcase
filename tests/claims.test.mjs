                                                                        
                                      
  
                                                                                              
                                                                                              
                                                                                              
                                                                                            
                                           
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const subject = await loadTogether({
  claims: 'shared/brain/claims.ts',
  directives: 'shared/brain/directives.ts',
});
const { correctionLine, unbackedClaims } = subject.claims;

const act = (name) => ({ type: 'act', name, args: {}, raw: `[ACT:${name} {}]` });
const point = (label = 'Export') => ({ type: 'point', target: { kind: 'xy', x: 10, y: 10 }, label });
const box = (label = 'Export') => ({ type: 'box', target: { kind: 'ref', ref: '1' }, label });
const frame = (label = 'the panel') => ({ type: 'frame', target: { kind: 'ref', ref: '1' }, label });
const done = (name, ok = true) => ({ name, ok });

                                                                      
const kinds = (answer, dirs = [], opts) => unbackedClaims(answer, dirs, opts).map((c) => `${c.kind}:${c.state}`);

                                                                                  

test('a claim with no directive at all is caught', () => {
  for (const [answer, kind] of [
    ['Saved.', 'remember'],
    ['I have saved that for you.', 'remember'],
    ['Noted. Anything else?', 'remember'],
    ["Sure, I'll remember that you prefer oat milk.", 'remember'],
    ['Started it. I will tell you when it is done.', 'task'],
    ['That is running in the background now.', 'task'],
    ["I've set a reminder for 20 minutes.", 'remind'],
    ["I'll remind you in an hour.", 'remind'],
    ['Sent to your spellbound session.', 'session_send'],
    ["I've copied it to your clipboard.", 'copy'],
    ['That is on your clipboard now.', 'copy'],
    ["I've opened Spotify for you.", 'open'],
    ["I've typed it in.", 'type'],
    ["I've switched to Gemini.", 'switch_model'],
    ["I'm watching for that.", 'watch'],
    ["I've forgotten that one.", 'forget'],
  ]) {
    assert.deepEqual(kinds(answer), [`${kind}:missing`], answer);
  }
});

test('a claim backed by a completed action is left alone', () => {
  assert.deepEqual(kinds('Saved.', [act('remember')], { outcomes: [done('remember')] }), []);
  assert.deepEqual(kinds('Started it.', [act('task')], { outcomes: [done('task')] }), []);
  assert.deepEqual(kinds('Sent.', [act('session_send')], { outcomes: [done('session_send')] }), []);
});

test('a routine is on the ledger: a claimed one with nothing behind it is caught, a real one is not corrected', () => {
  for (const answer of [
    "I've set up a weekly routine for Mondays at 9.",
    'I have scheduled that routine.',
    'Routine set up. It runs on Monday.',
    "I've scheduled it to run each Monday at 9.",
    'Done: it will run every Monday at 09:00.',
    'Your routine is now in place.',
  ]) {
    assert.deepEqual(kinds(answer), ['routine:missing'], answer);
    assert.deepEqual(kinds(answer, [act('routine')]), ['routine:pending'], `${answer} (card not answered)`);
    assert.deepEqual(kinds(answer, [act('routine')], { outcomes: [done('routine')] }), [], `${answer} (set up)`);
                                                                                               
    assert.deepEqual(kinds(answer, [act('routine')], { outcomes: [done('routine', false)] }), [], `${answer} (refused)`);
  }
                                                                                
  assert.deepEqual(kinds("I've started a routine for that.", [act('routine')], { outcomes: [done('routine')] }), []);
  assert.deepEqual(kinds('Started it, and it will repeat weekly.', [act('routine')], { outcomes: [done('routine')] }), []);
  assert.deepEqual(kinds("I've started a routine for that."), ['task:missing']);
                                            
  assert.deepEqual(kinds("I've set up a daily routine.", [act('task')], { outcomes: [done('task')] }), ['routine:missing']);
  assert.match(correctionLine(unbackedClaims("I've set up a daily routine.")), /^I did not actually set up that routine, so nothing will run\.$/);
                                                                       
  for (const answer of [
    'You can set up a routine on the Routines page.',
    'Do you want me to set up a routine for that?',
    'That script will run every time you press F5.',
    'A routine is a job that repeats.',
  ]) {
    assert.deepEqual(kinds(answer), [], answer);
  }
});

test('talking about what the user could do is not a claim', () => {
  for (const answer of [
    'You can save it with Ctrl+S.',
    'Do you want me to remember that?',
    'Should I start that in the background?',
    'I can remember that if you like.',
    'I did not save that because it looked like a password.',
    'I cannot start that without a folder to work in.',
    'That document is already saved.',
    'The Save button is in the top right.',
    'The export option is under the share menu.',
    '',
  ]) {
    assert.deepEqual(kinds(answer), [], answer);
  }
});

                                                                               

test('a directive waiting on a confirmation is not a completed action', () => {
                                                                                             
                                                                                               
                                                         
  const out = unbackedClaims('Saved.', [act('remember')], { outcomes: [] });
  assert.equal(out.length, 1, 'a pending directive must still be reported');
  assert.equal(out[0].kind, 'remember');
  assert.equal(out[0].state, 'pending');
  assert.match(correctionLine(out), /waiting|confirm/i);
  assert.doesNotMatch(correctionLine(out), /did not actually/i);
});

test('a directive that ran and failed is left to the outcome, which speaks for itself', () => {
                                                                                      
  assert.deepEqual(kinds('Saved.', [act('remember')], { outcomes: [done('remember', false)] }), []);
});

                                                                               

test('a claim to have drawn on the screen is on the ledger', () => {
  assert.deepEqual(kinds("I've marked it on your screen."), ['point:missing']);
  assert.deepEqual(kinds('I have circled it for you.'), ['point:missing']);
  assert.deepEqual(kinds('I have highlighted it.'), ['point:missing']);
  assert.deepEqual(kinds('I have framed the whole panel.'), ['point:missing']);
  assert.deepEqual(kinds('I have drawn an arrow from one to the other.'), ['point:missing']);
  assert.deepEqual(kinds('I have underlined it.'), ['point:missing']);
  assert.deepEqual(kinds('I have put a note on screen for you.'), ['point:missing']);
});

test('a mark that actually drew backs the claim, whichever mark it was', () => {
  assert.deepEqual(kinds("I've marked it on your screen.", [point()], { drew: 1 }), []);
  assert.deepEqual(kinds('I have circled it for you.', [box()], { drew: 1 }), []);
  assert.deepEqual(kinds('I have framed the whole panel.', [frame()], { drew: 1 }), []);
});

test('a mark that was written but drew nothing does not back the claim', () => {
                                                                                              
                                                          
  const out = unbackedClaims("I've marked it on your screen.", [point()], { drew: 0 });
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'point');
  assert.match(correctionLine(out), /could not|did not/i);
                                                                       
  assert.deepEqual(kinds('I have framed the whole panel.', [frame()], { drew: 0 }), ['point:pending']);
});

test('pointing prose without a claim of having done it is fine', () => {
  for (const answer of [
    'Click Export in the top right.',
    'It is the third item in that menu.',
    'I numbered the steps below.',
    'The first three lines are the ones that matter.',
  ]) {
    assert.deepEqual(kinds(answer), [], answer);
  }
});

                                                                                       

test('the correction is one short line, first person, and names the worst first', () => {
  const one = correctionLine(unbackedClaims('Saved.'));
  assert.match(one, /^I did not actually save that/);
  assert.ok(one.length < 120, one);

  const many = correctionLine(unbackedClaims("Saved. And I've started it."));
  assert.match(many, /^I did not actually save that/, 'memory is the most consequential, so it leads');
  assert.match(many, /the rest/i);
});

test('no claims means no line', () => {
  assert.equal(correctionLine([]), '');
});
