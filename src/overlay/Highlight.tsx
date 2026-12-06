                                                                                              
                                                                                              
import { memo } from 'react';
import { PEN } from './stroke';

export const Highlight = memo(function Highlight({ d, fading, w, h }: { d: string; fading: boolean; w: number; h: number }) {
  if (!d) return null;
  return (
    <svg className="hl" width={w} height={h} viewBox={`0 0 ${w} ${h}`} data-fading={fading ? 'true' : undefined} aria-hidden>
      <path d={d} strokeWidth={PEN} />
    </svg>
  );
});
