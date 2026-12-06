   
                                                                                                                                                                                                                                                                                    
  
                                                                                                                                                                       
   



























import { memo, type ReactNode } from 'react';

                                                                                              
export const PEN = {
                               
  w: 2.5,
                                                                                     
  caseW: 5.5,
                    
  tagH: 22,
  tagR: 7,
  tagPadX: 9,
  tagCharW: 6.6,
                                                         
  tagStepW: 18,
                               
  badgeR: 10,
                    
  headLen: 12,
  headSpread: Math.PI / 6.5,
                                                                                      
    
                                                                                                  
                                                                                                 
                                                                                                
                                                   
  nodeR: 10,
  nodeMinW: 96,
  nodeMaxW: 200,
  nodeH: 44,
  nodeH2: 64,
  nodePadX: 12,
  nodeCharW: 7,
                                                                                 
  nodeGap: 24,
  groupPad: 16,
                                                                                                  
  speed: 600,
  minMs: 140,
  maxMs: 700,
} as const;

                                                              
export function penDrawMs(len: number): number {
  return Math.round(Math.min(PEN.maxMs, Math.max(PEN.minMs, (len / PEN.speed) * 1000)));
}

                                                                                           
export function penTagWidth(label: string, step?: number): number {
  const text = label.length > 28 ? `${label.slice(0, 27)}…` : label;
  return text.length * PEN.tagCharW + PEN.tagPadX * 2 + (step ? PEN.tagStepW : 0);
}

                                                                                              
                                                                   
  
                                                                                            
                
export function penNodeSize(label: string, step?: number): { w: number; h: number; lines: 1 | 2 } {
  const room = PEN.nodeMaxW - PEN.nodePadX * 2 - (step ? PEN.tagStepW : 0);
  const want = label.length * PEN.nodeCharW;
  const lines: 1 | 2 = want > room ? 2 : 1;
  const raw = lines === 2 ? PEN.nodeMaxW : PEN.nodePadX * 2 + (step ? PEN.tagStepW : 0) + want;
  const w = Math.min(PEN.nodeMaxW, Math.max(PEN.nodeMinW, Math.ceil(raw / 4) * 4));
  return { w, h: lines === 2 ? PEN.nodeH2 : PEN.nodeH, lines };
}

type ShapeProps = {
                                                                              
  len?: number;
                                                                                             
  still?: boolean;
                                             
  dash?: string;
                                 
  fill?: string;
  className?: string;
};

function revealProps(len: number | undefined, still: boolean | undefined) {
  if (still || len == null) return {};
  return { className: 'pen-draw', style: { ['--len' as string]: len, ['--draw' as string]: `${penDrawMs(len)}ms` } };
}

                                                                     
  
                                                                                     
export const PenStroke = memo(function PenStroke({ d, len, still, dash, fill, className }: ShapeProps & { d: string }) {
  const r = revealProps(len, still);
  const common = { d, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, strokeDasharray: dash };
  return (
    <g className={className}>
      {fill && <path d={d} fill={fill} stroke="none" />}
      <path {...common} stroke="var(--pen-case)" strokeWidth={PEN.caseW} {...r} />
      <path {...common} stroke="var(--pen)" strokeWidth={PEN.w} {...r} />
    </g>
  );
});

                                                                                                 
export const PenBox = memo(function PenBox({ x, y, w, h, r, len, still, dash, fill, className }: ShapeProps & { x: number; y: number; w: number; h: number; r: number }) {
  const rev = revealProps(len ?? (w + h) * 2, still);
  const common = { x, y, width: w, height: h, rx: r, ry: r, fill: 'none', strokeLinejoin: 'round' as const, strokeDasharray: dash };
  return (
    <g className={className}>
      {fill && <rect x={x} y={y} width={w} height={h} rx={r} ry={r} fill={fill} stroke="none" />}
      <rect {...common} stroke="var(--pen-case)" strokeWidth={PEN.caseW} {...rev} />
      <rect {...common} stroke="var(--pen)" strokeWidth={PEN.w} {...rev} />
    </g>
  );
});

                                                                        
  
                                                                                                
                                                                      
export const PenPoint = memo(function PenPoint({ x, y, still }: { x: number; y: number; still?: boolean }) {
  return (
    <g className="pen-point">
      {!still && <circle className="pen-pulse" cx={x} cy={y} r="15" fill="none" stroke="var(--pen)" strokeWidth="2.5" />}
      <circle cx={x} cy={y} r="9" fill="none" stroke="var(--pen-case)" strokeWidth={PEN.caseW} />
      <circle cx={x} cy={y} r="9" fill="none" stroke="var(--pen)" strokeWidth={PEN.w} />
      <circle cx={x} cy={y} r="1.6" fill="var(--pen)" />
    </g>
  );
});

                                                                                           
                                                                          
export const PenTag = memo(function PenTag({ x, y, label, step }: { x: number; y: number; label: string; step?: number }) {
  const text = label.length > 28 ? `${label.slice(0, 27)}…` : label;
  const w = penTagWidth(label, step);
  const textX = x + PEN.tagPadX + (step ? PEN.tagStepW : 0);
  const midY = y + PEN.tagH / 2;
  return (
    <g className="pen-tag">
      <rect x={x} y={y} width={w} height={PEN.tagH} rx={PEN.tagR} className="pen-tag-plate" />
      {step != null && (
        <>
          <circle cx={x + PEN.tagPadX + 4} cy={midY} r="8" fill="#fff" />
          <text x={x + PEN.tagPadX + 4} y={midY + 3.5} textAnchor="middle" className="pen-tag-step">
            {step}
          </text>
        </>
      )}
      <text x={textX} y={midY + 4} className="pen-tag-text">
        {text}
      </text>
    </g>
  );
});

                                                                                               
                                             
