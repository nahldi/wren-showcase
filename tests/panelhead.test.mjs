                                                                                 
  
                                            






import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

                                                                                        
function iconOf(file) {
  const html = readFileSync(`${root}${file}`, 'utf8');
  const head = html.slice(0, html.search(/<\/head>/i));
  const links = head.match(/<link\b[^>]*>/gi) ?? [];
  for (const l of links) {
    if (!/\brel\s*=\s*["']?(?:shortcut\s+)?icon\b/i.test(l)) continue;
    const href = l.match(/\bhref\s*=\s*["']([^"']*)["']/i);
    return href ? href[1] : '';
  }
  return null;
}

for (const page of ['panel.html', 'overlay.html', 'quickbar.html']) {
  test(`${page} links an icon that needs no request`, () => {
    const href = iconOf(page);
    assert.notEqual(href, null, `${page} has no icon link, so the WebView asks for /favicon.ico`);
    assert.ok(href.startsWith('data:'), `${page}'s icon is ${href}, a request the asset handler may answer 500`);
  });
}
