                                         
  
                                                                                              
                                                                                          
                                                                                        
  
                                            
  
                                                                                           
                                                                                                
                                                                                           
                                                                                                
                                                                                               
         
  
                     
  
                                                                                           
                                                                                        
                                           

export type GraphNode = { id: string; label: string; step?: number };
export type GraphEdge = { from: string; to: string; label?: string };
export type Box = { x: number; y: number; w: number; h: number };

export type PlacedNode = GraphNode & Box & { layer: number };
                                                                       
export type Direction = 'row' | 'column';
                                                                                             
                                    
export type EdgePath = GraphEdge & {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
                                                                                            
                                                              
  bend?: { x: number; y: number };
};
                                                                                    
                                                                                                  
                                                                                            
export type LabelSpot = { edge: number; text: string; x: number; y: number; anchor: 'middle' | 'start'; box: Box; on?: true };
export type GraphLayout = {
  nodes: PlacedNode[];
                                                           
  edges: GraphEdge[];
                                                                                           
  dropped: GraphEdge[];
                                                        
  depth: number;
                                                                                                  
  fits: boolean;
                                       
  direction: Direction;
                                                   
  paths: EdgePath[];
                                                                                             
  labels: LabelSpot[];
                                                                                       
  bends: Box[];
                                                                         
  captions: CaptionSpot[];
};

                                                                                                 
                                                                                                   
                        
export type CaptionMeasure = (nodeId: string, room: number) => { lines: string[]; w: number } | null;
                                                                                                    
                                                         
export type CaptionSpot = { nodeId: string; lines: string[]; x: number; y: number; anchor: 'middle' | 'start'; box: Box };

                                                                                    
export const CAP_LINE = 16;
export const CAP_GAP = 6;
                                                                 
const CAP_BESIDE = 10;
                                                                                             
                                                                                                  
                                                                                                                 
const BOW_CORNER = 8;
                                                             
const CAP_AIR = 8;

                                                                                      
export const LABEL_H = 14;
                                                                                                 
                                                                                          
const LABEL_PAD = 8;
                                                                                                
const OUTER = 14;

                                                                                               
                                                                        
export const MAX_NODES = 8;

                                                                                              
                                         
const GUTTER = 14;

   
                                                                                                                                                                                                                                        
   










const LAYER_GAP = 48;

                                                                                                
                                                                 
const PAIR_GAP = 12;

                                                                             
const BEND_AIR = 24;

                                                                                                  
                                                            
const LABEL_AIR = 6;
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 });

                                                                                          
                                    
  
                                                                                              
                                                                                            
                                                                                               
                                                                                                
                                              
function layers(nodes: GraphNode[], all: GraphEdge[]): Map<string, number> {
  const edges = forward(all);
  const layer = new Map<string, number>();
  for (const n of nodes) layer.set(n.id, 0);
  for (let pass = 0; pass < nodes.length; pass++) {
    let moved = false;
    for (const e of edges) {
      const a = layer.get(e.from);
      const b = layer.get(e.to);
      if (a === undefined || b === undefined) continue;
      if (b < a + 1) {
        layer.set(e.to, a + 1);
        moved = true;
      }
    }
    if (!moved) break;
  }
                                                                                                                                                                                                                       





  const into = new Set(edges.map((e) => e.to));
  for (const n of nodes) {
    if (into.has(n.id)) continue;
    const next = edges.filter((e) => e.from === n.id).map((e) => layer.get(e.to)).filter((l): l is number => l !== undefined);
    if (next.length) layer.set(n.id, Math.max(layer.get(n.id) ?? 0, Math.min(...next) - 1));
  }
  return layer;
}

   
                                                                                                                                                                                                     
   





function forward(edges: GraphEdge[]): GraphEdge[] {
  const out = new Map<string, string[]>();
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>([from]);
    const stack = [from];
    while (stack.length) {
      const x = stack.pop() as string;
      if (x === to) return true;
      for (const y of out.get(x) ?? []) if (!seen.has(y)) (seen.add(y), stack.push(y));
    }
    return false;
  };
  const kept: GraphEdge[] = [];
  for (const e of edges) {
    if (e.from === e.to || reaches(e.to, e.from)) continue;
    kept.push(e);
    out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  }
  return kept;
}

                                                                                              
                                                                                               
                                                                    
export function sinkIds(nodes: GraphNode[], edges: GraphEdge[]): Set<string> {
  const ids = new Set(nodes.map((n) => n.id));
  const real = edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  if (!nodes.length || !real.length) return new Set();
  const layer = layers(nodes, real);
  const deepest = Math.max(...nodes.map((n) => layer.get(n.id) ?? 0));
  const out = new Set(real.map((e) => e.from));
  return new Set(nodes.filter((n) => (layer.get(n.id) ?? 0) === deepest && !out.has(n.id)).map((n) => n.id));
}

                                                                                                
                                                                                                
                                                                                       
                                               
