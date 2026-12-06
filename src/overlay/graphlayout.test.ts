                                                        
  
                                                                                          
                                                                                        
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./graphlayout');
const { layoutGraph, graphNeed, groupBox, MAX_NODES } = (await import(new URL('./graphlayout.ts', import.meta.url).href)) as Mod;

const CARD = { x: 0, y: 0, w: 600, h: 320 };
const chain = (n: number) => ({
  nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `Step ${i}` })),
  edges: Array.from({ length: n - 1 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
});
const overlaps = (a: any, b: any) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

test('a chain lays out one node per layer, in order, left to right on a wide card', () => {
  const { nodes, depth } = layoutGraph(chain(5).nodes, chain(5).edges, CARD);
  assert.equal(depth, 5);
  assert.equal(nodes.length, 5);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  for (let i = 1; i < 5; i++) {
    assert.equal(byId[`n${i}`].layer, i, `n${i} is in layer ${i}`);
    assert.ok(byId[`n${i}`].x > byId[`n${i - 1}`].x, 'each step is to the right of the last');
  }
});

test('nothing overlaps anything, chain or split', () => {
  const split = {
    nodes: [
      { id: 'open', label: 'Opened' },
      { id: 'review', label: 'Review' },
      { id: 'revise', label: 'Revise' },
      { id: 'merge', label: 'Merged' },
    ],
    edges: [
      { from: 'open', to: 'review' },
      { from: 'review', to: 'revise' },
      { from: 'review', to: 'merge' },
    ],
  };
  for (const g of [chain(5), chain(8), split]) {
    const { nodes } = layoutGraph(g.nodes, g.edges, CARD);
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++)
        assert.equal(overlaps(nodes[i], nodes[j]), false, `${nodes[i].id} overlaps ${nodes[j].id}`);
  }
});

test('every node stays inside a card big enough to hold them', () => {
                                                                                             
                                                                                              
                                                                     
  const WIDE = { x: 0, y: 0, w: 1000, h: 320 };
  const { nodes, fits } = layoutGraph(chain(8).nodes, chain(8).edges, WIDE);
  assert.equal(fits, true);
  for (const n of nodes) {
    assert.ok(n.x >= WIDE.x && n.y >= WIDE.y, `${n.id} starts inside`);
    assert.ok(n.x + n.w <= WIDE.x + WIDE.w + 0.01, `${n.id} ends inside horizontally`);
    assert.ok(n.y + n.h <= WIDE.y + WIDE.h + 0.01, `${n.id} ends inside vertically`);
  }
});

test('a card too small to hold its nodes says so, and still places them', () => {
                                                                                               
                                                                                                
                                                            
  const { nodes, fits } = layoutGraph(chain(8).nodes, chain(8).edges, CARD);
  assert.equal(fits, false);
  assert.equal(nodes.length, 8, 'it still draws them');
});

test('a split fans across the card and shares a layer', () => {
  const g = {
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
    edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }],
  };
  const { nodes, depth } = layoutGraph(g.nodes, g.edges, CARD);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  assert.equal(depth, 2);
  assert.equal(byId.b.layer, 1);
  assert.equal(byId.c.layer, 1);
  assert.notEqual(byId.b.y, byId.c.y, 'the two branches are not on top of each other');
});

test('an edge naming an id nothing declared is dropped and the card stands', () => {
  const { nodes, edges, dropped } = layoutGraph(
    [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    [{ from: 'a', to: 'b' }, { from: 'a', to: 'ghost' }],
    CARD,
  );
  assert.equal(nodes.length, 2, 'the card still stands');
  assert.equal(edges.length, 1);
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0].to, 'ghost');
});

test('a ninth node is dropped, not squeezed, and the first eight keep their places', () => {
  const g = chain(12);
  const { nodes } = layoutGraph(g.nodes, g.edges, CARD);
  assert.equal(nodes.length, MAX_NODES);
  assert.equal(nodes[0].id, 'n0', 'declaration order decides who stays');
  assert.ok(!nodes.some((n) => n.id === 'n8'), 'the ninth is gone');
});

test('a duplicate id is ignored rather than drawn twice', () => {
  const { nodes } = layoutGraph(
    [{ id: 'a', label: 'First' }, { id: 'a', label: 'Second' }],
    [],
    CARD,
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].label, 'First');
});

test('a tall card runs the flow downwards instead', () => {
  const tall = { x: 0, y: 0, w: 260, h: 620 };
  const { nodes } = layoutGraph(chain(4).nodes, chain(4).edges, tall);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  assert.ok(byId.n3.y > byId.n0.y, 'later steps are further down');
  assert.equal(byId.n0.x, byId.n3.x, 'and in the same column');
});

