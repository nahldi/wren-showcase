                                                             
  
                                                                                              
                                                                                                 
                                                                        

                                                                                                
                                                                                                
                                                                                           
export const SETTLED_MS = 6_000;

   
                                                                                             
                                                                                                
                                                   
   
export function drawnOut(ended: boolean, lastLineAt: number, now: number): boolean {
  return ended || now - lastLineAt >= SETTLED_MS;
}