export type Measure = (label: string, step?: number) => { w: number; h: number };

                                                                                            
export const estimate: Measure = (label, step) => ({
  w: Math.min(180, Math.max(76, label.length * 7 + 20 + (step ? 18 : 0))),
  h: 44,
});

                                                                                         
                                                                                               
                                                                                                
                                                                               
export function edgeOfBox(from: Box, to: Box): [number, number] {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  const dx = to.x + to.w / 2 - cx;
  const dy = to.y + to.h / 2 - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const t = Math.min(Math.abs(dx) > 0 ? from.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? from.h / 2 / Math.abs(dy) : Infinity);
  return [cx + dx * t, cy + dy * t];
}

const boxesTouch = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

                                                                               
function segmentHits(p: { x1: number; y1: number; x2: number; y2: number }, b: Box): boolean {
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  let t0 = 0;
  let t1 = 1;
  const edges: Array<[number, number]> = [
    [-dx, p.x1 - b.x],
    [dx, b.x + b.w - p.x1],
    [-dy, p.y1 - b.y],
    [dy, b.y + b.h - p.y1],
  ];
  for (const [q, r] of edges) {
    if (q === 0) {
      if (r < 0) return false;
      continue;
    }
    const t = r / q;
    if (q < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return t1 - t0 > 1e-6;
}

                                                                                              
function along(p: EdgePath, horizontal: boolean, v: number): number {
  const [a0, a1, b0, b1] = horizontal ? [p.x1, p.x2, p.y1, p.y2] : [p.y1, p.y2, p.x1, p.x2];
  if (a1 === a0) return (b0 + b1) / 2;
  const t = Math.max(0, Math.min(1, (v - a0) / (a1 - a0)));
  return b0 + (b1 - b0) * t;
}

                                 
  
                                                                                              
                                                                                               
                                                                                             
                                                                                             
                                      
  
                                                                                               
                                                                         
  
                                                                                           
                                                                                                
                                                                                                
export function layoutGraph(
  nodesIn: GraphNode[],
  edgesIn: GraphEdge[],
  box: Box,
  measure: Measure = estimate,
                                                                                             
                                                                                          
                                                            
  labelWidth: (label: string) => number = (label) => label.length * 6.5,
  direction?: Direction,
                                                                                    
  caption?: CaptionMeasure,
): GraphLayout {
                                                                                             
                                                                                 
  const seen = new Set<string>();
  const nodes: GraphNode[] = [];
  for (const n of nodesIn) {
    if (seen.has(n.id) || nodes.length >= MAX_NODES) continue;
    seen.add(n.id);
    nodes.push(n);
  }

  const edges: GraphEdge[] = [];
  const dropped: GraphEdge[] = [];
  for (const e of edgesIn) (seen.has(e.from) && seen.has(e.to) ? edges : dropped).push(e);

  const dir: Direction = direction ?? (box.w >= box.h ? 'row' : 'column');
  if (!nodes.length) return { nodes: [], edges: [], dropped, depth: 0, fits: true, direction: dir, paths: [], labels: [], bends: [], captions: [] };

  const layer = layers(nodes, edges);
  const depth = Math.max(...nodes.map((n) => layer.get(n.id) ?? 0)) + 1;

  const byLayer = new Map<number, GraphNode[]>();
  for (const n of nodes) {
    const l = layer.get(n.id) ?? 0;
    const row = byLayer.get(l) ?? [];
    row.push(n);
    byLayer.set(l, row);
  }

  const horizontal = dir === 'row';
  const alongLen = horizontal ? box.w : box.h;
  const across = horizontal ? box.h : box.w;
  const size = new Map(nodes.map((n) => [n.id, measure(n.label, n.step)]));
  const alongOf = (id: string) => (horizontal ? size.get(id)!.w : size.get(id)!.h);
  const acrossOf = (id: string) => (horizontal ? size.get(id)!.h : size.get(id)!.w);

                                                                                                  
                                                                                                
                                                                                                            
                                                                                                                   
                                                                                   
  const sinks = caption ? sinkIds(nodes, edges) : new Set<string>();
  const caps = new Map<string, { lines: string[]; w: number; h: number; below: boolean }>();
  if (caption) {
    for (const n of nodes) {
      const below = horizontal || sinks.has(n.id);
      const m = caption(n.id, !below ? Infinity : horizontal ? size.get(n.id)!.w + 40 : 260);
      if (m && m.lines.length) caps.set(n.id, { lines: m.lines, w: m.w, h: m.lines.length * CAP_LINE, below });
    }
  }
                                                                                               
  const band = (id: string) => {
    const c = caps.get(id);
    return c?.below ? CAP_GAP + c.h : 0;
  };
  const besideOf = (id: string) => {
    const c = caps.get(id);
    return c && !c.below ? CAP_BESIDE + c.w : 0;
  };
                                                                                              
                                                                                                   
                                                                                                
  const side = (id: string) => (horizontal ? band(id) : besideOf(id));
  const sideRoom = Math.max(0, ...nodes.map((n) => side(n.id)));
  const acrossPlace = across - sideRoom;

  const rows = [...byLayer.entries()].sort((a, b) => a[0] - b[0]);
  const layerAlong = rows.map(([, row]) => Math.max(...row.map((n) => alongOf(n.id))));
  const rowAcross = rows.map(([, row]) => row.reduce((t, n, k) => t + acrossOf(n.id) + (k < row.length - 1 ? side(n.id) : 0), 0));
  const needAlong = layerAlong.reduce((a, b) => a + b, 0);
  const widestRow = Math.max(...rows.map(([, r]) => r.length));
  const needAcross = Math.max(...rowAcross);

                                                                                                
                                                                      
    
                                                                                                
                                                                                              
                                                                                              
                                                                                              
                                                                                               
                    
  const gapOf = (e: GraphEdge): number | null => {
    const a = layer.get(e.from) ?? 0;
    const b = layer.get(e.to) ?? 0;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return hi === lo ? null : lo + 1 + Math.floor((hi - lo - 1) / 2);
  };
  const widths = edges.map((e) => (e.label ? labelWidth(e.label) : 0));
  const gapWant: number[] = Array.from({ length: depth + 1 }, (_, g) => (g === 0 || g === depth ? OUTER : LAYER_GAP));
                                                                                                                                                                                            





  const fan = new Map<string, number>();
  const fanKey = (g: number, id: string) => `${g}\u0000${id}`;
  edges.forEach((e, i) => {
    const g = gapOf(e);
    if (!widths[i] || g === null) return;
    for (const end of [e.from, e.to]) fan.set(fanKey(g, end), (fan.get(fanKey(g, end)) ?? 0) + 1);
  });
  const fanned = edges.map(() => false);
  edges.forEach((e, i) => {
    const g = gapOf(e);
    if (!widths[i] || g === null) return;
    fanned[i] = Math.max(fan.get(fanKey(g, e.from)) ?? 0, fan.get(fanKey(g, e.to)) ?? 0) >= 3;
    if (horizontal) gapWant[g] = Math.max(gapWant[g], fanned[i] ? widths[i] * 2 + LABEL_PAD * 4 : widths[i] + LABEL_PAD * 2);
    else if (fanned[i]) gapWant[g] = Math.max(gapWant[g], (LABEL_H + LABEL_PAD) * 3 + LAYER_GAP);
  });
                                                                                               
                    
  if (!horizontal && depth > 0) gapWant[depth] = Math.max(gapWant[depth], OUTER + Math.max(0, ...nodes.map((n) => band(n.id))));
  const wantSum = gapWant.reduce((a, b) => a + b, 0);
                                                                                                
                                                                                                 
                                                                                                
  const factor = Math.max(0, Math.min(1, (alongLen - needAlong) / wantSum));
  const gaps = gapWant.map((g) => g * factor);
  const lead = Math.max(0, (alongLen - needAlong - wantSum) / 2);
  const gutterAcross = Math.max(0, Math.min(GUTTER, (acrossPlace - needAcross) / (widestRow + 1)));

  const placed: PlacedNode[] = [];
  const layerStart: number[] = [];
  let cursor = lead + gaps[0];
  rows.forEach(([l, row], ri) => {
    layerStart.push(cursor);
                                                                                           
                                               
    const span = rowAcross[ri] + (row.length - 1) * gutterAcross;
    let c = (acrossPlace - span) / 2;
    for (const [k, n] of row.entries()) {
      const sz = size.get(n.id)!;
                                                                                             
                                          
      const inset = (layerAlong[ri] - alongOf(n.id)) / 2;
      placed.push({
        ...n,
        layer: l,
        x: box.x + (horizontal ? cursor + inset : c),
        y: box.y + (horizontal ? c : cursor + inset),
        w: sz.w,
        h: sz.h,
      });
      c += acrossOf(n.id) + gutterAcross + (k < row.length - 1 ? side(n.id) : 0);
    }
    cursor += layerAlong[ri] + gaps[ri + 1];
  });

  const at = new Map(placed.map((n) => [n.id, n]));
                                                                                                 
                                                                                               
                                                                                               
  const pairKey = (e: GraphEdge) => [e.from, e.to].sort().join('\u0000');
  const pairs = new Map<string, number>();
  for (const e of edges) pairs.set(pairKey(e), (pairs.get(pairKey(e)) ?? 0) + 1);
  const seenInPair = new Map<string, number>();
  const paths: EdgePath[] = edges.map((e) => {
    const a = at.get(e.from)!;
    const b = at.get(e.to)!;
    let [x1, y1] = edgeOfBox(a, b);
    let [x2, y2] = edgeOfBox(b, a);
    const k = pairKey(e);
    const n = pairs.get(k) ?? 1;
    if (n > 1) {
      const i = seenInPair.get(k) ?? 0;
      seenInPair.set(k, i + 1);
                                                                                                
      const [p, q] = [e.from, e.to].sort();
      const pa = at.get(p)!;
      const qa = at.get(q)!;
      const dx = qa.x + qa.w / 2 - (pa.x + pa.w / 2);
      const dy = qa.y + qa.h / 2 - (pa.y + pa.h / 2);
      const len = Math.hypot(dx, dy) || 1;
      const off = (i - (n - 1) / 2) * PAIR_GAP;
      const ox = (-dy / len) * off;
      const oy = (dx / len) * off;
      x1 += ox;
      y1 += oy;
      x2 += ox;
      y2 += oy;
    }
    return { ...e, x1, y1, x2, y2 };
  });

                                                                                                 
                                                                                            
                                                                                             
                                                                                                  
                                    
  const bends: Box[] = [];
                                                                                         
  const flowOuter = Math.max(
    ...placed.map((n) => {
      if (horizontal) return n.y + n.h + band(n.id);
      const c = caps.get(n.id);
      return Math.max(n.x + n.w + besideOf(n.id), c?.below ? n.x + n.w / 2 + c.w / 2 : 0);
    }),
  );
                                                                                                   
                                                                                                
                                                                                              
                                                                                                     
  const dodge = new Map<string, { at: number; toward: -1 | 1 }>();
  const rowEnd = (n: PlacedNode, o: PlacedNode): number => {
    if (!caps.get(n.id)?.below) return n.x + n.w / 2;
    const toward = o.x + o.w / 2 < n.x + n.w / 2 ? -1 : 1;
    const x = toward < 0 ? n.x + BOW_CORNER : n.x + n.w - BOW_CORNER;
    if (!dodge.has(n.id)) dodge.set(n.id, { at: x, toward });
    return x;
  };
  const columnEnd = (n: PlacedNode, o: PlacedNode): number => {
    const c = caps.get(n.id);
    if (!c || c.below) return n.y + n.h / 2;
    return o.y + o.h / 2 < n.y + n.h / 2 ? n.y + BOW_CORNER : n.y + n.h - BOW_CORNER;
  };
  for (const p of paths) {
    const a = at.get(p.from)!;
    const b = at.get(p.to)!;
                                                                                                 
                                                                       
    const longBack = (layer.get(p.to) ?? 0) - (layer.get(p.from) ?? 0) < -1;
    if (!longBack && !placed.some((n) => n !== a && n !== b && segmentHits(p, n))) continue;
    if (horizontal) {
      p.x1 = rowEnd(a, b);
      p.y1 = a.y + a.h;
      p.x2 = rowEnd(b, a);
      p.y2 = b.y + b.h;
      const end = Math.max(p.y1, p.y2);
      const peak = flowOuter + BEND_AIR;
      p.bend = { x: (p.x1 + p.x2) / 2, y: end + 2 * (peak - end) };
      bends.push({ x: Math.min(p.x1, p.x2), y: end, w: Math.abs(p.x2 - p.x1), h: peak - end + 2 });
    } else {
      p.x1 = a.x + a.w;
      p.y1 = columnEnd(a, b);
      p.x2 = b.x + b.w;
      p.y2 = columnEnd(b, a);
      const end = Math.max(p.x1, p.x2);
      const peak = flowOuter + BEND_AIR;
      p.bend = { x: end + 2 * (peak - end), y: (p.y1 + p.y2) / 2 };
      bends.push({ x: end, y: Math.min(p.y1, p.y2), w: peak - end + 2, h: Math.abs(p.y2 - p.y1) });
    }
  }

                                                                                               
                                                                                                   
                                                                         
  const captions: CaptionSpot[] = [];
  for (const n of placed) {
    const c = caps.get(n.id);
    if (!c) continue;
    if (!c.below) {
      const b: Box = { x: n.x + n.w + CAP_BESIDE, y: n.y + n.h / 2 - CAP_LINE / 2, w: c.w, h: CAP_LINE };
      captions.push({ nodeId: n.id, lines: c.lines, x: b.x, y: n.y + n.h / 2 + 4, anchor: 'start', box: b });
      continue;
    }
    let cx = n.x + n.w / 2;
    const d = dodge.get(n.id);
    if (d) cx = d.toward < 0 ? Math.max(cx, d.at + CAP_AIR + c.w / 2) : Math.min(cx, d.at - CAP_AIR - c.w / 2);
    if (horizontal) cx = Math.max(box.x + c.w / 2, Math.min(box.x + box.w - c.w / 2, cx));
    const top = n.y + n.h + CAP_GAP;
    captions.push({ nodeId: n.id, lines: c.lines, x: cx, y: top + 11, anchor: 'middle', box: { x: cx - c.w / 2, y: top, w: c.w, h: c.h } });
  }

                                                                                               
                                                                                          
                           
  const labels: LabelSpot[] = [];
                                                                                                
                                                                                                      
  const clear = (b: Box, own?: EdgePath) =>
    !placed.some((n) => boxesTouch(n, b)) && !captions.some((c) => boxesTouch(c.box, b)) && !labels.some((l) => boxesTouch(l.box, b)) && !paths.some((q) => q !== own && segmentHits(q, b));
  paths.forEach((p, i) => {
    if (!p.label) return;
    const w = widths[i];
    if (p.bend) {
                                                 
                                                                              
      const px = 0.25 * p.x1 + 0.5 * p.bend.x + 0.25 * p.x2;
      const py = 0.25 * p.y1 + 0.5 * p.bend.y + 0.25 * p.y2;
      const b: Box = horizontal ? { x: px - w / 2, y: py + 4, w, h: LABEL_H } : { x: px + LABEL_PAD, y: py - LABEL_H / 2, w, h: LABEL_H };
      labels.push({ edge: i, text: p.label, x: horizontal ? px : b.x, y: b.y + LABEL_H - 3, anchor: horizontal ? 'middle' : 'start', box: b });
      return;
    }
    const g = gapOf(p);
    const base = horizontal ? box.x : box.y;
    const mid =
      g !== null && g > 0 && g <= layerStart.length - 1
        ? base + (layerStart[g - 1] + layerAlong[g - 1] + layerStart[g]) / 2
        : horizontal
          ? (p.x1 + p.x2) / 2
          : (p.y1 + p.y2) / 2;
                                                                                                  
                                                                                                                  
                                                                                            
                                                                                                   
                                                                 
    const from = horizontal ? p.x1 : p.y1;
    const to = horizontal ? p.x2 : p.y2;
    const sign = to >= from ? 1 : -1;
    const half = (horizontal ? w : LABEL_H) / 2;
    const tries = [mid, from + sign * (4 + half), to - sign * (14 + half), from + (to - from) * 0.35, from + (to - from) * 0.65];
    const spotAt = (m: number): [LabelSpot, LabelSpot] => {
      if (horizontal) {
        const lineTop = Math.min(along(p, true, m - w / 2), along(p, true, m + w / 2));
        const lineBottom = Math.max(along(p, true, m - w / 2), along(p, true, m + w / 2));
        const above: Box = { x: m - w / 2, y: lineTop - 4 - LABEL_H, w, h: LABEL_H };
        const below: Box = { x: m - w / 2, y: lineBottom + 4, w, h: LABEL_H };
        return [above, below].map((b) => ({ edge: i, text: p.label!, x: m, y: b.y + LABEL_H - 3, anchor: 'middle' as const, box: b })) as [LabelSpot, LabelSpot];
      }
      const right = Math.max(along(p, false, m - LABEL_H / 2), along(p, false, m + LABEL_H / 2));
      const left = Math.min(along(p, false, m - LABEL_H / 2), along(p, false, m + LABEL_H / 2));
      const beside: Box = { x: right + LABEL_PAD, y: m - LABEL_H / 2, w, h: LABEL_H };
      const before: Box = { x: left - LABEL_PAD - w, y: m - LABEL_H / 2, w, h: LABEL_H };
      return [beside, before].map((b) => ({ edge: i, text: p.label!, x: b.x, y: b.y + LABEL_H - 3, anchor: 'start' as const, box: b })) as [LabelSpot, LabelSpot];
    };
                                                                                               
                                                                   
    const onLine = (m: number): LabelSpot => {
      const c = along(p, horizontal, m);
      const b: Box = horizontal ? { x: m - w / 2, y: c - LABEL_H / 2, w, h: LABEL_H } : { x: c - w / 2, y: m - LABEL_H / 2, w, h: LABEL_H };
      return { edge: i, text: p.label!, x: horizontal ? m : c, y: b.y + LABEL_H - 3, anchor: 'middle', box: b, on: true };
    };
                                                                                                 
                                                                                                
                                            
    const len = Math.abs(to - from);
    const stride = horizontal ? w / 2 : LABEL_H + 6;
    const steps: number[] = [];
    for (let d = 4 + half; d <= len * 0.75; d += stride) steps.push(from + sign * d);
    const sides = tries.flatMap((m) => spotAt(m));
    const chips = [...steps, ...tries].map(onLine);
                                                                                                  
                                                                                                 
    const aired = (s: LabelSpot) => clear(s.box, s.on ? p : undefined) && !paths.some((q) => q !== p && segmentHits(q, grow(s.box, LABEL_AIR)));
    const first = sides.filter((_, k) => k % 2 === 0);
    const second = sides.filter((_, k) => k % 2 === 1);
                                                                                                 
                                                                                                   
                                                                                                    
                                                                                
    const fanChips: LabelSpot[] = [];
    if (fanned[i]) for (let d = 12 + half; d <= len * 0.6; d += stride) fanChips.push(onLine(from + sign * d));
    const spot =
      fanChips.find(aired) ??
      first.find(aired) ??
      second.find(aired) ??
      first.find((s) => clear(s.box)) ??
      second.find((s) => clear(s.box)) ??
      chips.find((s) => clear(s.box, p));
    if (spot) return void labels.push(spot);
                                                                                              
                                                                                               
    const cost = (s: LabelSpot) =>
      placed.filter((n) => boxesTouch(n, s.box)).length * 3 +
      captions.filter((c) => boxesTouch(c.box, s.box)).length * 3 +
      labels.filter((l) => boxesTouch(l.box, s.box)).length * 3 +
      paths.filter((q) => !(s.on && q === p) && segmentHits(q, s.box)).length;
    labels.push([...sides, ...chips].reduce((a, b) => (cost(b) < cost(a) ? b : a)));
  });

                                                                                              
                                                                                            
  const drawn = [...labels.map((l) => l.box), ...bends, ...captions.map((c) => c.box)];
  const acrossLo = Math.min(...placed.map((n) => (horizontal ? n.y : n.x)), ...drawn.map((b) => (horizontal ? b.y : b.x)));
  const acrossHi = Math.max(...placed.map((n) => (horizontal ? n.y + n.h : n.x + n.w)), ...drawn.map((b) => (horizontal ? b.y + b.h : b.x + b.w)));
  const origin = horizontal ? box.y : box.x;
  const shift = Math.round(origin + (across - (acrossHi - acrossLo)) / 2 - acrossLo);
  if (shift) {
    const sx = horizontal ? 0 : shift;
    const sy = horizontal ? shift : 0;
    for (const n of placed) {
      n.x += sx;
      n.y += sy;
    }
    for (const p of paths) {
      p.x1 += sx;
      p.x2 += sx;
      p.y1 += sy;
      p.y2 += sy;
      if (p.bend) p.bend = { x: p.bend.x + sx, y: p.bend.y + sy };
    }
    for (let i = 0; i < bends.length; i++) bends[i] = { ...bends[i], x: bends[i].x + sx, y: bends[i].y + sy };
    for (const l of [...labels, ...captions]) {
      l.x += sx;
      l.y += sy;
      l.box = { ...l.box, x: l.box.x + sx, y: l.box.y + sy };
    }
  }

  const contentAcross = acrossHi - acrossLo;
  const fits = needAlong + wantSum <= alongLen + 0.5 && needAcross + gutterAcross * (widestRow + 1) <= acrossPlace + 0.5 && contentAcross <= across + 0.5;

                                                                                              
                                                                   
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  placed.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  return { nodes: placed, edges, dropped, depth, fits, direction: dir, paths, labels, bends, captions };
}

                                                                                              
                                                     
  
                                                                                              
                                                                                               
                                                                                                 
                                                                                                
                                                                                   
  
                                                                                                
                                                                                             
                                                                                        
export function graphNeed(
  nodes: GraphNode[],
  edges: GraphEdge[],
  measure: Measure = estimate,
  labelWidth?: (label: string) => number,
  direction: Direction = 'row',
  caption?: CaptionMeasure,
): { w: number; h: number } {
                                                                                               
                                                                                               
                                                         
  const roomy = 100_000;
  const l = layoutGraph(nodes, edges, { x: 0, y: 0, w: roomy, h: roomy }, measure, labelWidth, direction, caption);
  if (!l.nodes.length) return { w: 0, h: 0 };
  const row = direction === 'row';
  const boxes = [...l.nodes, ...l.labels.map((s) => s.box), ...l.bends, ...l.captions.map((c) => c.box)];
  const lo = Math.min(...boxes.map((b) => (row ? b.x : b.y)));
  const hi = Math.max(...boxes.map((b) => (row ? b.x + b.w : b.y + b.h)));
  const alo = Math.min(...boxes.map((b) => (row ? b.y : b.x)));
  const ahi = Math.max(...boxes.map((b) => (row ? b.y + b.h : b.x + b.w)));
  const alongNeed = Math.ceil(hi - lo + OUTER * 2);
  const acrossNeed = Math.ceil(ahi - alo + GUTTER * 2);
  return row ? { w: alongNeed, h: acrossNeed } : { w: acrossNeed, h: alongNeed };
}

                                                                                               
                                                                                              
                                                                                              
export const ROW_MAX = 760;

                                                                                    
  
                                                                                            
                                                                                            
                                                       
export function chooseFlow(
  nodes: GraphNode[],
  edges: GraphEdge[],
  room: { w: number; h: number },
  measure: Measure = estimate,
  labelWidth?: (label: string) => number,
  caption?: CaptionMeasure,
): { direction: Direction; need: { w: number; h: number } } {
  const row = graphNeed(nodes, edges, measure, labelWidth, 'row', caption);
  const col = graphNeed(nodes, edges, measure, labelWidth, 'column', caption);
                                                                                         
                                                                                        
  const narrowLong = nodes.length > 3 && room.w < 560;
  if (!narrowLong && row.w <= Math.min(room.w, ROW_MAX) && row.h <= room.h) return { direction: 'row', need: row };
  if (col.w <= room.w && col.h <= room.h) return { direction: 'column', need: col };
  if (row.w <= room.w && row.h <= room.h) return { direction: 'row', need: row };
  const over = (n: { w: number; h: number }) => Math.max(n.w / Math.max(1, room.w), n.h / Math.max(1, room.h));
  return over(col) <= over(row) ? { direction: 'column', need: col } : { direction: 'row', need: row };
}

                                                                                      
  
                                                                                             
                                                                                                
                                                                                                 
                                                                                                
                                                                                                 
                                                                                              
                                                                                       
  
                                                                                                 
                                                                                                  
                                                                                              
                                                 
  
                                                                                               
                                                                                            
                              
export function flowFromPlaced(
  items: Array<
    | { kind: 'shape'; id: string; x: number; y: number; w: number; h: number; label: string; step?: number }
    | { kind: 'line'; id: string; x1: number; y1: number; x2: number; y2: number; label: string; arrow: boolean }
    | { kind: 'text'; id: string; x: number; y: number; text: string }
    | { kind: string; id: string }
  >,
  reach = 6,
): { nodes: GraphNode[]; edges: Array<GraphEdge & { id: string; arrow: boolean }>; notes: FlowNote[]; captions: Array<{ id: string; nodeId: string; text: string }> } | null {
  type Shape = { id: string; x: number; y: number; w: number; h: number; label: string; step?: number };
  type Line = { id: string; x1: number; y1: number; x2: number; y2: number; label: string; arrow: boolean };
  const shapes: Shape[] = [];
  const lines: Line[] = [];
  const texts: Array<{ id: string; x: number; y: number; text: string }> = [];
  for (const m of items) {
    if (m.kind === 'shape') shapes.push(m as Shape);
    else if (m.kind === 'line') lines.push(m as Line);
    else if (m.kind === 'text') texts.push(m as { id: string; x: number; y: number; text: string });
    else return null;
  }
  if (shapes.length < 2 || !lines.length || shapes.some((s) => !s.label?.trim())) return null;
  const dist = (s: Shape, x: number, y: number) => Math.hypot(Math.max(s.x - x, 0, x - (s.x + s.w)), Math.max(s.y - y, 0, y - (s.y + s.h)));
  const nearest = (x: number, y: number): Shape | null => {
    let best: Shape | null = null;
    let d = Infinity;
    for (const s of shapes) {
      const k = dist(s, x, y);
      if (k < d) {
        d = k;
        best = s;
      }
    }
    return d <= reach ? best : null;
  };
  const edges: Array<GraphEdge & { id: string; arrow: boolean }> = [];
  for (const l of lines) {
    const a = nearest(l.x1, l.y1);
    const b = nearest(l.x2, l.y2);
    if (!a || !b || a === b) return null;
    edges.push({ id: l.id, from: a.id, to: b.id, label: l.label?.trim() || undefined, arrow: l.arrow });
  }
                                                                                                
                                                                                                                  
                                                                                                    
                                                                                               
                             
  const root = new Map(shapes.map((s) => [s.id, s.id]));
  const find = (id: string): string => {
    let r = id;
    while (root.get(r) !== r) r = root.get(r) as string;
    return r;
  };
  for (const e of edges) root.set(find(e.from), find(e.to));
  if (new Set(shapes.map((s) => find(s.id))).size > 1) return null;
                                                                                                    
                                                                                                                  
                                                                                                   
                                                                                                    
                                                                                                 
                                                         
  const notes: FlowNote[] = [];
  const captions: Array<{ id: string; nodeId: string; text: string }> = [];
  const top = Math.min(...shapes.map((s) => s.y));
  const bottom = Math.max(...shapes.map((s) => s.y + s.h));
                                                                                                                                                


  const under = (t: { x: number; y: number }) =>
    shapes.find((s) => t.x >= s.x - reach && t.x <= s.x + s.w + reach && t.y - (s.y + s.h) >= -1 && t.y - (s.y + s.h) <= reach * 2.5 && !captions.some((c) => c.nodeId === s.id));
  for (const t of texts) {
    let best = -1;
    let d = Infinity;
    lines.forEach((l, i) => {
      const k = Math.hypot(t.x - (l.x1 + l.x2) / 2, t.y - (l.y1 + l.y2) / 2);
      if (k < d) {
        d = k;
        best = i;
      }
    });
    if (best >= 0 && d <= reach * 2 && !edges[best].label) {
      edges[best].label = t.text.trim();
      continue;
    }
    const owner = under(t);
    if (owner && t.text.trim()) {
      captions.push({ id: t.id, nodeId: owner.id, text: t.text.trim() });
      continue;
    }
    const where: FlowNote['where'] | null = t.y < top ? 'above' : t.y > bottom ? 'below' : null;
    if (!where || notes.some((n) => n.where === where) || !t.text.trim()) return null;
    notes.push({ id: t.id, text: t.text.trim(), where });
  }
  return { nodes: shapes.map((s) => ({ id: s.id, label: s.label.trim(), step: s.step })), edges, notes, captions };
}

                                                                                            
                                          
export type FlowNote = { id: string; text: string; where: 'above' | 'below' };

                                                                                               
                               
export function groupBox(members: string[], placed: PlacedNode[], pad = 8): Box | null {
  const mine = placed.filter((n) => members.includes(n.id));
  if (!mine.length) return null;
  const x0 = Math.min(...mine.map((n) => n.x));
  const y0 = Math.min(...mine.map((n) => n.y));
  const x1 = Math.max(...mine.map((n) => n.x + n.w));
  const y1 = Math.max(...mine.map((n) => n.y + n.h));
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}
