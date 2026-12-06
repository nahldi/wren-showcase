                                                                                             
                                                                                          
                                                                                           
                                                                                               
                                                                                            
                                                         
import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useReducedMotion } from 'motion/react';
import { busyCost, markBox, notePlace, SHEET_KINDS, sheetRoom, sheetSize, TASKBAR, type Box, type Mark } from './marks';
import { placeTags, preferFor, type TagSpot } from './taglayout';
import { PEN, penTagWidth, penNodeSize, PenNode, PenGroup, PenCaption, PenStroke } from '../ui';
import { layoutGraph, groupBox, chooseFlow, flowFromPlaced, sinkIds, CAP_LINE, type CaptionMeasure, type Direction, type FlowNote, type GraphEdge, type GraphNode } from './graphlayout';
import { barLayout, lineLayout, timelineLayout } from './charts';
import { paperWant, PaperGrowth } from './paper';
import { CALLOUT_H, placeCallouts, placeCardCallouts, type CalloutSpot, type CardScene } from './callout';
import { clearEnd, ellipseLen, lineLabelAt, lineLabelBox } from './inkgeom';

                                                                          
function drawMs(len: number) {
  return Math.round(Math.min(700, Math.max(140, (len / 600) * 1000)));
}

let labelCtx: CanvasRenderingContext2D | null | undefined;

                                                                                    
function labelWidth(text: string): number {
  if (labelCtx === undefined) {
    try {
      labelCtx = document.createElement('canvas').getContext('2d');
      const family = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'Segoe UI, sans-serif';
      if (labelCtx) labelCtx.font = `500 12px ${family}`;
    } catch {
      labelCtx = null;
    }
  }
  return labelCtx ? labelCtx.measureText(text).width : text.length * 6.6;
}

                                                                                                   
                                                                                      
function wrapLabel(text: string, room: number): string[] {
  const t = text.trim();
  if (!t || labelWidth(t) <= room) return t ? [t] : [];
  const words = t.split(/\s+/);
  if (words.length < 2) return [t];
  let best: [string, string] = [t, ''];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(labelWidth(a), labelWidth(b));
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  return best[1] ? best : [best[0]];
}

                                                                                                 
                                                                                            
function calloutWidth(label: string, step?: number): number {
  return Math.ceil(labelWidth(label)) + 24 + (step ? 16 : 0);
}

                                                                                                 
                                                                 
const CALLOUT_BASELINE = 16;

                                                                                                  
                         
function calloutDrawMs(len: number): number {
  return Math.round(Math.min(260, Math.max(120, (len / 700) * 1000)));
}

                                                                          
function captionWidth(text: string): number {
  return labelWidth(text) * 0.96;
}

   
                                                                                                             
   
function wrapCaption(text: string, room: number): string[] {
  const t = text.trim();
  if (!t || captionWidth(t) <= room) return t ? [t] : [];
  const words = t.split(/\s+/);
  let best: [string, string] = [t, ''];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(captionWidth(a), captionWidth(b));
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  return best[1] ? best : [best[0]];
}

                                                                                                   
                                                                                                 
                                                                                                
                                                                                                                
                                                                                         
function captionMeasure(captions: Array<{ nodeId: string; text: string }>): CaptionMeasure {
  return (id, room) => {
    const t = captions.find((c) => c.nodeId === id)?.text.trim();
    if (!t) return null;
    const lines = Number.isFinite(room) ? wrapCaption(t, room) : [t];
    return { lines, w: Math.max(...lines.map(captionWidth)) };
  };
}

function ringRadius(w: number, h: number) {
  const short = Math.min(w, h);
  return short <= 56 ? short / 2 : 10;
}

                                                                                        
  
                                                                                                  
                                                                                                
                                                                            
function tagAnchor(m: Mark): Box | null {
  if (m.kind === 'arrow') {
    const a = arrowPath(m.x1, m.y1, m.x2, m.y2);
    return { x: a.mid.x - 40, y: a.mid.y - 4, w: 80, h: 8 };
  }
  return markBox(m);
}

                                                                                                  
                                                                                              
function tagStep(m: Mark): number | undefined {
  return m.kind === 'arrow' ? undefined : (m as { step?: number }).step;
}

                                                                                             
                                                          
