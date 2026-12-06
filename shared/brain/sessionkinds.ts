   
                                                                                                                                                                                                                                                                                                                                    
   















export function isOneOffRun(cwd: string, dataDir = ''): boolean {
  const flat = (p: string) =>
    p
      .trim()
      .replace(/\//g, '\\')
      .replace(/^\\\\\?\\/, '')
      .replace(/\\+$/, '')
      .toLowerCase();
  const at = flat(cwd ?? '');
  if (!at) return false;
  const data = flat(dataDir ?? '');
  if (data && (at === data || at.startsWith(`${data}\\`))) return true;
                                                                                             
  return /\\appdata\\local\\temp(\\|$)/.test(at) || /\\localcache\\local\\temp(\\|$)/.test(at) || /^[a-z]:\\windows\\temp(\\|$)/.test(at) || /\\localcache\\roaming\\wren(\\|$)/.test(at);
}

                                                                                            
export const SESSIONS_SHOWN = 12;

                                                                                               
                                                                             
export const SESSIONS_READ = 200;

   
                                                                                           
                                                  
   
export function splitSessions<T extends { cwd: string; live?: boolean }>(rows: T[], dataDir: string, withRuns: boolean): { listed: T[]; folded: number } {
  const isRun = (r: T) => !r.live && isOneOffRun(r.cwd, dataDir);
  const folded = rows.filter(isRun).length;
  return { listed: withRuns ? rows : rows.filter((r) => !isRun(r)), folded };
}
