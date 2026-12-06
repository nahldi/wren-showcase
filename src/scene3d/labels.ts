                                                                                                                                                                                                                                                                                                               








export interface Pt {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface LabelIn {
                                                            
  anchor: Pt;
  w: number;
  h: number;
  side?: 'top' | 'bottom' | 'auto';
                                                                                                  
                                                                                         
  was?: 'top' | 'bottom';
}
export interface LabelOut {
  pill: Rect;
  side: 'top' | 'bottom';
                                                   
  from: Pt;
  to: Pt;
}

                                                                                     
export const NAME_CHARS = 24;
export const NAME_WORDS = 3;

const isName = (s: string) => s.length > 0 && s.length <= NAME_CHARS && s.split(' ').length <= NAME_WORDS;

                                                                                                
                                                                                                  
                                                                            
const DASHES = `-${String.fromCharCode(0x2013, 0x2014)}`;
const NAME_BREAK = new RegExp(`\\s*(?::|;|,|\\(|\\s[${DASHES}]\\s)\\s*`);

                                                                                                 
                                                                                              
export function idWords(id: string): string {
  const w = id.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/\s+/g, ' ').trim().toLowerCase();
  return w ? w[0].toUpperCase() + w.slice(1) : '';
}

   
                                                                                       
                                                                                              
                                                                                                   
                                                                                                 
  
                                                                                              
                                                                                                    
                                                                                               
   
export function labelName(text: string, partId: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (isName(t)) return t;
  const head = t.split(NAME_BREAK)[0]?.trim() ?? '';
  if (isName(head)) return head;
  const id = idWords(partId);
  if (isName(id)) return id;
                                                                                
  let out = '';
  for (const w of t.split(' ').slice(0, NAME_WORDS)) {
    if ((out ? out.length + 1 : 0) + w.length > NAME_CHARS) break;
    out = out ? `${out} ${w}` : w;
  }
  return out || t.slice(0, NAME_CHARS);
}

export const LABEL_GAP_X = 10;
export const LABEL_GAP_Y = 26;
export const LABEL_MARGIN = 8;

                                                                                                
                                                                                                
                                     
function spread(want: number[], widths: number[], gap: number, lo: number, hi: number): number[] {
  type Block = { start: number; total: number; members: number[]; wantSum: number };
  const blocks: Block[] = [];
  for (let i = 0; i < want.length; i++) {
    let b: Block = { start: want[i], total: widths[i], members: [i], wantSum: want[i] };
                                                                   
    while (blocks.length) {
      const prev = blocks[blocks.length - 1];
      if (prev.start + prev.total + gap <= b.start) break;
      blocks.pop();
      const members = [...prev.members, ...b.members];
      const total = prev.total + gap + b.total;
                                                     
      let off = 0;
      const offs: number[] = [];
      for (const m of members) {
        offs.push(off);
        off += widths[m] + gap;
      }
      const wantSum = members.reduce((s, m, k) => s + (want[m] - offs[k]), 0);
      b = { start: wantSum / members.length, total, members, wantSum };
    }
    blocks.push(b);
  }
  const out = new Array<number>(want.length);
  for (const b of blocks) {
    let x = b.start;
    for (const m of b.members) {
      out[m] = x;
      x += widths[m] + gap;
    }
  }
                                                                                           
  let push = 0;
  for (let i = 0; i < out.length; i++) {
    const need = lo + widths.slice(0, i).reduce((s, w) => s + w + gap, 0);
    push = Math.max(push, need - out[i]);
  }
  for (let i = 0; i < out.length; i++) out[i] += push;
  let pull = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    const room = hi - widths.slice(i).reduce((s, w) => s + w + gap, 0) + gap;
    pull = Math.max(pull, out[i] - room);
  }
  for (let i = 0; i < out.length; i++) out[i] -= pull;
  return out;
}

                                                                                                  
export function layoutLabels(labels: LabelIn[], model: Rect, view: { w: number; h: number }): LabelOut[] {
  const midY = model.y + model.h / 2;
  const band = model.h * 0.2;
  const sides = labels.map((l) => {
    if (l.side === 'top' || l.side === 'bottom') return l.side;
    if (l.was && Math.abs(l.anchor.y - midY) < band) return l.was;
    return l.anchor.y < midY ? 'top' : 'bottom';
  });

                                                                                             
  const room = view.w - 2 * LABEL_MARGIN;
  const rowWidth = (side: 'top' | 'bottom') =>
    labels.reduce((s, l, i) => (sides[i] === side ? s + l.w + LABEL_GAP_X : s), -LABEL_GAP_X);
  for (let guard = 0; guard < labels.length; guard++) {
    const over = (['top', 'bottom'] as const).find((s) => rowWidth(s) > room);
    if (!over) break;
    const other = over === 'top' ? 'bottom' : 'top';
    let pick = -1;
    let best = Infinity;
    labels.forEach((l, i) => {
      if (sides[i] !== over || l.side === over) return;
      const d = Math.abs(l.anchor.y - midY);
      if (d < best) {
        best = d;
        pick = i;
      }
    });
    if (pick < 0) break;
    sides[pick] = other;
  }

  const out: LabelOut[] = new Array(labels.length);
  for (const side of ['top', 'bottom'] as const) {
    const idx = labels.map((_, i) => i).filter((i) => sides[i] === side);
    idx.sort((a, b) => labels[a].anchor.x - labels[b].anchor.x || a - b);
    if (!idx.length) continue;
    const rowH = Math.max(...idx.map((i) => labels[i].h));
    let y = side === 'top' ? model.y - LABEL_GAP_Y - rowH : model.y + model.h + LABEL_GAP_Y;
    y = Math.max(LABEL_MARGIN, Math.min(view.h - LABEL_MARGIN - rowH, y));
    const place = (order: number[]) => {
      const xs = spread(
        order.map((i) => labels[i].anchor.x - labels[i].w / 2),
        order.map((i) => labels[i].w),
        LABEL_GAP_X,
        LABEL_MARGIN,
        view.w - LABEL_MARGIN,
      );
      return order.map((i, k): LabelOut => {
        const l = labels[i];
        const pill = { x: xs[k], y: y + (rowH - l.h) / 2, w: l.w, h: l.h };
        const inset = Math.min(12, l.w / 2);
        const fx = Math.max(pill.x + inset, Math.min(pill.x + pill.w - inset, l.anchor.x));
        const from = { x: fx, y: side === 'top' ? pill.y + pill.h : pill.y };
        return { pill, side, from, to: { x: l.anchor.x, y: l.anchor.y } };
      });
    };
                                                                                                   
                                                                                              
                                                                    
    let order = idx;
    let row = place(order);
    for (let guard = 0; guard < order.length * order.length; guard++) {
      let swap: [number, number] | null = null;
      for (let a = 0; a < row.length && !swap; a++) {
        for (let b = a + 1; b < row.length; b++) {
          if (segmentsCross(row[a].from, row[a].to, row[b].from, row[b].to)) {
            swap = [a, b];
            break;
          }
        }
      }
      if (!swap) break;
      const next = order.slice();
      [next[swap[0]], next[swap[1]]] = [next[swap[1]], next[swap[0]]];
      order = next;
      row = place(order);
    }
    order.forEach((i, k) => {
      out[i] = row[k];
    });
  }
  return out;
}

                                                                                        
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
