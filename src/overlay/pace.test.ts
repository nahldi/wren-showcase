                                                 
                                                                                               
                                                                                 
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./pace');
const { Pacer, STEP_GAP, isStep } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;

type M = { kind: string; id: string; nodeId?: string; from?: string; to?: string };

                                                        
function rig() {
  let t = 0;
  const timers: { at: number; fn: () => void; dead: boolean }[] = [];
  const out: { id: string; at: number }[] = [];
  const p = new Pacer<M>(
    (m) => out.push({ id: m.id, at: t }),
    () => t,
    (fn, ms) => {
      const h = { at: t + ms, fn, dead: false };
      timers.push(h);
      return h;
    },
    (h) => {
      (h as { dead: boolean }).dead = true;
    },
  );
  const advance = (ms: number) => {
    const end = t + ms;
    for (;;) {
      const next = timers.filter((x) => !x.dead && x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      next.dead = true;
      t = next.at;
      next.fn();
    }
    t = end;
  };
  return { p, out, advance };
}

test('a burst of steps lands one every 500 ms, in order', () => {
  const { p, out, advance } = rig();
                                                                             
  const kinds: Record<string, string> = { sheet: 'sheet', close: 'sheetClose' };
  for (const id of ['sheet', 'a', 'b', 'c', 'close']) p.push({ kind: kinds[id] ?? 'node', id });
  assert.deepEqual(out.map((o) => o.id), ['sheet'], 'the first step goes at once');
  advance(2000);
  assert.deepEqual(out.map((o) => o.id), ['sheet', 'a', 'b', 'c', 'close']);
  assert.deepEqual(out.map((o) => o.at), [0, STEP_GAP, STEP_GAP * 2, STEP_GAP * 3, STEP_GAP * 3]);
});

test('an edge rides with the step before it and never draws before its boxes', () => {
  const { p, out, advance } = rig();
  p.push({ kind: 'node', id: 'a' });
  p.push({ kind: 'node', id: 'b' });
  p.push({ kind: 'edge', id: 'a-b' });
  assert.deepEqual(out.map((o) => o.id), ['a'], 'the edge waits behind b, its second box');
  advance(STEP_GAP);
  assert.deepEqual(out.map((o) => `${o.id}@${o.at}`), ['a@0', `b@${STEP_GAP}`, `a-b@${STEP_GAP}`]);
});

test('nodes first and edges after: each edge lands with the second of its boxes', () => {
  const { p, out, advance } = rig();
  p.push({ kind: 'sheet', id: 's' });
  for (const n of ['a', 'b', 'c']) p.push({ kind: 'node', id: n, nodeId: n } as M);
  p.push({ kind: 'edge', id: 'ab', from: 'a', to: 'b' } as M);
  p.push({ kind: 'edge', id: 'bc', from: 'b', to: 'c' } as M);
  assert.deepEqual(p.peek().map((m) => m.id), ['a', 'b', 'c', 'ab', 'bc'], 'peek shows what is coming, in order');
  p.push({ kind: 'sheetClose', id: 'x' });
  advance(3000);
  assert.deepEqual(
    out.map((o) => `${o.id}@${o.at}`),
    ['s@0', `a@${STEP_GAP}`, `b@${STEP_GAP * 2}`, `ab@${STEP_GAP * 2}`, `c@${STEP_GAP * 3}`, `bc@${STEP_GAP * 3}`, `x@${STEP_GAP * 3}`],
  );
  assert.equal(p.peek().length, 0);
});

test('an edge never jumps to a node of the next card', () => {
  const { p, out, advance } = rig();
  p.push({ kind: 'node', id: 'a', nodeId: 'a' } as M);
  p.push({ kind: 'node', id: 'b', nodeId: 'b' } as M);
  p.push({ kind: 'sheet', id: 's2' });
  p.push({ kind: 'edge', id: 'ab2', from: 'a', to: 'b' } as M);
  advance(STEP_GAP);
  assert.deepEqual(out.map((o) => o.id), ['a', 'b'], 'the second card has not opened, so its edge waits');
  advance(STEP_GAP);
  assert.deepEqual(out.map((o) => o.id), ['a', 'b', 's2', 'ab2']);
});

test('steps already far apart are not slowed', () => {
  const { p, out, advance } = rig();
  p.push({ kind: 'ring', id: 'r1' });
  advance(1200);
  p.push({ kind: 'ring', id: 'r2' });
  assert.deepEqual(out.map((o) => `${o.id}@${o.at}`), ['r1@0', 'r2@1200']);
});

test('a clear drops what is waiting and goes through at once', () => {
  const { p, out, advance } = rig();
  p.push({ kind: 'node', id: 'a' });
  p.push({ kind: 'node', id: 'b' });
  p.push({ kind: 'clear', id: 'x' });
  advance(2000);
  assert.deepEqual(out.map((o) => o.id), ['a', 'x'], 'b belonged to the cleared drawing');
  p.push({ kind: 'node', id: 'c' });
  assert.equal(out.at(-1)?.id, 'c', 'after a clear the next step is not held');
});

test('whenIdle waits for the queue to empty, and runs at once when it is', () => {
  const { p, advance } = rig();
  let ran = 0;
  p.whenIdle(() => ran++);
  assert.equal(ran, 1);
  p.push({ kind: 'node', id: 'a' });
  p.push({ kind: 'node', id: 'b' });
  p.whenIdle(() => ran++);
  assert.equal(ran, 1, 'b is still waiting');
  advance(STEP_GAP);
  assert.equal(ran, 2);
  p.push({ kind: 'node', id: 'c' });
  p.push({ kind: 'node', id: 'd' });
  p.whenIdle(() => ran++);
  p.flush();
  assert.equal(ran, 3, 'a flush empties the queue, so its waiters run');
});

                                                                                                        


test('a placed card: each line goes with the second of its boxes, and the takeaway is its own beat', () => {
  const { p, out, advance } = rig();
  const box = (id: string, x: number, y: number) => ({ kind: 'shape', id, x, y, w: 22, h: 20 }) as unknown as M;
  const line = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ kind: 'line', id, x1, y1, x2, y2 }) as unknown as M;
  p.push({ kind: 'sheet', id: 's' });
  p.push(box('a', 2, 40));
  p.push(box('b', 38, 40));
  p.push(box('c', 74, 40));
  p.push(box('d', 74, 78));
  p.push(line('ab', 24, 50, 38, 50));
  p.push(line('bc', 60, 50, 74, 50));
  p.push(line('dc', 85, 78, 85, 60));
  p.push(line('loose', 10, 5, 20, 5));
  p.push({ kind: 'text', id: 'take', text: 'Weights change to shrink the error' } as unknown as M);
  p.push({ kind: 'text', id: 'lbl', text: 'feeds' } as unknown as M);
  p.push({ kind: 'sheetClose', id: 'x' } as M);
  advance(5000);
  assert.deepEqual(out.map((o) => `${o.id}@${o.at}`).filter((s) => !s.startsWith('x@')), [
    's@0',
    `a@${STEP_GAP}`,
    `b@${STEP_GAP * 2}`,
    `ab@${STEP_GAP * 2}`,
    `c@${STEP_GAP * 3}`,
    `bc@${STEP_GAP * 3}`,
    `d@${STEP_GAP * 4}`,
    `dc@${STEP_GAP * 4}`,
    `loose@${STEP_GAP * 4}`,
    `take@${STEP_GAP * 5}`,
    `lbl@${STEP_GAP * 5}`,
  ]);
});

                                                                                                          

