                                                                                              
                                                                                               
                                                                  
  
                                                                                               
                                                                                          
import { ipc, spawn, type Session, type SessionMsg as IpcSessionMsg } from '../ipc';
import { whichProgram } from '../providers/cli';
import { argvLine, fail } from './errlog';
import { asWords } from './clitext';
import * as codex from './codexhub';
import { SESSIONS_READ } from './sessionkinds';

export type { Session };

                                                                                              
export type LiveSession = Session & {
                                                                    
  live: boolean;
                                                                      
  status?: 'busy' | 'idle';
                                                                                      
  liveKind?: 'interactive' | 'background';
  pid?: number;
};

                                                                                             
                                                                                     
let cache: { at: number; list: LiveSession[]; limit: number } | null = null;
                                                 
const READ_AT_LEAST = 80;

   
                                                             
  
                                                                                              
                                                                                               
                                                                                                
                                                                                                
                                                    
   
let indexProblem = '';

export function problem(): string {
  return indexProblem;
}

   
                                                                                           
                                                      
                                                                                    
                                                                                               
                                                                         
   
export function codexStatus(statusType: string): 'busy' | 'idle' {
  return statusType === 'active' ? 'busy' : 'idle';
}

                                                                                                                                           

type AgentRow = { pid?: number; cwd?: string; kind?: string; startedAt?: number; sessionId?: string; name?: string; status?: string };

