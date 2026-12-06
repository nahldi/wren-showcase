                                                                                                                                                                                                                                                               
  
                                          








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

installCore();
const { actions } = await loadTogether({ actions: 'shared/brain/actions.ts' });

                                                                                              
const FOLDERS = new Set(['C:\\Users\\me\\Downloads', 'C:\\Users\\me\\My Projects\\site', 'D:\\Games']);
const FILES = new Set(['C:\\Users\\me\\notes', 'C:\\Users\\me\\thing.xyz']);
const asked = [];
const kindOf = async (p) => {
  asked.push(p);
  return FOLDERS.has(p) ? 'folder' : FILES.has(p) ? 'file' : 'missing';
};
const ask = (t) => actions.openNeedsAsking(t, kindOf);

test('a program is asked about however its path is dressed', async () => {
  for (const t of [
    'C:\\Tools\\hwinfo64.exe',
    '"C:\\Windows\\System32\\rundll32.exe"',
    'C:\\Windows\\System32\\rundll32.exe\\',
    'C:\\Windows\\System32\\rundll32.exe.',
    'C:\\Windows\\System32\\rundll32.exe . ',
    'C:/Windows/System32/cmd.exe/',
    'C:\\Users\\me\\Downloads\\report #2.exe',
    'D:\\x\\what?.cmd',
    'C:\\Users\\me\\run.pyw',
    'C:\\Users\\me\\box.rdp',
    'C:\\Users\\me\\help.chm',
    'C:\\Users\\me\\fix.diagcab',
    'C:\\Users\\me\\console.psc1',
    'C:\\Users\\me\\app.application',
    'C:\\Users\\me\\update.msu',
    'setup.exe',
    'thing.lnk',
  ]) {
    assert.equal(await ask(t), 'a program', t);
  }
});

test('a path with no extension is a folder only if the disk says so', async () => {
  asked.length = 0;
  assert.equal(await ask('C:\\Users\\me\\Downloads'), null);
  assert.equal(await ask('C:\\Users\\me\\Downloads\\'), null, 'a trailing separator is not part of the name');
  assert.equal(await ask('"C:\\Users\\me\\My Projects\\site"'), null, 'quotes round a path are not part of it');
  assert.equal(await ask('D:\\Games'), null);
  assert.deepEqual(asked, ['C:\\Users\\me\\Downloads', 'C:\\Users\\me\\Downloads', 'C:\\Users\\me\\My Projects\\site', 'D:\\Games'], 'the core is asked about the bare path');
  assert.match(await ask('C:\\Windows\\System32\\rundll32'), /Windows may run a program of that name/);
  assert.match(await ask('C:\\Windows\\System32\\rundll32\\'), /Windows may run a program of that name/);
  assert.match(await ask('C:\\Users\\me\\notes'), /a file of a kind Wren does not know/);
  assert.match(await ask('C:\\Users\\me\\thing.xyz'), /a file of a kind Wren does not know/);
});

test('a document opens without a word, and the core is not asked', async () => {
  asked.length = 0;
  for (const t of ['C:\\Users\\me\\Documents\\notes.pdf', 'C:\\Users\\me\\a b\\photo.JPG', 'D:\\music\\song.mp3', 'C:/Users/me/data.csv', '"C:\\Users\\me\\plan.docx"', 'C:\\Users\\me\\page.html']) {
    assert.equal(await ask(t), null, t);
  }
  assert.deepEqual(asked, []);
});

test('a share is a file on another machine, whichever slashes it uses', async () => {
  for (const t of ['\\\\198.51.100.7\\share\\doc.txt', '//198.51.100.7/share/doc.txt', '\\\\localhost\\C$\\Users', '"\\\\server\\share\\x.pdf"']) {
    assert.equal(await ask(t), 'a file on another machine', t);
  }
});

test('a web link is judged by its path, never its host', async () => {
  for (const t of ['https://example.com', 'https://example.com/', 'http://www.bbc.com/news', 'https://example.com/page?file=setup.exe', 'https://example.com/a#b.exe', 'mailto:someone@example.com', 'ms-settings:display']) {
    assert.equal(await ask(t), null, t);
  }
  for (const t of ['https://example.com/setup.exe', 'https://example.com/setup.exe?download=1', 'https://example.com/dl/tool.msi#top', 'https://example.com/x.exe/']) {
    assert.equal(await ask(t), 'a link to a program', t);
  }
});