test('a placed card holds its first box for its first line, or for 1.5 s at most', async () => {
  const { DECIDE_MS, QUIET_MS } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;
  const box = (id: string, x: number) => ({ kind: 'shape', id, x, y: 40, w: 22, h: 20 }) as unknown as M;
  {
    const { p, out, advance } = rig();
    p.push({ kind: 'sheet', id: 's' });
    p.push(box('a', 2));
    p.push(box('b', 38));
    advance(900);
    assert.deepEqual(out.map((o) => o.id), ['s'], 'no box before the card has a line');
    p.push({ kind: 'line', id: 'ab', x1: 24, y1: 50, x2: 38, y2: 50 } as unknown as M);
    advance(QUIET_MS + 200);
    assert.deepEqual(out.map((o) => o.id), ['s', 'a', 'b', 'ab'].slice(0, out.length), 'the first box goes once a line is queued and the card is quiet');
    assert.equal(out[1]?.id, 'a');
    assert.ok(out[1].at >= 900 + QUIET_MS && out[1].at <= 900 + QUIET_MS + 120, `at ${out[1].at}`);
  }
  {
    const { p, out, advance } = rig();
    p.push({ kind: 'sheet', id: 's' });
    p.push(box('a', 2));
    advance(DECIDE_MS + 200);
    assert.equal(out[1]?.id, 'a', 'a card with no lines is not held past the limit');
    assert.ok(out[1].at <= DECIDE_MS + 120, `at ${out[1].at}`);
  }
  {
    const { p, out, advance } = rig();
    p.push({ kind: 'sheet', id: 's' });
    p.push(box('a', 2));
    p.push({ kind: 'sheetClose', id: 'c' });
    advance(600);
    assert.equal(out[1]?.id, 'a', 'a closed card is not held');
  }
});

                                                                                                                                


