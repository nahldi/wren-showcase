   
                                                                                                                                                                                                          
  
                                                                                                                                                                                                                                     
   



































import { useCallback, useRef } from 'react';
import { useAnimationControls, useReducedMotion as useReducedMotionRaw, type Transition, type TargetAndTransition } from 'motion/react';
import { dur, ease, spring } from '../ui';

   
                                                                                                                                          
   

export const arrivalSpring = spring.arrival;
export const followSpring = spring.follow;

export type ArrivalName = 'bar' | 'panel' | 'bubble' | 'pill' | 'card';

                                                                                           
                                                       
  
                                                                                                  
                                                                                           
export const arrive: Record<ArrivalName, { from: TargetAndTransition; to: TargetAndTransition; away: TargetAndTransition }> = {
                                                                  
  bar: {
    from: { opacity: 0, scale: 0.965, y: 10 },
    to: { opacity: 1, scale: 1, y: 0 },
    away: { opacity: 0, scale: 0.99, y: 4 },
  },
                                                                                                
                                     
  panel: {
    from: { opacity: 0, scale: 0.985, y: 12 },
    to: { opacity: 1, scale: 1, y: 0 },
    away: { opacity: 0, scale: 0.995, y: 6 },
  },
                                                                            
  bubble: {
    from: { opacity: 0, scale: 0.92, y: 6 },
    to: { opacity: 1, scale: 1, y: 0 },
    away: { opacity: 0, scale: 0.96, y: 2 },
  },
                                                                                                    
  pill: {
    from: { opacity: 0, scale: 0.94, y: 4 },
    to: { opacity: 1, scale: 1, y: 0 },
    away: { opacity: 0, scale: 0.97, y: 2 },
  },
                                                  
  card: {
    from: { opacity: 0, y: 8 },
    to: { opacity: 1, y: 0 },
    away: { opacity: 0, y: 4 },
  },
};

                                                                                               
                                                                                
  
                                                                                             
                                                                                              
                                                                             
export function arrivalTransition(reduced: boolean | null | undefined): Transition {
  if (reduced) return { duration: dur.fast, ease: ease.out };
  return { default: arrivalSpring, opacity: { duration: dur.fast, ease: ease.out } };
}

                                                                                              
                                                       
export function departTransition(reduced: boolean | null | undefined): Transition {
  if (reduced) return { duration: dur.fast, ease: ease.in };
  return { duration: dur.base, ease: ease.in };
}

                                                                                                 
                                                                                                  
                                                                                              
                                    
export function useReducedMotion(): boolean {
  return useReducedMotionRaw() === true;
}

                                                                                           
                                               
  
                     
  
          
                                  
                                                     
                
                                                                        
                 
                                                                   
       
  
                                                                                              
                                                                                                  
                                                               
   
export function useArrival(name: ArrivalName) {
  const controls = useAnimationControls();
  const reduced = useReducedMotion();
  const visible = useRef(false);
  const states = arrive[name];

                                                                                                
                                                                                                 
                                                                                          
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const shown = useCallback(() => {
    if (visible.current) return;
    visible.current = true;
                                                                                         
                                                                                      
    controls.set(states.from);
    void controls.start(states.to, arrivalTransition(reducedRef.current)).catch(() => {});
  }, [controls, states]);

  const hidden = useCallback(() => {
    visible.current = false;
    controls.set(states.from);
  }, [controls, states]);

  return { controls, shown, hidden, states };
}
