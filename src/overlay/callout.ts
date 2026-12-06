                                                                                                                                                                                                                                         
  
                                                                                                                  









export type Box = { x: number; y: number; w: number; h: number };
export type Pt = { x: number; y: number };
export type CalloutAsk = { id: string; x: number; y: number; w: number };
                                                                                                 
                                               
export type CalloutSpot = { id: string; pill: Box; from: Pt; to: Pt; side: 'left' | 'right' | 'above' | 'below' };

                                                                               
export const CALLOUT_H = 24;
                                                                                                
                           
const KEEP = 20;
                                                                 
const MARGIN = 8;
                                  
const PILL_GAP = 6;
                                                                                         
const LENGTHS = [64, 96, 136];
                                                                                               
                                          
const ANGLES = [-35, 35, 145, 215, 0, 180, -70, 70, 110, 250];

function rad(d: number): number {
  return (d * Math.PI) / 180;
}

                                                      
function turn(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlapArea(a: Box, b: Box): number {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

function inflate(b: Box, d: number): Box {
  return { x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 };
}

                                                   
function distTo(p: Pt, b: Box): number {
  return Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)));
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

                                                          
export function segmentsCross(a1: Pt, a2: Pt, b1: Pt, b2: Pt): boolean {
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

                                                                    
function segmentHitsBox(a: Pt, b: Pt, r: Box): boolean {
  const inside = (p: Pt) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
  if (inside(a) || inside(b)) return true;
  const c = [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
  return c.some((p, i) => segmentsCross(a, b, p, c[(i + 1) % 4]));
}

                                                                                              
                                                                                                 
           
function pillAt(e: Pt, t: number, w: number, h: number): { pill: Box; from: Pt; side: CalloutSpot['side'] } {
  const c = Math.cos(t);
  if (c >= 0.34) return { pill: { x: e.x, y: e.y - h / 2, w, h }, from: { x: e.x, y: e.y }, side: 'right' };
  if (c <= -0.34) return { pill: { x: e.x - w, y: e.y - h / 2, w, h }, from: { x: e.x, y: e.y }, side: 'left' };
  if (Math.sin(t) > 0) return { pill: { x: e.x - w / 2, y: e.y, w, h }, from: { x: e.x, y: e.y }, side: 'below' };
  return { pill: { x: e.x - w / 2, y: e.y - h, w, h }, from: { x: e.x, y: e.y }, side: 'above' };
}

                                                                 
type Try = { pill: Box; from: Pt; side: CalloutSpot['side'] };

                                                                                               
                                                                                                   
                                                                                            
                                                                                            
                                                                                           
                        
export type PlaceOpts = {
  lengths?: number[];
  margin?: number;
  fixed?: CalloutSpot[];
  lead?: (from: Pt, to: Pt) => number;
  more?: (p: Pt, w: number, h: number) => Try[];
  rank?: (pill: Box, p: Pt) => 0 | 1 | null;
  snap?: boolean;
};

                                                                                                   
                                                                                                  
                                                                                                 
                                                                                                
                                                   
const RANK_COST = 10000;
const MISSING_COST = 100000;

                                                                                              
type Plan = { spots: Map<string, CalloutSpot>; costs: Map<string, number>; total: number; pills: Box[]; leaders: Array<[Pt, Pt]> };

                                                                                               
                                                                                        
function fits(s: CalloutSpot, pills: Box[], leaders: Array<[Pt, Pt]>): boolean {
  return (
    !pills.some((q) => overlaps(s.pill, inflate(q, PILL_GAP))) &&
    !leaders.some(([a, b]) => segmentsCross(s.to, s.from, a, b)) &&
    !pills.some((q) => segmentHitsBox(s.to, s.from, q)) &&
    !leaders.some(([a, b]) => segmentHitsBox(a, b, s.pill))
  );
}

                                   
function grow(plan: Plan, id: string, spot: CalloutSpot, cost: number): Plan {
  return {
    spots: new Map(plan.spots).set(id, spot),
    costs: new Map(plan.costs).set(id, cost),
    total: plan.total + cost,
    pills: [...plan.pills, spot.pill],
    leaders: [...plan.leaders, [spot.to, spot.from]],
  };
}

                                                                                                
                                                                                        
  
                                                                                                
                                                                                                    
                                                                                                 
                                                                                             
                                                                                           
function placeBeam(
  asks: CalloutAsk[],
  obstacles: Box[],
  vw: number,
  vh: number,
  h: number,
  under: (pill: Box) => number,
  opts: PlaceOpts,
  width = 1,
  keep = 1,
): Plan {
  const lengths = opts.lengths?.length ? opts.lengths : LENGTHS;
  const margin = opts.margin ?? MARGIN;
  const fixed = opts.fixed ?? [];
  const lead = opts.lead ?? (() => 0);
                                                                                              
                                               
  const points: Pt[] = [...asks.map((a) => ({ x: a.x, y: a.y })), ...fixed.map((f) => f.to)];
  const mid = points.length
    ? { x: points.reduce((a, c) => a + c.x, 0) / points.length, y: points.reduce((a, c) => a + c.y, 0) / points.length }
    : { x: vw / 2, y: vh / 2 };
                                                                                                 
                                                                                            
  const tries = asks.map((ask) => spotsFor(ask));
  function spotsFor(ask: CalloutAsk): Array<{ spot: CalloutSpot; cost: number }> {
    const p = { x: ask.x, y: ask.y };
                                                                                                  
                                                                             
    let ox = p.x - mid.x;
    let oy = p.y - mid.y;
    if (Math.hypot(ox, oy) < 24) {
      ox = p.x - vw / 2;
      oy = p.y - vh / 2;
    }
    if (Math.hypot(ox, oy) < 1) {
      ox = 1;
      oy = -1;
    }
    const outward = Math.atan2(oy, ox);
    const out: Array<{ spot: CalloutSpot; cost: number }> = [];
    const raw: Try[] = [];
    for (const len of lengths) for (const deg of ANGLES) {
      const t = rad(deg);
      raw.push(pillAt({ x: p.x + Math.cos(t) * len, y: p.y + Math.sin(t) * len }, t, ask.w, h));
    }
    if (opts.more) raw.push(...opts.more(p, ask.w, h));
    for (const tr of raw) {
      let { pill, from } = tr;
      if (opts.snap) {
        const dx = Math.round(pill.x) - pill.x;
        const dy = Math.round(pill.y) - pill.y;
        pill = { ...pill, x: pill.x + dx, y: pill.y + dy };
        from = { x: from.x + dx, y: from.y + dy };
      }
      if (pill.x < margin || pill.y < margin || pill.x + pill.w > vw - margin || pill.y + pill.h > vh - margin) continue;
      if (points.some((a) => distTo(a, pill) < KEEP)) continue;
      const r = opts.rank ? opts.rank(pill, p) : 0;
      if (r === null) continue;
      const t = Math.atan2(from.y - p.y, from.x - p.x);
      const len = Math.hypot(from.x - p.x, from.y - p.y);
      let cost = (turn(t, outward) / Math.PI) * 400 + Math.max(0, len - lengths[0]) * 1.5;
      for (const o of obstacles) cost += overlapArea(pill, o);
      cost += under(pill);
      cost += lead(from, p);
      out.push({ spot: { id: ask.id, pill, from, to: p, side: tr.side }, cost: cost + (r ? RANK_COST : 0) });
    }
                                                                                                    
    return out.sort((a, b) => a.cost - b.cost);
  }
                                                                           
  const finish = (plan: Plan, i: number): Plan => {
    let pl = plan;
    for (let k = i; k < asks.length; k++) {
      const c = tries[k].find((t) => fits(t.spot, pl.pills, pl.leaders));
      pl = c ? grow(pl, asks[k].id, c.spot, c.cost) : { ...pl, total: pl.total + MISSING_COST };
    }
    return pl;
  };
  const start: Plan = { spots: new Map(), costs: new Map(), total: 0, pills: fixed.map((f) => f.pill), leaders: fixed.map((f) => [f.to, f.from]) };
  if (width <= 1 && keep <= 1) return finish(start, 0);
  let plans: Plan[] = [start];
  let best = finish(start, 0);
  for (let i = 0; i < asks.length; i++) {
    const next: Array<{ plan: Plan; score: number }> = [];
    for (const plan of plans) {
                                                                                                     
                                                                                                
                                                                   
      const ok: typeof tries[number] = [];
      for (const c of tries[i]) {
        if (ok.length >= keep) break;
        if (!fits(c.spot, plan.pills, plan.leaders)) continue;
        if (ok.some((o) => overlapArea(o.spot.pill, c.spot.pill) > (c.spot.pill.w * c.spot.pill.h) / 2)) continue;
        ok.push(c);
      }
      const grown = ok.length ? ok.map((c) => grow(plan, asks[i].id, c.spot, c.cost)) : [{ ...plan, total: plan.total + MISSING_COST }];
      for (const g of grown) {
        const done = finish(g, i + 1);
        if (done.total < best.total) best = done;
        next.push({ plan: g, score: done.total });
      }
    }
    next.sort((a, b) => a.score - b.score);
    plans = next.slice(0, width).map((n) => n.plan);
  }
  for (const plan of plans) if (plan.total < best.total) best = plan;
  return best;
}

                                                                                               
  
                                                                                                  
                                                                                                   
                                                                                                   
                                                                                               
                                                                    
                                                                     
export function placeCallouts(
  asks: CalloutAsk[],
  obstacles: Box[],
  vw: number,
  vh: number,
  h: number = CALLOUT_H,
                                                                                                   
                                                                           
  under: (pill: Box) => number = () => 0,
  opts: PlaceOpts = {},
): Map<string, CalloutSpot> {
  if (!asks.length) return new Map();
  return placeBeam(asks, obstacles, vw, vh, h, under, opts).spots;
}

                                                                                              
                                                                                      
export type CardScene = { shapes: Box[]; words: Box[]; lines: Array<[Pt, Pt]> };

                                                                                                 
                                                               
export const CARD_LENGTHS = [40, 64, 96, 128];
                                                                                               
                                                             
const WORDS_WEIGHT = 6;
                                                                                               
                             
const LINE_COST = 400;
                                                                                              
                                                                                                                
                                                                           
const LEADER_WORDS_COST = 2000;
                                                                     
const PART_AIR = 6;
                                                                                      
const LEADER_PART_COST = 300;
                                                                                                   
                                                               
const HOLD_AIR = 6;
                                                                                                  
                                        
const RING_GAP = 8;
                                                                                                       
const RING_SLIDE = [0, -24, 24, -48, 48, -80, 80, -120, 120, -168, 168, -224, 224];

function within(a: Box, b: Box): boolean {
  return a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
}

function holds(b: Box, p: Pt): boolean {
  return p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
}

                                                                                                 
                                                                                   
export function holdingParts(shapes: Box[]): Box[] {
  return shapes.filter((s) => shapes.some((o) => o !== s && o.w * o.h < s.w * s.h && within(o, inflate(s, 1))));
}

                                                                                              
                                                                                               
                                                                                                   
                                                                                          
export function heldRank(pill: Box, scene: CardScene, holders: Box[]): 0 | 1 | null {
  const on: Box[] = [];
  for (const b of holders) {
    if (!overlaps(pill, inflate(b, HOLD_AIR))) continue;
    if (!within(pill, inflate(b, -HOLD_AIR))) return null;
    on.push(b);
  }
  if (!on.length) return 0;
  if (scene.shapes.some((s) => !on.includes(s) && overlaps(pill, inflate(s, HOLD_AIR)))) return null;
  if (scene.words.some((b) => overlaps(pill, inflate(b, HOLD_AIR)))) return null;
  if (scene.lines.some(([p, q]) => segmentHitsBox(p, q, inflate(pill, HOLD_AIR)))) return null;
  return 1;
}

                                                                                             
                                                                                                   
                                                                                        
function ringTries(p: Pt, hold: Box, w: number, h: number): Try[] {
  const out: Try[] = [];
  for (let ring = 0; ring < 3; ring++) {
    const g = RING_GAP + ring * (h + PILL_GAP);
    for (const s of RING_SLIDE) {
      const cx = p.x + s;
      const up = { x: cx - w / 2, y: hold.y - g - h, w, h };
      out.push({ pill: up, from: { x: cx, y: up.y + h }, side: 'above' });
      const down = { x: cx - w / 2, y: hold.y + hold.h + g, w, h };
      out.push({ pill: down, from: { x: cx, y: down.y }, side: 'below' });
    }
    for (const s of RING_SLIDE) {
      if (Math.abs(s) > 120) continue;
      const cy = p.y + s / 2;
      const left = { x: hold.x - g - w, y: cy - h / 2, w, h };
      out.push({ pill: left, from: { x: left.x + w, y: cy }, side: 'left' });
      const right = { x: hold.x + hold.w + g, y: cy - h / 2, w, h };
      out.push({ pill: right, from: { x: right.x, y: cy }, side: 'right' });
    }
  }
  return out;
}

   
                                                                                                                                                                                                                                                                                                              
  
                                                                                                                                      
   













export function placeCardCallouts(asks: CalloutAsk[], scene: CardScene, w: number, h: number, fixed: CalloutSpot[] = []): Map<string, CalloutSpot> {
  const words = (pill: Box) => scene.words.reduce((a, b) => a + overlapArea(pill, b), 0) * WORDS_WEIGHT;
  const lines = (pill: Box) => scene.lines.reduce((a, [p, q]) => a + (segmentHitsBox(p, q, inflate(pill, 2)) ? LINE_COST : 0), 0);
                                                                                                   
                                                              
  const lead = (from: Pt, to: Pt) =>
    scene.words.reduce((a, b) => a + (segmentHitsBox(from, to, b) ? LEADER_WORDS_COST : 0), 0) +
    scene.shapes.reduce((a, b) => a + (!holds(b, to) && segmentHitsBox(from, to, b) ? LEADER_PART_COST : 0), 0);
                                                                                                   
                                                                 
  const parts = scene.shapes.map((b) => inflate(b, PART_AIR));
  const holders = holdingParts(scene.shapes);
  const more = (p: Pt, pw: number, ph: number): Try[] => {
                                                                                               
    const round = holders.filter((b) => holds(b, p)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    return round ? ringTries(p, round, pw, ph) : [];
  };
  const rank = (pill: Box) => heldRank(pill, scene, holders);
  if (!asks.length) return new Map();
                                                                                                 
                                                                 
  const key = JSON.stringify([asks, scene, w, h, fixed]);
  if (lastCard?.key === key) return new Map(lastCard.spots);
  const opts: PlaceOpts = { lengths: CARD_LENGTHS, margin: 2, fixed, lead, snap: true, ...(holders.length ? { more, rank } : {}) };
  const under = (pill: Box) => words(pill) + lines(pill);
                                                                                                
                                                                                                             
                                                                                                    
                                                                                                    
                                                                  
  const won = placeBeam(asks, parts, w, h, CALLOUT_H, under, opts, CARD_BEAM, CARD_KEEP);
  lastCard = { key, spots: won.spots };
  return new Map(won.spots);
}

   
                                                                                                                     
   
const CARD_BEAM = 12;
const CARD_KEEP = 8;
                                                               
let lastCard: { key: string; spots: Map<string, CalloutSpot> } | null = null;
