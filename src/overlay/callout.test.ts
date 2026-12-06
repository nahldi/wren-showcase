                                                    
                                                                                        
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./callout');
const { placeCallouts, segmentsCross, CALLOUT_H } = (await import(new URL('./callout.ts', import.meta.url).href)) as Mod;

const W = 1920;
const H = 1080;
type Spot = ReturnType<Mod['placeCallouts']> extends Map<string, infer S> ? S : never;

function overlap(a: Spot['pill'], b: Spot['pill']) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function dist(p: { x: number; y: number }, b: Spot['pill']) {
  return Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)));
}
                                                                                                  
                                                                        
function sound(asks: Array<{ id: string; x: number; y: number; w: number }>, spots: Map<string, Spot>) {
  const all = [...spots.values()];
  for (const s of all) {
    const a = asks.find((x) => x.id === s.id)!;
    assert.deepEqual(s.to, { x: a.x, y: a.y }, `${s.id} leads to its exact point`);
    assert.equal(s.pill.w, a.w);
    assert.equal(s.pill.h, CALLOUT_H);
    assert.ok(s.pill.x >= 8 && s.pill.y >= 8 && s.pill.x + s.pill.w <= W - 8 && s.pill.y + s.pill.h <= H - 8, `${s.id} on screen`);
                                             
    assert.ok(dist(s.from, s.pill) < 0.01, `${s.id} leader ends on its pill`);
    for (const b of asks) assert.ok(dist(b, s.pill) >= 20, `${s.id} pill clear of ${b.id}'s point`);
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert.ok(!overlap(all[i].pill, all[j].pill), `${all[i].id} and ${all[j].id} pills apart`);
      assert.ok(!segmentsCross(all[i].to, all[i].from, all[j].to, all[j].from), `${all[i].id} and ${all[j].id} leaders do not cross`);
    }
  }
}

test('callouts round one thing sit outward from it, each on its own side', () => {
                                                                                      
  const asks = [
    { id: 'nose', x: 760, y: 520, w: 64 },
    { id: 'intake', x: 900, y: 470, w: 82 },
    { id: 'wing', x: 1010, y: 600, w: 58 },
    { id: 'nozzle', x: 1160, y: 530, w: 90 },
  ];
  const spots = placeCallouts(asks, [], W, H);
  assert.equal(spots.size, 4);
  sound(asks, spots);
  const mid = { x: asks.reduce((a, c) => a + c.x, 0) / 4, y: asks.reduce((a, c) => a + c.y, 0) / 4 };
  for (const s of spots.values()) {
    const pc = { x: s.pill.x + s.pill.w / 2, y: s.pill.y + s.pill.h / 2 };
    assert.ok(Math.hypot(pc.x - mid.x, pc.y - mid.y) > Math.hypot(s.to.x - mid.x, s.to.y - mid.y), `${s.id} pill is further out than its point`);
  }
  assert.equal(spots.get('nose')!.side, 'left');
  assert.equal(spots.get('nozzle')!.side, 'right');
});

test('a lone callout goes away from the middle of the screen and stays on it', () => {
  const asks = [{ id: 'cam', x: 30, y: 40, w: 120 }];
  const spots = placeCallouts(asks, [], W, H);
  sound(asks, spots);
  const s = spots.get('cam')!;
                                                                                               
  assert.equal(s.side, 'right');
  assert.ok(s.pill.x > 30);
});

test('a pill steps off another mark rather than sitting on it', () => {
  const asks = [{ id: 'port', x: 400, y: 400, w: 100 }];
  const free = placeCallouts(asks, [], W, H).get('port')!;
  const blocked = placeCallouts(asks, [{ ...free.pill, x: free.pill.x - 20, y: free.pill.y - 20, w: free.pill.w + 40, h: free.pill.h + 40 }], W, H).get('port')!;
  assert.ok(blocked.pill.x !== free.pill.x || blocked.pill.y !== free.pill.y, 'moved');
  assert.ok(!(blocked.pill.x < free.pill.x + free.pill.w + 20 && blocked.pill.x + blocked.pill.w > free.pill.x - 20 && blocked.pill.y < free.pill.y + free.pill.h + 20 && blocked.pill.y + blocked.pill.h > free.pill.y - 20), 'clear of the mark');
});