test('a cycle terminates instead of looping forever', () => {
  const { nodes } = layoutGraph(
    [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }],
    CARD,
  );
  assert.equal(nodes.length, 2);
});

test('a group outlines its members and ignores names it does not have', () => {
  const { nodes } = layoutGraph(chain(4).nodes, chain(4).edges, CARD);
  const b = groupBox(['n1', 'n2'], nodes);
  assert.ok(b, 'a group of real members has a box');
  const n1 = nodes.find((n) => n.id === 'n1')!;
  assert.ok(b!.x <= n1.x && b!.y <= n1.y, 'it contains its members');
  assert.equal(groupBox(['nope'], nodes), null, 'a group naming nothing placed has no box');
});

test('an empty card is empty, not a crash', () => {
  const { nodes, depth } = layoutGraph([], [], CARD);
  assert.equal(nodes.length, 0);
  assert.equal(depth, 0);
});

                                                                                                
                                                                                                  
const gitPush = {
  nodes: [
    { id: 'rej', label: 'git push rejected' },
    { id: 'fetch', label: 'git fetch' },
    { id: 'merge', label: 'Merge remote changes' },
    { id: 'rebase', label: 'Rebase local commits' },
    { id: 'fix', label: 'Resolve conflicts if needed' },
    { id: 'push', label: 'git push' },
  ],
  edges: [
    { from: 'rej', to: 'fetch' },
    { from: 'fetch', to: 'merge' },
    { from: 'fetch', to: 'rebase' },
    { from: 'merge', to: 'fix' },
    { from: 'rebase', to: 'fix' },
    { from: 'fix', to: 'push' },
  ],
};

test('the card that was drawn wrong: it does not fit the 560 px card it was given', () => {
  const tight = { x: 0, y: 0, w: 532, h: 319 };
  const laid = layoutGraph(gitPush.nodes, gitPush.edges, tight);
  assert.equal(laid.fits, false, 'the layout says so rather than pretending');
  const over = laid.nodes.filter((n) => n.x + n.w > tight.w);
  assert.ok(over.length > 0, 'and nodes really do leave the card, which is what was photographed');
});

test('graphNeed asks for a box the same graph fits in, with its gutters intact', () => {
  const need = graphNeed(gitPush.nodes, gitPush.edges);
  assert.ok(need.w > 532, `a five layer flow needs more than the 532 it was given, got ${need.w}`);
  const roomy = { x: 0, y: 0, w: need.w, h: need.h };
  const laid = layoutGraph(gitPush.nodes, gitPush.edges, roomy);
  assert.equal(laid.fits, true, 'the size it asked for is a size it fits in');
  for (const n of laid.nodes) {
    assert.ok(n.x >= roomy.x && n.x + n.w <= roomy.x + roomy.w, `${n.id} stays inside across the width`);
    assert.ok(n.y >= roomy.y && n.y + n.h <= roomy.y + roomy.h, `${n.id} stays inside down the height`);
  }
});

test('in the box it asked for, boxes in the same chain do not touch, so an arrow has room', () => {
  const need = graphNeed(gitPush.nodes, gitPush.edges);
  const { nodes } = layoutGraph(gitPush.nodes, gitPush.edges, { x: 0, y: 0, w: need.w, h: need.h });
  const rej = nodes.find((n) => n.id === 'rej')!;
  const fetch = nodes.find((n) => n.id === 'fetch')!;
  assert.ok(fetch.x > rej.x + rej.w, 'consecutive layers are separated, not flush');
  for (const a of nodes) for (const b of nodes) if (a.id !== b.id) assert.ok(!overlaps(a, b), `${a.id} and ${b.id} do not overlap`);
});

test('graphNeed on nothing is nothing, not a crash or an infinity', () => {
  assert.deepEqual(graphNeed([], []), { w: 0, h: 0 });
});

                                                                                                 
                                                                                                
                                   
test('the gap along the flow fits an arrow, not just its head', () => {
  const { nodes } = chainIn(3);
  const a = nodes.find((n) => n.id === 'n0')!;
  const b = nodes.find((n) => n.id === 'n1')!;
  const gap = b.x - (a.x + a.w);
                                                                                              
                                                                                               
  assert.ok(gap >= 33, `consecutive layers are ${gap} px apart, which must fit an 11 px head and a shaft`);
});

                                                                               
test('G5: an arrow between consecutive steps is at least 48 px', () => {
  const { nodes } = chainIn(3);
  const a = nodes.find((n) => n.id === 'n0')!;
  const b = nodes.find((n) => n.id === 'n1')!;
  assert.ok(b.x - (a.x + a.w) >= 48, `consecutive layers are ${b.x - (a.x + a.w)} px apart; the spec's minimum arrow is 48`);
});

