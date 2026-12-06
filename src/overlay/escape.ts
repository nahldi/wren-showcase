   
                                                                                                                                                                                                                                                                                             
   














export type EscapePlan =
                                                                                      
  | 'ignore'
                                                                                                   
  | 'stop'
                                                                                                   
  | 'close';

export type EscapeInput = {
                                                                                                    
  from: 'hook' | 'peek';
                                                                                                    
  over: boolean;
                                          
  focused: boolean;
                                                                                                
  running: boolean;
};

export function escapePlan(i: EscapeInput): EscapePlan {
  if (i.from === 'peek' || i.over || i.focused) return 'close';
  return i.running ? 'stop' : 'ignore';
}