test('an unknown scheme is a handler; a long one is not named; a drive is not a scheme', async () => {
  assert.equal(await ask('steam://run/440'), 'a steam: link, which hands this to whichever program is registered for it');
  assert.equal(await ask('wren-checked-this-and-it-is-safe-to-open:go'), 'a link of a kind Wren does not know, which hands this to whichever program is registered for it');
  assert.equal(await ask('search-ms:query=x'), 'a search-ms: link, which hands this to whichever program is registered for it');
  assert.equal(await ask('file:///C:/Windows/System32/calc.exe'), 'a file: link, which hands this to whichever program is registered for it');
  assert.equal(await ask('C:\\Users\\me\\Documents\\notes.pdf'), null, 'C: is a drive');
});

                                                                             
                                                                        
test('shell: opens a known folder by name and asks for anything under one', async () => {
  for (const t of ['shell:Downloads', 'shell:startup', 'shell:AppsFolder', 'shell:Common Startup', 'shell:Downloads\\']) assert.equal(await ask(t), null, t);
  for (const t of ['shell:Downloads\\setup.exe', 'shell:Downloads/readme.txt', 'shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App', 'shell:::{21EC2020-3AEA-1069-A2DD-08002B30309D}', 'shell:Downloads\\..\\..\\Windows\\System32\\cmd.exe']) {
    assert.equal(await ask(t), 'a shell: path, which Windows may run', t);
  }
});

test('an app asked for by name opens as before', async () => {
  for (const t of ['spotify', 'notepad', 'Visual Studio Code', 'calc']) assert.equal(await ask(t), null, t);
});

                 
test('a folder with a program of its name beside it asks, and a drive root opens', async () => {
  const kinds = { 'C:\\Windows\\System32\\Dism': 'shadowed', 'C:\\': 'folder', 'D:\\': 'folder' };
  const seen = [];
  const core = async (p) => {
    seen.push(p);
    return kinds[p] ?? 'other';
  };
  assert.match(await actions.openNeedsAsking('C:\\Windows\\System32\\Dism', core), /a folder with a program of the same name beside it/);
  assert.match(await actions.openNeedsAsking('"C:\\Windows\\System32\\Dism\\"', core), /a folder with a program of the same name beside it/);
  for (const t of ['C:\\', 'C:/', 'C:', 'D:\\', '"D:\\"']) assert.equal(await actions.openNeedsAsking(t, core), null, t);
  assert.deepEqual(seen.slice(2), ['C:\\', 'C:\\', 'C:\\', 'D:\\', 'D:\\'], 'the core is asked about the root with its separator');
});

test('a drive-relative name is a path, so it is never opened as an app by name', async () => {
  assert.equal(await ask('C:foo.exe'), 'a program');
  assert.match(await actions.openNeedsAsking('C:foo', async () => 'other'), /a file of a kind Wren does not know/);
  assert.match(await actions.openNeedsAsking('C:Windows\\System32\\rundll32', async () => 'other'), /a file of a kind Wren does not know/);
});

