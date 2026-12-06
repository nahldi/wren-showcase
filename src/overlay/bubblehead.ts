   
                                                                                          
                               
  
                                                                                         
                                                                                                  
                                                                                      
                                                                                                 
   
export function bubbleHead(p: {
                                                                                           
  question: string;
                                          
  live: boolean;
                                                         
  thread: Array<{ question: string }>;
  error: string;
                                                             
  detail: string;
}): string {
  if (p.question) return p.question;
                                                                                             
                              
  if (p.live) return p.detail || 'Listening';
                                                                 
  const last = p.thread.length ? p.thread[p.thread.length - 1].question : '';
  if (last) return last;
  if (p.error) return p.error === 'Stopped.' ? 'Escape pressed' : 'Something went wrong';
  return p.detail || 'Listening';
}
