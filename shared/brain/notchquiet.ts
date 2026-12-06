                                                 
  
                                                                                              
                                                                                               
                                                                                                
                                                                                                
                                                                                                  
         

let open = false;
let lastMove = 0;

                                                              
export function noteNotch(isOpen: boolean, now: number = Date.now()): void {
  open = isOpen;
  lastMove = now;
}

                                                                         
export function notchQuietFor(ms: number, now: number = Date.now()): boolean {
  return !open && now - lastMove >= ms;
}

                                                       
export function resetNotchQuiet(): void {
  open = false;
  lastMove = 0;
}
