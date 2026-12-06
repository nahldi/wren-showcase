                                                 
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./text');
const { ellipsis, folderName, replyHint } = (await import(new URL('./text.ts', import.meta.url).href)) as Mod;

test('the reply hint names a session by a real name, never by a prompt', () => {
  assert.equal(replyHint('Harness editor live editing'), 'Message Harness editor live editing');
  assert.equal(replyHint('Message from outside, before the chat opens. Reply with exactly the word: four'), 'Message this session');
  assert.equal(replyHint("Designing a fictional sample dashboard layout"), 'Message this session', 'over 32 characters');
  assert.equal(replyHint(''), 'Message this session');
  assert.equal(replyHint(undefined), 'Message this session');
});

test('a line that fits is left alone', () => {
  assert.equal(ellipsis('Claude Code finished', 48), 'Claude Code finished');
});

test('the reported pill no longer ends mid-word', () => {
  const line = 'Claude Code finished a turn in Harness editor local';
  const out = ellipsis(line, 48);
  assert.ok(out.endsWith('\u2026'), 'it is marked as shortened');
  assert.ok(out.length <= 48, 'it fits');
                                                                         
  const words = out.slice(0, -1).trimEnd().split(' ');
  assert.ok(line.split(' ').includes(words[words.length - 1]), 'the last word is a whole word');
});

test('a single long word is still cut rather than gutted', () => {
  const out = ellipsis('Supercalifragilisticexpialidocious', 12);
  assert.equal(out.length, 12);
  assert.ok(out.endsWith('\u2026'));
});

test('a long word early on does not leave almost nothing', () => {
  const out = ellipsis('Internationalisation a b', 20);
  assert.ok(out.length > 10, `kept too little: ${out}`);
});

test('a windows path yields its last folder, not the whole path', () => {
                                                                                              
                                                                                          
                                                              
  assert.equal(folderName(String.raw`C:\Users\developer\Desktop\projects\DTHelper`), 'DTHelper');
  assert.equal(folderName('/home/developer/projects/wren'), 'wren');
                                                                                                
                                                                                      
  assert.equal(folderName('C:/Users/developer/projects/DTHelper/'), 'DTHelper');
  assert.equal(folderName('DTHelper'), 'DTHelper');
  assert.equal(folderName(''), '');
});
