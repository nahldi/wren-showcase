                                                         
                                                                     
                                                                                         
                                                                                                









                                                                                                 
                                                                        
export function projectKey(name: string): string {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

   
                                                                                                  
                                                                                             
                                                                                             
                                                                                              
                      
   
export function projectFolderName(name: unknown): string | null {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 60) return null;
  if (!/^[A-Za-z0-9 _.-]+$/.test(n)) return null;
  if (/^[ .]|[ .]$/.test(n)) return null;
  if (DEVICE.test(n.split('.')[0].trim())) return null;
  return n;
}

export type ProjectPick =
  | { ok: true; kind: 'existing' | 'new'; name: string; path: string }
  | { ok: false; why: string };

   
                                                                                              
                                                                                            
                                                                          
   
export function pickProject(root: string, asked: unknown, existing: string[]): ProjectPick {
  const base = String(root ?? '').replace(/[\\/]+$/, '');
  if (!/^[A-Za-z]:[\\/]/.test(base)) return { ok: false, why: 'There is no projects folder set for me to work in.' };
  const key = projectKey(String(asked ?? ''));
  if (!key) return { ok: false, why: 'I need a name for the project.' };
  const same = existing.filter((e) => projectKey(e) === key);
  if (same.length > 1) return { ok: false, why: `There is more than one project folder that name could mean (${same.slice(0, 4).join(', ')}). Say which one.` };
  if (same.length === 1) return { ok: true, kind: 'existing', name: same[0], path: `${base}\\${same[0]}` };
  const name = projectFolderName(asked);
  if (!name) return { ok: false, why: 'That name cannot be a folder name. Use letters, digits, spaces and dashes.' };
  return { ok: true, kind: 'new', name, path: `${base}\\${name}` };
}

                                                                                        
                                                                 
export function plainRoot(path: string): boolean {
  const p = String(path ?? '').trim();
  if (!p || p.length > 240 || !/^[A-Za-z]:[\\/]/.test(p)) return false;
  if (/["<>|?*\n\r\t]/.test(p)) return false;
  return !p.split(/[\\/]/).some((step) => step.trim() === '..');
}

   
                                                                                               
                                                                                            
                                                                                              
                                                                        
   
export async function resolveProjectsRoot(set: string, home: string, isFolder: (path: string) => Promise<boolean>): Promise<string | null> {
  const own = String(set ?? '').trim();
  const base = String(home ?? '').replace(/[\\/]+$/, '');
  const candidates = own ? [own] : base ? [`${base}\\Desktop\\projects`, `${base}\\Projects`] : [];
  for (const c of candidates) {
    if (plainRoot(c) && (await isFolder(c).catch(() => false))) return c.replace(/[\\/]+$/, '');
  }
  return null;
}

                                                                                                
export function underRoot(cwd: string, root: string): boolean {
  const flat = (p: string) => String(p ?? '').trim().toLowerCase().split(/[\\/]+/).filter(Boolean).join('\\');
  const r = flat(root);
  const c = flat(cwd);
  return !!r && c.startsWith(`${r}\\`) && c.length > r.length + 1;
}

                                                                                            

export type Runner = 'claude' | 'codex';
export type TaskModel = { id: string; name: string; note: string };

   
                                                                                                                                                                                                             
   
export const TASK_MODELS: Record<Runner, TaskModel[]> = {
  claude: [
    { id: 'claude-opus-5-5', name: 'Opus 5.5', note: 'the strongest builder' },
    { id: 'claude-fable-5-2', name: 'Fable 5.2', note: 'long jobs with many steps' },
    { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: 'quicker, lighter on the plan' },
  ],
  codex: [
    { id: 'gpt-6-astra', name: 'GPT-6 Astra', note: 'the most demanding work' },
    { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', note: 'coding and everyday work' },
  ],
};

export const TASK_MODEL_DEFAULT: Record<Runner, string> = { claude: 'claude-sonnet-5-5', codex: 'gpt-6.1-sol' };
export const PROJECT_MODEL_DEFAULT: Record<Runner, string> = { claude: 'claude-opus-5-5', codex: 'gpt-6.1-sol' };

                                                                                              
                                                                                                     
export function fitsRunner(runner: Runner, model: string): boolean {
  const m = String(model ?? '').trim();
  if (!m || /\s/.test(m) || m.startsWith('-')) return false;
  return runner === 'claude' ? /^claude-/i.test(m) : !/^claude-/i.test(m);
}

   
                                                                                             
                                                                                             
                                                                             
   
export function taskModel(runner: Runner, project: boolean, read: (key: string) => string): string {
  if (project) {
    const chosen = read(`models.project.${runner}`);
    if (fitsRunner(runner, chosen)) return chosen.trim();
    return PROJECT_MODEL_DEFAULT[runner];
  }
  const small = read('models.agent.model');
  return fitsRunner(runner, small) ? small.trim() : TASK_MODEL_DEFAULT[runner];
}

                                                                                                 
                                                                
export function sessionName(title: string): string {
  return String(title ?? '').replace(/\s+/g, ' ').trim().replace(/^-+\s*/, '').slice(0, 60).trim() || 'Wren task';
}
