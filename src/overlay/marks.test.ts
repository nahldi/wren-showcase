                                                  
                                                                                         
                                                                                             
                                                                                         
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./marks');
const { onThisMonitor, isCardMark } = (await import(new URL('./marks.ts', import.meta.url).href)) as Mod;

test('a mark with no monitor draws wherever the overlay is', () => {
  assert.equal(onThisMonitor(undefined, 1), true);
  assert.equal(onThisMonitor(null, 1), true);
});

test('an overlay that does not know its monitor yet still draws', () => {
  assert.equal(onThisMonitor(2, undefined), true);
  assert.equal(onThisMonitor(2, null), true);
});

test('the same monitor draws', () => {
  assert.equal(onThisMonitor(1, 1), true);
  assert.equal(onThisMonitor(2, 2), true);
});

test('a mark for the other monitor is refused, so it can be said instead of painted on the wrong screen', () => {
  assert.equal(onThisMonitor(2, 1), false);
  assert.equal(onThisMonitor(1, 2), false);
});

                                                                                                
                                                                                                
                                           

test('a card and everything on it survives an app switch', () => {
  const card: any[] = [
    { kind: 'sheet', id: 's1', w: 600, h: 320, title: 'DNS resolution' },
    { kind: 'node', id: 'n1', nodeId: 'a', label: 'Browser cache' },
    { kind: 'edge', id: 'e1', from: 'a', to: 'b', label: 'miss', arrow: true },
    { kind: 'caption', id: 'c1', nodeId: 'a', text: 'checked first' },
    { kind: 'group', id: 'g1', groupId: 'gg', label: 'resolvers', members: ['a'] },
    { kind: 'text', id: 't1', x: 10, y: 10, text: 'note' },
    { kind: 'sheetClose', id: 'x1' },
  ];
  for (const m of card) assert.equal(isCardMark(m), true, `${m.kind} belongs to the card`);
});

test('marks anchored to somebody else pixels do not survive it', () => {
  const screen: any[] = [
    { kind: 'point', id: 'p1', x: 100, y: 100 },
    { kind: 'ring', id: 'r1', x: 0, y: 0, w: 50, h: 20 },
    { kind: 'underline', id: 'u1', x: 0, y: 0, w: 80 },
    { kind: 'arrow', id: 'a1', x1: 0, y1: 0, x2: 50, y2: 50 },
    { kind: 'frame', id: 'f1', x: 0, y: 0, w: 10, h: 10 },
    { kind: 'spotlight', id: 'sp1', x: 0, y: 0, w: 10, h: 10 },
    { kind: 'note', id: 'nt1', x: 0, y: 0, text: 'hi' },
  ];
  for (const m of screen) assert.equal(isCardMark(m), false, `${m.kind} points at a window, not at paper`);
});

                                                                                 

const { sheetPlace } = (await import(new URL('./marks.ts', import.meta.url).href)) as Mod;
const hit = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

test('a card never lands on the pointer or the answer bubble when there is room elsewhere', () => {
  const card = { w: 100, h: 60, title: 'How it works' };
  const pointer = { x: 840, y: 450, w: 240, h: 180 };
  const bubble = { x: 900, y: 300, w: 420, h: 300 };
  const box = sheetPlace(card, [pointer, bubble], 1920, 1080);
  assert.equal(hit(box, pointer), false, `card ${JSON.stringify(box)} covers the pointer`);
  assert.equal(hit(box, bubble), false, `card ${JSON.stringify(box)} covers the bubble`);
});

test('a card sits beside the thing it explains, not across the screen from it, and not on it', () => {
  const card = { w: 100, h: 60, title: 'Settings' };
                                                                                                   
                                                                     
  const subject = { x: 40, y: 640, w: 300, h: 200 };
  const box = sheetPlace(card, [subject], 1920, 1080, subject);
  assert.equal(hit(box, subject), false, 'it does not cover the subject');
  const gap = Math.max(0, subject.x - (box.x + box.w), box.x - (subject.x + subject.w)) + Math.max(0, subject.y - (box.y + box.h), box.y - (subject.y + subject.h));
  assert.ok(gap < 300, `it sits near the subject, ${gap} px away`);
});

test('a card that will grow is placed for its grown size: clear of an open peek and the taskbar', () => {
                                                                                                         

  const peekColumn = { x: 736, y: 0, w: 448, h: 810 };
  const room = { w: 420, h: 560 };
  const box = sheetPlace({ w: 100, h: 60, title: 'Key press' }, [peekColumn], 1920, 1080, null, room);
  assert.equal(hit({ x: box.x, y: box.y, w: room.w, h: room.h }, peekColumn), false, `the grown card at ${box.x},${box.y} meets the peek`);
  assert.ok(box.y + room.h <= 1080 - 48, `the grown card ends at ${box.y + room.h}, over the taskbar`);
});

                                                                                                                  

