                                                                                               
                                                                                              
                                   
  
                                                                                             
                                                                                     
import { emit, ipc, listen, spawn, type ProcHandle } from '../ipc';
import { AS_ISOLATION, whichProgram } from '../providers/cli';
import * as store from './store';
import { asWords } from './clitext';
import { sessionName, taskModel } from './projects';
import * as sounds from '../features/sounds';
import type { VoiceCfg } from './speech';

export type TaskStatus = 'starting' | 'running' | 'needs-you' | 'done' | 'failed' | 'cancelled' | 'timed-out';

export type Task = {
  id: string;
  title: string;
  brief: string;
  runner: 'claude' | 'codex';
  cwd: string;
  status: TaskStatus;
                                                
  line: string;
  lines: string[];
  startedAt: number;
  endedAt?: number;
                                                      
  question?: string;
  summary?: string;
  error?: string;
                                                                                              
                                                  
  sessionId?: string;
                                                                                            
  project?: boolean;
};

const MAX_CONCURRENT = 2;
const MAX_MINUTES = 30;
const MAX_LINES = 400;

const tasks = new Map<string, Task>();
const procs = new Map<string, ProcHandle>();
const timers = new Map<string, number>();

type Watcher = (t: Task) => void;
const watchers = new Set<Watcher>();

export function onUpdate(fn: Watcher): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

function publish(t: Task) {
  for (const w of watchers) {
    try {
      w(t);
    } catch {}
  }
                                                                                               
                                                                                             
                                                                                
  void emit('task:update', { id: t.id, title: t.title, status: t.status, line: t.line }).catch(() => {});
  void emit('tasks:all', list().map(summary)).catch(() => {});
}

export type TaskSummary = { id: string; title: string; runner: 'claude' | 'codex'; cwd: string; status: TaskStatus; line: string; startedAt: number; endedAt?: number; question?: string; summary?: string; error?: string; sessionId?: string; project?: boolean };

function summary(t: Task): TaskSummary {
  return { id: t.id, title: t.title, runner: t.runner, cwd: t.cwd, status: t.status, line: t.line, startedAt: t.startedAt, endedAt: t.endedAt, question: t.question, summary: t.summary, error: t.error, sessionId: t.sessionId, project: t.project };
}

                                                                                       
const mirror = new Map<string, TaskSummary>();
let wired = false;

                                                                                    
const listChanged = new Set<() => void>();

export function onListChange(fn: () => void): () => void {
  wire();
  listChanged.add(fn);
  return () => listChanged.delete(fn);
}

                                                                                        
function wire() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  void listen<TaskSummary[]>('tasks:all', (e) => {
    const rows = e.payload ?? [];
                                                              
    for (const r of rows) if (!tasks.has(r.id)) mirror.set(r.id, r);
    for (const id of [...mirror.keys()]) if (!rows.some((r) => r.id === id) && !tasks.has(id)) mirror.delete(id);
    for (const fn of listChanged) {
      try {
        fn();
      } catch {}
    }
  }).catch(() => {});
  void listen<{ id: string }>('task:stop-request', (e) => {
    const id = e.payload?.id;
    if (!id || !tasks.has(id)) return;                    
    void stop(id);
  }).catch(() => {});
}

function push(t: Task, line: string) {
  const clean = line.replace(/\s+/g, ' ').trim();
  if (!clean) return;
  t.line = clean.slice(0, 200);
  t.lines.push(t.line);
  if (t.lines.length > MAX_LINES) t.lines.splice(0, t.lines.length - MAX_LINES);
  publish(t);
}

                                                                                             
                                                                                           
export function list(): Task[] {
  wire();
  const own = [...tasks.values()];
  const theirs = [...mirror.values()].filter((m) => !tasks.has(m.id)).map(asTask);
  return [...own, ...theirs].sort((a, b) => b.startedAt - a.startedAt);
}

                                                                                             
                                                                                             
function asTask(m: TaskSummary): Task {
  return { id: m.id, title: m.title, brief: '', runner: m.runner, cwd: m.cwd, status: m.status, line: m.line, lines: [], startedAt: m.startedAt, endedAt: m.endedAt, question: m.question, summary: m.summary, error: m.error };
}

