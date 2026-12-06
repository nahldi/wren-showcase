                                                                              
  
                                           

















import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { turn } = await loadTogether({ turn: 'shared/brain/turn.ts' });
const { minimiseUrl, looksLikeAddressBarRead, windowText, shapeForegroundRead } = turn;

                                                            
function read(over = {}) {
  return {
    kind: 'page', url: null, title: 'A page', process: 'msedge.exe',
    text: '', chars: 0, truncated: false, ms: 20, detail: null, ...over,
  };
}

test('the measured address-bar read is refused rather than passed on as a page', () => {
                                                                                            
                                               
  const url = 'file:///C:/Users/developer/AppData/Local/Temp/claude/scratchpad/read-lane-page.html';
  const bad = read({ url, text: url, chars: url.length });
  assert.equal(looksLikeAddressBarRead(bad), true);

  const shaped = shapeForegroundRead(bad, 'voice');
  assert.equal(shaped.kind, 'none', 'it must not reach the prompt as a page');
  assert.equal(shaped.text, '');
  assert.equal(shaped.chars, 0);
  assert.match(shaped.detail, /address bar/);
});

test('a real page that merely mentions its own url is not refused', () => {
  const url = 'https://example.com/guide';
  const body = `Setting up the guide\n\n${'Real prose about the guide. '.repeat(200)}`;
  const ok = read({ url, text: body, chars: body.length });
  assert.equal(looksLikeAddressBarRead(ok), false, 'a long page is never an address bar');
});

test('an address-bar read with no url is not refused, because the signal is the pair', () => {
  assert.equal(looksLikeAddressBarRead(read({ url: null, text: 'something', chars: 9 })), false);
  assert.equal(looksLikeAddressBarRead(read({ url: 'https://a.example', text: '', chars: 0 })), false);
});

test('a url keeps its host and path and loses its query, fragment and credentials', () => {
  assert.equal(minimiseUrl('https://docs.example.com/a/b?token=secret#frag'), 'https://docs.example.com/a/b');
  assert.equal(minimiseUrl('https://user:pw@inner.example.com:8443/p?q=1'), 'https://inner.example.com:8443/p');
  assert.equal(minimiseUrl('HTTPS://Example.COM/Path'), 'https://example.com/Path', 'host lowercased, path left alone');
  assert.equal(minimiseUrl('https://example.com'), 'https://example.com');
});

test('a local file is reduced to its name, so the account and the disk layout do not travel', () => {
  assert.equal(minimiseUrl('file:///C:/Users/developer/Documents/project%20overview.docx'), 'file:///project overview.docx');
  assert.equal(minimiseUrl('file:///C:/notes.md'), 'file:///notes.md');
});

test('an unrecognised scheme is dropped rather than passed through', () => {
  assert.equal(minimiseUrl('javascript:alert(1)'), null);
  assert.equal(minimiseUrl('data:text/html,hi'), null);
  assert.equal(minimiseUrl('Inbox - Outlook'), null);
  assert.equal(minimiseUrl(''), null);
  assert.equal(minimiseUrl(null), null);
  assert.equal(minimiseUrl('about:blank'), 'about:blank', 'about: is harmless and is kept');
});

test('text inside the budget is returned untouched', () => {
  const s = 'short page';
  assert.deepEqual(windowText(s, 1_000), { text: s, omitted: 0 });
});

test('a long page is cut head and tail on a boundary and the gap names its own size', () => {
  const para = (n) => `Paragraph ${n}. ${'Sentence of prose here. '.repeat(12)}`;
  const body = Array.from({ length: 200 }, (_, i) => para(i + 1)).join('\n\n');
  const out = windowText(body, 4_000);

  assert.ok(out.omitted > 0, 'something was dropped');
  assert.match(out.text, /characters omitted from the middle of this document/);
  assert.match(out.text, new RegExp(out.omitted.toLocaleString('en-US').replace(',', ',')),
    'the marker states the number of characters dropped');
  assert.match(out.text, /^Paragraph 1\./, 'the head starts at the start of the document');
  assert.ok(/Paragraph 200\./.test(out.text), 'the tail reaches the end of the document');
                                                                                               
                                     
  const head = out.text.split('\n\n[...')[0];
  assert.ok(/[.\s]$/.test(head) || /\.$/.test(head), `head ended on a boundary, got ${JSON.stringify(head.slice(-20))}`);
});

test('windowing never splits a surrogate pair', () => {
                                                                                             
                                                                          
  const body = 'A'.repeat(50) + '\n\n' + '\u{1F600}'.repeat(4_000) + '\n\n' + 'Z'.repeat(50);
  const out = windowText(body, 1_000);
  assert.ok(out.omitted > 0);
  for (const ch of out.text) {
    const code = ch.codePointAt(0);
    assert.ok(!(code >= 0xd800 && code <= 0xdfff), 'a lone surrogate survived the cut');
  }
});

test('shaping reports the whole document length, not the length of what survived', () => {
  const body = 'Opening paragraph.\n\n' + 'Body sentence here. '.repeat(3_000);
  const shaped = shapeForegroundRead(read({ text: body, chars: body.length }), 'voice');
  assert.equal(shaped.truncated, true, 'trimming is reported');
  assert.equal(shaped.total_chars, Array.from(body).length, 'the full length is carried through');
  assert.ok(Array.from(shaped.text).length < Array.from(body).length, 'the text itself shrank');
});

test('the field carrying the source length is spelled the way Rust emits it', () => {
                                                                                         
                                                                                                
                                                                                              
                                                                                                  
                                                                                         
  const body = 'Short.';
  const shaped = shapeForegroundRead(read({ text: body, chars: body.length }), 'typed');
  assert.ok('total_chars' in shaped, 'the snake_case name Rust emits must be the one present');
  assert.equal(shaped.totalChars, undefined, 'a camelCase alias must not exist to paper over it');
});

test('a voice turn is given less of a page than a typed turn', () => {
  const body = 'Opening.\n\n' + 'Body sentence here. '.repeat(4_000);
  const voice = shapeForegroundRead(read({ text: body, chars: body.length }), 'voice');
  const typed = shapeForegroundRead(read({ text: body, chars: body.length }), 'typed');
  assert.ok(Array.from(voice.text).length < Array.from(typed.text).length);
});

test('a text field is held to its own small budget whatever the turn kind', () => {
  const body = 'x'.repeat(50_000);
  const shaped = shapeForegroundRead(read({ kind: 'field', text: body, chars: body.length }), 'typed');
  assert.ok(Array.from(shaped.text).length <= 2_200, 'a field stays near its 2,000 character budget');
});

test('a core-reported truncation survives shaping even when nothing else is trimmed', () => {
  const body = 'Just a little text.';
  const shaped = shapeForegroundRead(read({ text: body, chars: body.length, truncated: true }), 'typed');
  assert.equal(shaped.truncated, true);
  assert.equal(shaped.total_chars, null, 'the core could not say how long the source was, so unknown');
});
