                                                                          
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./apps');
const { sessionMood, sessionPreview, groupChats, markSeen, seenAt } = (await import(new URL('./apps.ts', import.meta.url).href)) as Mod;

const read = (...msgs: [string, string, number][]) => ({ msgs: msgs.map(([role, text, at_ms]) => ({ role, text, at_ms })), unreadable: false, error: '' });
const idle = { status: 'idle' };

test('mid-turn is working, whatever it last said', () => {
  assert.equal(sessionMood({ status: 'busy' }, read(['assistant', 'Which one do you want?', 10]), undefined), 'working');
});

test('a plain reply is calm, not waiting on them (the operator complaint)', () => {
  const c = read(['user', 'fix the tests', 1], ['assistant', 'Fixed. All 636 tests pass and the build is installed.', 2]);
  assert.equal(sessionMood(idle, c, undefined), 'calm');
});

test('a reply that ends on a question to them is asking, until they have seen it', () => {
  const c = read(['user', 'ship it?', 1], ['assistant', 'Two ways to do this. Should I merge both branches now?', 5]);
  assert.equal(sessionMood(idle, c, undefined), 'asking');
  assert.equal(sessionMood(idle, c, 4), 'asking', 'seen before the question arrived is not seen');
  assert.equal(sessionMood(idle, c, 5), 'calm');
});

test('asking for leave counts without a question mark', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'Ready to push. Please confirm and I will go ahead.', 3]), undefined), 'asking');
});

test('a question in the middle of a reply that ends on a statement is calm', () => {
  const c = read(['assistant', 'Why did it fail? The lock file was stale. I removed it and the run passed.', 3]);
  assert.equal(sessionMood(idle, c, undefined), 'calm');
});

test('a turn that stopped on a failure is failed, until seen', () => {
  const c = read(['user', 'go', 1], ['assistant', 'API Error: 529 {"type":"overloaded_error"}', 7]);
  assert.equal(sessionMood(idle, c, undefined), 'failed');
  assert.equal(sessionMood(idle, c, 7), 'calm');
});

test('an ask phrase earlier in the ending is not a question (VISUALS C2)', () => {
  const c = read(['assistant', 'I left the installer alone, since you did not want me to touch the installer. The build passed and is installed.', 3]);
  assert.equal(sessionMood(idle, c, undefined), 'calm');
  assert.equal(sessionMood(idle, read(['assistant', 'Done. Should I have asked first? No: it was in scope. Pushed to main.', 3]), undefined), 'calm');
});

test('a question before a trailing code block or quote marks still asks', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'Which port do you want, 8080 or 9000?\n\n```\nPORT=8080\n```', 3]), undefined), 'asking');
  assert.equal(sessionMood(idle, read(['assistant', 'Two options. **Which one do you want?**', 3]), undefined), 'asking');
  assert.equal(sessionMood(idle, read(['assistant', 'Both work. Let me know which you prefer.', 3]), undefined), 'asking');
});

test('a failure after narration, and a usage limit, are failed (VISUALS C3)', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'Starting the export now.\n\nAPI Error: 500 {"type":"api_error"}', 3]), undefined), 'failed');
  assert.equal(sessionMood(idle, read(['assistant', "You've hit your weekly limit · resets Monday 9am", 3]), undefined), 'failed');
  assert.equal(sessionMood(idle, read(['assistant', `${'Long narration. '.repeat(200)}\nAPI Error: 529 overloaded`, 3]), undefined), 'failed');
});

test('sign-offs are not questions, a trailing please confirm is (VISUALS 19:20)', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'Done and pushed. Let me know if you want the changelog too.', 3]), undefined), 'calm');
  assert.equal(sessionMood(idle, read(['assistant', 'Installed build 62. Tell me if anything looks off.', 3]), undefined), 'calm');
  assert.equal(sessionMood(idle, read(['assistant', 'I will delete the old builds, please confirm.', 3]), undefined), 'asking');
});

test('VISUALS 19:30 fresh endings read right', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'All set. Let me know whenever you want the next build.', 3]), undefined), 'calm');
  assert.equal(sessionMood(idle, read(['assistant', 'The migration is staged and I just need your confirmation.', 3]), undefined), 'asking');
  assert.equal(sessionMood(idle, read(['assistant', 'Tests pass. Want me to open the PR', 3]), undefined), 'asking');
  assert.equal(sessionMood(idle, read(['assistant', 'Log:\n~~~\nerror: stale lock\n~~~\nCleared it; the run passed.', 3]), undefined), 'calm');
});