test('an edge label widens the gap it is drawn in, rather than being drawn under a node', () => {
  const plain = graphNeed(chain(3).nodes, chain(3).edges);
  const labelled = graphNeed(chain(3).nodes, [
    { from: 'n0', to: 'n1', label: 'only when the remote moved' },
    { from: 'n1', to: 'n2' },
  ]);
  assert.ok(labelled.w > plain.w, `a labelled edge asks for more room: ${labelled.w} against ${plain.w}`);
  const { nodes } = layoutGraph(
    chain(3).nodes,
    [{ from: 'n0', to: 'n1', label: 'only when the remote moved' }, { from: 'n1', to: 'n2' }],
    { x: 0, y: 0, w: labelled.w, h: labelled.h },
  );
  const a = nodes.find((n) => n.id === 'n0')!;
  const b = nodes.find((n) => n.id === 'n1')!;
  const gap = b.x - (a.x + a.w);
  assert.ok(gap >= 'only when the remote moved'.length * 6.5, `the gap ${gap} holds the label it has to draw`);
});

function chainIn(n: number) {
  const c = chain(n);
  const need = graphNeed(c.nodes, c.edges);
  return layoutGraph(c.nodes, c.edges, { x: 0, y: 0, w: need.w, h: need.h });
}

                                                                                                               





const { chooseFlow, flowFromPlaced, edgeOfBox, ROW_MAX } = (await import(new URL('./graphlayout.ts', import.meta.url).href)) as Mod;

                                                                                                
                                                                                            
const penNode = (label: string, step?: number) => {
  const room = 200 - 24 - (step ? 18 : 0);
  const want = label.length * 7;
  const lines = want > room ? 2 : 1;
  const raw = lines === 2 ? 200 : 24 + (step ? 18 : 0) + want;
  return { w: Math.min(200, Math.max(96, Math.ceil(raw / 4) * 4)), h: lines === 2 ? 64 : 44 };
};
const penTag = (label: string) => Math.min(label.length, 28) * 6.6 + 18;

                                                                                            
const hwinfoPlaced: any[] = [
  { kind: 'shape', id: 's1', shape: 'rect', x: 4, y: 26, w: 16, h: 10, label: 'Task Scheduler' },
  { kind: 'shape', id: 's2', shape: 'rect', x: 23, y: 26, w: 18, h: 10, label: 'Blocked by Windows' },
  { kind: 'shape', id: 's3', shape: 'rect', x: 44, y: 26, w: 16, h: 10, label: 'Shell launcher' },
  { kind: 'shape', id: 's4', shape: 'rect', x: 63, y: 26, w: 15, h: 10, label: 'HWiNFO runs' },
  { kind: 'shape', id: 's5', shape: 'rect', x: 81, y: 26, w: 16, h: 10, label: 'You click Start' },
  { kind: 'line', id: 'l1', x1: 20, y1: 31, x2: 23, y2: 31, label: 'admin plus uiAccess', arrow: true },
  { kind: 'line', id: 'l2', x1: 41, y1: 31, x2: 44, y2: 31, label: '', arrow: true },
  { kind: 'line', id: 'l3', x1: 60, y1: 31, x2: 63, y2: 31, label: '', arrow: true },
  { kind: 'line', id: 'l4', x1: 78, y1: 31, x2: 81, y2: 31, label: '', arrow: true },
];

                                                                                        
const crosses = (p: { x1: number; y1: number; x2: number; y2: number }, b: { x: number; y: number; w: number; h: number }) => {
  for (let i = 0; i <= 200; i++) {
    const x = p.x1 + ((p.x2 - p.x1) * i) / 200;
    const y = p.y1 + ((p.y2 - p.y1) * i) / 200;
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true;
  }
  return false;
};

   
                                                                               
   
function assertClean(laid: ReturnType<typeof layoutGraph>, box: { x: number; y: number; w: number; h: number }, what: string) {
  assert.equal(laid.fits, true, `${what}: it fits the box it asked for`);
  for (const n of laid.nodes) {
                                                                                        
    assert.ok(n.w >= Math.min(200, n.label.length * 7 + 24) || n.h === 64, `${what}: "${n.label}" fits its ${n.w} px box`);
    assert.ok(n.x >= box.x - 0.5 && n.x + n.w <= box.x + box.w + 0.5 && n.y >= box.y - 0.5 && n.y + n.h <= box.y + box.h + 0.5, `${what}: ${n.id} inside the card`);
  }
  for (let i = 0; i < laid.nodes.length; i++)
    for (let j = i + 1; j < laid.nodes.length; j++) assert.ok(!overlaps(laid.nodes[i], laid.nodes[j]), `${what}: ${laid.nodes[i].id} and ${laid.nodes[j].id} overlap`);
  for (const p of laid.paths) {
                                                                   
    const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
    assert.ok(len >= 24, `${what}: the arrow ${p.from} to ${p.to} is ${len.toFixed(1)} px, too short to read as an arrow`);
  }
  assert.equal(laid.labels.length, laid.edges.filter((e) => e.label).length, `${what}: every edge label is placed`);
  for (const l of laid.labels) {
    for (const n of laid.nodes) assert.ok(!overlaps(l.box, n), `${what}: "${l.text}" overlaps the box "${n.label}"`);
                                                                                                     
    for (const p of laid.paths) if (!(l.on && p === laid.paths[l.edge])) assert.ok(!crosses(p, l.box), `${what}: "${l.text}" sits on the arrow ${p.from} to ${p.to}`);
    for (const o of laid.labels) if (o !== l) assert.ok(!overlaps(l.box, o.box), `${what}: "${l.text}" overlaps "${o.text}"`);
    assert.ok(l.box.x >= box.x - 0.5 && l.box.x + l.box.w <= box.x + box.w + 0.5 && l.box.y >= box.y - 0.5, `${what}: "${l.text}" stays on the card`);
  }
}

