                                                                                              
                                                            
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const subject = await loadTogether({ artifacts: 'shared/features/artifacts.ts' });
const { find } = subject.artifacts;

test('a program the task wrote never becomes a one-click button', async () => {
                                                                                               
                                                                              
  const task = {
    summary: 'Done. Wrote C:\\Users\\someone\\out\\report.pdf and C:\\Users\\someone\\out\\report.exe',
    lines: [
      'also saved C:\\Users\\someone\\out\\installer.msi',
      'and C:\\Users\\someone\\out\\run.bat',
      'and a shortcut at C:\\Users\\someone\\out\\open-me.lnk',
      'and \\\\attacker-host\\share\\tool.pdf',
      'see https://github.com/someone/repo/pull/12',
    ],
  };
  const got = await find(task);
  const targets = got.map((a) => a.target);

  assert.ok(targets.includes('C:\\Users\\someone\\out\\report.pdf'), `the real artifact is still offered: ${targets.join(' | ')}`);
  assert.ok(targets.includes('https://github.com/someone/repo/pull/12'), 'links are untouched');
  for (const bad of [
    'C:\\Users\\someone\\out\\report.exe',
    'C:\\Users\\someone\\out\\installer.msi',
    'C:\\Users\\someone\\out\\run.bat',
    'C:\\Users\\someone\\out\\open-me.lnk',
    '\\\\attacker-host\\share\\tool.pdf',
  ]) {
    assert.ok(!targets.includes(bad), `${bad} must not become a button`);
  }
});

test('the ordinary artifacts a task makes are all still offered', async () => {
  const task = {
    summary: 'Made C:\\o\\a.pdf C:\\o\\b.docx C:\\o\\c.png C:\\o\\d.md C:\\o\\e.zip',
  };
  const got = await find(task);
  assert.equal(got.length, 5, got.map((a) => a.target).join(' | '));
  assert.deepEqual(
    got.map((a) => a.label),
    ['Open the PDF', 'Open the document', 'Open the image', 'Open the notes', 'Open the archive'],
  );
});