test('a pill takes the calm side of the screen over a line of text', async () => {
  const { busyCost } = (await import(new URL('./marks.ts', import.meta.url).href)) as typeof import('./marks');
                                                                                                     

  const busy = { cols: 16, rows: 9, cells: Array.from({ length: 144 }, (_, i) => (i % 16 < 8 ? 40 : 0)) };
  const asks = [{ id: 'conv', x: 930, y: 430, w: 100 }];
  const plain = placeCallouts(asks, [], W, H).get('conv')!;
  const calm = placeCallouts(asks, [], W, H, CALLOUT_H, (b) => busyCost(b, busy, W, H)).get('conv')!;
                                                                                  
  assert.ok(plain.pill.x < 960, `default pill at ${plain.pill.x}`);
  assert.ok(calm.pill.x >= 960, `calm pill at ${calm.pill.x}`);
  assert.equal(busyCost(calm.pill, busy, W, H), 0);
  sound(asks, new Map([['conv', calm]]));
});

                                                                      

const { placeCardCallouts, holdingParts, heldRank } = (await import(new URL('./callout.ts', import.meta.url).href)) as Mod;
type Box = Spot['pill'];
type Pt = Spot['to'];

   
                                                                                                                  
   
const CW = 532;
const CH = 372;
const px = (u: number) => (u * CW) / 100;
const py = (u: number) => (u * CH) / 100;
const f35 = {
  shapes: [
    { x: px(22), y: py(26), w: px(60), h: py(16) },
    { x: px(32), y: py(12), w: px(8), h: py(11.4) },
    { x: px(42) - 6, y: py(44), w: 44, h: 44 },
    { x: px(56) - 8, y: py(44), w: 58.8, h: 44 },
  ],
  words: [
    { x: 262, y: 118, w: 30, h: 16 },
    { x: 172, y: 58, w: 40, h: 16 },
    { x: 217, y: 177, w: 44, h: 16 },
    { x: 285, y: 177, w: 56, h: 16 },
    { x: 327, y: 208, w: 40, h: 14 },
    { x: 199, y: 15, w: 38, h: 14 },
    { x: 21, y: 327, w: 196, h: 18 },
  ],
  lines: [
    [{ x: px(60), y: py(52) + 25 }, { x: px(60), y: py(66) }],
    [{ x: px(36), y: py(12) }, { x: px(36), y: py(4) }],
    [{ x: px(45), y: py(52) + 25 }, { x: px(45), y: py(62) }],
  ] as Array<[Pt, Pt]>,
};

function areaOf(a: Box, b: Box) {
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
}
                                            
function through(a: Pt, b: Pt, r: Box) {
  for (let i = 0; i <= 40; i++) {
    const x = a.x + ((b.x - a.x) * i) / 40;
    const y = a.y + ((b.y - a.y) * i) / 40;
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
  }
  return false;
}
                                                                                                   
                                                         
function soundOnCard(asks: Array<{ id: string; x: number; y: number; w: number }>, spots: Map<string, Spot>, scene: typeof f35) {
  const all = [...spots.values()];
  for (const s of all) {
    const a = asks.find((x) => x.id === s.id)!;
    assert.deepEqual(s.to, { x: a.x, y: a.y }, `${s.id} leads to its exact point`);
    assert.ok(s.pill.x >= 2 && s.pill.y >= 2 && s.pill.x + s.pill.w <= CW - 2 && s.pill.y + s.pill.h <= CH - 2, `${s.id} inside the drawing at ${JSON.stringify(s.pill)}`);
    assert.ok(Number.isInteger(s.pill.x) && Number.isInteger(s.pill.y), `${s.id} on whole pixels`);
    assert.ok(dist(s.from, s.pill) < 0.01, `${s.id} leader ends on its pill`);
    for (const b of asks) assert.ok(dist(b, s.pill) >= 19.5, `${s.id} pill clear of ${b.id}'s point`);
    for (const w of scene.words) assert.equal(areaOf(s.pill, w), 0, `${s.id} pill on words ${JSON.stringify(w)}`);
    for (const [p, q] of scene.lines) assert.ok(!through(p, q, s.pill), `${s.id} pill on a line`);
    for (const w of scene.words) {
                                                                                                     
      const d = Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y) || 1;
      const start = { x: s.to.x + ((s.from.x - s.to.x) * 6) / d, y: s.to.y + ((s.from.y - s.to.y) * 6) / d };
      assert.ok(!through(start, s.from, w), `${s.id} leader through words ${JSON.stringify(w)}`);
    }
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert.ok(!overlap(all[i].pill, all[j].pill), `${all[i].id} and ${all[j].id} pills apart`);
      assert.ok(!segmentsCross(all[i].to, all[i].from, all[j].to, all[j].from), `${all[i].id} and ${all[j].id} leaders do not cross`);
    }
  }
}