test('an error inside a code fence is not the session failing', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'The log said:\n```\nerror: lockfile stale\n```\nI removed the lock and the run passed.', 3]), undefined), 'calm');
});

test('a reply cut on a boundary keeps its first word and the mark (VISUALS C1-2)', () => {
  assert.equal(sessionPreview(read(['assistant', '…Until it exists, nothing reads it. All tests pass.', 3])), '…Until it exists, nothing reads it. All tests pass.');
});

test('the word error inside an ordinary reply is not a failure', () => {
  assert.equal(sessionMood(idle, read(['assistant', 'The error came from a stale cache. Cleared it, all good now.', 2]), undefined), 'calm');
});

test('nothing read, or their own message last, is calm: orange needs evidence', () => {
  assert.equal(sessionMood(idle, undefined, undefined), 'calm');
  assert.equal(sessionMood(idle, read(), undefined), 'calm');
  assert.equal(sessionMood(idle, read(['assistant', 'Want me to run it?', 1], ['user', 'yes', 2]), undefined), 'calm');
});

test('tool lines are skipped when finding what it last said', () => {
  const c = read(['assistant', 'Should I delete the old build?', 4], ['tool', 'Bash: ls', 5]);
  assert.equal(sessionMood(idle, c, undefined), 'asking');
});

test('opening the chat marks it seen, and a newer question asks again', () => {
  const id = 'sess-seen-test';
  const first = read(['assistant', 'Do you want the long version?', 10]);
  markSeen(id, first);
  assert.equal(seenAt.get(id), 10);
  assert.equal(sessionMood(idle, first, seenAt.get(id)), 'calm');
  const later = read(['assistant', 'Do you want the long version?', 10], ['user', 'no', 11], ['assistant', 'Short it is. Which file first?', 12]);
  assert.equal(sessionMood(idle, later, seenAt.get(id)), 'asking');
  markSeen(id, read(['assistant', 'old', 3]));
  assert.equal(seenAt.get(id), 10, 'an older read never moves seen backwards');
});

test('preview is the last thing said, as plain text, theirs marked You', () => {
  assert.equal(sessionPreview(read(['assistant', '## Done\n\n**All** tests `pass`. See [the log](http://x/y).', 1])), 'Done. All tests pass. See the log.');
  assert.equal(sessionPreview(read(['assistant', '- first item\n- second item', 1])), 'first item. second item');
  assert.equal(sessionPreview(read(['assistant', 'ok', 1], ['user', 'now the panel', 2])), 'You: now the panel');
  assert.equal(sessionPreview(read(['assistant', 'Here:\n```ts\nconst a = 1;\n```\nThat is it.', 1])), 'Here: That is it.');
  assert.equal(sessionPreview(read(['assistant', 'snake_case and a*b stay readable', 1])), 'snake_case and a*b stay readable');
  assert.equal(sessionPreview(undefined, 'rename the notch'), 'You: rename the notch');
  assert.equal(sessionPreview(undefined, ''), '');
  assert.equal(sessionPreview(read(['assistant', 'x'.repeat(400), 1])).length, 160);
});

test('Wren turns group into chats by thread, turns oldest first, chats newest first', () => {
  const rows = [
    { id: 'c', at: 300, question: 'and the moon?', answer: 'Yes.', threadId: 'a' },
    { id: 'd', at: 400, question: 'what is a heat pump', answer: 'It moves heat.' },
    { id: 'b', at: 200, question: 'is the sun a star', answer: 'It is.', threadId: 'a' },
    { id: 'a', at: 100, question: 'hello', answer: 'Hi.', error: '' },
  ];
  const out = groupChats(rows);
  assert.deepEqual(out.map((c) => c.id), ['d', 'a']);
  assert.equal(out[1].title, 'hello');
  assert.deepEqual(out[1].turns.map((t) => t.question), ['hello', 'is the sun a star', 'and the moon?']);
  assert.equal(out[1].at, 300);
  assert.equal(groupChats(rows, 1).length, 1);
  assert.equal(groupChats([{ id: 'z', at: 1, question: '  ', answer: 'x' }])[0].title, 'Untitled chat');
});
