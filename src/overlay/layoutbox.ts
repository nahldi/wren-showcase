   
                                                                                        
  
                                                                                          
                                                                                                 
                                                                                                   
                                                                                                                     
                                                                                   
                                                              
  
                                                                                                  
                            
   
export type LayoutEl = {
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
  offsetParent: { getBoundingClientRect(): { left: number; top: number } } | null;
};

export type Box = { left: number; top: number; width: number; height: number };

export function layoutBox(el: LayoutEl | null | undefined): Box | null {
  if (!el) return null;
  const p = el.offsetParent?.getBoundingClientRect();
  return { left: (p?.left ?? 0) + el.offsetLeft, top: (p?.top ?? 0) + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
}
