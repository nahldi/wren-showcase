                                                                                                                                                                                                                                                                                          












import { ipc } from '../ipc';
import { jsonFile, newId, line, text, dataPath, message, missing } from './store';
import { writeConfig } from './connectors';

export type Agent = {
  id: string;
                                                             
  name: string;
                                                                   
  role: string;
                                    
  runner: 'claude' | 'codex';
                                                      
  connectors: string[];
                                                                                               
                                                                                          
  folder: string;
                                                                    
  external: boolean;
  createdAt: number;
  archived?: boolean;
  lastUsedAt?: number;
  runs: number;
};

type Data = { v: 1; items: Agent[] };

const file = jsonFile<Data>('features/agents.json', () => ({ v: 1, items: [] }));

export async function list(): Promise<Agent[]> {
  return (await file.read()).items;
}

export async function get(id: string): Promise<Agent | undefined> {
  return (await list()).find((a) => a.id === id);
}

                                                                                    
export function homeRel(a: Agent): string {
  return `agents/${a.id}`;
}

export async function create(input: { name: string; role?: string; runner?: 'claude' | 'codex'; connectors?: string[]; folder?: string }): Promise<Agent> {
  const id = newId('a');
  const external = !!input.folder && /^[A-Za-z]:[\\/]|^\\\\/.test(input.folder);
  const a: Agent = {
    id,
    name: line(input.name, 60) || 'Helper',
    role: line(input.role, 200),
    runner: input.runner ?? 'claude',
    connectors: input.connectors ?? [],
    folder: external ? line(input.folder, 400) : `agents/${id}`,
    external,
    createdAt: Date.now(),
    runs: 0,
  };
  await file.update((d) => ({ ...d, items: [...d.items, a] }));
  if (!a.external) await seed(a);
  await syncConnectors(a);
  return a;
}

export async function update(id: string, patch: Partial<Agent>): Promise<Agent | undefined> {
  let next: Agent | undefined;
  await file.update((d) => ({
    ...d,
    items: d.items.map((a) => {
      if (a.id !== id) return a;
      next = { ...a, ...patch, name: line(patch.name ?? a.name, 60) || a.name, role: line(patch.role ?? a.role, 200) };
      return next;
    }),
  }));
  if (next) await syncConnectors(next);
  return next;
}

export async function archive(id: string, archived = true): Promise<void> {
  await update(id, { archived });
}

                                                                                              
                                                                                                   
export async function forget(id: string): Promise<{ folder: string }> {
  const a = await get(id);
  await file.update((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));
  return { folder: a ? (a.external ? a.folder : await dataPath(homeRel(a))) : '' };
}

                                                                               

const NOTES_HEADING = '## Notes';

function instructions(a: Agent): string {
  return [
    `# ${a.name}`,
    '',
    `You are ${a.name}, a helper the user keeps for one kind of work. ${a.role || 'They have not written down what you are for yet.'}`,
    '',
    'How to work here:',
    '',
    '- This folder is yours. Put anything you make in `output/`.',
    '- Read this whole file before you start. The sections below are the only memory you have of earlier work.',
    '- Confirm with the user before you send anything to another person, delete any of their data, or spend money.',
    '- When you learn something that would save the next run time, add one dated line under Notes. Never write a key, a token or a password here.',
    '',
    '## Standing preferences',
    '',
    '(Nothing yet. The user can write how they like this work done, and you should follow it.)',
    '',
    NOTES_HEADING,
    '',
  ].join('\n');
}

async function seed(a: Agent): Promise<void> {
  const rel = homeRel(a);
                                                                                            
                                                                                             
                                                                                             
  let existing = '';
  try {
    existing = await ipc.fsRead(`${rel}/AGENTS.md`);
  } catch (e) {
    if (!missing(e)) {
      throw new Error(`${rel}/AGENTS.md is on disk but could not be read, so Wren has left it alone rather than writing a new one over it: ${message(e)}`);
    }
  }
  if (!existing.trim()) await ipc.fsWrite(`${rel}/AGENTS.md`, instructions(a));
                                                                                           
                                                                         
  await ipc.fsWrite(`${rel}/CLAUDE.md`, `@AGENTS.md\n\nRead AGENTS.md in this folder before you start. It says who you are and what you already know.\n`).catch(() => {});
  await ipc.fsWrite(`${rel}/output/.keep`, '').catch(() => {});
}

   
                                                        
  
                                                                                              
                                                                                             
                                                                                             
                                                                            
   
