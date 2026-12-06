                                                                                               
                                                                                                  
                                                                                                   
                                                                                          
                                                                                             
                                  

                                                                                             
export const MAX_FOLLOW_UPS = 3;
const MIN_LEN = 2;
const MAX_LEN = 80;

                                                                                        
export function pickFollowUps(result: unknown): string[] {
  const r = result as { followUps?: unknown; directives?: unknown } | null | undefined;
  const raw: unknown[] = [];
  if (Array.isArray(r?.followUps)) raw.push(...r.followUps);
  else if (Array.isArray(r?.directives)) {
    for (const d of r.directives as Array<{ type?: unknown; text?: unknown }>) {
      if (d && d.type === 'next') raw.push(d.text);
    }
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== 'string') continue;
                                                                                                   
    const text = v.replace(/\s+/g, ' ').trim();
    if (text.length < MIN_LEN || text.length > MAX_LEN) continue;
    if (/[\[\]]/.test(text)) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= MAX_FOLLOW_UPS) break;
  }
  return out;
}
