                                                                                    
                                                                                            
                                               

   
                                                                                                
                                                                                                
                                                                                      
   
export function arrowStep(at: number, count: number, key: string): number | null {
  if (at < 0 || at >= count || count < 2) return null;
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (!step) return null;
  const next = at + step;
  return next < 0 || next >= count ? null : next;
}