test('callouts on a card name its parts off them, inside the card, clear of every word and line', () => {
                                                                                                  
                                                                                   
  const asks = [
    { id: 'cockpit', x: px(27), y: py(32), w: 72 },
    { id: 'fan', x: px(36), y: py(17), w: 68 },
    { id: 'roll', x: px(42) + 16, y: py(44) + 30, w: 74 },
    { id: 'nozzle', x: px(56) + 21, y: py(44) + 30, w: 94 },
  ];
  const spots = placeCardCallouts(asks, f35, CW, CH);
  assert.equal(spots.size, 4, `placed ${[...spots.keys()]}`);
  soundOnCard(asks, spots, f35);
                                                                                             
  for (const s of spots.values()) for (const b of f35.shapes) assert.equal(areaOf(s.pill, b), 0, `${s.id} on a part ${JSON.stringify(b)}`);
});

test('a callout drawn on a card never moves when another lands', () => {
  const first = [{ id: 'fan', x: px(36), y: py(17), w: 68 }];
  const a = placeCardCallouts(first, f35, CW, CH).get('fan')!;
                                                                                          
  const second = [{ id: 'cockpit', x: px(36) - 30, y: py(17), w: 72 }];
  const alone = placeCardCallouts(second, f35, CW, CH).get('cockpit')!;
  assert.ok(overlap(alone.pill, a.pill) || segmentsCross(alone.to, alone.from, a.to, a.from) || through(alone.to, alone.from, a.pill), 'the case is one where the drawn pill is in the way');
  const both = placeCardCallouts(second, f35, CW, CH, [a]);
  assert.equal(both.has('fan'), false, 'a fixed one is not placed again');
  const b = both.get('cockpit')!;
  assert.ok(b, 'the new one is placed');
  soundOnCard([...first, ...second], new Map([['fan', a], ['cockpit', b]]), f35);
                                                                                       
  const third = [{ id: 'intake', x: px(36) + 10, y: py(17) - 30, w: 72 }];
  const c = placeCardCallouts(third, f35, CW, CH, [a]).get('intake')!;
  assert.ok(c, 'the third is placed');
  soundOnCard([...first, ...third], new Map([['fan', a], ['intake', c]]), f35);
                                                                                                  
                                                 
  const together = placeCardCallouts([...first, ...second], f35, CW, CH);
  assert.ok(together.get('fan'), 'placed together too');
});

test('a card callout takes the empty paper over a part, and over words even more', () => {
                                                                                         
  const scene = { shapes: [{ x: 216, y: 136, w: 100, h: 100 }], words: [{ x: 241, y: 178, w: 50, h: 16 }], lines: [] as Array<[Pt, Pt]> };
  const ask = [{ id: 'box', x: 266, y: 186, w: 80 }];
  const s = placeCardCallouts(ask, scene, CW, CH).get('box')!;
  assert.equal(areaOf(s.pill, scene.shapes[0]), 0, `pill off the box at ${JSON.stringify(s.pill)}`);
                                                                                                 
                                                                    
  const full = { shapes: [{ x: 0, y: 0, w: CW, h: CH }], words: [{ x: 0, y: 290, w: CW, h: 82 }], lines: [] as Array<[Pt, Pt]> };
  const t = placeCardCallouts([{ id: 'part', x: 266, y: 260, w: 80 }], full, CW, CH).get('part')!;
  assert.ok(t, 'placed on a full card');
  assert.equal(areaOf(t.pill, full.words[0]), 0, `pill off the words at ${JSON.stringify(t.pill)}`);
});

                                                                                          
                                                                                                  
                                                               

   
                                                                                               
   

