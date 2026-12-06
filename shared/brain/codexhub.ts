                                                                                                                                                                                                                                                              














import { spawn, type ProcHandle } from '../ipc';
import { argvLine, fail } from './errlog';

                                                                                                                                                                                                                                                            










const NO_USER_SERVERS = ['-c', 'mcp_servers={}', '-c', 'plugins={}', '-c', 'marketplaces={}'];

const ARGS = ['app-server', '--stdio', '-c', 'forced_login_method=chatgpt', '-c', 'features.shell_tool=false', '-c', 'web_search=disabled', ...NO_USER_SERVERS];
                                                                                    
const PLAN_ENV: Record<string, string> = { OPENAI_API_KEY: '', CODEX_API_KEY: '' };

const CONNECT_MS = 20_000;
const TURN_MS = 180_000;

export type CodexThread = {
  id: string;
  title: string;
  cwd: string;
  updatedMs: number;
                                                                                                
  statusType: string;
  live: boolean;
};

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

                                                                     
class Conn {
  private h: ProcHandle | null = null;
  private buf = '';
  private seq = 10;
  private pending = new Map<number, Pending>();
  private notify: (method: string, params: any) => void = () => {};
  private closed = false;
  private exited: Promise<number | null> | null = null;

  onNotify(fn: (method: string, params: any) => void) {
    this.notify = fn;
  }

  async open(): Promise<void> {
    const h = spawn('codex', ARGS, {
      keepStdin: true,
      env: PLAN_ENV,
      onOut: (line) => this.feed(line),
      onErr: () => {},
    });
    this.h = h;
    this.exited = h.done.then((code) => {
      this.closed = true;
                                                           
      for (const [, p] of this.pending) p.reject(new Error('the codex app-server stopped'));
      this.pending.clear();
      return code;
    });
    await this.call('initialize', { clientInfo: { name: 'wren', title: 'Wren', version: '0.1.0' } }, CONNECT_MS);
    await this.send({ method: 'initialized', params: {} });
  }

  private feed(line: string) {
    this.buf += line + '\n';
    let i: number;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const l = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      if (!l.trim()) continue;
      let j: any;
      try {
        j = JSON.parse(l);
      } catch {
        continue;
      }
      if (typeof j.id === 'number' && (j.result !== undefined || j.error !== undefined)) {
        const p = this.pending.get(j.id);
        if (!p) continue;
        this.pending.delete(j.id);
        if (j.error) p.reject(new Error(String(j.error?.message ?? 'app-server error')));
        else p.resolve(j.result);
      } else if (typeof j.method === 'string') {
        this.notify(j.method, j.params ?? {});
      }
    }
  }

                                                                                               
  private send(o: any): Promise<void> {
    const h = this.h;
    if (!h) return Promise.reject(new Error('the codex app-server is not running'));
    return h.write(JSON.stringify(o) + '\n');
  }

  call(method: string, params: any, timeoutMs = CONNECT_MS): Promise<any> {
    if (this.closed || !this.h) return Promise.reject(new Error('the codex app-server is not running'));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} did not answer in time`));
      }, timeoutMs);
      const settle = {
        resolve: (v: any) => {
          window.clearTimeout(timer);
          resolve(v);
        },
        reject: (e: Error) => {
          window.clearTimeout(timer);
          reject(e);
        },
      };
      this.pending.set(id, settle);
                                                                                              
                                                                                          
                                                                                      
      this.send({ id, method, params }).catch((e) => {
        if (this.pending.get(id) !== settle) return;
        this.pending.delete(id);
        settle.reject(new Error(`could not send ${method} to the codex app-server: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
      });
    });
  }

                                                          
  tell(method: string, params: any) {
    const id = ++this.seq;
    void this.send({ id, method, params }).catch(() => {});
  }

  close() {
    this.closed = true;
    try {
      this.h?.kill();
    } catch {}
    this.h = null;
  }
}

async function connect(): Promise<Conn> {
  const c = new Conn();
  await c.open();
  return c;
}

                                                                           

let cache: { at: number; list: CodexThread[] } | null = null;

export async function threads(limit = 25): Promise<CodexThread[]> {
  if (cache && Date.now() - cache.at < 10_000) return cache.list;
  let c: Conn | null = null;
  try {
    c = await connect();
    const out: CodexThread[] = [];
    let cursor: string | undefined;
                                                                         
    for (let page = 0; page < 3 && out.length < limit; page++) {
      const r = await c.call('thread/list', { limit: Math.min(50, limit), sortKey: 'updated_at', ...(cursor ? { cursor } : {}) });
      for (const t of r?.data ?? []) {
        const id = t.id ?? t.threadId;
        if (!id) continue;
        const statusType = String(t.status?.type ?? 'unknown');
        out.push({
          id,
          title: String(t.title ?? t.name ?? 'Codex thread').slice(0, 120),
          cwd: String(t.cwd ?? ''),
                                             
          updatedMs: Number(t.updatedAt ?? t.updated_at ?? 0) * (String(t.updatedAt ?? '').length > 11 ? 1 : 1000),
          statusType,
          live: statusType !== 'notLoaded' && statusType !== 'unknown',
        });
        if (out.length >= limit) break;
      }
      cursor = r?.nextCursor;
      if (!cursor) break;
    }
    cache = { at: Date.now(), list: out };
    return out;
  } catch {
    return cache?.list ?? [];
  } finally {
    c?.close();
  }
}