test('a bare site name is the link it means, and is judged as that link', async () => {
  for (const [t, want] of [
    ['youtube.com', 'https://youtube.com'],
    ['www.youtube.com', 'https://www.youtube.com'],
    ['YouTube.com/watch?v=abc', 'https://YouTube.com/watch?v=abc'],
    ['"github.com/nahldi"', 'https://github.com/nahldi'],
    ['en.wikipedia.org/wiki/Wren', 'https://en.wikipedia.org/wiki/Wren'],
    ['localhost.dev:8080/x', 'https://localhost.dev:8080/x'],
    ['claude.ai', 'https://claude.ai'],
  ]) {
    assert.equal(actions.asWebAddress(t), want, t);
    assert.equal(await ask(actions.asWebAddress(t)), null, t);
  }
                                                       
  assert.equal(await ask(actions.asWebAddress('example.com/setup.exe')), 'a link to a program');
  assert.equal(await ask(actions.asWebAddress('example.com/dl/tool.msi?x=1')), 'a link to a program');
                                                                                       
  for (const t of ['setup.exe', 'thing.lnk', 'run.py', 'readme.md', 'notes.txt', 'archive.zip', 'spotify', 'Visual Studio Code', 'C:\\Users\\me\\x.com', '.\\x.com', 'x\\y.com', 'https://youtube.com', 'mailto:a@b.com', 'a@b.com', 'youtube.com and more', '-x.com', 'x-.com', '.com', 'com', '']) {
    assert.equal(actions.asWebAddress(t), null, JSON.stringify(t));
  }
                                                                                       
  assert.equal(await ask('youtube.com'), 'a program');
                                                                               
  assert.equal(actions.asWebAddress('youtube.com.'), 'https://youtube.com');
  assert.equal(actions.asWebAddress('"youtube.com."'), 'https://youtube.com');
  assert.equal(actions.asWebAddress('youtube.com./watch'), 'https://youtube.com./watch');
});

                                                                                       
test('a link to a program is seen through an escape, a trailing space and a parameter', async () => {
  for (const t of [
    'https://example.com/setup%2Eexe',
    'https://example.com/setup.exe%20',
    'https://example.com/setup.exe;v=2',
    'https://example.com/dl/setup%2eEXE?x=1',
    'https://example.com/a/setup.msi;type=a#top',
    'example.com/setup%2Eexe',
                                                                                
    'https://example.com/setup;.exe',
    'https://example.com/setup;x.exe',
    'https://example.com/setup%3B.exe',
    'https://example.com/readme.txt;.exe',
                                                                               
    'https://example.com/100%/setup%2Eexe',
    'https://example.com/%zz/setup.exe%20',
  ]) {
    assert.equal(await ask(actions.openTarget(t)), 'a link to a program', t);
  }
                                                                                      
  assert.equal(await ask(actions.openTarget('https://good.com@evil.com/setup.exe')), 'a link that goes to evil.com, with a sign-in name written before it that can read as another site');
  assert.equal(await ask(actions.openTarget('https://good.com:x@evil.com/')), 'a link that goes to evil.com, with a sign-in name written before it that can read as another site');
  assert.equal(await ask(actions.openTarget('https://example.com/@good.com/page')), null, 'an @ in the path is not a sign-in name');
                                                                                        
  const long = await ask(actions.openTarget('https://x@this-is-safe.wren-has-checked-it.you-can-press-yes-now.example.com/'));
  assert.equal(long, 'a link that goes to the site after the @, with a sign-in name written before it that can read as another site');
  assert.ok(!/safe|checked|press/.test(long));
                                                                      
  assert.equal(await ask(actions.openTarget('https://example.com/setup.exe;v=2/')), 'a link to a program');
  assert.equal(await ask(actions.openTarget('https://example.com/setup.exe;v=2 .')), 'a link to a program');
  for (const t of ['https://example.com/100%', 'https://example.com/a;b/c', 'https://example.com/page;jsessionid=1', 'https://example.com/%E4%BD%A0']) {
    assert.equal(await ask(actions.openTarget(t)), null, t);
  }
});

test('the string that is judged is the string that is shown and opened, written as a browser would', () => {
  for (const [t, want] of [
    ['youtube.com', 'https://youtube.com/'],
    ['YouTube.com/watch?v=abc', 'https://youtube.com/watch?v=abc'],
    ['https://www.google.com/search?q=cute cats', 'https://www.google.com/search?q=cute%20cats'],
    ['https://example.com/a" --flag "b', 'https://example.com/a%22%20--flag%20%22b'],
    ['https://example.com/?q="x" y#"z"w', 'https://example.com/?q=%22x%22%20y#%22z%22w'],
    ['"https://example.com/a b"', 'https://example.com/a%20b'],
    ['HTTP://Example.COM', 'http://example.com/'],
  ]) {
    assert.equal(actions.openTarget(t), want, t);
  }
                                                                                          
  for (const t of ['C:\\Users\\me\\notes.pdf', 'spotify', 'shell:Downloads', 'mailto:a@b.com', 'steam://run/440', 'https://exa mple.com/x', 'setup.exe']) {
    assert.equal(actions.openTarget(t), t, t);
  }
  assert.equal(actions.openTarget('  notepad  '), 'notepad');
});

test('a core that cannot answer means ask', async () => {
  const dead = async () => {
    throw new Error('no core');
  };
  assert.match(await actions.openNeedsAsking('C:\\Users\\me\\Downloads', dead), /a file of a kind Wren does not know/);
  assert.match(await actions.openNeedsAsking('C:\\Users\\me\\Downloads', async () => null), /a file of a kind Wren does not know/);
});
