                                                                                                                                                                                                                                                                                                  


















   
                                                            
  
                                                                                            
                                                                                            
                                                                              
   
export type InterimEvent =
  | {
      kind: 'text';
                                                                                                 
      seq: number;
                                                                          
      confirmed: string;
                                                                             
      guess: string;
      grew: boolean;
                                                                                          
      contradicted: boolean;
      audioSeconds: number;
    }
  | { kind: 'stopped'; reason: string }
  | { kind: 'clear' };

export type InterimView = {
                                             
  confirmed: string;
                                                            
  guess: string;
                                                                                            
  live: boolean;
                                                                          
  stopped: string;
                                                                                              
  seq: number;
};

export const noInterim: InterimView = { confirmed: '', guess: '', live: false, stopped: '', seq: 0 };

   
                                                                                                                                                                                                                               
   





export function settleInterim(v: InterimView): InterimView {
  return v.live ? { ...v, live: false } : v;
}

                                                                                  
export function hasInterim(v: InterimView): boolean {
  return !!(v.confirmed || v.guess);
}

                                                                                                   
export function interimText(v: InterimView): string {
  return [v.confirmed, v.guess].filter(Boolean).join(' ');
}

   
                                 
  
                                                                                                 
  
                                                                                                 
                                                                                                  
                                                                                                   
                                                                           
                                                                                                  
                                                                                                  
                               
                                                                                                   
                                                                        
   
export function applyInterim(v: InterimView, e: InterimEvent): InterimView {
  if (e.kind === 'clear') return noInterim;
  if (e.kind === 'stopped') {
                                                                    
    return { ...v, live: false, stopped: e.reason };
  }
  const fresh = e.seq === 1;
  if (!fresh && e.seq <= v.seq) return v;
  const base = fresh ? noInterim : v;
  const confirmed = e.confirmed.length >= base.confirmed.length ? e.confirmed : base.confirmed;
  const guess = e.contradicted ? base.guess : e.guess;
  return { confirmed, guess, live: true, stopped: '', seq: e.seq };
}
