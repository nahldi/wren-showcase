                                                                                      
  
                                                                                                    
                                                                                                   
                                                                                                 
                                                                                                  
                                                                                                   

                                                                             
export type Doc =
  | { kind: 'answer'; id: string; title: string; text: string; at: number; meta: string }
  | { kind: 'file'; taskId: string; title: string; name: string; abs: string };

                                                                                                   
const TEXT_EXT = /\.(md|markdown|txt|log|csv|tsv|json|ya?ml|toml|ini)$/i;
                                                                          
const MD_EXT = /\.(md|markdown)$/i;

export function isText(name: string): boolean {
  return TEXT_EXT.test(name);
}

export function isMarkdown(name: string): boolean {
  return MD_EXT.test(name);
}

                                                                                              
                                                                             
export function isLongAnswer(text: string): boolean {
  const t = text.trim();
  if (t.length >= 1200) return true;
  if (t.length < 400) return false;
  return /^\s{0,3}#{1,3}\s+\S/m.test(t) || /^\s*\|.*\|\s*\n\s*\|\s*:?-{3,}/m.test(t);
}

   
                                                                                                 
                                                                                                   
                                                                                            
                                                                                              
   
export function outputName(abs: string, dataDir: string, taskId: string): string | null {
  if (!abs || !dataDir || !/^[A-Za-z0-9]+$/.test(taskId)) return null;
  const norm = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  const base = `${norm(dataDir)}\\tasks\\${taskId.toLowerCase()}\\output\\`;
  const a = abs.replace(/\//g, '\\');
  if (!a.toLowerCase().startsWith(base)) return null;
  const name = a.slice(base.length);
  if (!name || /[\\/]/.test(name) || name === '.' || name === '..' || name.includes('..')) return null;
  return name;
}

                                                                                                
                                                                            
export const DOC_MAX = 200_000;

export function capText(text: string, max = DOC_MAX): { text: string; cut: number } {
  if (text.length <= max) return { text, cut: 0 };
                                                                                
  const nl = text.lastIndexOf('\n', max);
  const at = nl > max * 0.9 ? nl : max;
  return { text: text.slice(0, at), cut: text.length - at };
}

                                                                                        
export function answerTitle(question: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  if (!q) return "Wren's answer";
  return q.length > 80 ? `${q.slice(0, 77).trimEnd()}...` : q;
}
