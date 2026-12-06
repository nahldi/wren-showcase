                                                                                                                                                                    
  
                                              







import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(`${root}${f}`, 'utf8');

                                                                                   
function rule(css, sel) {
  const at = css.search(new RegExp(`(^|\\n)\\s*${sel.replace(/[.#]/g, '\\$&')}\\s*\\{`));
  if (at < 0) return null;
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}

test('M25: Sessions lists its cards in one column, so a filter never moves a card sideways', () => {
  const src = read('src/panel/pages/Sessions.tsx');
                                                                                                         
  const at = src.indexOf('{shown.map((x) =>');
  assert.ok(at > 0, 'the card list is no longer where this test looks for it');
  const list = src.slice(at - 120, at);
  assert.match(list, /className="flex flex-col gap-3"/, 'the card list is no longer one column');
  assert.doesNotMatch(src, /grid-cols-2|md:grid-cols|lg:grid-cols/, 'a two-column grid is back on Sessions');
});

test('M26: the page scroller keeps its scrollbar room on every page', () => {
  const main = rule(read('src/styles.css'), '#main');
  assert.notEqual(main, null, 'styles.css has no #main rule');
  assert.match(main, /scrollbar-gutter:\s*stable/);
});

test('M27: a row\'s words take their column and Diagnostics\' values have one width', () => {
  const row = read('src/panel/shell.tsx');
  const body = row.slice(row.indexOf('export function Row('), row.indexOf('export function Row(') + 1200);
  assert.match(body, /<div className="min-w-0 flex-1">\s*<div className="row-t">/, 'the row\'s text block no longer fills its column');
  const v = rule(read('src/styles.css'), '.diag-value');
  assert.notEqual(v, null, 'styles.css has no .diag-value rule');
  assert.match(v, /display:\s*inline-block/);
  assert.match(v, /min-width:\s*\d+(\.\d+)?ch/);
  assert.match(v, /text-align:\s*right/);
  const diag = read('src/panel/pages/Diagnostics.tsx');
  assert.doesNotMatch(diag, /className="tnum t-sm"/, 'a Diagnostics value lost its fixed width');
  assert.ok((diag.match(/tnum t-sm diag-value/g) ?? []).length >= 8, 'fewer Diagnostics values carry the fixed width');
});