const board = { x: 42.6, y: 37.2, w: 446.9, h: 193.4 };
const pi5 = {
  shapes: [
    board,
    { x: 180.9, y: 96.7, w: 74.5, h: 52.1 },
    { x: 276.6, y: 104.2, w: 63.8, h: 37.2 },
    { x: 425.6, y: 44.6, w: 63.8, h: 44.6 },
    { x: 425.6, y: 104.2, w: 63.8, h: 44.6 },
    { x: 425.6, y: 163.7, w: 63.8, h: 52.1 },
    { x: 53.2, y: 67, w: 31.9, h: 29.8 },
    { x: 53.2, y: 111.6, w: 31.9, h: 29.8 },
    { x: 53.2, y: 156.2, w: 31.9, h: 29.8 },
  ],
  words: [{ x: 31.9, y: 241.8, w: 200.3, h: 18 }],
  lines: [] as Array<[Pt, Pt]>,
};
const pi5asks = [
  { id: 'Processor', x: 218.1, y: 122.8, w: 77 },
  { id: 'RAM', x: 308.6, y: 122.8, w: 51 },
  { id: 'USB ports', x: 457.5, y: 67, w: 78 },
  { id: 'Ethernet', x: 457.5, y: 186, w: 71 },
  { id: 'USB-C power', x: 69.2, y: 81.8, w: 97 },
  { id: 'Micro HDMI', x: 69.2, y: 126.5, w: 91 },
  { id: 'Camera port', x: 69.2, y: 171.1, w: 92 },
];
                                                           
function gapOf(a: Box, b: Box) {
  return Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));
}
function inside(a: Box, b: Box, air: number) {
  return a.x >= b.x + air && a.y >= b.y + air && a.x + a.w <= b.x + b.w - air && a.y + a.h <= b.y + b.h - air;
}
                                                            
function segGap(p: Pt, q: Pt, b: Box) {
  let m = Infinity;
  for (let i = 0; i <= 400; i++) {
    const x = p.x + ((q.x - p.x) * i) / 400;
    const y = p.y + ((q.y - p.y) * i) / 400;
    m = Math.min(m, Math.hypot(Math.max(0, b.x - x, x - (b.x + b.w)), Math.max(0, b.y - y, y - (b.y + b.h))));
  }
  return m;
}
                                                                                            
                                                    
function heldRight(s: Spot, scene: typeof pi5, holder: Box, all: Spot[]) {
  if (gapOf(s.pill, holder) >= 6) return 'outside';
  assert.ok(inside(s.pill, holder, 6), `${s.id} pill across the outline at ${JSON.stringify(s.pill)}, ${gapOf(s.pill, holder).toFixed(1)} px off it`);
  for (const b of scene.shapes) if (b !== holder) assert.ok(gapOf(s.pill, b) >= 6, `${s.id} on the board ${gapOf(s.pill, b).toFixed(1)} px from a part ${JSON.stringify(b)}`);
  for (const b of scene.words) assert.ok(gapOf(s.pill, b) >= 6, `${s.id} on the board ${gapOf(s.pill, b).toFixed(1)} px from words`);
  for (const [p, q] of scene.lines) assert.ok(segGap(p, q, s.pill) >= 6, `${s.id} on the board ${segGap(p, q, s.pill).toFixed(1)} px from a line`);
  for (const o of all) if (o !== s) assert.ok(gapOf(s.pill, o.pill) >= 6, `${s.id} on the board ${gapOf(s.pill, o.pill).toFixed(1)} px from ${o.id}`);
  return 'on';
}