function arrowPath(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  const bend = Math.min(80, d * 0.25);
  const cx = (x1 + x2) / 2 - (dy / d) * bend;
  const cy = (y1 + y2) / 2 + (dx / d) * bend;
  const len = d + bend * 0.6;
                                                             
  const tx = x2 - cx;
  const ty = y2 - cy;
  const t = Math.hypot(tx, ty) || 1;
  const ux = tx / t;
  const uy = ty / t;
  const hl = 14;
  const spread = Math.PI / 7;
  const hx1 = x2 - hl * (ux * Math.cos(spread) - uy * Math.sin(spread));
  const hy1 = y2 - hl * (uy * Math.cos(spread) + ux * Math.sin(spread));
  const hx2 = x2 - hl * (ux * Math.cos(-spread) - uy * Math.sin(-spread));
  const hy2 = y2 - hl * (uy * Math.cos(-spread) + ux * Math.sin(-spread));
  return { d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`, head: `M ${hx1} ${hy1} L ${x2} ${y2} L ${hx2} ${hy2}`, len, mid: { x: (x1 + 2 * cx + x2) / 4, y: (y1 + 2 * cy + y2) / 4 } };
}

                                                                          
function straightPath(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const hl = 11;
  const spread = Math.PI / 7;
  const hx1 = x2 - hl * (ux * Math.cos(spread) - uy * Math.sin(spread));
  const hy1 = y2 - hl * (uy * Math.cos(spread) + ux * Math.sin(spread));
  const hx2 = x2 - hl * (ux * Math.cos(-spread) - uy * Math.sin(-spread));
  const hy2 = y2 - hl * (uy * Math.cos(-spread) + ux * Math.sin(-spread));
  return { d: `M ${x1} ${y1} L ${x2} ${y2}`, head: `M ${hx1} ${hy1} L ${x2} ${y2} L ${hx2} ${hy2}`, len: d, mid: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } };
}

                                                                                                   
                                                             
function bowPath(x1: number, y1: number, c: { x: number; y: number }, x2: number, y2: number) {
  const tx = x2 - c.x;
  const ty = y2 - c.y;
  const t = Math.hypot(tx, ty) || 1;
  const ux = tx / t;
  const uy = ty / t;
  const hl = 11;
  const spread = Math.PI / 7;
  const hx1 = x2 - hl * (ux * Math.cos(spread) - uy * Math.sin(spread));
  const hy1 = y2 - hl * (uy * Math.cos(spread) + ux * Math.sin(spread));
  const hx2 = x2 - hl * (ux * Math.cos(-spread) - uy * Math.sin(-spread));
  const hy2 = y2 - hl * (uy * Math.cos(-spread) + ux * Math.sin(-spread));
                                                                                                     
  const len = (Math.hypot(x2 - x1, y2 - y1) + Math.hypot(c.x - x1, c.y - y1) + Math.hypot(x2 - c.x, y2 - c.y)) / 2;
  return { d: `M ${x1} ${y1} Q ${c.x} ${c.y} ${x2} ${y2}`, head: `M ${hx1} ${hy1} L ${x2} ${y2} L ${hx2} ${hy2}`, len };
}

                                                                                                
                                                                                                
                                                                                   
export const InkLayer = memo(function InkLayer({
  marks,
  w,
  h,
  upcoming = [],
  busy = null,
  onCardDrag,
  onCardClose,
  onCardMoved,
}: {
  marks: Mark[];
  w: number;
  h: number;
  upcoming?: Mark[];
  busy?: { cols: number; rows: number; cells: number[] } | null;
                                                                                           
                                                                                  
  onCardDrag?: (on: boolean) => void;
                                                                                        
  onCardClose?: (id: string) => void;
                                                                                                   
                                                                                        
  onCardMoved?: (id: string, dx: number, dy: number) => void;
}) {
  const still = useReducedMotion();
                                                                                                    
                                                                                          
  const [moved, setMoved] = useState<Record<string, { dx: number; dy: number }>>({});
  const movedRef = useRef(moved);
  movedRef.current = moved;
  const marksRef = useRef(marks);
  marksRef.current = marks;
                                                                                                    
                                                                                                     
  const endDrag = useRef<(() => void) | null>(null);
  const dragging = useRef('');
  useEffect(() => {
                                                                                                   
                                                                      
    const cancel = () => endDrag.current?.();
    window.addEventListener(CARD_DRAG_CANCEL, cancel);
    return () => {
      window.removeEventListener(CARD_DRAG_CANCEL, cancel);
      endDrag.current?.();
    };
  }, []);
                                                                                               
  useEffect(() => {
    if (endDrag.current && !marks.some((m) => m.kind === 'sheet' && m.id === dragging.current)) endDrag.current();
  }, [marks]);
  const grip = useCallback(
    (id: string, e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      endDrag.current?.();
      const el = e.currentTarget as HTMLElement;
      const pointer = e.pointerId;
      const sx = e.clientX;
      const sy = e.clientY;
      const base = movedRef.current[id] ?? { dx: 0, dy: 0 };
      try {
        el.setPointerCapture(pointer);
      } catch {
                                                                                             
      }
      onCardDrag?.(true);
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointer) return;
        setMoved((m) => ({ ...m, [id]: { dx: base.dx + ev.clientX - sx, dy: base.dy + ev.clientY - sy } }));
      };
      const end = () => {
        if (endDrag.current !== end) return;
        endDrag.current = null;
                                                                                               
                                                                                                    
                                                                                             
                                                                                             
        const done = movedRef.current[id];
        const placed = marksRef.current.some((m) => m.kind === 'sheet' && m.id === id && !!m.box);
        if (done && (done.dx || done.dy) && onCardMoved && placed) {
          onCardMoved(id, done.dx, done.dy);
          setMoved((m) => {
            const rest = { ...m };
            delete rest[id];
            return rest;
          });
        }
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        window.removeEventListener('blur', end);
        el.removeEventListener('lostpointercapture', end);
        onCardDrag?.(false);
      };
      endDrag.current = end;
      dragging.current = id;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      window.addEventListener('blur', end);
      el.addEventListener('lostpointercapture', end);
    },
    [onCardDrag, onCardMoved],
  );
  const drawn = marks.filter((m) => m.kind !== 'clear' && m.kind !== 'miss' && m.kind !== 'sheetClose');
  if (!drawn.length) return null;
  const spots = drawn.filter((m): m is Extract<Mark, { kind: 'spotlight' }> => m.kind === 'spotlight');
  const notes: Array<{ id: string; box: Box; text: string }> = [];
  const taken: Box[] = drawn.filter((m) => m.kind !== 'note' && m.kind !== 'spotlight').map(markBox).filter((b): b is Box => !!b);
  for (const m of drawn) {
    if (m.kind !== 'note' || notes.length >= 2) continue;
    const box = notePlace(m, [...taken, ...notes.map((n) => n.box)], w, h);
    notes.push({ id: m.id, box, text: m.text });
  }
                                                                                      
                                                                                                 
                                                                                  
  const callouts = drawn.filter((m): m is Extract<Mark, { kind: 'callout' }> => m.kind === 'callout');
  const calloutSpots = placeCallouts(
    callouts.map((c) => ({ id: c.id, x: c.x, y: c.y, w: calloutWidth(c.label, c.step) })),
    taken,
    w,
    h,
    CALLOUT_H,
    (b) => busyCost(b, busy, w, h),
  );
  const calloutPills = [...calloutSpots.values()].map((s) => s.pill);
                                                                                           
                                                                                           
                                                  
  const tagSpots = placeTags(
    drawn
      .flatMap((m) => {
                                                       
        if (m.kind === 'callout') return [];
        const label = (m as { label?: string }).label;
        const box = label ? tagAnchor(m) : null;
        return box && label ? [{ id: m.id, box, w: penTagWidth(label, tagStep(m)), prefer: preferFor(m.kind) }] : [];
      }),
    [...taken, ...calloutPills],
    w,
    h,
                                                                                                
                                                                                               
    PEN.tagH,
  );
  const stroke = { fill: 'none', stroke: 'var(--pen)', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const reveal = (len: number) => ({ className: still ? undefined : 'draw', style: { ['--len' as any]: len, ['--draw' as any]: `${drawMs(len)}ms` } });
  const sheets = groupSheets(drawn);
                                                                                                 
  const nextCard = upcoming.findIndex((m) => m.kind === 'sheet');
  const coming = (nextCard < 0 ? upcoming : upcoming.slice(0, nextCard)).filter((m): m is SheetItem => SHEET_KINDS.has(m.kind));
  const openCard = sheets.length ? sheets[sheets.length - 1].sheet.id : '';

  return (
    <>
      <svg className="ink" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <defs>
          <filter id="inkglow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feComponentTransfer in="b" result="f">
              <feFuncA type="linear" slope="0.45" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode in="f" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {spots.length > 0 && (
            <mask id="inkspot">
              <rect x="0" y="0" width={w} height={h} fill="white" />
              {spots.map((s) => (
                <rect key={s.id} x={s.x - 10} y={s.y - 10} width={s.w + 20} height={s.h + 20} rx="14" ry="14" fill="black" />
              ))}
            </mask>
          )}
        </defs>

        {                                                                                     
                                                                                             
                                                                                                
                                                                                             }
        {spots.length > 0 && <rect className="spot" x="0" y="0" width={w} height={h} fill="var(--scrim)" mask="url(#inkspot)" />}

        <g filter="url(#inkglow)">
          {drawn.map((m) => {
            switch (m.kind) {
              case 'underline':
              case 'strike': {
                const yy = m.kind === 'underline' ? m.y + 3 : m.y;
                return (
                  <g key={m.id} className="mark">
                    <path d={`M ${m.x} ${yy} L ${m.x + m.w} ${yy}`} {...stroke} {...reveal(m.w)} />
                    {m.kind === 'underline' && m.label && <Tag spot={tagSpots.get(m.id)} label={m.label} step={m.step} />}
                  </g>
                );
              }
              case 'ring': {
                const r = ringRadius(m.w, m.h);
                const pad = 4;
                const x = m.x - pad;
                const y = m.y - pad;
                const bw = m.w + pad * 2;
                const bh = m.h + pad * 2;
                return (
                  <g key={m.id} className="mark">
                    <rect x={x} y={y} width={bw} height={bh} rx={r} ry={r} {...stroke} fill="var(--frame-tint, transparent)" {...reveal((bw + bh) * 2)} />
                    {m.label && <Tag spot={tagSpots.get(m.id)} label={m.label} step={m.step} />}
                  </g>
                );
              }
              case 'frame': {
                                                                                        
                return (
                  <g key={m.id} className="mark">
                    <rect
                      className={still ? undefined : 'marquee'}
                      x={m.x}
                      y={m.y}
                      width={m.w}
                      height={m.h}
                      rx="8"
                      ry="8"
                      fill="var(--frame-tint)"
                      stroke="var(--pen)"
                      strokeWidth="2.5"
                      strokeDasharray="8 5"
                      strokeLinejoin="round"
                      style={{ transformOrigin: `${m.x}px ${m.y}px` }}
                    />
                    {m.label && <Tag spot={tagSpots.get(m.id)} label={m.label} step={m.step} />}
                  </g>
                );
              }
              case 'arrow': {
                const a = arrowPath(m.x1, m.y1, m.x2, m.y2);
                const ms = drawMs(a.len);
                return (
                  <g key={m.id} className="mark">
                    <path d={a.d} {...stroke} {...reveal(a.len)} />
                    <path d={a.head} {...stroke} className={still ? undefined : 'head'} style={{ ['--delay' as any]: `${ms}ms` }} />
                    {                                                                       
                                                                                             
                                                                         }
                    {m.label && <Tag spot={tagSpots.get(m.id)} label={m.label} />}
                  </g>
                );
              }
              case 'check':
                return (
                  <g key={m.id} className="mark">
                    <path d={`M ${m.x - 8} ${m.y} L ${m.x - 2} ${m.y + 6} L ${m.x + 9} ${m.y - 7}`} {...stroke} {...reveal(26)} />
                  </g>
                );
              case 'cross':
                return (
                  <g key={m.id} className="mark">
                    <path d={`M ${m.x - 7} ${m.y - 7} L ${m.x + 7} ${m.y + 7} M ${m.x + 7} ${m.y - 7} L ${m.x - 7} ${m.y + 7}`} {...stroke} {...reveal(40)} />
                  </g>
                );
              default:
                return null;
            }
          })}
        </g>

        {  
                                                        
          
                                                                                                 
                                                                                                   
                                                                                                  
                                                                                                    
                                                                        
          
                                                                                             
                                                                                                 
                                                                                                 
                      
           }
        <g>
          {drawn.map((m) => {
            if (m.kind === 'point') {
              return (
                <g key={m.id} className="mark mark-point" style={{ ['--draw' as any]: '240ms' }}>
                  {!still && <circle className="pulse" cx={m.x} cy={m.y} r="15" fill="none" stroke="var(--pen)" strokeWidth="2.5" />}
                  <circle cx={m.x} cy={m.y} r="9" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="5" />
                  <circle cx={m.x} cy={m.y} r="9" fill="none" stroke="var(--pen)" strokeWidth="2.5" />
                  <circle cx={m.x} cy={m.y} r="1.6" fill="var(--pen)" />
                  {m.label && <Tag spot={tagSpots.get(m.id)} label={m.label} step={m.step} />}
                </g>
              );
            }
            if (m.kind === 'callout') {
                                                                                                     
                                                                                              
                                                                                             
              const s = calloutSpots.get(m.id);
              if (!s) return null;
              const len = Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y);
              const d = `M ${s.to.x} ${s.to.y} L ${s.from.x} ${s.from.y}`;
              const r = { className: still ? undefined : 'draw', style: { ['--len' as any]: len, ['--draw' as any]: `${calloutDrawMs(len)}ms` } };
              return (
                <g key={m.id} className="mark callout">
                  <path d={d} fill="none" stroke="rgba(8,10,16,0.45)" strokeWidth="4" strokeLinecap="round" {...r} />
                  <path d={d} fill="none" stroke="var(--pen-paper)" strokeWidth="1.5" strokeLinecap="round" {...r} />
                  <circle cx={s.to.x} cy={s.to.y} r="4.5" fill="rgba(8,10,16,0.45)" />
                  <circle cx={s.to.x} cy={s.to.y} r="3" fill="var(--pen-paper)" />
                </g>
              );
            }
            if (m.kind === 'num') {
              return (
                <g key={m.id} className={still ? 'mark' : 'mark badge'} style={{ transformOrigin: `${m.x}px ${m.y}px` }}>
                  <circle cx={m.x} cy={m.y} r="10.5" fill="rgba(0,0,0,0.35)" />
                  <circle cx={m.x} cy={m.y} r="9" fill="var(--tag-bg)" />
                  <text x={m.x} y={m.y + 4} textAnchor="middle" className="tag-num">
                    {m.n}
                  </text>
                </g>
              );
            }
            return null;
          })}
        </g>
      </svg>

      {                                                                                  }
      {notes.map((n) => (
        <div key={n.id} className="ink-note" style={{ left: n.box.x, top: n.box.y, width: n.box.w }} aria-hidden>
          {n.text}
        </div>
      ))}

      {                                                                                           
                              }
      {callouts.map((c) => {
        const s = calloutSpots.get(c.id);
        if (!s) return null;
        const len = Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y);
        return (
          <div
            key={c.id}
            className="ink-callout"
            data-step={c.step ? '' : undefined}
            style={{ left: s.pill.x, top: s.pill.y, width: s.pill.w, height: CALLOUT_H, ['--delay' as any]: `${still ? 0 : calloutDrawMs(len)}ms` }}
            aria-hidden
          >
            {c.step ? <span className="ink-callout-step">{c.step}</span> : null}
            <span className="ink-callout-text">{c.label}</span>
          </div>
        );
      })}

      {  
                                                                                                                                                                                                                          
   









}
      {sheets
        .filter((sh) => sh.items.length > 0 || (!!sh.sheet.title && !sh.sheet.closed))
        .map((sh) => (
          <Sheet
            key={sh.sheet.id}
            sheet={sh.sheet}
            items={sh.items}
            coming={sh.sheet.id === openCard ? coming : []}
            vw={w}
            vh={h}
            still={!!still}
            moved={moved[sh.sheet.id]}
            onGrip={(e) => grip(sh.sheet.id, e)}
            onClose={onCardClose ? () => onCardClose(sh.sheet.id) : undefined}
          />
        ))}
    </>
  );
});

type SheetMark = Extract<Mark, { kind: 'sheet' }>;
type SheetItem = Extract<Mark, { kind: 'shape' | 'line' | 'text' | 'dot' | 'graph' | 'timeline' | 'node' | 'edge' | 'group' | 'caption' | 'sheetCallout' }>;
type CardCallout = Extract<SheetItem, { kind: 'sheetCallout' }>;

                                                                                                   
                                                              
const cardCalloutSpots = new Map<string, Map<string, CalloutSpot>>();

                                                                                                   
                                                                                                
function cardCallouts(cardId: string, known: CardCallout[], landed: Set<string>, scene: CardScene, w: number, h: number, px: (u: number) => number, py: (u: number) => number): Map<string, CalloutSpot> {
  let kept = cardCalloutSpots.get(cardId);
  if (!kept) {
    kept = new Map();
    cardCalloutSpots.set(cardId, kept);
    while (cardCalloutSpots.size > 24) cardCalloutSpots.delete(cardCalloutSpots.keys().next().value as string);
  }
  const fixed = known.flatMap((c) => (kept!.has(c.id) ? [kept!.get(c.id)!] : []));
  const asks = known.filter((c) => !kept!.has(c.id)).map((c) => ({ id: c.id, x: px(c.x), y: py(c.y), w: calloutWidth(c.label, c.step) }));
  const spots = new Map<string, CalloutSpot>(fixed.map((f) => [f.id, f]));
  for (const [id, s] of placeCardCallouts(asks, scene, w, h, fixed)) spots.set(id, s);
  for (const id of landed) {
    const s = spots.get(id);
    if (s) kept.set(id, s);
  }
  return spots;
}

                                                                                                
                                                   
                                                                                                
                                                                                
function nodesOf(items: SheetItem[]) {
  return items
    .filter((m): m is Extract<Mark, { kind: 'node' }> => m.kind === 'node')
    .map((n) => ({ id: n.nodeId, label: n.label, step: n.step }));
}
function edgesOf(items: SheetItem[]): FlowEdge[] {
  return items
    .filter((m): m is Extract<Mark, { kind: 'edge' }> => m.kind === 'edge')
    .map((e) => ({ id: e.id, from: e.from, to: e.to, label: e.label || undefined, arrow: e.arrow }));
}

type FlowEdge = GraphEdge & { id: string; arrow: boolean };
                                                                                          
type EdgePathOf = ReturnType<typeof layoutGraph>['paths'][number];
                                                                                                  
                                                                                  
type Flow = {
  nodes: GraphNode[];
  edges: FlowEdge[];
  groups: Array<Extract<Mark, { kind: 'group' }>>;
  captions: Array<Extract<Mark, { kind: 'caption' }>>;
                                                                                      
  notes: FlowNote[];
};

                                 
  
                                                                                             
                                                                                      
                                                                                                
                                                                                                
                                 
  
                                                                                                
                                                                                               
                                                                                                 
                                                                                    
  
                                                                                                  
                                                                                                
                                                                                   
                                                                                          
                                                                                                 
                                                                                                                  
                                                                                                
                                                                                          
function layFlow(flow: Flow, direction: Direction, w: number, h: number) {
  return layoutGraph(flow.nodes, flow.edges, { x: 0, y: 0, w: Math.max(80, w), h: Math.max(44, h) }, penNodeSize, penTagWidth, direction, captionMeasure(flow.captions));
}
type Laid = ReturnType<typeof layFlow>;

                                                                                                    
                                                                                                  
                                                                                                    
const FLOW_AIR = 14;
function flowReach(laid: Laid, flow: Flow, on: (id: string) => boolean): number {
  let b = 0;
  for (const n of laid.nodes) if (on(n.id)) b = Math.max(b, n.y + n.h);
  for (const p of laid.paths) {
    if (!on((p as typeof p & FlowEdge).id)) continue;
    b = Math.max(b, p.y1, p.y2);
                                                                                               
    if (p.bend) {
      const den = p.y1 - 2 * p.bend.y + p.y2;
      const t = den === 0 ? -1 : (p.y1 - p.bend.y) / den;
      if (t > 0 && t < 1) b = Math.max(b, (1 - t) * (1 - t) * p.y1 + 2 * (1 - t) * t * p.bend.y + t * t * p.y2);
    }
  }
  for (const l of laid.labels) if (on((laid.paths[l.edge] as (EdgePathOf & Partial<FlowEdge>) | undefined)?.id ?? '')) b = Math.max(b, l.box.y + l.box.h);
  for (const s of laid.captions) {
    const c = flow.captions.find((x) => x.nodeId === s.nodeId);
    if (c && on(c.id)) b = Math.max(b, s.box.y + s.box.h);
  }
  for (const g of flow.groups) {
    if (!on(g.id)) continue;
    const gb = groupBox(g.members, laid.nodes);
    if (gb) b = Math.max(b, gb.y + gb.h);
  }
  return b > 0 ? b + FLOW_AIR : 0;
}

function AutoCard({ flow, laid, shown, still }: { flow: Flow; laid: Laid; shown?: Set<string>; still: boolean }) {
  if (!flow.nodes.length) return null;
  const at = new Map(laid.nodes.map((n) => [n.id, n]));
                                                                                            
                                                                                               
                                                                                                 
  const warm = laid.depth >= 2 ? sinkIds(flow.nodes, flow.edges) : new Set<string>();
                                                                                         
  const on = (id: string) => !shown || shown.has(id);

  return (
    <>
      {                                                                                         }
      {flow.groups.filter((g) => on(g.id)).map((g) => {
        const b = groupBox(g.members, laid.nodes);
        return b ? <PenGroup key={g.id} x={b.x} y={b.y} w={b.w} h={b.h} label={g.label} /> : null;
      })}
      {                                                                                       
                                                                                               
                                                                           }
      {laid.paths.map((p) => {
        const e = p as typeof p & FlowEdge;
        if (!on(e.id)) return null;
        const s = p.bend ? bowPath(p.x1, p.y1, p.bend, p.x2, p.y2) : straightPath(p.x1, p.y1, p.x2, p.y2);
        return (
          <g key={e.id}>
            <PenStroke d={s.d} len={s.len} still={still} />
            {e.arrow && <PenStroke d={s.head} len={PEN.headLen * 2} still={still} />}
          </g>
        );
      })}
      {laid.nodes.filter((n) => on(n.id)).map((n) =>
        warm.has(n.id) ? (
          <g key={n.id} style={{ ['--pen-node-fill' as string]: 'var(--sheet-fill-2)' }}>
            <PenNode x={n.x} y={n.y} label={n.label} step={n.step} still={still} />
          </g>
        ) : (
          <PenNode key={n.id} x={n.x} y={n.y} label={n.label} step={n.step} still={still} />
        ),
      )}
      {                                                                                            
                                                                                           
                                                                                             
                                                                                             }
      {                                                                                          
                                                                                       }
      {laid.labels.filter((l) => on((laid.paths[l.edge] as (EdgePathOf & Partial<FlowEdge>) | undefined)?.id ?? '')).map((l) => (
        <g key={`l${l.edge}`}>
          {l.on && <rect x={l.box.x} y={l.box.y - 1} width={l.box.w} height={l.box.h + 2} rx={4} className="ink-label-chip" />}
          <text x={l.x} y={l.y} textAnchor={l.anchor} className="pen-small">
            {l.text}
          </text>
        </g>
      ))}
      {                                                                                           
                                                                                              
                            }
      {laid.captions.map((s) => {
        const c = flow.captions.find((x) => x.nodeId === s.nodeId);
        if (!c || !on(c.id)) return null;
        return s.lines.map((l, i) => <PenCaption key={`${c.id}-${i}`} x={s.x} y={s.y + i * CAP_LINE} text={l} anchor={s.anchor} />);
      })}
    </>
  );
}

function groupSheets(marks: Mark[]): Array<{ sheet: SheetMark; items: SheetItem[] }> {
  const out: Array<{ sheet: SheetMark; items: SheetItem[] }> = [];
  for (const m of marks) {
    if (m.kind === 'sheet') out.push({ sheet: m, items: [] });
    else if (SHEET_KINDS.has(m.kind) && out.length) out[out.length - 1].items.push(m as SheetItem);
  }
  return out;
}

                                                                                                 
                                                                                               
                                               
   
                                                                                                                                                                                               
   




const flowChoice = new Map<string, boolean>();

function placedAsFlow(sheet: SheetMark, all: SheetItem[]) {
  const now = flowFromPlaced(all as Parameters<typeof flowFromPlaced>[0]);
                                                                                                
                                                                                                
                                                                                                     
  const boxes = all.filter((m) => m.kind === 'shape').length;
  const lines = all.filter((m) => m.kind === 'line').length;
  const other = all.some((m) => m.kind !== 'shape' && m.kind !== 'line' && m.kind !== 'text');
  if (!other && (boxes < 2 || lines < 1)) return now;
  const was = flowChoice.get(sheet.id);
  if (was === undefined) {
    flowChoice.set(sheet.id, !!now);
    while (flowChoice.size > 24) flowChoice.delete(flowChoice.keys().next().value as string);
    return now;
  }
  return was ? now : null;
}

                                                                                       
const NOTE_LINE = 18;
const NOTE_GAP = 8;
                                                                                              
                                                                                  
                                                                                      
const TITLE_LINE = 22;
                                                                                          
const NOTE_ABOVE_AIR = 12;

                                                                                       
const paperGrown = new PaperGrowth();

                                                                                           
                                                                                                   
                                                                                                   
                                                                
function shapeBox(m: Extract<SheetItem, { kind: 'shape' }>, px: (u: number) => number, py: (u: number) => number, inner: number) {
  const lines = m.label ? wrapLabel(m.label, px(m.w) - 24) : [];
  const want = lines.length ? Math.max(...lines.map(labelWidth)) + 24 : 0;
  const sw0 = px(m.w);
  const sw = Math.min(inner, Math.max(sw0, want));
  const sh = Math.max(py(m.h), lines.length > 1 ? 44 : 0);
  const x = Math.max(0, Math.min(inner - sw, px(m.x) - (sw - sw0) / 2));
  return { lines, sw, sh, x, y: py(m.y) };
}

                                                                                                   
                                                                                 
function textIsNote(m: Extract<SheetItem, { kind: 'text' }>, shapes: Array<Extract<SheetItem, { kind: 'shape' }>>): boolean {
  const sentence = m.text.trim().split(/\s+/).length >= 3;
  const clearOfBoxes = shapes.length > 0 && (m.y < Math.min(...shapes.map((s) => s.y)) || m.y > Math.max(...shapes.map((s) => s.y + s.h)));
  return sentence && clearOfBoxes;
}

                                                                                               
                                                                                                   
                                                                                                
function cardScene(all: SheetItem[], shapes: Array<Extract<SheetItem, { kind: 'shape' }>>, px: (u: number) => number, py: (u: number) => number, inner: number): CardScene {
  const boxes = shapes.map((s) => shapeBox(s, px, py, inner));
  const shapeRects = boxes.map((b) => ({ x: b.x, y: b.y, w: b.sw, h: b.sh }));
  const rooms = boxes.map((b, i) => (shapes[i].shape === 'ellipse' ? { x: b.x, y: b.y, w: b.sw, h: b.sh, round: true } : { x: b.x, y: b.y, w: b.sw, h: b.sh }));
  const words: Box[] = [];
  for (const b of boxes) {
    if (!b.lines.length) continue;
    const lw = Math.max(...b.lines.map(labelWidth));
    words.push({ x: b.x + b.sw / 2 - lw / 2, y: b.y + b.sh / 2 - b.lines.length * 8, w: lw, h: b.lines.length * 16 });
  }
  const lines: CardScene['lines'] = [];
  for (const m of all) {
    if (m.kind === 'line') {
      const a = { x: px(m.x1), y: py(m.y1) };
      const z = { x: px(m.x2), y: py(m.y2) };
      lines.push([a, z]);
      if (m.label) {
        const w = labelWidth(m.label) * (11 / 12);
        words.push(lineLabelBox(lineLabelAt(a.x, a.y, z.x, z.y, w, rooms), w));
      }
    } else if (m.kind === 'text' && m.text.trim()) {
                                                                                                
                                                                                                 
                                    
      const tw = labelWidth(m.text.trim()) * (textIsNote(m, shapes) ? 1 : 13 / 12);
      words.push({ x: Math.max(0, Math.min(px(m.x), inner - tw)), y: py(m.y), w: tw, h: 18 });
    } else if (m.kind === 'dot') {
      shapeRects.push({ x: px(m.x) - 4, y: py(m.y) - 4, w: 8, h: 8 });
      if (m.label) {
        const w = labelWidth(m.label) * (11 / 12);
        words.push({ x: px(m.x) - w / 2, y: py(m.y) - 20, w, h: 14 });
      }
    } else if (m.kind === 'graph' || m.kind === 'timeline') {
      words.push({ x: px(m.x), y: py(m.y), w: px(m.w), h: py(m.h) });
    }
  }
  return { shapes: shapeRects, words, lines };
}

                                                                                                  
                                                                                                    
                                                                                                     
function placedReach(items: SheetItem[], px: (u: number) => number, py: (u: number) => number, inner: number): number {
  let b = 0;
  for (const m of items) {
    switch (m.kind) {
      case 'shape': {
        const s = shapeBox(m, px, py, inner);
        b = Math.max(b, s.y + s.sh + 2);
        break;
      }
      case 'line':
        b = Math.max(b, py(m.y1) + 2, py(m.y2) + 2);
        break;
      case 'text':
                                                                                                       
        b = Math.max(b, py(m.y) + 17);
        break;
      case 'dot':
        b = Math.max(b, py(m.y) + 4);
        break;
      case 'graph':
      case 'timeline':
        b = Math.max(b, py(m.y) + py(m.h));
        break;
      default:
        break;
    }
  }
  return b;
}

function cardPlan(sheet: SheetMark, all: SheetItem[], vw: number, vh: number) {
  const auto = sheet.layout === 'auto';
  const converted = auto ? null : placedAsFlow(sheet, all);
                                                                                                  
                                                                                                    
  const autoNotes: FlowNote[] = auto
    ? all.filter((m): m is Extract<Mark, { kind: 'text' }> => m.kind === 'text' && !!m.text.trim()).slice(0, 2).map((m, i, a) => ({ id: m.id, text: m.text.trim(), where: a.length > 1 ? (i === 0 ? 'above' : 'below') : m.y < 30 ? 'above' : 'below' }))
    : [];
  const flow: Flow | null = auto
    ? {
        nodes: nodesOf(all),
        edges: edgesOf(all),
        groups: all.filter((m): m is Extract<Mark, { kind: 'group' }> => m.kind === 'group'),
        captions: all.filter((m): m is Extract<Mark, { kind: 'caption' }> => m.kind === 'caption'),
        notes: autoNotes,
      }
    : converted
      ? {
          nodes: converted.nodes,
          edges: converted.edges,
          groups: [],
          captions: converted.captions.map((c) => ({ kind: 'caption', ...c }) as Extract<Mark, { kind: 'caption' }>),
          notes: converted.notes,
        }
      : null;
  const notes = flow?.notes ?? [];
                                                                                        
                                                                                                     
                                                                                                    
                                                                                                     
                                                                                            
  const frame = sheet.box;
  if (frame) {
    const base = sheetSize(sheet, vw, vh);
    const inner = frame.w - base.pad * 2;
    const noteLines = (t: string) => (labelWidth(t) > inner ? 2 : 1);
    const noteH = notes.reduce((a, n) => a + noteLines(n.text) * NOTE_LINE + NOTE_GAP, 0);
                                                                                               
                                                                                    
    const tall = Math.max(frame.h, Math.min(Math.round(vh * 0.6), vh - frame.y - 12 - TASKBAR));
    const roomH = Math.max(44, tall - base.pad * 2 - base.title - noteH);
    const plan = flow && flow.nodes.length ? chooseFlow(flow.nodes, flow.edges, { w: inner, h: roomH }, penNodeSize, penTagWidth, captionMeasure(flow.captions)) : null;
    const draw = plan ? Math.max(44, Math.min(roomH, plan.need.h)) : base.draw;
    const sz = { w: frame.w, h: draw + base.pad * 2 + base.title + noteH, pad: base.pad, title: base.title, draw };
    return { auto, converted, flow, plan, notes, sz };
  }
                                                                                                    
                                                                                                    
                                                                                                               
                                         
  const room0 = sheetRoom(sheet, vw, vh);
  const avoid = (sheet as { avoid?: Box[] }).avoid ?? [];
  const beside = avoid.length ? Math.max(...avoid.map((a) => Math.max(a.x, vw - (a.x + a.w)))) - 24 - 28 : Infinity;
  const room = { ...room0, w: Math.max(240, Math.min(room0.w, beside)) };
                                                                                                   
                                                                                 
  const plan = flow && flow.nodes.length ? chooseFlow(flow.nodes, flow.edges, room, penNodeSize, penTagWidth, captionMeasure(flow.captions)) : null;
  const base = sheetSize(sheet, vw, vh, plan ? { w: plan.need.w, h: plan.need.h } : undefined);
                                                                                                
  const noteLines = (t: string) => (labelWidth(t) > base.w - base.pad * 2 ? 2 : 1);
  const noteH = notes.reduce((a, n) => a + noteLines(n.text) * NOTE_LINE + NOTE_GAP, 0);
  const sz = { ...base, h: base.h + noteH };
  return { auto, converted, flow, plan, notes, sz };
}

                                                                                               
                                                                                                  
                                                                                 
export function cardSize(sheet: Mark, items: Mark[], vw: number, vh: number): { w: number; h: number } | null {
  if (sheet.kind !== 'sheet') return null;
  const its = items.filter((m): m is SheetItem => SHEET_KINDS.has(m.kind));
  if (!its.length) return null;
  const { sz } = cardPlan(sheet as SheetMark, its, vw, vh);
  return { w: sz.w, h: sz.h };
}

                                                                                              
                                                                                              
                                                                                              
                                        
function Sheet({
  sheet,
  items,
  coming = [],
  vw,
  vh,
  still,
  moved,
  onGrip,
  onClose,
}: {
  sheet: SheetMark;
  items: SheetItem[];
  coming?: SheetItem[];
  vw: number;
  vh: number;
  still: boolean;
  moved?: { dx: number; dy: number };
  onGrip?: (e: ReactPointerEvent) => void;
  onClose?: () => void;
}) {
                                                                                                 
                                                                                               
                                                                                         
  const shown = new Set<string>();
  for (const m of items) {
    shown.add(m.id);
    if (m.kind === 'node') shown.add(m.nodeId);
  }
                                                                                               
  const all = coming.length ? [...items, ...coming.filter((m) => !shown.has(m.id))] : items;
                                                                                           
    
                                                                                               
                                                                                              
                                                                                                 
                                                                                              
                                                                                   
    
                                                                                           
                                                                                               
                                   
    
                                                                                                   
                                                                                                
                                                                                            
    
                                                                                                
                                                                                            
  const { converted, flow, plan, notes, sz } = cardPlan(sheet, all, vw, vh);
  const noteOn = (n: FlowNote) => shown.has(n.id);
                                                                                                
                                                                               
  const aboveAll = notes.filter((n) => n.where === 'above');
  const under = notes.filter((n) => n.where === 'below' && noteOn(n));
                                                                                      
                                                                                                  
                                                                                                  
                                                                                              
  const box = sheet.box ?? { x: Math.max(12, Math.round((vw - sz.w) / 2)), y: Math.max(12, Math.round((vh - sz.h) / 2)), w: sz.w, h: sz.h };
  const inner = sz.w - sz.pad * 2;
  const dh = sz.draw;
  const px = (u: number) => Math.round(((u * inner) / 100) * 10) / 10;
  const py = (u: number) => Math.round(((u * dh) / 100) * 10) / 10;
  const laid = flow && plan && flow.nodes.length ? layFlow(flow, plan.direction, inner, dh) : null;
  const on = (id: string) => shown.has(id);
                                                                                                   
                                                                                             
                                                                                                  
                                                                                                   
                                                                     
  const aboveH = aboveAll.reduce((a, n) => a + (labelWidth(n.text) > inner ? 2 : 1) * NOTE_LINE + NOTE_GAP, 0);
  const drawTop = sz.pad + sz.title + aboveH;
                                                                                                 
                                                                                               
                                                                           
  const shapes = all.filter((m): m is Extract<SheetItem, { kind: 'shape' }> => m.kind === 'shape');
  const twoCol = shapes.some((s) => s.x + s.w <= 50) && shapes.some((s) => s.x >= 50);
                                                                                                                    
                                                                                                   
                                                                                          
  const drawnBoxes = shapes.map((s) => {
    const g = shapeBox(s, px, py, inner);
    return { g: { x: g.x, y: g.y, w: g.sw, h: g.sh }, o: { x: px(s.x), y: py(s.y), w: px(s.w), h: py(s.h) } };
  });
  const grownBoxes = drawnBoxes.filter((b) => b.g.w > b.o.w + 0.5 || b.g.h > b.o.h + 0.5);
                                                                                             
  const shapeBoxes = drawnBoxes.map((b, i) => (shapes[i].shape === 'ellipse' ? { ...b.g, round: true } : b.g));
                                                                               
                                                                                             
  const callouts = flow ? [] : all.filter((m): m is CardCallout => m.kind === 'sheetCallout' && !!m.label.trim());
  const calloutSpots = callouts.length ? cardCallouts(sheet.id, callouts, shown, cardScene(all, shapes, px, py, inner), inner, dh, px, py) : new Map<string, CalloutSpot>();
  const calloutFoot = callouts.reduce((b, c) => {
    const s = on(c.id) ? calloutSpots.get(c.id) : undefined;
    return s ? Math.max(b, s.pill.y + s.pill.h + 2, s.to.y + 4) : b;
  }, 0);
  const reach = Math.max(laid && flow ? flowReach(laid, flow, on) : 0, converted ? 0 : placedReach(flow ? items.filter((m) => m.kind !== 'text') : items, px, py, inner), calloutFoot);
  const want = paperWant({
    pad: sz.pad,
    titleLine: sheet.title ? TITLE_LINE : 0,
    drawTop,
    noteFoot: aboveAll.some(noteOn) ? drawTop - NOTE_ABOVE_AIR : 0,
    reach,
    full: sz.h,
                                                                                               
                                                                                                  
                                                                                                                   
                                        
    done: (!!sheet.closed && !!laid) || under.length > 0,
  });
  const paperH = paperGrown.grownTo(sheet.id, want);
  const stroke = { fill: 'none', stroke: 'var(--pen)', strokeWidth: 2.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const reveal = (len: number) => ({ className: still ? undefined : 'draw', style: { ['--len' as any]: len, ['--draw' as any]: `${drawMs(len)}ms` } });
                                                                                      
                                                                                                  
                                                                                                  
                                                                                                 
                                                                                                    
  const tabbed = !!sheet.title;
  const left = Math.max(0, Math.min(vw - 48, box.x + (moved?.dx ?? 0)));
  const top = Math.max(0, Math.min(vh - TAB_H, box.y + (moved?.dy ?? 0)));
  return (
    <div className="ink-sheet-frame" style={{ left, top, width: sz.w }}>
      {tabbed && (
        <div className="ink-sheet-tab" style={{ maxWidth: sz.w }}>
          <button type="button" className="ink-sheet-grip" aria-label="Move this card" onPointerDown={onGrip}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <circle cx="9" cy="6" r="1.5" />
              <circle cx="15" cy="6" r="1.5" />
              <circle cx="9" cy="12" r="1.5" />
              <circle cx="15" cy="12" r="1.5" />
              <circle cx="9" cy="18" r="1.5" />
              <circle cx="15" cy="18" r="1.5" />
            </svg>
          </button>
          <span className="ink-sheet-tab-title">{sheet.title}</span>
          <button type="button" className="ink-sheet-close" aria-label="Close this card" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}
    <div className="ink-sheet" data-tabbed={tabbed ? 'true' : undefined} style={{ width: sz.w, height: tabbed ? Math.max(sz.pad * 2, paperH - sz.title) : paperH, padding: sz.pad }} aria-hidden>
      {                                                                                       
                                                                                                
                                                                                               
                                                            }
      {aboveAll.map((n) => (
        <div key={n.id} className="ink-sheet-note ink-sheet-note-above" data-waiting={noteOn(n) ? undefined : ''}>
          {n.text}
        </div>
      ))}
      <svg className="ink-sheet-draw" width={inner} height={dh} viewBox={`0 0 ${inner} ${dh}`}>
        {flow && laid && <AutoCard flow={flow} laid={laid} shown={shown} still={still} />}
        {!converted && items.map((m) => {
                                                                                                 
          if (flow && m.kind === 'text') return null;
          switch (m.kind) {
            case 'shape': {
              const { lines, sw, sh, x, y } = shapeBox(m, px, py, inner);
              const cx = x + sw / 2;
              const cy = y + sh / 2;
              const fill = twoCol && m.x >= 50 ? 'var(--sheet-fill-2)' : 'var(--sheet-fill)';
              const label = (
                <>
                  {lines.length > 0 && (
                    <text x={cx} y={cy + 4 - (lines.length - 1) * 8} textAnchor="middle" className="sheet-label">
                      {lines.map((l, i) => (
                        <tspan key={i} x={cx} dy={i === 0 ? 0 : 16}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                  )}
                  {m.step ? (
                    <g className={still ? undefined : 'badge'} style={{ transformOrigin: `${x}px ${y}px` }}>
                      <circle cx={x} cy={y} r="9" fill="var(--tag-bg)" />
                      <text x={x} y={y + 4} textAnchor="middle" className="tag-num">
                        {m.step}
                      </text>
                    </g>
                  ) : null}
                </>
              );
              if (m.shape === 'ellipse') {
                return (
                  <g key={m.id} className="mark">
                    <ellipse cx={cx} cy={cy} rx={sw / 2} ry={sh / 2} {...stroke} fill={fill} {...reveal(ellipseLen(sw / 2, sh / 2))} />
                    {label}
                  </g>
                );
              }
              if (m.shape === 'diamond') {
                return (
                  <g key={m.id} className="mark">
                    <path d={`M ${cx} ${y} L ${x + sw} ${cy} L ${cx} ${y + sh} L ${x} ${cy} Z`} {...stroke} fill={fill} {...reveal(2 * Math.hypot(sw, sh))} />
                    {label}
                  </g>
                );
              }
              return (
                <g key={m.id} className="mark">
                  <rect x={x} y={y} width={sw} height={sh} rx="8" ry="8" {...stroke} fill={fill} {...reveal(2 * (sw + sh))} />
                  {label}
                </g>
              );
            }
            case 'line': {
                                                                                                    
                                                                                                    
              const [x1, y1] = clearEnd(px(m.x1), py(m.y1), px(m.x2), py(m.y2), grownBoxes);
              const [x2, y2] = clearEnd(px(m.x2), py(m.y2), px(m.x1), py(m.y1), grownBoxes);
              const a = straightPath(x1, y1, x2, y2);
                                                                                                
                                                                                               
                                                                                 
              const at = m.label ? lineLabelAt(x1, y1, x2, y2, labelWidth(m.label) * (11 / 12), shapeBoxes) : null;
              return (
                <g key={m.id} className="mark">
                  <path d={a.d} {...stroke} {...reveal(a.len)} />
                  {m.arrow && <path d={a.head} {...stroke} className={still ? undefined : 'head'} style={{ ['--delay' as any]: `${drawMs(a.len)}ms` }} />}
                  {at && (
                    <text x={at.x} y={at.y} textAnchor={at.anchor} className="sheet-small">
                      {m.label}
                    </text>
                  )}
                </g>
              );
            }
            case 'text': {
              const note = textIsNote(m, shapes);
                                                                                                                    
                                                                              
              const tw = labelWidth(m.text.trim()) * (note ? 1 : 13 / 12);
              const tx = Math.max(0, Math.min(px(m.x), inner - tw));
              return (
                <g key={m.id} className="mark">
                  <text x={tx} y={py(m.y) + 12} className={note ? 'sheet-note' : 'sheet-text'}>
                    {m.text}
                  </text>
                </g>
              );
            }
            case 'dot':
              return (
                <g key={m.id} className="mark">
                  <circle cx={px(m.x)} cy={py(m.y)} r="4" fill="var(--pen)" />
                  {m.label && (
                    <text x={px(m.x)} y={py(m.y) - 9} textAnchor="middle" className="sheet-small">
                      {m.label}
                    </text>
                  )}
                </g>
              );
            case 'graph': {
                                                                                              
                                                                                                
                                                            
              const b = { x: px(m.x), y: py(m.y), w: px(m.w), h: py(m.h) };
              const title = m.title ? (
                <text x={b.x} y={b.y + 12} className="sheet-label">
                  {m.title}
                </text>
              ) : null;
              if (m.style === 'line') {
                const l = lineLayout(m.points, b, !!m.title);
                const ms = drawMs(l.len);
                return (
                  <g key={m.id} className="mark">
                    {title}
                    <line x1={b.x} y1={l.baseline} x2={b.x + b.w} y2={l.baseline} className="sheet-axis" />
                    {l.pts.length > 1 && <path d={l.path} {...stroke} {...reveal(l.len)} />}
                    {l.pts.map((p, i) => (
                      <g key={i} className={still ? undefined : 'after'} style={{ ['--delay' as any]: `${Math.round((ms * (i + 0.5)) / l.pts.length)}ms` }}>
                        <circle cx={p.x} cy={p.y} r="4" fill="var(--pen)" />
                        <text x={p.x} y={p.y - 8} textAnchor="middle" className="sheet-value">
                          {p.value}
                        </text>
                        <text x={p.x} y={l.labelY} textAnchor="middle" className="sheet-small">
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              }
              const l = barLayout(m.points, b, !!m.title);
              return (
                <g key={m.id} className="mark">
                  {title}
                  <line x1={b.x} y1={l.baseline} x2={b.x + b.w} y2={l.baseline} className="sheet-axis" />
                  {l.bars.map((bar, i) => (
                    <g key={i}>
                      <rect
                        x={bar.x}
                        y={bar.y}
                        width={bar.w}
                        height={bar.h}
                        rx="3"
                        ry="3"
                        className={still ? 'sheet-bar' : 'sheet-bar grow'}
                        style={{ transformOrigin: `${bar.x + bar.w / 2}px ${l.baseline}px`, ['--delay' as any]: `${i * 70}ms` }}
                      />
                      <g className={still ? undefined : 'after'} style={{ ['--delay' as any]: `${i * 70 + 260}ms` }}>
                        <text x={bar.x + bar.w / 2} y={bar.y - 4} textAnchor="middle" className="sheet-value">
                          {bar.value}
                        </text>
                        <text x={bar.x + bar.w / 2} y={l.labelY} textAnchor="middle" className="sheet-small">
                          {bar.label}
                        </text>
                      </g>
                    </g>
                  ))}
                </g>
              );
            }
            case 'timeline': {
                                                                                                
                                                          
              const b = { x: px(m.x), y: py(m.y), w: px(m.w), h: py(m.h) };
              const l = timelineLayout(m.events, b, !!m.title);
              const len = Math.max(1, l.x2 - l.x1);
              const ms = drawMs(len);
                                                                                           
                                                                                               
                                                                                             
                                                                
              const stacked = l.dots.length > 4;
              return (
                <g key={m.id} className="mark">
                  {m.title && (
                    <text x={b.x} y={b.y + 12} className="sheet-label">
                      {m.title}
                    </text>
                  )}
                  <path d={`M ${l.x1} ${l.y} L ${l.x2} ${l.y}`} {...stroke} {...reveal(len)} />
                  {l.dots.map((d, i) => (
                    <g key={i} className={still ? undefined : 'after'} style={{ ['--delay' as any]: `${Math.round((ms * (d.x - l.x1)) / len)}ms` }}>
                      <circle cx={d.x} cy={l.y} r="5" fill="var(--surface)" stroke="var(--pen)" strokeWidth="2.5" />
                      <text x={d.x} y={d.above ? l.y - 12 : l.y + 22} textAnchor="middle" className="sheet-label">
                        {d.text}
                      </text>
                      <text x={d.x} y={stacked ? (d.above ? l.y - 26 : l.y + 36) : l.y + 18} textAnchor="middle" className="sheet-small">
                        {d.when}
                      </text>
                    </g>
                  ))}
                </g>
              );
            }
            default:
              return null;
          }
        })}
        {                                                                                        
                                                                                                   
                                                                                             
                                                                                                
                                                              }
        {callouts.filter((c) => on(c.id)).map((c) => {
          const s = calloutSpots.get(c.id);
          if (!s) return null;
          const len = Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y);
          const ms = calloutDrawMs(len);
          const { x, y, w } = s.pill;
          return (
            <g key={c.id} className="mark sheet-callout" data-callout={c.label}>
              <path d={`M ${s.to.x} ${s.to.y} L ${s.from.x} ${s.from.y}`} className={still ? 'sheet-leader' : 'sheet-leader draw'} style={{ ['--len' as any]: len, ['--draw' as any]: `${ms}ms` }} />
              <circle cx={s.to.x} cy={s.to.y} r="3" className="sheet-leader-dot" />
              <g className={still ? undefined : 'after'} style={{ ['--delay' as any]: `${ms}ms` }}>
                <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={CALLOUT_H - 1} rx={(CALLOUT_H - 1) / 2} className="sheet-callout-pill" />
                {c.step ? (
                  <>
                    <circle cx={x + 12} cy={y + CALLOUT_H / 2} r="8" fill="var(--tag-bg)" />
                    <text x={x + 12} y={y + CALLOUT_H / 2 + 3.5} textAnchor="middle" className="sheet-callout-step">
                      {c.step}
                    </text>
                    <text x={x + 28} y={y + CALLOUT_BASELINE} className="sheet-callout-text">
                      {c.label}
                    </text>
                  </>
                ) : (
                  <text x={x + w / 2} y={y + CALLOUT_BASELINE} textAnchor="middle" className="sheet-callout-text">
                    {c.label}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>
      {under.map((n) => (
        <div key={n.id} className="ink-sheet-note ink-sheet-note-below">
          {n.text}
        </div>
      ))}
    </div>
    </div>
  );
}

                                                                                      
const TAB_H = 28;

                                                                                                 
export const CARD_DRAG_CANCEL = 'wren:card-drag-cancel';

function Tag({ spot, label, step }: { spot?: TagSpot; label: string; step?: number }) {
                                                                                                  
                                                                                                
                                                              
  if (!spot) return null;
  const text = label.length > 28 ? `${label.slice(0, 27)}…` : label;
  const tw = penTagWidth(label, step);
  const tx = spot.x;
  const ty = spot.y;
  return (
    <g className="tag">
      <rect x={tx} y={ty} width={tw} height={PEN.tagH} rx="6" fill="var(--tag-bg)" />
      {step ? (
        <>
          <circle cx={tx + 12} cy={ty + 10} r="7" fill="var(--tag-ink)" opacity="0.22" />
          <text x={tx + 12} y={ty + 14} textAnchor="middle" className="tag-step">
            {step}
          </text>
          <text x={tx + 24} y={ty + 14} className="tag-text">
            {text}
          </text>
        </>
      ) : (
        <text x={tx + 8} y={ty + 14} className="tag-text">
          {text}
        </text>
      )}
    </g>
  );
}
