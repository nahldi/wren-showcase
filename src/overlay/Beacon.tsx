                                                                                        
                                                                                            
                                   
import { memo, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { spring } from '../ui';
import { followSpring } from './arrival';
import type { State } from '@shared/brain';

export type BeaconProps = {
  x: number;
  y: number;
  state: State;
                                                                
  level: number;
                                                                               
  target?: { x: number; y: number } | null;
                                                                                            
                                                             
  home?: { x: number; y: number } | null;
                                                                                                 
  faded?: boolean;
  tasks?: number;
};

                                                                                                   
                                                                                         
const CHIP_BARS = { person: [4, 9, 6, 10, 5], wren: [6, 10, 7, 10, 5] } as const;
                                                                                
const FLIGHT_MS = 800;

export const Beacon = memo(function Beacon({ x, y, state, level, target, home, faded, tasks = 0 }: BeaconProps) {
  const still = useReducedMotion();
  const resting = !!home;
                                                                                             
                                                                                               
                                                                                              
                                                                                          
  const at = home ?? (target ? { x: target.x + 22, y: target.y + 22 } : { x: x + 28, y: y + 20 });
  const pointing = !!target && !resting;

                                                                                              
                                                                
  const flightAt = useRef(-FLIGHT_MS);
  const wasResting = useRef(resting);
  if (wasResting.current !== resting) {
    wasResting.current = resting;
    flightAt.current = performance.now();
  }
  const flying = performance.now() - flightAt.current < FLIGHT_MS;
  const move = still ? { duration: 0 } : flying ? spring.lively : pointing ? spring.settle : followSpring;

  return (
    <motion.div
      className="beacon-wrap"
      initial={false}
      animate={{ x: at.x, y: at.y, scale: resting ? 0.5 : 1, opacity: resting || faded ? 0 : 1 }}
                                                                                           
      transition={{ default: move, opacity: { duration: 0.12, delay: resting && !still ? 0.42 : 0 } }}
      style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}
    >
      {                                                                                         
                                                                                             
                                                                                                  
                                                                                 }
      <div className="beacon" data-state={pointing ? 'pointing' : state} data-home={resting ? 'true' : undefined} aria-hidden>
        <svg className="beacon-wedge" width="14" height="14" viewBox="0 0 14 14">
          <path d="M2 2l10 4.5-4.2 1.3L6.5 12z" />
        </svg>
        {!resting && (state === 'listening' || state === 'speaking') && (
          <span className="beacon-chip beacon-meter" data-who={state === 'speaking' ? 'wren' : 'person'}>
            {CHIP_BARS[state === 'speaking' ? 'wren' : 'person'].map((h, i) => (
              <i key={i} style={{ height: `${Math.max(2, Math.round(h * (0.35 + 0.65 * Math.min(1, Math.max(0, level)))))}px` }} />
            ))}
          </span>
        )}
        {!resting && state === 'thinking' && (
          <span className="beacon-chip beacon-think">
            <i />
          </span>
        )}
        {tasks > 0 && !resting && <span className="beacon-badge">{tasks > 9 ? '9+' : tasks}</span>}
      </div>
    </motion.div>
  );
});