export function get(id: string): Task | undefined {
  return tasks.get(id);
}

export function running(): Task[] {
  return list().filter((t) => t.status === 'running' || t.status === 'starting' || t.status === 'needs-you');
}

export type StartSpec = {
  title: string;
  brief: string;
  runner: 'claude' | 'codex';
  cwd?: string;
     
                                                                                               
                                                                                           
    
                                                                                                
                                                                                  
                                                                                                
                                                                                              
                                                                                                
                                                                            
     
  mcp?: { mcpServers: Record<string, unknown> };
                                                                                             
  files?: boolean;
     
                                                                                                  
                                                                                                  
                                                                           
     
  origin?: 'operator' | 'model';
     
                                                                                         
                                                                                                
                                                                                       
     
  confirmed?: boolean;
                                                                                          
  id?: string;
};

export function newTaskId(): string {
  return `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

                                                                                                    
export async function taskFolder(id: string): Promise<string | null> {
  const data = await ipc.dataDir().catch(() => '');
  return data ? `${data.replace(/[\\/]$/, '')}\\tasks\\${id}` : null;
}

   
                                                                     
                                                                                        
                                                                                             
                                                                              
   


export const FULL_TOOLS = ['Task', 'Bash', 'PowerShell', 'Read', 'Glob', 'Grep', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'WebSearch', 'WebFetch', 'Skill', 'ToolSearch', 'Monitor', 'TaskStop'];

                                                                                                                                                                                                                          





export const NEVER_TOOLS = ['SendMessage', 'ListAgents', 'Workflow', 'CronCreate', 'CronDelete', 'CronList', 'RemoteTrigger', 'ScheduleWakeup', 'PushNotification', 'Artifact', 'ArtifactComments', 'ArtifactData', 'DesignSync', 'ReportFindings', 'EnterWorktree', 'ExitWorktree'];
export type StartResult = { ok: boolean; id?: string; error?: string };

export async function start(spec: StartSpec): Promise<StartResult> {
  if (running().length >= MAX_CONCURRENT) {
    return { ok: false, error: `Two tasks are already running. Let one finish, or stop it first.` };
  }
  const program = spec.runner === 'codex' ? 'codex' : 'claude';
  const found = await whichProgram(program);
                                                                                                
  if (found.asked && !found.path) {
    return { ok: false, error: `${program} is not installed. Run ${program === 'claude' ? 'npm i -g @anthropic-ai/claude-code' : 'npm install -g @openai/codex'}.` };
  }

                                                                                                    
                                                                                                  
                                                                                                 
                                                             
  const fromModel = spec.origin === 'model';
  const full = !fromModel || spec.confirmed === true;
                                                                                 
                                                                                               
                                                     
  const givenCwd = full ? spec.cwd : undefined;

                                                                                             
  const id = spec.id && /^j[a-z0-9]{4,20}$/.test(spec.id) ? spec.id : newTaskId();
                                                                       
  const dir = `tasks/${id}`;
  let cwd = givenCwd;
  if (!cwd) {
    try {
      await ipc.fsWrite(`${dir}/brief.md`, `# ${spec.title}\n\n${spec.brief}\n`);
      const data = await ipc.dataDir();
      cwd = `${data.replace(/[\\/]$/, '')}\\tasks\\${id}`;
    } catch {
                                                                                                
      if (spec.id) return { ok: false, error: 'I could not make the folder I said the task would work in, so I did not start it.' };
      cwd = await ipc.homeDir().catch(() => '');
    }
  }

  const t: Task = {
    id,
    title: spec.title.slice(0, 80),
    brief: spec.brief,
    runner: spec.runner,
    cwd: cwd ?? '',
    status: 'starting',
    line: 'Starting',
    lines: [],
    startedAt: Date.now(),
    project: !!givenCwd,
  };
                                                                                              
                                                                                              
                                                                                                 
  const model = taskModel(spec.runner, !!givenCwd, (key) => store.read<string>(key, ''));
  tasks.set(id, t);
  publish(t);

                                                                                               
                                                                                                
                                                          
  const granted = spec.mcp?.mcpServers && Object.keys(spec.mcp.mcpServers).length ? spec.mcp : { mcpServers: {} };
  const grantedCount = Object.keys(granted.mcpServers).length;
  let mcpPath: string | null = null;
  try {
    mcpPath = await ipc.fsWriteB64(`${dir}/.mcp.json`, b64(JSON.stringify(granted, null, 2)));
  } catch {
    mcpPath = null;
  }

  const files = spec.files !== false;
  const taskTools = full ? FULL_TOOLS.filter((t) => files || !FILE_TOOLS.includes(t)) : claudeTools(files);
                                                                                    
                                                                      
                                                             


  const lean = !full || (!givenCwd && !grantedCount);

  const args =
    spec.runner === 'claude'
      ? [
          '-p',
                                                                                                
                                                                                       
                                                                                       
          '--input-format', 'stream-json',
          '--output-format', 'stream-json',
          '--verbose',
          '--model', model,
                                                                                                
                                                                   
          ...(givenCwd ? ['--name', sessionName(t.title)] : []),
                                                                                     
          '--strict-mcp-config',
          '--mcp-config', mcpPath ?? JSON.stringify(granted),
                                                                                                
          '--permission-mode', 'default',
                                                                                                                                                                                                                                                                                                                                                    










          ...(lean ? ['--safe-mode', '--setting-sources', 'project,local'] : []),
                                                                                                 
                                                                                          
                                                                                           

          '--tools', taskTools.join(','),
          '--allowed-tools', taskTools.join(','),
                                                                                                  
                                                          
          '--disallowed-tools', [...NEVER_TOOLS, ...(full ? [] : ['Task', 'Agent', 'Bash', 'PowerShell', 'WebFetch'])].join(','),
                                                                                                   
                                                                                                  
                                                                                                    
                                                                                     
                                                                                                    
                           
        ]
      : [
          'exec',
          '--json',
          '--skip-git-repo-check',
                                                                                                   
                                                                                               
          '--ignore-user-config',
          '-a', 'never',
          '--sandbox', files ? 'workspace-write' : 'read-only',
          '-m', model,
          '-c', `features.shell_tool=${full ? 'true' : 'false'}`,
                                                                                             
                                               
          ...(full ? ['-c', 'web_search=live'] : []),
                                                                                     
                                                                                                
                                                                                                
                                                                                             
          ...AS_ISOLATION,
          '--', spec.brief,
        ];

  const h = spawn(program, args, {
    cwd: t.cwd || undefined,
                                                                                               
                                                  
    ...(spec.runner === 'claude' ? { keepStdin: true } : { stdin: '' }),
    onOut: (line) => onLine(t, line),
    onErr: (line) => {
      if (/^\s*$/.test(line)) return;
      if (/not logged in|no credentials/i.test(line)) {
        t.error = spec.runner === 'claude' ? 'Your Claude plan is not signed in. Run claude /login.' : 'Your ChatGPT plan is not signed in. Run codex login.';
      }
      push(t, line.slice(0, 200));
    },
  });
  procs.set(id, h);
  t.status = 'running';
  publish(t);
  if (spec.runner === 'claude') {
    h.write(userRecord(spec.brief)).catch((e) => {
      if (t.status !== 'running' && t.status !== 'starting') return;
      finish(t, 'failed', `The brief could not be handed to claude: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
      h.kill();
    });
  }

  const minutes = Math.min(MAX_MINUTES, Math.max(1, store.read('tasks.maxMinutes', MAX_MINUTES)));
  timers.set(
    id,
    window.setTimeout(() => {
      if (t.status === 'running' || t.status === 'needs-you' || t.status === 'starting') {
        finish(t, 'timed-out', `It ran for ${minutes} minutes without finishing, so I stopped it.`);
        h.kill();
      }
    }, minutes * 60_000),
  );

  void h.done.then((code) => {
    if (t.status === 'cancelled' || t.status === 'timed-out') return;
                                                                                              
                                                                                                 
                                                                                              
                                                              
    const atRest = spec.runner !== 'claude' || (turnOver.has(id) && !background.get(id)?.size);
    if (t.error) finish(t, 'failed', t.error);
    else if (code === 0 || (t.summary && atRest)) finish(t, 'done', t.summary ?? t.line);
    else if (t.summary) finish(t, 'failed', `${program} stopped${code == null ? '' : ` with code ${code}`} before the work it had started was finished.`);
    else finish(t, 'failed', t.lines.slice(-2).join(' ').slice(0, 200) || `${program} exited with code ${code}.`);
  });

  void ipc.fsWrite(`${dir}/brief.md`, `# ${t.title}\n\n${t.brief}\n`).catch(() => {});
  return { ok: true, id };
}

   
                                                                                                                                                                                                                                             
   


function userRecord(text: string): string {
  return `${JSON.stringify({ type: 'user', message: { role: 'user', content: asWords(text) } })}\n`;
}

   
                                                                                                                                                                                                                                                                                                                                                     
   



















export const RESULT_GRACE_MS = 1500;
                                                                                  
const EXIT_GRACE_MS = 10_000;
                                                                                             
const closing = new Map<string, number>();
                                                                                                  
const turnOver = new Set<string>();
                                                                                       
const background = new Map<string, Set<string>>();
                                                                           
const inputClosed = new Set<string>();

function holdOpen(id: string) {
  window.clearTimeout(closing.get(id));
  closing.delete(id);
}

                                                                               
function dropInput(id: string) {
  holdOpen(id);
  turnOver.delete(id);
  background.delete(id);
  inputClosed.delete(id);
}

function closeSoon(t: Task, ms: number) {
  holdOpen(t.id);
  closing.set(
    t.id,
    window.setTimeout(() => {
      closing.delete(t.id);
      const h = procs.get(t.id);
      if (!h) return;
      if (!inputClosed.has(t.id)) {
        inputClosed.add(t.id);
        void h.closeStdin().catch(() => {});
      }
                                                                                       
      closing.set(t.id, window.setTimeout(() => procs.get(t.id)?.kill(), EXIT_GRACE_MS));
    }, ms),
  );
}

                                                                                             
function closeWhenIdle(t: Task) {
  if (!turnOver.has(t.id)) return;
  if (background.get(t.id)?.size) holdOpen(t.id);
  else closeSoon(t, RESULT_GRACE_MS);
}

                                                                                                  
function inATurn(j: any): boolean {
  return j.type === 'assistant' || j.type === 'user' || j.type === 'stream_event' || (j.type === 'system' && j.subtype === 'init');
}

                                                                                               
function noteBackground(t: Task, j: any) {
  if (j.subtype === 'background_tasks_changed' && Array.isArray(j.tasks)) {
    background.set(t.id, new Set(j.tasks.map((b: any) => String(b?.task_id ?? ''))));
  } else if (j.subtype === 'task_started' && j.is_backgrounded === true && j.task_id != null) {
    const going = background.get(t.id) ?? new Set<string>();
    going.add(String(j.task_id));
    background.set(t.id, going);
  } else if (j.subtype === 'task_notification' && j.task_id != null) {
    background.get(t.id)?.delete(String(j.task_id));
  } else return;
                                                                                              
  closeWhenIdle(t);
}

function onLine(t: Task, raw: string) {
  if (!raw.trim()) return;
  let j: any;
  try {
    j = JSON.parse(raw);
  } catch {
    push(t, raw.slice(0, 200));
    return;
  }
  if (t.runner === 'claude') {
                                                                                     
    if (inATurn(j)) {
      turnOver.delete(t.id);
      holdOpen(t.id);
    }
    if (j.type === 'system' && j.subtype !== 'init') noteBackground(t, j);
    if (j.type === 'assistant') {
      for (const c of j.message?.content ?? []) {
        if (c.type === 'text' && c.text?.trim()) push(t, c.text.trim());
        else if (c.type === 'tool_use') push(t, `${c.name}${toolHint(c.input)}`);
      }
    } else if (j.type === 'system' && j.subtype === 'init') {
                                                                                         
                                                             
      push(t, `Using ${j.model}`);
                                                                                        
                                                                      
      if (typeof j.session_id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(j.session_id)) t.sessionId = j.session_id.toLowerCase();
      if (Array.isArray(j.tools)) push(t, `${j.tools.length} tools: ${j.tools.join(',')}`);
                                                                                               
                                                                
      push(t, `Setup: memory ${j.memory_paths ? 'on' : 'off'}, ${Array.isArray(j.plugins) ? j.plugins.length : 0} plugins, ${Array.isArray(j.skills) ? j.skills.length : 0} skills, output style ${j.output_style ?? 'unknown'}`);
    } else if (j.type === 'result') {
      if (j.is_error) t.error = String(j.result ?? 'the task failed');
      else t.summary = String(j.result ?? '').trim().slice(0, 600);
                                                                                             
                                                                                                  
      turnOver.add(t.id);
      if (j.is_error) closeSoon(t, 0);
      else closeWhenIdle(t);
    } else if (j.type === 'control_request' || j.subtype === 'can_use_tool') {
      askUser(t, 'The task is waiting for your approval to use a tool.');
    }
    return;
  }
                      
  const type = j.type as string | undefined;
  if (type === 'item.completed' || type === 'item.started') {
    const it = j.item ?? {};
    if (it.type === 'agent_message' && it.text) {
      t.summary = String(it.text).trim().slice(0, 600);
      push(t, t.summary);
    } else if (it.type === 'command_execution' && it.command) push(t, `run ${String(it.command).slice(0, 120)}`);
    else if (it.type === 'file_change' || it.type === 'patch_apply') push(t, 'editing files');
    else if (it.type === 'reasoning' && it.text) push(t, String(it.text).slice(0, 160));
  } else if (type === 'turn.failed' || type === 'error') {
    t.error = String(j.error?.message ?? j.message ?? 'the task failed');
  } else if (type === 'item.started' && j.item?.type === 'approval_request') {
    askUser(t, 'The task needs your approval to continue.');
  }
}

function toolHint(input: any): string {
  if (!input || typeof input !== 'object') return '';
  const s = input.file_path ?? input.path ?? input.command ?? input.pattern ?? input.url ?? '';
  return s ? ` ${String(s).slice(0, 90)}` : '';
}

   
                                                                                        
                                                                                              
                                                                             
  
                                                                                       
                                                                                   
                   
   
export function earconFor(status: TaskStatus): sounds.Earcon | null {
  return status === 'done' ? 'done' : status === 'needs-you' ? 'needs-you' : null;
}

                                                                                             
async function quietHold(): Promise<string | null> {
  try {
    const { volunteeredHoldReason } = await import('./speech');
    const q = await ipc.quietState();
    return volunteeredHoldReason(q.reasons ?? []);
  } catch {
                                                                               
    return null;
  }
}

   
                                                      
  
                                                                                            
                                                                                              
                                                                                               
                                                                                              
                                                                                         
                                                                                
   
async function chime(name: sounds.Earcon) {
  if (await quietHold()) return;
  sounds.play(name);
}

function askUser(t: Task, question: string) {
  if (t.status === 'needs-you') return;
  t.status = 'needs-you';
  t.question = question;
  push(t, question);
                                                                                   
  void chime('needs-you');
  void speakAlert(`${t.title} needs you. ${question}`);
}

function finish(t: Task, status: TaskStatus, message: string) {
  window.clearTimeout(timers.get(t.id));
  timers.delete(t.id);
  dropInput(t.id);
  procs.delete(t.id);
  t.status = status;
  t.endedAt = Date.now();
  if (status === 'done') t.summary = t.summary ?? message;
  else t.error = message;
  push(t, message);
  void ipc.fsWrite(`tasks/${t.id}/log.txt`, t.lines.join('\n')).catch(() => {});
  const label = status === 'done' ? 'finished' : status === 'failed' ? 'could not finish' : status === 'timed-out' ? 'ran out of time' : 'stopped';
  const earcon = earconFor(status);
  if (earcon) void chime(earcon);
  if (status !== 'cancelled') void speakAlert(`${t.title} ${label}. ${status === 'done' ? firstSentence(t.summary ?? '') : ''}`);
}

   
                                                                                                  
   
const FILE_TOOLS = ['Edit', 'Write', 'NotebookEdit'];

   
                                                                                                 
                                                                                                   
                                                                           
                                                                     
   
function claudeTools(files: boolean): string[] {
  return ['Read', 'Glob', 'Grep', 'TodoWrite', 'WebSearch', ...(files ? FILE_TOOLS : [])];
}

                                                                                                
function b64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}

function firstSentence(s: string): string {
  const m = s.replace(/\s+/g, ' ').match(/^.{0,180}?[.!?](\s|$)/);
  return (m ? m[0] : s.slice(0, 180)).trim();
}

export async function speakAlert(
  line: string,
  speakLine: (text: string, cfg: VoiceCfg) => Promise<boolean> = async (text, cfg) => (await import('./speech')).say(text, cfg),
  remember: (spoken: boolean, id: string | null, text: string) => Promise<void> = async (spoken, id, text) => (await import('./turn')).rememberVolunteeredResult(spoken, id, text),
  queue: (id: string | null, text: string) => Promise<void> = async (id, text) => (await import('./turn')).volunteerAnnouncement(id, text),
) {
  if (!store.read('tasks.speakAlerts', true)) return;
  let spoken: boolean | undefined;
  try {
    spoken = await speakLine(line, {
      speak: store.read('voice.speak', true),
      voice: store.read('voice.voice', 'system:default'),
      rate: store.read('voice.rate', 0),
      volume: store.read('voice.volume', 1),
      volunteered: true,
    });
    await remember(spoken, null, line);
  } catch {
    if (spoken === true) return;
    await queue(null, line);
  }
}

export type StopResult = { ok: boolean; error?: string };

                                                                                                                                                                                                                                       











export async function stop(id: string): Promise<StopResult> {
  const t = tasks.get(id);
  if (t) {
    procs.get(id)?.kill();
    if (t.status === 'running' || t.status === 'starting' || t.status === 'needs-you') finish(t, 'cancelled', 'Stopped.');
    return { ok: true };
  }

  const mirrored = mirror.get(id);
  if (!mirrored) return { ok: false, error: 'That task is no longer in the list.' };
  if (!ACTIVE.has(mirrored.status)) return { ok: true };

                                                                                           
                                                    
  const stopped = new Promise<boolean>((resolve) => {
    let off: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      off?.();
      resolve(false);
    }, 4000);
    void listen<{ id: string; status: TaskStatus }>('task:update', (e) => {
      if (e.payload?.id !== id || ACTIVE.has(e.payload.status)) return;
      window.clearTimeout(timer);
      off?.();
      resolve(true);
    })
      .then((un) => {
        off = un;
      })
      .catch(() => {});
  });
  await emit('task:stop-request', { id }).catch(() => {});
  return (await stopped) ? { ok: true } : { ok: false, error: 'The window running that task did not answer, so it may still be going.' };
}

const ACTIVE = new Set<TaskStatus>(['starting', 'running', 'needs-you']);

                                                                                 
export async function reply(id: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const t = tasks.get(id);
  if (!t) return { ok: false, error: 'That task is gone.' };
  const h = procs.get(id);
                                                                                               
                                                                   
                                                                                          
  if (h && t.runner === 'claude' && !inputClosed.has(id)) {
    try {
                                                                    
      holdOpen(id);
      await h.write(userRecord(text));
      turnOver.delete(id);
      t.status = 'running';
      t.question = undefined;
      push(t, `You said: ${text.slice(0, 120)}`);
      publish(t);
      return { ok: true };
    } catch {}
  }
  return { ok: false, error: t.runner === 'claude' ? 'That task is no longer accepting input. Open its session to carry on.' : 'A Codex task cannot be given more to do while it runs. Stop it and start another with the new instructions.' };
}

export function forget(id: string) {
  stop(id);
  tasks.delete(id);
}

                                                                                   
export function stopAll() {
  for (const id of [...procs.keys()]) stop(id);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => stopAll());
}
