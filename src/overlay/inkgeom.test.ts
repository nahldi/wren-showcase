                                                                                                    
  
                                               
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./inkgeom');
const { ellipseLen, clearEnd } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;

                                                                               
function walked(a: number, b: number) {
  let s = 0;
  let px = a;
  let py = 0;
  for (let i = 1; i <= 20000; i++) {
    const t = (i / 20000) * Math.PI * 2;
    const x = a * Math.cos(t);
    const y = b * Math.sin(t);
    s += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return s;
}

test('a flat ellipse is revealed all the way round, a circle too', () => {
                                                                                                  
  for (const [a, b] of [[150, 23], [33, 9], [20, 20], [60, 4]]) {
    const real = walked(a, b);
    const len = ellipseLen(a, b);
    assert.ok(len >= real, `${a}x${b}: dash ${len.toFixed(1)} covers ${real.toFixed(1)}`);
    assert.ok(len <= real * 1.05, `${a}x${b}: dash ${len.toFixed(1)} not far over ${real.toFixed(1)}`);
                                                  
  }
  assert.ok(Math.PI * (150 + 23) < walked(150, 23), 'the old length is short on the fuselage');
});

test('an arrow leaving a box that grew down starts under it again', () => {
                                                                                                     
  const grown = [{ g: { x: 396, y: 60, w: 50, h: 44 }, o: { x: 400, y: 60, w: 42, h: 26 } }];
  const [x, y] = clearEnd(421, 86, 421, 140, grown);
  assert.equal(x, 421);
  assert.ok(y >= 104 + 2 - 0.01 && y < 107, `starts at ${y}, under the grown foot at 104`);
                                                  
  assert.deepEqual(clearEnd(421, 140, 421, 86, grown), [421, 140]);
});

test('a line label slides along its line off a box it would sit on', async () => {
  const { lineLabelAt } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;
                                                                                                   

  const body = { x: 110, y: 150, w: 290, h: 58 };
  const fan = { x: 212, y: 196, w: 66, h: 34 };
  const at = lineLabelAt(245, 110, 245, 196, 34, [body, fan]);
  assert.equal(at.anchor, 'start');
  assert.ok(at.y - 11 >= 0 && at.y + 3 < body.y - 2, `label baseline ${at.y} clear above the fuselage`);
                                               
  assert.deepEqual(lineLabelAt(245, 110, 245, 196, 34, []), { x: 253, y: 157, anchor: 'start' });
                                             
  assert.deepEqual(lineLabelAt(100, 50, 200, 50, 40, []), { x: 150, y: 42, anchor: 'middle' });
});

test('a label on a line drawn inside a shape stays inside it, clear of the boxes under it', async () => {
  const { lineLabelAt } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;
                                                                                                         


  const body = { x: 53.2, y: 89.3, w: 425.6, h: 59.5, round: true };
  const fan = { x: 223.4, y: 141.4, w: 53.2, h: 44 };
  const duct = { x: 287.3, y: 141.4, w: 53.2, h: 44 };
  const boxes = [body, fan, duct];
  const at = lineLabelAt(266, 148.8, 266, 126.5, 17, boxes);
  const b = at.anchor === 'end' ? { x: at.x - 17, y: at.y - 11, w: 17, h: 14 } : { x: at.x, y: at.y - 11, w: 17, h: 14 };
  for (const o of [fan, duct]) {
    const clear = b.x + b.w <= o.x - 2 || b.x >= o.x + o.w + 2 || b.y + b.h <= o.y - 2 || b.y >= o.y + o.h + 2;
    assert.ok(clear, `label ${JSON.stringify(b)} clear of ${JSON.stringify(o)}`);
  }
  const cx = body.x + body.w / 2;
  const cy = body.y + body.h / 2;
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
    assert.ok(((x - cx) / (body.w / 2 - 2)) ** 2 + ((y - cy) / (body.h / 2 - 2)) ** 2 <= 1, `corner ${x},${y} inside the fuselage's curve`);
  }
});

test('a label inside a round shape goes to the side with room, not across its outline', async () => {
  const { lineLabelAt } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;
                                                                                                
                                                                                           
  assert.deepEqual(lineLabelAt(110, 20, 110, 40, 30, [{ x: 0, y: 0, w: 120, h: 60, round: true }]), { x: 102, y: 34, anchor: 'end' });
});