test('a card whose script streams in holds its first box until the script goes quiet, 3 s at most', async () => {
  const { QUIET_MS, HOLD_MS } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;
  {
    const { p, out, advance } = rig();
    p.push({ kind: 'sheet', id: 's' });
    const arrive: Array<[number, M]> = [
      [120, { kind: 'node', id: 'a', nodeId: 'a' }],
      [380, { kind: 'node', id: 'b', nodeId: 'b' }],
      [420, { kind: 'edge', id: 'ab', from: 'a', to: 'b' }],
      [700, { kind: 'node', id: 'c', nodeId: 'c' }],
      [990, { kind: 'node', id: 'd', nodeId: 'd' }],
      [1100, { kind: 'edge', id: 'cd', from: 'c', to: 'd' }],
    ];
    let now = 0;
    for (const [at, m] of arrive) {
      advance(at - now);
      now = at;
      p.push(m);
      assert.equal(out.length, 1, `nothing drawn while the script is still arriving (at ${at})`);
    }
    assert.deepEqual(p.peek().filter((m) => m.kind === 'node').map((m) => m.id), ['a', 'b', 'c', 'd'], 'the layout sees every box before the first is drawn');
    advance(QUIET_MS + 200);
    assert.equal(out[1]?.id, 'a');
    assert.ok(out[1].at >= 1100 + QUIET_MS && out[1].at <= 1100 + QUIET_MS + 120, `first box at ${out[1].at}`);
    advance(3000);
    assert.deepEqual(out.map((o) => o.id), ['s', 'a', 'b', 'ab', 'c', 'd', 'cd'], 'then the build rhythm, in order');
  }
  {
                                                             
    const { p, out, advance } = rig();
    p.push({ kind: 'sheet', id: 's' });
    for (let k = 0; k < 40; k++) {
      p.push({ kind: k % 2 ? 'edge' : 'node', id: `m${k}`, nodeId: `m${k}` } as M);
      advance(100);
    }
    assert.equal(out[1]?.id, 'm0');
    assert.ok(out[1].at >= HOLD_MS && out[1].at <= HOLD_MS + 120, `first box at ${out[1].at}`);
  }
});

test('a card reports once what let its first box go: its close, the quiet or the limit', async () => {
  const { QUIET_MS, HOLD_MS } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;
  type R = Parameters<NonNullable<InstanceType<Mod['Pacer']>['onFirstBox']>>[0];
  const play = (arrive: Array<[number, M]>, after = 4000) => {
    const { p, out, advance } = rig();
    const said: R[] = [];
    p.onFirstBox = (r) => said.push(r);
    let now = 0;
    for (const [at, m] of arrive) {
      advance(at - now);
      now = at;
      p.push(m);
    }
    advance(after);
    return { out, said };
  };
  const script: Array<[number, M]> = [
    [0, { kind: 'sheet', id: 's' }],
    [120, { kind: 'node', id: 'a', nodeId: 'a' }],
    [380, { kind: 'node', id: 'b', nodeId: 'b' }],
    [420, { kind: 'edge', id: 'ab', from: 'a', to: 'b' }],
  ];
  {
                                                                                        
                                                                                 
    const { out, said } = play([...script, [520, { kind: 'sheetClose', id: 'x' }]]);
    assert.equal(out[1]?.id, 'a');
    assert.equal(out[1].at, 520, 'the close lets the first box go at once');
    assert.ok(520 < 420 + QUIET_MS, 'sooner than the quiet would have');
    assert.deepEqual(said, [{ card: 1, ms: 520, why: 'closed', closedMs: 520, lastMs: 420 }]);
  }
  {
                                                 
    const { out, said } = play(script);
    assert.equal(out[1]?.at, 420 + QUIET_MS);
    assert.deepEqual(said, [{ card: 1, ms: 420 + QUIET_MS, why: 'quiet', closedMs: null, lastMs: 420 }]);
  }
  {
                                                                                              
    const { out, said } = play([
      [0, { kind: 'sheet', id: 's' }],
      [0, { kind: 'node', id: 'a', nodeId: 'a' }],
      [0, { kind: 'sheetClose', id: 'x' }],
    ]);
    assert.equal(out[1]?.at, STEP_GAP);
    assert.deepEqual(said, [{ card: 1, ms: STEP_GAP, why: 'closed', closedMs: 0, lastMs: 0 }]);
  }
  {
                                                                                          
    const arrive: Array<[number, M]> = [[0, { kind: 'sheet', id: 's' }]];
    for (let k = 0; k < 40; k++) arrive.push([k * 100, { kind: k % 2 ? 'edge' : 'node', id: `m${k}`, nodeId: `m${k}` } as M]);
    arrive.push([4000, { kind: 'sheetClose', id: 'x' }], [14000, { kind: 'sheet', id: 't' }], [14100, { kind: 'node', id: 'n', nodeId: 'n' }], [14200, { kind: 'sheetClose', id: 'y' }]);
    const { said } = play(arrive);
    assert.equal(said.length, 2, 'one report per card');
    assert.equal(said[0].why, 'hold');
    assert.ok(said[0].ms >= HOLD_MS && said[0].ms <= HOLD_MS + 120, `first box at ${said[0].ms}`);
    assert.equal(said[0].closedMs, null, 'the limit came before the close');
    assert.deepEqual(said[1], { card: 2, ms: STEP_GAP, why: 'closed', closedMs: 200, lastMs: 100 }, 'the close, then the rest of the step gap');
  }
});