async function liveClaude(): Promise<AgentRow[]> {
  const found = await whichProgram('claude');
  if (found.asked && !found.path) return [];
  const out: string[] = [];
  const h = spawn('claude', ['agents', '--json'], {
    stdin: '',
    onOut: (l) => {
      if (out.length < 400) out.push(l);
    },
    onErr: () => {},
  });
  const settled = await Promise.race([h.done, new Promise<'slow'>((r) => window.setTimeout(() => r('slow'), 8_000))]);
  if (settled === 'slow') {
    h.kill();
    return [];
  }
  try {
    const j = JSON.parse(out.join('\n').trim() || '[]');
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

                                                                                               
                                         
export async function list(limit = 40): Promise<LiveSession[]> {
  if (cache && cache.limit >= limit && Date.now() - cache.at < 5_000) return cache.list.slice(0, limit);
                                                                                            
                                                                                                 
                                         
  const want = Math.max(limit, READ_AT_LEAST);
  const [indexed, live, codexThreads] = await Promise.all([
    ipc.sessions(want).then(
      (rows) => {
        indexProblem = '';
        return rows;
      },
      (e) => {
        indexProblem = `Wren could not read the folder your coding sessions are indexed from, so this list is not all of them: ${String((e as Error)?.message ?? e).slice(0, 200)}`;
        return [] as Session[];
      },
    ),
    liveClaude().catch(() => [] as AgentRow[]),
    codex.threads(25).catch(() => [] as codex.CodexThread[]),
  ]);

  const byId = new Map<string, LiveSession>();
  for (const s of indexed) byId.set(s.id, { ...s, live: false });

                                                                                                                                                                                                                                                         




  const unindexed = live.filter((r) => r.sessionId && !byId.has(r.sessionId));
  const written = new Set(
    (
      await Promise.all(
        unindexed.map((r) =>
          ipc.sessionsTail('claude', r.sessionId!, 1).then(
            (msgs) => (Array.isArray(msgs) && msgs.length ? r.sessionId! : null),
            () => null,
          ),
        ),
      )
    ).filter((x): x is string => !!x),
  );

  for (const row of live) {
    if (!row.sessionId) continue;
    if (!byId.has(row.sessionId) && !written.has(row.sessionId)) continue;
    const status = row.status === 'busy' ? 'busy' : 'idle';
    const liveKind = row.kind === 'background' ? 'background' : 'interactive';
    const existing = byId.get(row.sessionId);
    if (existing) {
                                                             
      existing.live = true;
      existing.status = status;
      existing.liveKind = liveKind;
      existing.pid = row.pid;
      if (row.name) existing.title = row.name;
      if (row.cwd) existing.cwd = row.cwd;
    } else {
                                                                                      
      byId.set(row.sessionId, {
        kind: 'claude',
        id: row.sessionId,
        title: row.name || 'Claude Code session',
        cwd: row.cwd ?? '',
        updated_ms: row.startedAt ?? Date.now(),
        last_prompt: '',
        path: '',
        live: true,
        status,
        liveKind,
        pid: row.pid,
      });
    }
  }

                                                                                        
                                                                                     
  for (const t of codexThreads) {
    const existing = byId.get(t.id);
    if (existing) {
      existing.title = t.title || existing.title;
      existing.cwd = t.cwd || existing.cwd;
      existing.live = t.live;
      if (t.live) existing.status = codexStatus(t.statusType);
    } else {
      byId.set(t.id, {
        kind: 'codex',
        id: t.id,
        title: t.title,
        cwd: t.cwd,
        updated_ms: t.updatedMs || Date.now(),
        last_prompt: '',
        path: '',
        live: t.live,
        status: t.live ? codexStatus(t.statusType) : undefined,
      });
    }
  }

  const all = [...byId.values()].sort((a, b) => Number(b.live) - Number(a.live) || b.updated_ms - a.updated_ms);
  cache = { at: Date.now(), list: all, limit: want };
  return all.slice(0, limit);
}

export function invalidate() {
  cache = null;
}

   
                                                 
  
                                                                                        
                                                                                              
                                                                                             
                                                                                         
                                                                                        
                                                                                          
                                                
   
export function listSoon(budgetMs = 600, limit = 40): Promise<LiveSession[]> {
  if (cache && Date.now() - cache.at < 5_000) return Promise.resolve(cache.list.slice(0, limit));
  const stale = (cache?.list ?? []).slice(0, limit);
  const live = list(limit).catch(() => stale);
  return Promise.race([live, new Promise<LiveSession[]>((r) => setTimeout(() => r(stale), Math.max(50, budgetMs)))]);
}

export async function get(id: string): Promise<LiveSession | null> {
                                                                                                
                                                                                                
                                                                   
  const seen = cache && Date.now() - cache.at < SEEN_MS ? cache.list.find((s) => s.id === id) : undefined;
  if (seen) {
                                                                                               
                                         
    void list(Math.max(80, cache?.limit ?? 0)).catch(() => {});
    return seen;
  }
  const near = (await list(80)).find((s) => s.id === id);
  if (near) return near;
                                                                                               
                                                                                                               
                                                                                      
  return (await list(SESSIONS_READ)).find((s) => s.id === id) ?? null;
}

                                            
const SEEN_MS = 60_000;

                                                                      
export async function liveOnly(): Promise<LiveSession[]> {
                                                                                            
                                                                                          
                                                                                          
                                                                                      
  if (cache && Date.now() - cache.at < LIVE_FRESH_MS) return cache.list.filter((s) => s.live);
  return (await list(80)).filter((s) => s.live);
}

                                                                                   
const LIVE_FRESH_MS = 60_000;

                                                                                              

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

                                                                                             
                                                                                            
function score(said: string, s: Session): number {
  const a = norm(said);
  const hay = norm(`${s.title} ${s.cwd.split(/[\\/]/).pop() ?? ''} ${s.last_prompt}`);
  if (!a) return 0;
  if (hay.includes(a)) return 1;
  const words = a.split(' ').filter((w) => w.length > 2);
  if (!words.length) return 0;
  let hit = 0;
  for (const w of words) if (hay.includes(w)) hit++;
  const base = hit / words.length;
                                                                          
  const inTitle = words.filter((w) => norm(s.title).includes(w)).length / words.length;
  return Math.min(1, base * 0.7 + inTitle * 0.3);
}

export type FindResult = { pick: Session | null; options: Session[]; confident: boolean };

                                                                                        
export async function find(said: string): Promise<FindResult> {
  const all = await list(80);
  const scored = all
    .map((s) => ({ s, v: score(said, s) }))
    .filter((x) => x.v >= 0.4)
    .sort((a, b) => b.v - a.v || b.s.updated_ms - a.s.updated_ms);
  if (!scored.length) return { pick: null, options: [], confident: false };
  const best = scored[0];
  const runnerUp = scored[1];
  const clear = !runnerUp || best.v - runnerUp.v > 0.15 || best.v === 1;
  return { pick: clear ? best.s : null, options: scored.slice(0, 5).map((x) => x.s), confident: clear && best.v > 0.7 };
}

                                                                           

export type SendResult = {
  ok: boolean;
  detail?: string;
  error?: string;
                                                                 
  fix?: string;
                                                                                   
  copied?: boolean;
                                                           
  needsTrust?: boolean;
  folder?: string;
                                                                                   
  busy?: boolean;
};

                                                                             
export async function send(id: string, message: string, opts?: { allowCopy?: boolean }): Promise<SendResult> {
  const s = await get(id);
                                                                                               
                                                      
  if (!s) return { ok: false, error: problem() ? `Wren could not look that session up, so it has not sent anything. ${problem()}` : 'That session is no longer in the list.' };

                                                                                                                                                                                                  



  if (s.kind === 'claude' && s.live && s.status === 'busy' && !opts?.allowCopy) {
    return {
      ok: false,
      busy: true,
      error: `"${s.title}" is working on something right now. Claude Code cannot add a message to a session mid-turn, so this would start a copy of it instead. Send it as a copy, or wait until it is idle.`,
    };
  }
  if (s.kind === 'claude' && s.live && s.liveKind === 'interactive' && !opts?.allowCopy) {
    return {
      ok: false,
      busy: true,
      error: `"${s.title}" is open in a window you are using. A message cannot be added to it from outside, so this would start a copy. Send it as a copy, or type it in that window.`,
    };
  }

                                                                                         
                                                                                     
  if (s.kind === 'codex') {
    const r = await codex.sendToThread(s.id, message);
    invalidate();
    if (!r.ok) return { ok: false, error: r.error };
    return {
      ok: true,
      detail: r.text ? r.text.slice(0, 200) : r.steered ? 'Added to the turn it was already working on.' : 'Sent to that thread.',
    };
  }

  const out: string[] = [];
  const err: string[] = [];
                                                                                              
                                                                                  
                                                                                             
                             
    
                                                                                         
                                                                                              
                                                                                    
  const args =
    s.kind === 'claude'
      ? ['--bg', '--resume', s.id, asPositional(message)]
      : ['exec', 'resume', s.id, '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '--', message];
  const program = s.kind === 'claude' ? 'claude' : 'codex';
  const h = spawn(program, args, {
    cwd: s.cwd || undefined,
    stdin: '',
    onOut: (l) => {
      if (out.length < 60) out.push(l);
    },
    onErr: (l) => {
      if (err.length < 40) err.push(l);
    },
  });
                                                                                             
  const settled = await Promise.race([h.done, new Promise<'running'>((r) => window.setTimeout(() => r('running'), 6_000))]);
  invalidate();
  if (settled === 'running') {
    return { ok: true, detail: 'The session is working on it now.' };
  }

  const stdout = out.join('\n');
  const stderr = err.join('\n');
  const text = `${stdout}\n${stderr}`;

                                                                                               
                                                                                                
                                                          
  if (/already running|starting a copy|started a copy/i.test(text)) {
    return { ok: true, copied: true, detail: `That session is open and in use, so Claude started a copy of it to work on this. Your original session is untouched.` };
  }

  if (settled === 0) return { ok: true, detail: out.slice(-3).join(' ').slice(0, 200) };

  const cmd = argvLine(program, args);
  const fin = (error: string, reason: string, extra?: Partial<SendResult>): SendResult => {
    fail({ kind: 'session-send', what: `send to ${s.kind} session "${s.title}" in ${s.cwd || 'unknown folder'}`, command: cmd, stderr, reason });
    return { ok: false, error, ...extra };
  };

                                                                                     
  if (/not logged in|no credentials|please run \/login/i.test(text)) {
    return fin(
      s.kind === 'claude' ? 'Your Claude plan is not signed in. Run claude /login.' : 'Your ChatGPT plan is not signed in. Run codex login.',
      'not-signed-in',
      { fix: s.kind === 'claude' ? 'claude /login' : 'codex login' },
    );
  }
  if (/workspace not trusted/i.test(text)) {
                                                                              
    if (/home directory is trusted one session at a time/i.test(text)) {
      return fin(
        `That session lives in your home folder, which Claude Code only trusts one session at a time, so it cannot be continued from here. Open it with claude attach, or keep sessions in a project folder.`,
        'untrusted-home',
        { needsTrust: true, folder: s.cwd, fix: `claude attach ${s.id.slice(0, 8)}` },
      );
    }
    const dir = text.match(/Run `claude` in (.+?) once/i)?.[1] ?? s.cwd;
    return fin(
      `Claude Code has not been trusted in ${dir} yet, so it will not start there. Run claude in that folder once and accept the trust prompt, then try again.`,
      'untrusted-workspace',
      { needsTrust: true, folder: dir, fix: `cd "${dir}" && claude` },
    );
  }
  if (/--bg and --print conflict/i.test(text)) {
                                                                                       
    return fin('DTHelper built the wrong command for that send. This is a bug in DTHelper, and the details are in its error log.', 'bad-argv');
  }
  if (/no conversation found|session .* not found|unknown session/i.test(text)) {
    return fin('That session could not be found any more. It may have been removed.', 'session-missing');
  }
  return fin(
    `The ${s.kind} CLI could not send that: ${(stderr || stdout).split('\n').find((l) => l.trim()) ?? `it exited with code ${settled}`}`.slice(0, 240),
    'unclassified',
  );
}

                                                                                               

   
                                                                       
                                                                                            
                                                                                         
                                                                                        
                                                                                      
   





















export type SendRoute = {
                                                                                                     
  into: 'live' | 'resume' | 'none';
                                                                                           
  why: string;
};

export function route(s: Pick<LiveSession, 'kind'> & Partial<Pick<LiveSession, 'live' | 'status' | 'liveKind' | 'title'>>): SendRoute {
  const name = s.title ? `"${s.title}"` : 'that session';
  if (s.kind === 'codex') {
    return {
      into: 'live',
      why: s.status === 'busy' ? `This goes into ${name} itself, added to the turn it is already working on.` : `This goes into ${name} itself, under its own id.`,
    };
  }
  if (!s.live) return { into: 'resume', why: `Nothing is holding ${name} open, so Claude Code reopens it in the background to take this.` };
  return {
    into: 'none',
    why: `${name} is open right now, and Claude Code has no way to put a message into a session from outside while it is. Type it in that window. Sending from here would start a copy instead, which is not the same session.`,
  };
}

                                                                                    

                                                                                        
                                                                                          
export type SessionMsg = IpcSessionMsg;

                                                                                                                                                                                                                                                         













export async function tail(kind: string, id: string, turns = 6): Promise<{ msgs: SessionMsg[]; unreadable: boolean; error: string }> {
  try {
    const rows = await ipc.sessionsTail(kind, id, turns);
    if (!Array.isArray(rows)) return { msgs: [], unreadable: true, error: '' };
    return { msgs: rows, unreadable: false, error: '' };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
                                                                                                 
                                                                                                 
                                        
    if (/not found|not allowed|unknown command|invalid command|window not found/i.test(msg)) return { msgs: [], unreadable: true, error: '' };
    return { msgs: [], unreadable: true, error: msg.slice(0, 200) };
  }
}

                                                                            

export type CreateSpec = {
  app: 'claude-code' | 'codex' | 'claude-web' | 'chatgpt-web';
  prompt?: string;
  cwd?: string;
                                                                           
  visible?: boolean;
};

export type CreateResult = { ok: boolean; say?: string; detail?: string; error?: string; id?: string; needsTrust?: boolean; folder?: string; fix?: string };

export async function create(spec: CreateSpec): Promise<CreateResult> {
  const prompt = (spec.prompt ?? '').trim();
  if (spec.app === 'claude-web' || spec.app === 'chatgpt-web') {
                                                                                         
    const url =
      spec.app === 'claude-web'
        ? `https://claude.ai/new${prompt ? `?q=${encodeURIComponent(prompt)}` : ''}`
        : `https://chatgpt.com/${prompt ? `?q=${encodeURIComponent(prompt)}` : ''}`;
    await ipc.open(url);
    return { ok: true, say: `Opened a new ${spec.app === 'claude-web' ? 'Claude' : 'ChatGPT'} chat with that typed in.` };
  }

  const program = spec.app === 'claude-code' ? 'claude' : 'codex';
  const found = await whichProgram(program);
  if (found.asked && !found.path) {
    return { ok: false, error: `${program} is not installed. Run ${program === 'claude' ? 'npm i -g @anthropic-ai/claude-code' : 'npm install -g @openai/codex'}.` };
  }
  const cwd = spec.cwd || (await ipc.homeDir().catch(() => undefined));

  if (spec.visible !== false) {
                                                                                           
    const opened = await openTerminal(program, prompt, cwd);
    if (opened.ok) {
      invalidate();
      return { ok: true, say: `Started a new ${program === 'claude' ? 'Claude Code' : 'Codex'} session in a terminal.` };
    }
                                                                                           
                                                                                            
                                                                   
    if (opened.error && /command line would act on|is not a folder|not an absolute path|too long for a command line/.test(opened.error)) {
      return { ok: false, error: opened.error };
    }
  }

                                                                       
  const out: string[] = [];
  const err: string[] = [];
                                                                                          
  const args = program === 'claude' ? ['--bg', asPositional(prompt || 'Hello')] : ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '--', prompt || 'Hello'];
  const h = spawn(program, args, { cwd, stdin: '', onOut: (l) => out.push(l), onErr: (l) => err.push(l) });
  const settled = await Promise.race([h.done, new Promise<'running'>((r) => window.setTimeout(() => r('running'), 8_000))]);
  invalidate();
  if (settled !== 'running' && settled !== 0 && !out.length) {
    const stderr = err.join('\n');
    fail({ kind: 'session-create', what: `start a new ${program} session in ${cwd || 'the home folder'}`, command: argvLine(program, args), stderr });
    if (/workspace not trusted/i.test(stderr)) {
      const dir = stderr.match(/Run `claude` in (.+?) once/i)?.[1] ?? cwd ?? '';
      return { ok: false, error: `Claude Code has not been trusted in ${dir} yet. Run claude in that folder once and accept the trust prompt, then try again.`, needsTrust: true, folder: dir, fix: `cd "${dir}" && claude` };
    }
    return { ok: false, error: stderr.split('\n').find((l) => l.trim())?.slice(0, 220) || `${program} exited with code ${settled}.` };
  }
  const id = out.map((l) => l.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0]).find(Boolean);
  return { ok: true, say: `Started a new ${program === 'claude' ? 'Claude Code' : 'Codex'} session in the background.`, id, detail: out.slice(0, 2).join(' ') };
}

   
                                                                   
  
                                             
                                                                                            
                                                                                              
                                                                     
                                                                                            
                                                                                               
                                                                                                
                         
   
   
                                                                                                 
                                                                                                 
                                                                                                
                                                                                               
                                                                                                  
                                
   
export function asPositional(message: string): string {
                                                                                              
                                                                                           
  const words = asWords(message);
  return words.startsWith('-') ? ` ${words}` : words;
}

async function openTerminal(program: 'claude' | 'codex', prompt: string, cwd?: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await ipc.openTerminal(program, prompt || undefined, cwd);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) };
  }
}

                                                                                                                                                                       





export function finishedLine(kind: string, title: string, cwd = ''): string {
  const which = kind === 'claude' ? 'Claude Code' : 'Codex';
  if (title && title.length < 48) return `${which} finished a turn in ${title}.`;
  const folder = cwd.split(/[\\/]/).filter(Boolean).pop() ?? '';
  return folder && !/^[a-z]:$/i.test(folder) ? `${which} finished a turn in your ${folder} session.` : `${which} finished a turn in your session.`;
}