test('HWiNFO: the placed card is recognised as a flow, with its edge label', () => {
  const flow = flowFromPlaced(hwinfoPlaced);
  assert.ok(flow, 'five labelled boxes joined by four lines is a flow');
  assert.deepEqual(flow!.nodes.map((n) => n.label), ['Task Scheduler', 'Blocked by Windows', 'Shell launcher', 'HWiNFO runs', 'You click Start']);
  assert.deepEqual(flow!.edges.map((e) => `${e.from}>${e.to}`), ['s1>s2', 's2>s3', 's3>s4', 's4>s5']);
  assert.equal(flow!.edges[0].label, 'admin plus uiAccess');
  assert.equal(flow!.edges[1].label, undefined, 'an empty label is no label');
});

test('HWiNFO: a stray mark or a loose line end keeps the card as the model placed it', () => {
  assert.equal(flowFromPlaced([...hwinfoPlaced, { kind: 'dot', id: 'd', x: 50, y: 80, label: '' }]), null);
  assert.equal(flowFromPlaced([...hwinfoPlaced, { kind: 'line', id: 'lx', x1: 50, y1: 80, x2: 60, y2: 90, label: '', arrow: false }]), null);
  assert.equal(flowFromPlaced(hwinfoPlaced.filter((m) => m.kind === 'shape')), null, 'boxes with no line are not a flow');
});

test('HWiNFO: a text mark beside a line becomes its label', () => {
  const withText = hwinfoPlaced.map((m) => (m.id === 'l1' ? { ...m, label: '' } : m)).concat([{ kind: 'text', id: 't1', x: 21, y: 27, text: 'admin plus uiAccess' } as any]);
  assert.equal(flowFromPlaced(withText)!.edges[0].label, 'admin plus uiAccess');
});

                                                                                                                                


const inputTarget = [
  { kind: 'shape', id: 'a', x: 2, y: 40, w: 22, h: 20, label: 'Input: photo' },
  { kind: 'shape', id: 'b', x: 38, y: 40, w: 22, h: 20, label: 'Network' },
  { kind: 'shape', id: 'c', x: 74, y: 40, w: 22, h: 20, label: 'Prediction: dog' },
  { kind: 'shape', id: 'd', x: 74, y: 78, w: 22, h: 20, label: 'Target: cat' },
  { kind: 'line', id: 'l1', x1: 24, y1: 50, x2: 38, y2: 50, label: 'feeds', arrow: true },
  { kind: 'line', id: 'l2', x1: 60, y1: 50, x2: 74, y2: 50, label: 'guesses', arrow: true },
  { kind: 'line', id: 'l3', x1: 85, y1: 78, x2: 85, y2: 60, label: 'error', arrow: true },
] as any[];

test('Input and target: a takeaway clear of the boxes is the card note, and the card stays a flow', () => {
  const before = flowFromPlaced(inputTarget);
  assert.ok(before, 'four labelled boxes and three lines are a flow');
  const after = flowFromPlaced([...inputTarget, { kind: 'text', id: 't', x: 40, y: 12, text: 'Weights change to shrink the error' }]);
  assert.ok(after, 'the takeaway arriving does not stop it being a flow');
  assert.deepEqual(after!.notes, [{ id: 't', text: 'Weights change to shrink the error', where: 'above' }]);
  assert.deepEqual(after!.edges.map((e) => e.label), ['feeds', 'guesses', 'error']);
  const below = flowFromPlaced([...inputTarget, { kind: 'text', id: 't2', x: 10, y: 99.5, text: 'Lift equals weight' }]);
  assert.equal(below!.notes[0].where, 'below');
});

                                                                                                                      