test('a script that pauses after its first box does not send that box out alone', async () => {
  const { QUIET_MS } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;
                                                                                                                                                              


  const { p, out, advance } = rig();
  p.push({ kind: 'sheet', id: 's' });
  advance(1);
  p.push({ kind: 'node', id: 'hw', nodeId: 'hw' });
  advance(1019);
  assert.equal(out.length, 1, 'still held when CPU arrives 1020 ms in');
  let now = 1020;
  for (const n of ['cpu', 'gpu', 'mem', 'drv', 'fan']) {
    p.push({ kind: 'node', id: n, nodeId: n });
    p.push({ kind: 'edge', id: `${n}-hw`, from: n, to: 'hw' });
    advance(60);
    now += 60;
  }
  assert.equal(out.length, 1, 'nothing drawn while the sources arrive');
  assert.equal(p.peek().filter((m) => m.kind === 'node').length, 6, 'the layout sees all six boxes before the first is drawn');
  p.push({ kind: 'sheetClose', id: 'x' });
  assert.equal(out[1]?.id, 'hw', 'the close lets it go at once');
  assert.ok(now < 1 + 1020 + QUIET_MS, 'before the quiet would have');
});

test("a card's callouts wait for its close, so the renderer places them all together", async () => {
  const { CALLOUT_QUIET } = (await import(new URL('./pace.ts', import.meta.url).href)) as Mod;
                                                                                     
                                                                                                     
  const parts = (p: ReturnType<typeof rig>['p'], advance: (ms: number) => void) => {
    p.push({ kind: 'sheet', id: 's' });
    p.push({ kind: 'shape', id: 'board' });
    advance(5000);
  };
  {
    const { p, out, advance } = rig();
    parts(p, advance);
    assert.deepEqual(out.map((o) => o.id), ['s', 'board'], 'the parts are out');
    const t0 = out[1].at;
    for (const id of ['c1', 'c2', 'c3']) {
      p.push({ kind: 'sheetCallout', id });
      advance(2);
    }
    assert.equal(out.length, 2, 'no callout out before the close');
    assert.deepEqual(p.peek().map((m) => m.id), ['c1', 'c2', 'c3'], 'the renderer sees all three');
    p.push({ kind: 'sheetClose', id: 'x' });
    assert.equal(out[2]?.id, 'c1', 'the close lets the first go at once');
    assert.ok(out[2].at > t0 + STEP_GAP, 'its step gap long passed');
    advance(2000);
    assert.deepEqual(out.map((o) => o.id), ['s', 'board', 'c1', 'c2', 'c3', 'x'], 'then one a step, the close with the last');
    assert.deepEqual(out.slice(3, 5).map((o) => o.at - out[2].at), [STEP_GAP, STEP_GAP * 2]);
  }
  {
                                                   
    const { p, out, advance } = rig();
    parts(p, advance);
                                                                 
    p.push({ kind: 'sheetCallout', id: 'c1' });
    advance(CALLOUT_QUIET - 1);
    assert.equal(out.length, 2, 'held through the quiet');
    advance(1);
    assert.equal(out[2]?.id, 'c1', 'out when the quiet ends');
    assert.equal(out[2].at, 5000 + CALLOUT_QUIET);
  }
  {
                                                                                             
    const { p, out, advance } = rig();
    parts(p, advance);
    p.push({ kind: 'sheetClose', id: 'x' });
    advance(1000);
    p.push({ kind: 'sheetCallout', id: 'late' });
    assert.equal(out[out.length - 1].id, 'late', 'out at once');
  }
});

test('what is a step and what joins one', () => {
  for (const k of ['sheet', 'node', 'shape', 'ring', 'frame', 'arrow', 'point', 'graph']) assert.equal(isStep(k), true, k);
  for (const k of ['edge', 'line', 'text', 'caption', 'num', 'miss', 'sheetClose', 'clear']) assert.equal(isStep(k), false, k);
});
