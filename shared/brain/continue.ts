                                                                                        
                                                              

   
                                                                                    
                            
  
                                                                                              
                                                                                                 
                                                                     
   
export function continueQuestion(answer: string): string {
  const tail = answer.replace(/\s+/g, ' ').trim().slice(-160);
  return `Continue your last answer from exactly where it stopped, without repeating it. It ended: "${tail}"`;
}
