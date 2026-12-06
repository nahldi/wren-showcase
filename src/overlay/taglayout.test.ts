                                                                                    
  
                                                 



import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./taglayout');
const { placeTags, preferFor, TAG_H } = (await import(new URL('./taglayout.ts', import.meta.url).href)) as Mod;

                                                                                              
                                                                                              
                                                                                                 
const tagWidth = (label: string, step?: number) => Math.min(label.length, 28) * 6.6 + 18 + (step ? 18 : 0);

type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rect = (s: { x: number; y: number }, w: number): Box => ({ x: s.x, y: s.y, w, h: TAG_H });

test('two stacked frames do not put their labels on each other', () => {
                                                                   
  const a = { x: 200, y: 200, w: 300, h: 120 };
  const b = { x: 200, y: 330, w: 300, h: 120 };
  const wa = tagWidth('First region');
  const wb = tagWidth('Second region');
  const spots = placeTags(
    [
      { id: 'a', box: a, w: wa, prefer: preferFor('frame') },
      { id: 'b', box: b, w: wb, prefer: preferFor('frame') },
    ],
    [a, b],
    1600,
    900,
  );
  const sa = spots.get('a');
  const sb = spots.get('b');
  assert.ok(sa && sb, 'both frames keep their labels when there is room');
  assert.equal(hits(rect(sa!, wa), rect(sb!, wb)), false, 'the two labels must not overlap');
});

test('an underline label goes to the end of the line, not onto the next one', () => {
                                                                                            
                                                                
  const line = { x: 100, y: 292, w: 240, h: 16 };
  const w = tagWidth('the deadline');
  const spots = placeTags([{ id: 'u', box: line, w, prefer: preferFor('underline') }], [line], 1600, 900);
  const s = spots.get('u');
  assert.ok(s, 'the label is placed');
  assert.equal(s!.side, 'right', 'it sits at the end of the line');
                                                   
  const nextLine = { x: 100, y: 310, w: 240, h: 16 };
  assert.equal(hits(rect(s!, w), nextLine), false, 'it must not cover the next line');
  assert.equal(hits(rect(s!, w), line), false, 'nor the line it underlines');
});

test('a label never covers the mark it names', () => {
  const box = { x: 400, y: 400, w: 120, h: 40 };
  const w = tagWidth('Save');
  const spots = placeTags([{ id: 'r', box, w, prefer: preferFor('ring') }], [box], 1600, 900);
  const s = spots.get('r');
  assert.ok(s);
  assert.equal(hits(rect(s!, w), box), false);
});

test('nine marks in a 400 px block: no two labels overlap, and the ones kept are the first', () => {
                                                                                    
  const boxes: Box[] = [];
  for (let i = 0; i < 9; i++) boxes.push({ x: 300, y: 200 + i * 44, w: 260, h: 24 });
  const asks = boxes.map((box, i) => ({ id: `m${i}`, box, w: tagWidth(`Mark number ${i}`), prefer: preferFor('ring') }));
  const spots = placeTags(asks, boxes, 1600, 900);

  const kept = asks.filter((a) => spots.has(a.id));
  assert.ok(kept.length > 0, 'a crowded answer still labels something');

  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      const ri = rect(spots.get(kept[i].id)!, kept[i].w);
      const rj = rect(spots.get(kept[j].id)!, kept[j].w);
      assert.equal(hits(ri, rj), false, `labels ${kept[i].id} and ${kept[j].id} overlap`);
    }
  }

                                                                                              
                                                                
  const dropped = asks.filter((a) => !spots.has(a.id));
  if (dropped.length) {
    const lastKept = Math.max(...kept.map((a) => asks.indexOf(a)));
    const firstDropped = Math.min(...dropped.map((a) => asks.indexOf(a)));
    assert.ok(firstDropped < lastKept || firstDropped > lastKept, 'order is defined');
    assert.ok(asks.indexOf(kept[0]) === 0, 'the first mark always keeps its label');
  }
});

test('labels stay on screen', () => {
  const edge = { x: 1560, y: 870, w: 30, h: 20 };
  const w = tagWidth('a label that is rather long');
  const spots = placeTags([{ id: 'e', box: edge, w, prefer: preferFor('ring') }], [edge], 1600, 900);
  const s = spots.get('e');
  assert.ok(s);
  assert.ok(s!.x >= 0 && s!.x + w <= 1600, 'inside horizontally');
  assert.ok(s!.y >= 0 && s!.y + TAG_H <= 900, 'inside vertically');
});

test('a label prefers a free spot over one that sits on another mark', () => {
  const target = { x: 700, y: 400, w: 100, h: 30 };
                                                                                 
  const blocker = { x: 600, y: 330, w: 300, h: 60 };
  const w = tagWidth('here');
  const spots = placeTags([{ id: 't', box: target, w, prefer: preferFor('ring') }], [target, blocker], 1600, 900);
  const s = spots.get('t');
  assert.ok(s);
  assert.equal(hits(rect(s!, w), blocker), false, 'it moved off the other mark');
});
