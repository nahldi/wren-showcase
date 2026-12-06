                                                                                   
  
                                               



import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { kinds } = await loadTogether({ kinds: 'shared/brain/sessionkinds.ts' });
const { isOneOffRun, splitSessions, SESSIONS_SHOWN } = kinds;
const DATA = 'C:\\Users\\me\\AppData\\Roaming\\Wren';

test('a run in the temp folder or in Wren own data folder is a one-off run', () => {
  for (const cwd of [
    'C:\\Users\\me\\AppData\\Local\\Temp\\claude\\rev95-28846113\\bgTwo',
    'C:\\Users\\me\\AppData\\Local\\Temp',
    'c:/users/me/appdata/local/temp/claude/wren-h95/',
    'C:\\Windows\\Temp\\x',
                                                                                  
    'C:\\Users\\me\\AppData\\Local\\Packages\\Claude_pzs8sxrjxfjjc\\LocalCache\\Local\\Temp\\claude\\probe',
    '\\\\?\\C:\\Users\\me\\AppData\\Local\\Temp\\claude\\probe',
    'C:\\Users\\me\\AppData\\Local\\Packages\\Claude_pzs8sxrjxfjjc\\LocalCache\\Roaming\\Wren\\tasks\\j1',
    '\\\\?\\C:\\Users\\me\\AppData\\Roaming\\Wren\\tasks\\j1',
    'C:\\Users\\me\\AppData\\Roaming\\Wren\\tasks\\jmwgtdmrn7l2',
    'c:\\users\\me\\appdata\\roaming\\wren',
  ]) {
    assert.equal(isOneOffRun(cwd, DATA), true, cwd);
  }
});

test('a project, the home folder, a drive root and a look-alike folder are sessions', () => {
  for (const cwd of [
    'C:\\Users\\me\\Desktop\\projects\\DTHelper',
    'C:\\Users\\me',
    'C:\\',
    'C:\\Users\\me\\AppData\\Roaming\\WrenNotes\\x',
    'C:\\Users\\me\\AppData\\Local\\Temporary\\x',
    'C:\\work\\template\\site',
    'C:\\Users\\me\\Desktop\\projects\\tmp-viewer',
                                                                       
    'D:\\temp\\client-site',
    'C:\\tmp\\my-real-project',
    'D:\\tmp',
    '',
  ]) {
    assert.equal(isOneOffRun(cwd, DATA), false, cwd);
  }
                                                                                              
  assert.equal(isOneOffRun('C:\\Users\\me\\AppData\\Roaming\\Wren\\tasks\\j1', ''), false);
  assert.equal(isOneOffRun('C:\\Users\\me\\Desktop\\projects\\site', ''), false);
});

test('the page folds one-off runs away, counts them, and lists them on request, in order', () => {
  const rows = [
    { id: 'a', cwd: 'C:\\Users\\me\\Desktop\\projects\\site' },
    { id: 'b', cwd: 'C:\\Users\\me\\AppData\\Local\\Temp\\claude\\probe' },
    { id: 'c', cwd: `${DATA}\\tasks\\j1` },
    { id: 'd', cwd: 'C:\\' },
                                                   
    { id: 'e', cwd: 'C:\\Users\\me\\AppData\\Local\\Temp\\claude\\live', live: true },
  ];
  const folded = splitSessions(rows, DATA, false);
  assert.deepEqual(folded.listed.map((r) => r.id), ['a', 'd', 'e']);
  assert.equal(folded.folded, 2);
  const all = splitSessions(rows, DATA, true);
  assert.deepEqual(all.listed.map((r) => r.id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(all.folded, 2, 'the count on the button changed when the runs were shown');
  assert.deepEqual(splitSessions([], DATA, false), { listed: [], folded: 0 });
  assert.ok(SESSIONS_SHOWN >= 8 && SESSIONS_SHOWN <= 20);
                                                                                            
  assert.ok(kinds.SESSIONS_READ >= 150);
});