export const PenBadge = memo(function PenBadge({ x, y, n, still }: { x: number; y: number; n: number; still?: boolean }) {
  return (
    <g className={still ? undefined : 'pen-pop'} style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y} r={PEN.badgeR + 1.5} fill="var(--pen-case)" />
      <circle cx={x} cy={y} r={PEN.badgeR} fill="var(--pen-tag)" />
      <circle cx={x} cy={y} r={PEN.badgeR - 3} fill="#fff" />
      <text x={x} y={y + 3.5} textAnchor="middle" className="pen-tag-step">
        {n}
      </text>
    </g>
  );
});

                                                                                             
                                                                       
  
                                                                                               
                                                                                                
                                             
export const PenSpotlight = memo(function PenSpotlight({ w, h, holes, maskId }: { w: number; h: number; holes: Array<{ id: string; x: number; y: number; w: number; h: number }>; maskId: string }) {
  return (
    <>
      <defs>
        {                                                                                         
                                                                                              
                                                                                                
                                                                                                 
                                       }
        <filter id={`${maskId}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <mask id={maskId}>
          <rect x="0" y="0" width={w} height={h} fill="white" />
          <g filter={`url(#${maskId}-soft)`}>
            {holes.map((s) => (
              <rect key={s.id} x={s.x - 8} y={s.y - 8} width={s.w + 16} height={s.h + 16} rx="12" ry="12" fill="black" />
            ))}
          </g>
        </mask>
      </defs>
      <rect className="pen-spot" x="0" y="0" width={w} height={h} fill="var(--pen-dim)" mask={`url(#${maskId})`} />
      {holes.map((s) => (
        <rect key={s.id} className="pen-spot" x={s.x - 6} y={s.y - 6} width={s.w + 12} height={s.h + 12} rx="10" ry="10" fill="none" stroke="var(--pen)" strokeWidth="2.5" opacity="0.85" />
      ))}
    </>
  );
});

                                                                   
  
                                                                                               
                                                                                              
                                                               
export function PenNote({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  return (
    <div className="pen-note" style={{ left: x, top: y, width: w }} aria-hidden>
      {children}
    </div>
  );
}

                                                                                             
  
                                                                                              
                                                                                                
                                                
export const PenNode = memo(function PenNode({ x, y, label, step, still }: { x: number; y: number; label: string; step?: number; still?: boolean }) {
  const { w, h, lines } = penNodeSize(label, step);
  const textX = x + PEN.nodePadX + (step ? PEN.tagStepW : 0);
  const mid = y + h / 2;
  const half = Math.ceil(label.length / 2);
  const brk = label.lastIndexOf(' ', half) > 0 ? label.lastIndexOf(' ', half) : half;
  return (
    <g>
      <PenBox x={x} y={y} w={w} h={h} r={PEN.nodeR} fill="var(--pen-node-fill)" still={still} />
      {step != null && (
        <>
          <circle cx={x + PEN.nodePadX + 4} cy={mid} r="8" fill="var(--pen-tag)" />
          <text x={x + PEN.nodePadX + 4} y={mid + 3.5} textAnchor="middle" className="pen-tag-text" style={{ fontSize: 11, fontWeight: 700 }}>
            {step}
          </text>
        </>
      )}
      {lines === 1 ? (
        <text x={textX} y={mid + 4.5} className="pen-node-text">
          {label}
        </text>
      ) : (
        <>
          <text x={textX} y={mid - 3} className="pen-node-text">
            {label.slice(0, brk)}
          </text>
          <text x={textX} y={mid + 14} className="pen-node-text">
            {label.slice(brk).trim()}
          </text>
        </>
      )}
    </g>
  );
});

                                                                                                
                                                                                                
                                                                 
export const PenGroup = memo(function PenGroup({ x, y, w, h, label }: { x: number; y: number; w: number; h: number; label?: string }) {
  return (
    <g className="pen-tag">
      <rect x={x} y={y} width={w} height={h} rx="12" ry="12" className="pen-group" />
      {label && (
        <text x={x + 12} y={y + 16} className="pen-group-label">
          {label}
        </text>
      )}
    </g>
  );
});

                                                                                                
                                                                                              
export const PenCaption = memo(function PenCaption({ x, y, text, anchor = 'middle' }: { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className="pen-caption">
      {text}
    </text>
  );
});

                                                              
export function arrowPath(x1: number, y1: number, x2: number, y2: number, bendFraction = 0.25) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  const bend = Math.min(80, d * bendFraction);
  const cx = (x1 + x2) / 2 - (dy / d) * bend;
  const cy = (y1 + y2) / 2 + (dx / d) * bend;
  const tx = x2 - cx;
  const ty = y2 - cy;
  const t = Math.hypot(tx, ty) || 1;
  return {
    d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
    head: headPath(x2, y2, tx / t, ty / t),
    len: d + bend * 0.6,
    mid: { x: (x1 + 2 * cx + x2) / 4, y: (y1 + 2 * cy + y2) / 4 },
  };
}

                                                                                                
export function straightPath(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  return { d: `M ${x1} ${y1} L ${x2} ${y2}`, head: headPath(x2, y2, dx / d, dy / d), len: d, mid: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } };
}

function headPath(x: number, y: number, ux: number, uy: number) {
  const l = PEN.headLen;
  const s = PEN.headSpread;
  const ax = x - l * (ux * Math.cos(s) - uy * Math.sin(s));
  const ay = y - l * (uy * Math.cos(s) + ux * Math.sin(s));
  const bx = x - l * (ux * Math.cos(-s) - uy * Math.sin(-s));
  const by = y - l * (uy * Math.cos(-s) + ux * Math.sin(-s));
  return `M ${ax} ${ay} L ${x} ${y} L ${bx} ${by}`;
}