export function invalidateThreads() {
  cache = null;
}

                                                                           

export type CodexSendResult = { ok: boolean; text?: string; error?: string; threadId?: string; steered?: boolean };

   
                                                                                                
                                                                                
   
export async function sendToThread(threadId: string, message: string, opts?: { effort?: string; signal?: AbortSignal }): Promise<CodexSendResult> {
  let c: Conn | null = null;
  const cmd = argvLine('codex', ARGS);
  try {
    c = await connect();

    let text = '';
    let deltas = 0;
    let terminal: 'completed' | 'failed' | null = null;
    let failure: string | null = null;
    let turnId: string | null = null;
    let settle: (() => void) | null = null;
    const finished = new Promise<void>((r) => (settle = r));

    c.onNotify((method, params) => {
      if (params?.threadId && params.threadId !== threadId) return;                            
      switch (method) {
        case 'item/agentMessage/delta':
          if (typeof params?.delta === 'string') {
            deltas++;
            text += params.delta;
          }
          return;
        case 'turn/completed': {
          const status = params?.turn?.status;
          terminal = status === 'completed' ? 'completed' : 'failed';
          if (terminal === 'failed') failure = `the turn ended as "${status ?? 'unknown'}"`;
          settle?.();
          return;
        }
        case 'turn/failed':
          terminal = 'failed';
          failure = String(params?.error?.message ?? 'the turn failed');
          settle?.();
          return;
        case 'error':
                                                                                           
          if (params?.willRetry) return;
          terminal = 'failed';
          failure = String(params?.error?.message ?? 'app-server error');
          settle?.();
          return;
        default:
          return;
      }
    });

    const resumed = await c.call('thread/resume', { threadId, approvalPolicy: 'never', sandbox: 'read-only' });
    const actual = resumed?.threadId ?? resumed?.thread?.id ?? resumed?.id ?? threadId;
    if (actual !== threadId) {
                                                                              
      return { ok: false, error: 'Codex resumed a different thread than the one asked for, so nothing was sent.' };
    }

    const input = [{ type: 'text', text: message }];
    const loaded = String(resumed?.thread?.status?.type ?? resumed?.status?.type ?? '');
    const midTurn = /running|busy|inProgress|in_progress/i.test(loaded);
    let steered = false;
    if (midTurn) {
                                                                     
      const r = await c.call('turn/steer', { threadId, input, ...(turnId ? { expectedTurnId: turnId } : {}) }, TURN_MS).catch((e: Error) => e);
      if (r instanceof Error) {
        return { ok: false, error: `That thread is mid-turn and would not take a steer: ${r.message}` };
      }
      steered = true;
    } else {
      const started = await c.call('turn/start', { threadId, effort: opts?.effort ?? 'low', input }, TURN_MS);
      turnId = started?.turnId ?? started?.turn?.id ?? null;
    }

    const onAbort = () => {
      if (turnId) c?.tell('turn/interrupt', { threadId, turnId });
      settle?.();
    };
    opts?.signal?.addEventListener('abort', onAbort, { once: true });

    const timer = window.setTimeout(() => settle?.(), TURN_MS);
    await finished;
    window.clearTimeout(timer);
    opts?.signal?.removeEventListener('abort', onAbort);

    if (opts?.signal?.aborted) return { ok: false, error: 'Stopped.', threadId };
    if (terminal === 'completed' && (deltas || text.trim())) return { ok: true, text: text.trim(), threadId, steered };
    if (terminal === 'failed') {
      fail({ kind: 'session-send', what: `codex thread ${threadId}`, command: cmd, stderr: failure ?? '', reason: 'turn-failed' });
      return { ok: false, error: `Codex could not finish that: ${failure ?? 'the turn failed'}`, threadId };
    }
    fail({ kind: 'session-send', what: `codex thread ${threadId}`, command: cmd, stderr: 'no terminal event', reason: 'no-completion' });
    return { ok: false, error: 'Codex did not finish that turn in time.', threadId };
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    fail({ kind: 'session-send', what: `codex thread ${threadId}`, command: cmd, stderr: msg, reason: 'app-server' });
    if (/not logged in|no credentials|chatgpt/i.test(msg)) {
      return { ok: false, error: 'Your ChatGPT plan is not signed in to codex. Run codex login.' };
    }
    return { ok: false, error: `Could not reach your Codex sessions: ${msg.slice(0, 160)}` };
  } finally {
    c?.close();
    invalidateThreads();
  }
}