test('Web page to browser: a request and its reply lay out clean, side by side', () => {
  const placedCard = [
    { kind: 'shape', id: 'br', x: 2, y: 45, w: 24, h: 24, label: 'Your browser' },
    { kind: 'shape', id: 'dns', x: 38, y: 5, w: 24, h: 20, label: 'DNS lookup' },
    { kind: 'shape', id: 'srv', x: 74, y: 45, w: 24, h: 24, label: 'Web server' },
    { kind: 'line', id: 'l1', x1: 14, y1: 45, x2: 44, y2: 25, label: '1 find address', arrow: true },
    { kind: 'line', id: 'l2', x1: 26, y1: 52, x2: 74, y2: 52, label: '2 request page', arrow: true },
    { kind: 'line', id: 'l3', x1: 74, y1: 62, x2: 26, y2: 62, label: '3 HTML, CSS, images', arrow: true },
    { kind: 'text', id: 't', x: 14, y: 85, text: '4 browser draws the page' },
  ] as any[];
  const flow = flowFromPlaced(placedCard)!;
  assert.ok(flow, 'still a flow, with its takeaway as the note');
  assert.equal(flow.notes[0].where, 'below');
  for (const dir of ['row', 'column'] as const) {
    const need = graphNeed(flow.nodes, flow.edges, penNode, penTag, dir);
    const laid = layoutGraph(flow.nodes, flow.edges, { x: 0, y: 0, w: need.w, h: need.h }, penNode, penTag, dir);
    assert.ok(laid.depth <= 2, `${dir}: two layers, not ${laid.depth}`);
    for (const n of laid.nodes) for (const m of laid.nodes) if (n !== m) assert.ok(!overlaps(n, m), `${dir}: ${n.id} and ${m.id} overlap`);
    for (const l of laid.labels) for (const n of laid.nodes) assert.ok(!overlaps(l.box, n), `${dir}: label "${l.text}" is on ${n.id}`);
    const [req, rep] = [laid.paths[1], laid.paths[2]];
    const apart = Math.hypot((req.x1 + req.x2) / 2 - (rep.x1 + rep.x2) / 2, (req.y1 + req.y2) / 2 - (rep.y1 + rep.y2) / 2);
    assert.ok(apart >= 11, `${dir}: the request and its reply are ${apart.toFixed(1)} px apart, drawn on top of each other`);
  }
});

                                                                                                       

test('a training loop lays out clean and its way back runs round the boxes, not through them', () => {
  const nodes = [
    { id: 'in', label: 'Input (photo)' },
    { id: 'net', label: 'Network' },
    { id: 'pred', label: 'Prediction' },
    { id: 'tgt', label: 'Target: "cat"' },
    { id: 'gap', label: 'Gap' },
  ];
  const edges = [
    { from: 'in', to: 'net', label: 'feeds' },
    { from: 'net', to: 'pred' },
    { from: 'pred', to: 'gap', label: 'compare' },
    { from: 'tgt', to: 'gap', label: 'compare' },
    { from: 'gap', to: 'net', label: 'adjust weights' },
  ];
  for (const dir of ['row', 'column'] as const) {
    const need = graphNeed(nodes, edges, penNode, penTag, dir);
    const laid = layoutGraph(nodes, edges, { x: 0, y: 0, w: need.w, h: need.h }, penNode, penTag, dir);
    assert.equal(laid.depth, 4, `${dir}: in, net, pred, gap in a line`);
    for (const n of laid.nodes) for (const m of laid.nodes) if (n !== m) assert.ok(!overlaps(n, m), `${dir}: ${n.id} and ${m.id} overlap`);
    for (const l of laid.labels) for (const n of laid.nodes) assert.ok(!overlaps(l.box, n), `${dir}: label "${l.text}" is on ${n.id}`);
    const back = laid.paths[4] as any;
    assert.ok(back.bend, `${dir}: the edge back to the network is bent round the flow`);
                                                                                        
    for (let t = 0.08; t < 0.92; t += 0.04) {
      const x = (1 - t) * (1 - t) * back.x1 + 2 * (1 - t) * t * back.bend.x + t * t * back.x2;
      const y = (1 - t) * (1 - t) * back.y1 + 2 * (1 - t) * t * back.bend.y + t * t * back.y2;
      for (const n of laid.nodes) if (n.id !== 'gap' && n.id !== 'net') assert.ok(!(x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.h), `${dir}: the way back runs through ${n.id}`);
    }
  }
});

                                                                                                                                  


