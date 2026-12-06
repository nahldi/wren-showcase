   
                                                                                       
                                                                
  
                                                                                               
                                                                                                
                                                                                                   
                                                                                                  
                                                  
   

                                             
export function paperWant(p: {
  pad: number;
                                                                 
  titleLine: number;
                                                                                                  
  drawTop: number;
                                                                                       
  noteFoot: number;
                                                                                          
  reach: number;
                                 
  full: number;
                                                                          
  done: boolean;
}): number {
  if (p.done) return p.full;
  let want = p.pad * 2 + p.titleLine;
  if (p.noteFoot > 0) want = Math.max(want, p.noteFoot + p.pad);
  if (p.reach > 0) want = Math.max(want, Math.min(p.drawTop + p.reach + p.pad, p.full));
  return Math.round(want);
}

                                                                                                     
export class PaperGrowth {
  private seen = new Map<string, number>();
  private readonly keep: number;
  constructor(keep = 24) {
    this.keep = keep;
  }
  grownTo(id: string, want: number): number {
    const h = Math.max(this.seen.get(id) ?? 0, want);
    this.seen.set(id, h);
    while (this.seen.size > this.keep) this.seen.delete(this.seen.keys().next().value as string);
    return h;
  }
}