test('with no clear spot, a line label takes the one least covered, not the middle', async () => {
  const { lineLabelAt } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;
                                                                                                   
                                                                                                 
                                                                                                
                     
  const boxes = [{ x: 0, y: 0, w: 98, h: 100 }, { x: 104, y: 0, w: 6, h: 100 }, { x: 104, y: 30, w: 100, h: 40 }];
  const at = lineLabelAt(100, 0, 100, 100, 30, boxes);
  assert.deepEqual(at, { x: 108, y: 24, anchor: 'start' });
});

                                                                                                   
                                                           
function gap(b: { x: number; y: number; w: number; h: number }, o: { x: number; y: number; w: number; h: number; round?: boolean }) {
  const toBox = (px: number, py: number) => Math.hypot(Math.max(b.x - px, 0, px - (b.x + b.w)), Math.max(b.y - py, 0, py - (b.y + b.h)));
  if (!o.round) {
    const dx = Math.max(o.x - (b.x + b.w), 0, b.x - (o.x + o.w));
    const dy = Math.max(o.y - (b.y + b.h), 0, b.y - (o.y + o.h));
    return Math.hypot(dx, dy);
  }
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  if (((nx - cx) / (o.w / 2)) ** 2 + ((ny - cy) / (o.h / 2)) ** 2 <= 1) return 0;
  let d = Infinity;
  for (let i = 0; i < 20000; i++) {
    const t = (i / 20000) * Math.PI * 2;
    d = Math.min(d, toBox(cx + (o.w / 2) * Math.cos(t), cy + (o.h / 2) * Math.sin(t)));
  }
  return d;
}

test('a line label keeps 6 px of air from every shape it misses', async () => {
  const { lineLabelAt, lineLabelBox } = (await import(new URL('./inkgeom.ts', import.meta.url).href)) as Mod;
                                                                                                                                        


  const fuselage = { x: 74.5, y: 126.5, w: 383, h: 52.1, round: true };
  const engine = { x: 319.2, y: 148.8, w: 85.1, h: 44 };
  const fan = { x: 159.6, y: 96.7, w: 63.8, h: 29.8 };
  const jets = { x: 243.7, y: 193.4, w: 44.6, h: 44 };
  const shapes = [fuselage, engine, fan, jets];
  for (const [label, x1, y1, x2, y2, w] of [['Fan air', 191.5, 126.5, 191.5, 200.9, 34], ['Swivel nozzle', 372.4, 194.8, 372.4, 245.5, 66.4]] as const) {
    const b = lineLabelBox(lineLabelAt(x1, y1, x2, y2, w, shapes), w);
    for (const o of shapes) assert.ok(gap(b, o) >= 6, `${label} ${JSON.stringify(b)} is ${gap(b, o).toFixed(1)} px from ${JSON.stringify(o)}`);
  }
                                                                                                 
                                                               
  const over = { x: 100, y: 0, w: 60, h: 36.5 };
  const b = lineLabelBox(lineLabelAt(100, 0, 100, 100, 30, [over]), 30);
  assert.ok(gap(b, over) >= 6, `${JSON.stringify(b)} is ${gap(b, over).toFixed(1)} px under ${JSON.stringify(over)}`);
                                                                                                   
                                                                                                 
                           
  const squeeze = [{ x: 0, y: 0, w: 98, h: 100 }, { x: 139.5, y: 0, w: 40, h: 40 }, { x: 141, y: 40, w: 40, h: 60 }];
  assert.deepEqual(lineLabelAt(100, 0, 100, 100, 30, squeeze), { x: 108, y: 54, anchor: 'start' });
                                                                                     
  assert.deepEqual(lineLabelBox({ x: 199.5, y: 186.3, anchor: 'start' }, 34), { x: 199.5, y: 174.3, w: 34, h: 15 });
  assert.deepEqual(lineLabelBox({ x: 150, y: 42, anchor: 'middle' }, 40), { x: 130, y: 30, w: 40, h: 15 });
  assert.deepEqual(lineLabelBox({ x: 102, y: 34, anchor: 'end' }, 30), { x: 72, y: 22, w: 30, h: 15 });
});

test('an end the model put inside a box on purpose, or a box that did not grow, is left alone', () => {
  const grown = [{ g: { x: 396, y: 60, w: 50, h: 44 }, o: { x: 400, y: 60, w: 42, h: 26 } }];
  assert.deepEqual(clearEnd(421, 72, 421, 140, grown), [421, 72], 'inside the box as drawn');
  assert.deepEqual(clearEnd(300, 86, 300, 140, grown), [300, 86], 'nowhere near it');
  assert.deepEqual(clearEnd(421, 86, 421, 140, []), [421, 86], 'nothing grew');
});