test('What HWiNFO64 reads: a text under a box is that box caption, and the card is a flow', () => {
  const card = [
    { kind: 'shape', id: 'hw', x: 2, y: 34, w: 26, h: 38, label: 'Your hardware' },
    { kind: 'shape', id: 'app', shape: 'ellipse', x: 39, y: 34, w: 24, h: 38, label: 'HWiNFO64' },
    { kind: 'shape', id: 'out', x: 70, y: 34, w: 26, h: 38, label: 'Live readout' },
    { kind: 'line', id: 'l1', x1: 28, y1: 53, x2: 39, y2: 53, label: 'reads', arrow: true },
    { kind: 'line', id: 'l2', x1: 63, y1: 53, x2: 70, y2: 53, label: 'shows', arrow: true },
    { kind: 'text', id: 't1', x: 14, y: 80, text: 'CPU, GPU, RAM, drives, fans' },
    { kind: 'text', id: 't2', x: 82, y: 80, text: 'temps, clocks, voltages, loads' },
  ] as any[];
  const flow = flowFromPlaced(card);
  assert.ok(flow, 'boxes, lines and a caption under two of the boxes are a flow');
  assert.deepEqual(flow!.captions.map((c) => `${c.nodeId}:${c.text}`), ['hw:CPU, GPU, RAM, drives, fans', 'out:temps, clocks, voltages, loads']);
  assert.equal(flow!.notes.length, 0);
});

                                                                                                                                               


test('A Steps grid with a result per row is rows, not a flow, so it stays placed', () => {
  const row = (n: number, y: number, what: string, result?: string) => [
    { kind: 'shape', id: `n${n}`, shape: 'ellipse', x: 4, y, w: 8, h: 12, label: String(n) },
    { kind: 'shape', id: `s${n}`, shape: 'rect', x: 16, y, w: 44, h: 12, label: what },
    ...(result
      ? [
          { kind: 'line', id: `l${n}`, x1: 62, y1: y + 6, x2: 72, y2: y + 6, label: '', arrow: true },
          { kind: 'shape', id: `r${n}`, shape: 'rect', x: 74, y, w: 22, h: 12, label: result },
        ]
      : []),
  ];
  const pi = [...row(1, 10, 'Power off Pi'), ...row(2, 30, 'Lift port latch', 'Latch up'), ...row(3, 50, 'Insert ribbon', 'Contacts in')] as any[];
  assert.equal(flowFromPlaced(pi), null, 'the Pi 5 card');
  const full = [...row(1, 10, 'Open the case', 'Lid off'), ...row(2, 30, 'Seat the card', 'Click'), ...row(3, 50, 'Close it', 'Done')] as any[];
  assert.equal(flowFromPlaced(full), null, 'every row with a result');
                                                                                      
  assert.ok(flowFromPlaced(hwinfoPlaced));
});

test('Input and target: two texts over the boxes are column heads, so the card stays placed', () => {
  const heads = [...inputTarget, { kind: 'text', id: 'h1', x: 2, y: 20, text: 'Input side' }, { kind: 'text', id: 'h2', x: 74, y: 20, text: 'Result side' }];
  assert.equal(flowFromPlaced(heads), null);
                                                               
  const beside = [...inputTarget, { kind: 'text', id: 'm', x: 50, y: 85, text: 'beside the boxes' }];
  assert.equal(flowFromPlaced(beside), null, 'a text level with the boxes and far from a line is placed');
});

test('Input and target: the second source sits one layer before what it feeds', async () => {
  const flow = flowFromPlaced(inputTarget)!;
  const laid = layoutGraph(flow.nodes, flow.edges, { x: 0, y: 0, w: 900, h: 400 }, penNode, penTag, 'row');
  const byId = Object.fromEntries(laid.nodes.map((n) => [n.id, n]));
  assert.equal(byId.a.layer, 0);
  assert.equal(byId.b.layer, 1);
  assert.equal(byId.d.layer, 1, 'Target is beside Network, not stacked under Input');
  assert.equal(byId.c.layer, 2);
  for (const n of laid.nodes) for (const m of laid.nodes) if (n !== m) assert.ok(!overlaps(n, m), `${n.id} and ${m.id} overlap`);
  const { sinkIds } = (await import(new URL('./graphlayout.ts', import.meta.url).href)) as Mod;
  assert.deepEqual([...sinkIds(flow.nodes, flow.edges)], ['c']);
  assert.deepEqual([...sinkIds(chain(4).nodes, chain(4).edges)], ['n3']);
});

                                                                                                         