test('a board seen from above has its pills round its edges, leaders running in', () => {
  assert.deepEqual(holdingParts(pi5.shapes), [board], 'the board is the one part holding others');
  const spots = placeCardCallouts(pi5asks, pi5, CW, CH);
  assert.equal(spots.size, 7, `placed ${[...spots.keys()]}`);
  soundOnCard(pi5asks, spots, pi5);
  const all = [...spots.values()];
                                                                                                     
  for (const s of all) assert.equal(heldRight(s, pi5, board, all), 'outside', `${s.id} outside the board, at ${JSON.stringify(s.pill)}`);
                                                                     
  for (const s of all) {
    for (const b of pi5.shapes.slice(1)) {
      const own = s.to.x > b.x && s.to.x < b.x + b.w && s.to.y > b.y && s.to.y < b.y + b.h;
      if (!own) assert.ok(segGap(s.to, s.from, b) > 0, `${s.id} leader across another part ${JSON.stringify(b)}`);
    }
  }
                                                                                           
  for (const s of all) assert.ok(Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y) <= CW / 2, `${s.id} leader ${Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y).toFixed(0)} px`);
                                                                                                   
                                                                                                    
                                          
  const wide = { ...pi5, words: [{ ...pi5.words[0], w: 217 }] };
  const w2 = placeCardCallouts(pi5asks, wide, CW, CH);
  assert.equal(w2.size, 7);
  for (const s of w2.values()) {
    assert.ok(gapOf(s.pill, board) >= 6, `${s.id} outside the board`);
    assert.ok(segGap(s.to, s.from, wide.words[0]) > 0, `${s.id} leader through the takeaway`);
  }
});

test('a leader runs round a part it does not name when a slanted one can', () => {
                                                                                                 
  const chip = { x: 230, y: 80, w: 72, h: 40 };
  const scene = { shapes: [{ x: 40, y: 60, w: 452, h: 260 }, chip, { x: 240, y: 140, w: 52, h: 30 }], words: [] as Box[], lines: [] as Array<[Pt, Pt]> };
  const s = placeCardCallouts([{ id: 'part', x: 266, y: 155, w: 60 }], scene, CW, CH).get('part')!;
  assert.ok(s, 'placed');
  assert.ok(gapOf(s.pill, scene.shapes[0]) >= 6, `outside the board at ${JSON.stringify(s.pill)}`);
  assert.ok(segGap(s.to, s.from, chip) > 0, `leader across the chip, to ${JSON.stringify(s.from)}`);
});

test('a board that fills the card takes its pills on empty board area only, 6 px clear', () => {
                                                                                                  
                                                                  
  const big = { x: 4, y: 4, w: CW - 8, h: CH - 8 };
  const scene = {
    shapes: [big, { x: 200, y: 140, w: 90, h: 70 }, { x: 60, y: 60, w: 60, h: 50 }],
    words: [{ x: 120, y: 110, w: 50, h: 15 }, { x: 40, y: 330, w: 300, h: 18 }],
    lines: [[{ x: 120, y: 85 }, { x: 200, y: 175 }]] as Array<[Pt, Pt]>,
  };
  const asks = [
    { id: 'chip', x: 245, y: 175, w: 80 },
    { id: 'port', x: 90, y: 85, w: 90 },
  ];
  const spots = placeCardCallouts(asks, scene, CW, CH);
  assert.equal(spots.size, 2, `placed ${[...spots.keys()]}`);
  soundOnCard(asks, spots, scene);
  const all = [...spots.values()];
  for (const s of all) assert.equal(heldRight(s, scene, big, all), 'on', `${s.id} on the board`);
                                                                           
  const first = placeCardCallouts([asks[0]], scene, CW, CH).get('chip')!;
  const second = placeCardCallouts([asks[1]], scene, CW, CH, [first]).get('port')!;
  assert.ok(second, 'the second is placed round the first');
  heldRight(second, scene, big, [first, second]);
});

test('a board with no empty area and no room round it draws no pill on its parts', () => {
                                                                                      
  const big = { x: 4, y: 4, w: CW - 8, h: CH - 8 };
  const tiles: Box[] = [];
  for (let x = 10; x < CW - 20; x += 40) for (let y = 10; y < CH - 20; y += 30) tiles.push({ x, y, w: 36, h: 26 });
  const scene = { shapes: [big, ...tiles], words: [] as Box[], lines: [] as Array<[Pt, Pt]> };
  const spots = placeCardCallouts([{ id: 'cell', x: 268, y: 183, w: 60 }], scene, CW, CH);
  assert.equal(spots.size, 0, `drawn at ${JSON.stringify([...spots.values()].map((s) => s.pill))}`);
});

