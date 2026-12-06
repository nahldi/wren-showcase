                                                                                               
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./doc');
const { isText, isMarkdown, isLongAnswer, outputName: outputRel, capText, answerTitle } = (await import(new URL('./doc.ts', import.meta.url).href)) as Mod;

const DATA = 'C:\\Users\\op\\AppData\\Roaming\\Wren';

test('a file in the task\'s own output folder opens in the pane, by its name', () => {
  assert.equal(outputRel(`${DATA}\\tasks\\jab12\\output\\notes.md`, DATA, 'jab12'), 'notes.md');
                                            
  assert.equal(outputRel('c:/users/op/appdata/roaming/wren/TASKS/JAB12/output/Report.txt', `${DATA}\\`, 'jab12'), 'Report.txt');
});

test('anything else is not, so it keeps the button that opens it with Windows', () => {
                                                                                                  
  assert.equal(outputRel(`${DATA}\\tasks\\jzz99\\output\\notes.md`, DATA, 'jab12'), null);
  assert.equal(outputRel(`${DATA}\\tasks\\jab12\\brief.md`, DATA, 'jab12'), null);
  assert.equal(outputRel(`${DATA}\\tasks\\jab12\\output\\sub\\notes.md`, DATA, 'jab12'), null);
  assert.equal(outputRel(`${DATA}\\tasks\\jab12\\output\\..\\..\\settings.json`, DATA, 'jab12'), null);
  assert.equal(outputRel('C:\\Users\\op\\Desktop\\projects\\site\\README.md', DATA, 'jab12'), null);
                                                       
  assert.equal(outputRel(`${DATA}\\tasks\\jab12\\output\\notes.md`, '', 'jab12'), null);
  assert.equal(outputRel(`${DATA}\\tasks\\..\\output\\notes.md`, DATA, '..'), null);
});

test('only text files open in the pane, and only Markdown is read as Markdown', () => {
  for (const n of ['a.md', 'b.MARKDOWN', 'c.txt', 'd.log', 'e.csv', 'f.json', 'g.yaml', 'h.yml']) assert.ok(isText(n), n);
  for (const n of ['page.html', 'deck.pptx', 'doc.docx', 'pic.png', 'run.exe', 'notes']) assert.ok(!isText(n), n);
  assert.ok(isMarkdown('notes.md'));
  assert.ok(!isMarkdown('data.json'));
});

test('a long answer, or a shorter one shaped like a document, opens beside the chat', () => {
  assert.ok(isLongAnswer('x'.repeat(1200)));
  assert.ok(!isLongAnswer('x'.repeat(1199)));
  assert.ok(!isLongAnswer('# Title\nshort'), 'a heading alone under 400 characters is a reply');
  assert.ok(isLongAnswer(`## Steps\n${'word '.repeat(90)}`));
  assert.ok(isLongAnswer(`| a | b |\n| --- | --- |\n| 1 | 2 |\n${'word '.repeat(80)}`));
  assert.ok(!isLongAnswer(`A plain paragraph ${'word '.repeat(150)}`), 'plain prose under 1,200 is a reply');
});

test('a big file is drawn up to the cap and says how much it left out', () => {
  const small = capText('abc', 10);
  assert.deepEqual(small, { text: 'abc', cut: 0 });
  const lines = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
  const c = capText(lines, 300);
  assert.ok(c.text.length <= 300);
  assert.equal(c.text.length + c.cut, lines.length, 'nothing is lost from the count');
  assert.equal(lines[c.text.length], '\n', 'it ends on a whole line');
  const noBreaks = 'y'.repeat(500);
  assert.deepEqual(capText(noBreaks, 300), { text: 'y'.repeat(300), cut: 200 });
});

test('the answer is titled by its question, on one line', () => {
  assert.equal(answerTitle('  how do I\n set up   the router '), 'how do I set up the router');
  assert.equal(answerTitle(''), "Wren's answer");
  const t = answerTitle('q'.repeat(200));
  assert.ok(t.length <= 80 && t.endsWith('...'));
});
