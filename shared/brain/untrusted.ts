                                                                                             
  
                                                                                                 
                                                                                            
                                                                                                
                                                                                        
                                                                                                
                                                           
  
                                                        
  
                                                                                            
                                                                                             
                                                                                            
                                                                                            
                                                                                             
                                                      
  
                                                                                                
                                                                                               
                                                                                                
                                                                                                 
                                                                                               
                                                                                               
                                                                           
  
                                                                                                
                                                  

                                                                                            
let ledger: string[] = [];
                                                                                        
let joined: string | null = null;

const MAX_LEDGER = 1200;

function norm(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

                                                                      
export function beginTurn(): void {
  ledger = [];
  joined = null;
}

                                                                                               
export function note(text: string | null | undefined): void {
  const clean = norm(String(text ?? ''));
  if (!clean) return;
  if (ledger.length >= MAX_LEDGER) return;
  ledger.push(clean);
  joined = null;
}

                                  
export function noteAll(items: (string | null | undefined)[]): void {
  for (const i of items) note(i);
}

function blob(): string {
  if (joined === null) joined = ledger.join('\n');
  return joined;
}

                                                                       
export function size(): number {
  return ledger.length;
}

   
                                           
  
                                                                                                 
                                                                                                
                                                                                                 
                                                           
   
export function echoesScreen(raw: string): boolean {
  const needle = norm(raw);
                                                                      
  if (needle.length < 10) return false;
  return blob().includes(needle);
}

   
                                                      
  
                                                                                        
                                                                                                
                                                                                                 
                                                                                              
                                                                                        
   
export function payloadFromScreen(payload: string | null | undefined): boolean {
  const needle = norm(String(payload ?? ''));
                                                                                               
                                                                                           
                                                                                              
                                                                                             
                                                                                
  if (needle.length < 24) return false;
  if (needle.split(' ').filter(Boolean).length < 4) return false;
  return blob().includes(needle);
}

const DIRECTIVE_HEAD = /\[(\s*)(POINT|BOX|STEP|ACT)(\s*):/gi;

   
                                                    
  
                                                       
                                                                                                  
                                                                                             
                                                                 
                                                                                                 
                                                                                              
                                                             
   
export function defang(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(DIRECTIVE_HEAD, '($1$2$3:');
}

                                                                                       
export function screenText(text: string | null | undefined): string {
  note(text);
  return defang(String(text ?? ''));
}