test('Every sensor in one window: five labelled lines into one box keep their labels apart', () => {
  const nodes = [
    { id: 'cpu', label: 'CPU' },
    { id: 'gpu', label: 'GPU' },
    { id: 'mem', label: 'Memory' },
    { id: 'drv', label: 'Drives' },
    { id: 'mb', label: 'Motherboard and fans' },
    { id: 'hw', label: 'HWiNFO64' },
  ];
  const edges = [
    { from: 'cpu', to: 'hw', label: 'temp, clocks' },
    { from: 'gpu', to: 'hw', label: 'temp, VRAM' },
    { from: 'mem', to: 'hw', label: 'usage, timings' },
    { from: 'drv', to: 'hw', label: 'temp, health' },
    { from: 'mb', to: 'hw', label: 'fan speeds' },
  ];
                                                                            


  const built = edges.map((e, i) => ({ ...e, label: ['temps, power', 'temps, VRAM', 'usage, timings', 'SMART', 'RPM'][i] }));
  const grow = (b: { x: number; y: number; w: number; h: number }, d: number) => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 });
  for (const set of [edges, built])
    for (const dir of ['row', 'column'] as const) {
      const need = graphNeed(nodes, set, penNode, penTag, dir);
      const box = { x: 0, y: 0, w: need.w, h: need.h };
      const laid = layoutGraph(nodes, set, box, penNode, penTag, dir);
      assertClean(laid, box, `fan-in ${dir}`);
      if (dir === 'row')
        for (const l of laid.labels)
          for (const p of laid.paths) if (p !== laid.paths[l.edge]) assert.ok(!crosses(p, grow(l.box, 5)), `fan-in row: "${l.text}" is within 5 px of the line ${p.from} to ${p.to}`);
    }
});

test('HWiNFO: on a 1920 by 1080 screen it is laid out clean, and runs down the card rather than across it', () => {
  const flow = flowFromPlaced(hwinfoPlaced)!;
                                                                                              
                                                              
  const room = { w: 1920 * 0.8 - 28, h: 1080 * 0.6 - 28 - 30 };
  const choice = chooseFlow(flow.nodes, flow.edges, room, penNode, penTag);
  const row = graphNeed(flow.nodes, flow.edges, penNode, penTag, 'row');
  assert.ok(row.w > ROW_MAX, `as a row it would be a ${row.w} px strip`);
  assert.equal(choice.direction, 'column', 'so it turns into a column');
  const box = { x: 0, y: 0, w: choice.need.w, h: choice.need.h };
  const laid = layoutGraph(flow.nodes, flow.edges, box, penNode, penTag, choice.direction);
  assertClean(laid, box, 'HWiNFO column');
                                                                                            
                           
  const top = Math.min(...laid.nodes.map((n) => n.y));
  const bottom = Math.max(...laid.nodes.map((n) => n.y + n.h));
  assert.ok(top <= 15 && box.h - bottom <= 15, `the flow fills the card down its height: ${top} above, ${box.h - bottom} below`);
                                                                                     
  assert.ok(choice.need.w <= 460 && choice.need.h <= 480, `a compact card, ${choice.need.w} by ${choice.need.h}`);
});

test('HWiNFO: as a row, given the room, the labelled gap holds its label and nothing touches', () => {
  const flow = flowFromPlaced(hwinfoPlaced)!;
  const need = graphNeed(flow.nodes, flow.edges, penNode, penTag, 'row');
  const box = { x: 0, y: 0, w: need.w, h: need.h };
  const laid = layoutGraph(flow.nodes, flow.edges, box, penNode, penTag, 'row');
  assertClean(laid, box, 'HWiNFO row');
  const a = laid.nodes.find((n) => n.id === 's1')!;
  const b = laid.nodes.find((n) => n.id === 's2')!;
  const c = laid.nodes.find((n) => n.id === 's3')!;
  assert.ok(b.x - (a.x + a.w) >= penTag('admin plus uiAccess') + 12, 'the labelled gap is the label plus air');
                                                                                   
  assert.ok(c.x - (b.x + b.w) < 60, 'and an unlabelled gap is not padded to the widest label');
});

test('HWiNFO: in the 560 px card it was given, it does not become a cramped row', () => {
  const flow = flowFromPlaced(hwinfoPlaced)!;
  const choice = chooseFlow(flow.nodes, flow.edges, { w: 532, h: 600 }, penNode, penTag);
  assert.equal(choice.direction, 'column');
  const box = { x: 0, y: 0, w: Math.min(532, choice.need.w), h: choice.need.h };
  assertClean(layoutGraph(flow.nodes, flow.edges, box, penNode, penTag, 'column'), box, 'HWiNFO in 532');
});

test('labelled edges out of a split keep their labels clear of each other, both ways', () => {
  const edges = gitPush.edges.map((e) => (e.from === 'fetch' ? { ...e, label: e.to === 'merge' ? 'merge' : 'rebase' } : e));
  for (const dir of ['row', 'column'] as const) {
    const need = graphNeed(gitPush.nodes, edges, penNode, penTag, dir);
    const box = { x: 0, y: 0, w: need.w, h: need.h };
    assertClean(layoutGraph(gitPush.nodes, edges, box, penNode, penTag, dir), box, `git push ${dir}`);
  }
});