test('a card beside its subject goes on calm screen, not on the icons next to it', () => {
  const cols = 24;
  const rows = 12;
                                                                               
  const cells = Array.from({ length: cols * rows }, (_, i) => (i % cols < 2 ? 60 : 0));
  const subject = { x: 0, y: 800, w: 80, h: 90 };
  const card = { w: 100, h: 60, title: 'What HWiNFO64 reads' };
  const room = { w: 560, h: 330 };
  const blind = sheetPlace(card, [subject], 1920, 1080, subject, room);
  const seeing = sheetPlace(card, [subject], 1920, 1080, subject, room, { cols, rows, cells });
  const onIcons = (b: { x: number }) => b.x < 160;
  assert.ok(onIcons(blind), `the old placement covered the icons too, ${JSON.stringify(blind)}`);
  assert.ok(!onIcons(seeing), `the card covers the icon column at ${JSON.stringify(seeing)}`);
  const gap = Math.max(0, seeing.x - (subject.x + subject.w)) + Math.max(0, subject.y - (seeing.y + room.h), seeing.y - (subject.y + subject.h));
  assert.ok(gap < 260, `and it stays near the subject, ${gap} px away`);
});

                                                                                                       
                                                                                                  
                                                                                                  
test('on a screen busy everywhere a card keeps off the window in front when it fits beside it', () => {
  const cols = 24;
  const rows = 12;
  const cells = Array.from({ length: cols * rows }, () => 60);
  const front = { x: 499, y: 179, w: 1120, h: 605 };
  const card = { w: 100, h: 34, title: 'Input in, target scores the guess' };
  const room = { w: 699, h: 238 };
  const pointer = { x: 1734, y: 1016, w: 240, h: 180 };
  const meets = (b: { x: number; y: number; w: number; h: number }) =>
    Math.max(0, Math.min(b.x + b.w, front.x + front.w) - Math.max(b.x, front.x)) * Math.max(0, Math.min(b.y + b.h, front.y + front.h) - Math.max(b.y, front.y));
  const blind = sheetPlace(card, [pointer], 2048, 1152, null, room, { cols, rows, cells });
  const seeing = sheetPlace(card, [pointer], 2048, 1152, null, room, { cols, rows, cells, front });
  assert.ok(meets(blind) > 0, `without the window in front it went over it, as build 36 did: ${JSON.stringify(blind)}`);
  assert.equal(meets(seeing), 0, `the card covers the window in front at ${JSON.stringify(seeing)}`);
  assert.ok(seeing.y + seeing.h <= 1152 - 48, 'and stays above the taskbar');
});

test('a tall card goes beside the window in front, and over it only as little as it must', () => {
  const cols = 24;
  const rows = 12;
  const cells = Array.from({ length: cols * rows }, () => 60);
  const front = { x: 499, y: 179, w: 1120, h: 605 };
  const meets = (b: { x: number; y: number; w: number; h: number }) =>
    Math.max(0, Math.min(b.x + b.w, front.x + front.w) - Math.max(b.x, front.x)) * Math.max(0, Math.min(b.y + b.h, front.y + front.h) - Math.max(b.y, front.y));
                                                                             
  const tall = sheetPlace({ w: 100, h: 160, title: 'Air in, thrust out' }, [], 2048, 1152, null, { w: 318, h: 518 }, { cols, rows, cells, front });
  assert.equal(meets(tall), 0, `a 318 px card fits left of the window: ${JSON.stringify(tall)}`);
                                                                                                
  const wide = { x: 100, y: 56, w: 1848, h: 900 };
  const forced = sheetPlace({ w: 100, h: 77, title: 'Connect a camera to Pi 5' }, [], 2048, 1152, null, { w: 558, h: 429 }, { cols, rows, cells, front: wide });
  const hit = Math.max(0, Math.min(forced.x + forced.w, wide.x + wide.w) - Math.max(forced.x, wide.x)) * Math.max(0, Math.min(forced.y + forced.h, wide.y + wide.h) - Math.max(forced.y, wide.y));
  assert.ok(forced.y + forced.h > wide.y + wide.h, `it hangs below the window rather than sitting in it: ${JSON.stringify(forced)}`);
  assert.ok(hit < 558 * 429, 'covering less than the whole card');
});

test('a card that grew into the open peek moves to the nearer side of it that fits', async () => {
  const { keepClear } = (await import(new URL('./marks.ts', import.meta.url).href)) as Mod;
  const peek = { x: 736, y: 0, w: 448, h: 810 };
                                                                  
  const grown = keepClear({ x: 188, y: 105, w: 700, h: 160 }, [peek], 1920);
  assert.ok(grown.x + grown.w <= peek.x, `still under the peek: ${JSON.stringify(grown)}`);
  assert.ok(grown.x >= 12);
  const right = keepClear({ x: 1100, y: 105, w: 500, h: 160 }, [peek], 1920);
  assert.equal(right.x, peek.x + peek.w + 12, 'a card mostly right of it goes right');
  const clear = { x: 24, y: 105, w: 500, h: 160 };
  assert.deepEqual(keepClear(clear, [peek], 1920), clear, 'a card already clear is left alone');
});

test('with nothing on screen a card still rests in the middle', () => {
  const box = sheetPlace({ w: 100, h: 60 }, [], 1920, 1080);
  assert.ok(Math.abs(box.x + box.w / 2 - 960) < 40 && Math.abs(box.y + box.h / 2 - 540) < 80, `centred: ${JSON.stringify(box)}`);
});