export async function readInstructions(a: Agent): Promise<string> {
  if (a.external) return '';
  try {
    return await ipc.fsRead(`${homeRel(a)}/AGENTS.md`);
  } catch (e) {
    if (missing(e)) return instructions(a);
    throw new Error(`${a.name}'s instructions are on disk but could not be read, so Wren has not shown them rather than offering you a blank file to save over them: ${message(e)}`);
  }
}

export async function writeInstructions(a: Agent, body: string): Promise<void> {
  if (a.external) throw new Error('This agent works in a folder of yours, so Wren does not write files there.');
  await ipc.fsWrite(`${homeRel(a)}/AGENTS.md`, text(body, 20000));
}

                                                                                          
export async function note(a: Agent, body: string): Promise<void> {
  const one = line(body, 300);
  if (!one) return;
  const stamp = new Date().toISOString().slice(0, 10);
  const current = await readInstructions(a);
  const next = current.includes(NOTES_HEADING) ? current.replace(NOTES_HEADING, `${NOTES_HEADING}\n\n- ${stamp}: ${one}`) : `${current}\n\n${NOTES_HEADING}\n\n- ${stamp}: ${one}\n`;
  await writeInstructions(a, next);
}

                                                                                                 
                                                                               
export async function syncConnectors(a: Agent): Promise<{ needsEnv: string[]; servers: number }> {
  if (a.external) return { needsEnv: [], servers: 0 };
                                                                                               
                                                                   
  return writeConfig(homeRel(a), a.connectors);
}

                                                                               

export type StartResult = { ok: boolean; id?: string; error?: string; folder?: string };

   
                                                                                             
                                                                                                
                                                                                          
                            
   
export async function start(id: string, work: string): Promise<StartResult> {
  const a = await get(id);
  if (!a) return { ok: false, error: 'That agent is gone.' };
  const job = text(work, 4000).trim();
  if (!job) return { ok: false, error: 'Say what you want it to do.' };
  const folder = a.external ? a.folder : await dataPath(homeRel(a));
  if (!a.external) {
    await seed(a);
    await syncConnectors(a);
  }
  const { tasks } = await import('../brain/index');
  const brief = [
    `You are ${a.name}.${a.role ? ` ${a.role}` : ''}`,
    a.external ? 'You are working in a folder of the user\'s own. Leave anything you did not create alone.' : 'Read AGENTS.md in this folder first: it is your instructions and your notes from earlier runs.',
    '',
    job,
  ].join('\n');
  const r = (await tasks.start({ title: a.name, brief, runner: a.runner, cwd: folder })) as { ok?: boolean; id?: string; error?: string };
  if (r?.ok === false) return { ok: false, error: r.error ?? 'The task did not start.', folder };
  await file.update((d) => ({ ...d, items: d.items.map((x) => (x.id === id ? { ...x, runs: x.runs + 1, lastUsedAt: Date.now() } : x)) }));
  return { ok: true, id: r?.id, folder };
}

                                                                                             
                                                                           
export async function match(spoken: string): Promise<Agent | null> {
  const want = String(spoken ?? '').toLowerCase().trim();
  if (!want) return null;
  const live = (await list()).filter((a) => !a.archived);
  const exact = live.filter((a) => a.name.toLowerCase() === want);
  if (exact.length === 1) return exact[0]!;
  const partial = live.filter((a) => a.name.toLowerCase().includes(want) || want.includes(a.name.toLowerCase()));
  return partial.length === 1 ? partial[0]! : null;
}
