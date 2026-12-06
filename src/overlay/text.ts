                                                                          

   
                                                                                                                                                                                                            
   







                                                      
  
                                                                                          
                                                                                
                                                                                                    
                                                                                       
export function folderName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}

                                                    
  
                                                                                              
                                                                                                                  
                                                                                            
                             
export function replyHint(title: string | undefined): string {
  const t = (title ?? '').trim();
  return t && t.length <= 32 && !/[.?!:]/.test(t) ? `Message ${t}` : 'Message this session';
}

export function ellipsis(line: string, max: number): string {
  if (max <= 1) return line.slice(0, Math.max(0, max));
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  const body = space > max * 0.6 ? cut.slice(0, space) : cut;
  return `${body.trimEnd()}\u2026`;
}