test('a pill is outside a holding part by 6 px, or on it 6 px clear of everything, never across it', () => {
                                                                                                
                                                                                                     
  const hold = { x: 100, y: 100, w: 300, h: 200 };
  const scene = {
    shapes: [hold, { x: 250, y: 150, w: 60, h: 40 }],
    words: [{ x: 120, y: 260, w: 120, h: 16 }],
    lines: [[{ x: 310, y: 170 }, { x: 390, y: 170 }]] as Array<[Pt, Pt]>,
  };
  const at = (x: number, y: number) => ({ x, y, w: 60, h: CALLOUT_H });
  const rank = (b: Box) => heldRank(b, scene, [hold]);
                                                                                           
  assert.equal(rank(at(160, 100 - 6 - CALLOUT_H)), 0, '6 px above the board');
  assert.equal(rank(at(160, 100 - 5 - CALLOUT_H)), null, '5 px above the board');
  assert.equal(rank(at(400 + 6, 200)), 0, '6 px right of the board');
  assert.equal(rank(at(400 - 30, 200)), null, 'across the right edge');
                                                                              
  assert.equal(rank(at(320, 220)), 1, 'on empty board');
  assert.equal(rank(at(100 + 6, 200)), 1, '6 px inside the left edge');
  assert.equal(rank(at(100 + 5, 200)), null, '5 px inside the left edge');
  assert.equal(rank(at(250 - 6 - 60, 155)), 1, '6 px left of the chip');
  assert.equal(rank(at(250 - 5 - 60, 155)), null, '5 px left of the chip');
  assert.equal(rank(at(320, 170 + 6)), 1, '6 px under the line');
  assert.equal(rank(at(320, 170 + 5)), null, '5 px under the line');
  assert.equal(rank(at(150, 260 - 6 - CALLOUT_H)), 1, '6 px over the words');
  assert.equal(rank(at(150, 260 - 5 - CALLOUT_H)), null, '5 px over the words');
  assert.equal(rank(at(240 + 5, 262)), null, '5 px right of the words');
  assert.equal(rank(at(240 + 6, 262)), 1, '6 px right of the words');
                                                                 
  assert.equal(heldRank(at(260, 160), scene, []), 0);
});

test('a callout takes a rank 0 spot over a cheaper rank 1 spot, and a rank 1 spot over none', () => {
                                                                                               
  const asks = [{ id: 'a', x: 600, y: 540, w: 100 }];
  const free = placeCallouts(asks, [], W, H).get('a')!;
  assert.ok(free.pill.x < 600, `left with no ranks, at ${free.pill.x}`);
  const ranked = placeCallouts(asks, [], W, H, CALLOUT_H, () => 0, { rank: (b) => (b.x < 600 ? 1 : 0) }).get('a')!;
  assert.ok(ranked.pill.x >= 600, `right when left ranks 1, at ${ranked.pill.x}`);
                                                                                            
  const dear = placeCallouts(asks, [], W, H, CALLOUT_H, (b) => (b.x >= 600 ? 3000 : 0), { rank: (b) => (b.x < 600 ? 1 : 0) }).get('a')!;
  assert.ok(dear.pill.x >= 600, `right though dearer, at ${dear.pill.x}`);
  const onlyOne = placeCallouts(asks, [], W, H, CALLOUT_H, () => 0, { rank: () => 1 }).get('a')!;
  assert.deepEqual(onlyOne, free, 'every spot rank 1: the cheapest of them');
  assert.equal(placeCallouts(asks, [], W, H, CALLOUT_H, () => 0, { rank: () => null }).size, 0, 'every spot refused: not drawn');
});

test('crowded callouts never cross their lines or stack their pills', () => {
                                                                          
  const asks = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, x: 700 + i * 40, y: 560, w: 96 }));
  const spots = placeCallouts(asks, [], W, H);
  assert.ok(spots.size >= 5, `placed ${spots.size} of 6`);
  sound(asks, spots);
});