test('edgeOfBox lands on the outline, so a line never starts under its own node', () => {
  const a = { x: 0, y: 0, w: 100, h: 44 };
  const b = { x: 200, y: 0, w: 100, h: 44 };
  assert.deepEqual(edgeOfBox(a, b), [100, 22]);
  assert.deepEqual(edgeOfBox(b, a), [200, 22]);
});

test('G5: four steps on a card narrower than 560 px run top-down, even where a row would fit', () => {
  const short = ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id }));
  const edges = [
    { from: 'A', to: 'B' },
    { from: 'B', to: 'C' },
    { from: 'C', to: 'D' },
  ];
  assert.equal(chooseFlow(short, edges, { w: 540, h: 900 }).direction, 'column');
                                                       
  assert.equal(chooseFlow(short.slice(0, 3), edges.slice(0, 2), { w: 540, h: 900 }).direction, 'row');
});

                                                                                            


test('Input in, target checks the guess: no line runs through a caption, and the way back steps round it', () => {
  const nodes = [
    { id: 'in', label: 'Input' },
    { id: 'net', label: 'Network' },
    { id: 'pred', label: 'Prediction' },
    { id: 'tgt', label: 'Target' },
    { id: 'err', label: 'Error' },
  ];
  const edges = [
    { from: 'in', to: 'net' },
    { from: 'net', to: 'pred' },
    { from: 'pred', to: 'err', label: 'compare' },
    { from: 'tgt', to: 'err' },
    { from: 'err', to: 'net', label: 'adjust weights' },
  ];
  const texts: Record<string, string> = { in: 'like a photo', err: 'Target scores the guess, never enters' };
                                                                                         
  const cw = (t: string) => t.length * 6.2;
  const measure = (id: string, room: number) => {
    const t = texts[id];
    if (!t) return null;
    let lines = [t];
    if (Number.isFinite(room) && cw(t) > room) {
      const words = t.split(' ');
      let best = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' ');
        const b = words.slice(i).join(' ');
        if (Math.max(cw(a), cw(b)) < best) {
          best = Math.max(cw(a), cw(b));
          lines = [a, b];
        }
      }
    }
    return { lines, w: Math.max(...lines.map(cw)) };
  };
  const onCurve = (p: any, t: number) => [
    (1 - t) * (1 - t) * p.x1 + 2 * (1 - t) * t * p.bend.x + t * t * p.x2,
    (1 - t) * (1 - t) * p.y1 + 2 * (1 - t) * t * p.bend.y + t * t * p.y2,
  ];
  for (const dir of ['row', 'column'] as const) {
    const need = graphNeed(nodes, edges, penNode, penTag, dir, measure);
    const box = { x: 0, y: 0, w: need.w, h: need.h };
    const laid = layoutGraph(nodes, edges, box, penNode, penTag, dir, measure);
    assertClean(laid, box, `training loop ${dir}`);
    assert.equal(laid.captions.length, 2, `${dir}: both captions are laid out`);
    const back = laid.paths[4] as any;
    assert.ok(back.bend, `${dir}: the way back bows round the flow`);
    for (const c of laid.captions) {
      const what = `${dir}: the caption under "${c.nodeId}"`;
      const air = { x: c.box.x - 3, y: c.box.y - 3, w: c.box.w + 6, h: c.box.h + 6 };
      for (const n of laid.nodes) assert.ok(!overlaps(c.box, n), `${what} is on the box "${n.label}"`);
      for (const l of laid.labels) assert.ok(!overlaps(c.box, l.box), `${what} is on the label "${l.text}"`);
      for (const p of laid.paths) {
        if ((p as any).bend) {
          for (let t = 0; t <= 1; t += 0.01) {
            const [x, y] = onCurve(p, t);
            assert.ok(!(x > air.x && x < air.x + air.w && y > air.y && y < air.y + air.h), `${what} has the line ${p.from} to ${p.to} through it at ${x.toFixed(0)},${y.toFixed(0)}`);
          }
        } else assert.ok(!crosses(p, c.box), `${what} has the line ${p.from} to ${p.to} through it`);
      }
      assert.ok(c.box.x >= box.x - 0.5 && c.box.x + c.box.w <= box.x + box.w + 0.5 && c.box.y >= box.y - 0.5 && c.box.y + c.box.h <= box.y + box.h + 0.5, `${what} stays on the card`);
    }
  }
                                                                                                 
                                                         
  const chained = chain(3);
  const mid = (id: string) => (id === 'n1' ? { lines: ['the middle one'], w: 80 } : null);
  const need = graphNeed(chained.nodes, chained.edges, penNode, penTag, 'row', mid);
  const laid = layoutGraph(chained.nodes, chained.edges, { x: 0, y: 0, w: need.w, h: need.h }, penNode, penTag, 'row', mid);
  assert.equal(new Set(laid.nodes.map((n) => n.y)).size, 1, 'a row with one caption keeps its boxes on one line');
});
