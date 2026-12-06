                                                                                                                                                           
  
                                              











import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const src = read('../src/overlay/Notch.tsx');
const css = read('../src/overlay/notch.css');
const { peekHeight, PEEK_H } = await import('../src/ui/tokens.ts');

test('the open small peek is one height for the screen, never `auto` and never read off its body', () => {
  assert.match(src, /const peekH = peekHeight\(window\.innerHeight\);/, 'the peek no longer takes its height from the screen');
  assert.match(src, /: \{ width: PEEK_W, height: peekH \}/, 'the open small peek animates to something other than its one height');
  assert.doesNotMatch(src, /height: inFlight && flightH|offsetHeight > 0 \? body\.offsetHeight/, 'the height is measured off the body again');
                                                                                        
  assert.match(src, /\['--peek-h' as string\]: `\$\{peekH\}px`/, 'the body is no longer told the height');
  assert.match(css, /\.notch:not\(\[data-expanded='true'\]\) > \.sheet-body \{[^}]*height: var\(--peek-h, 520px\);[^}]*overflow: hidden;/, 'the body is no longer held at the peek height');
});

test('what the peek holds scrolls inside it: the chat region, and the newest question at its top', () => {
  assert.match(src, /<div className="notch-chats-scroll" ref=\{chatsScroll\}>/, 'the chat lost its own scroller');
  assert.match(css, /\.notch-chats-scroll \{[^}]*overflow-y: auto;/, 'the chat region does not scroll');
  assert.match(src, /box\.scrollTop = newest \?/, 'a new exchange no longer brings its question to the top of the chat');
});

test('the number: 520 on 1080 and 1440 px screens, a share of a shorter one, always under the expanded surface', () => {
  assert.equal(peekHeight(1080), 520);
  assert.equal(peekHeight(1440), 520);
  assert.equal(peekHeight(2160), 520);
  assert.equal(peekHeight(900), 504);
  assert.equal(peekHeight(768), PEEK_H.least);
  for (const vh of [600, 700, 768, 800, 900, 1000, 1080, 1200, 1440, 2160]) {
    const expanded = Math.min(560, Math.round(vh * 0.8));                               
    assert.ok(peekHeight(vh) < expanded, `${vh} px screen: peek ${peekHeight(vh)} is not under the expanded ${expanded}`);
  }
  assert.match(src, /export const EXPANDED = \{ w: notchScale\.panel\.w, h: 560 \};/, 'the expanded height moved; recheck the peek against it');
});
