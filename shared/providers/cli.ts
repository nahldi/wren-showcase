                                                                                                                                                                                                                    








import { ipc, spawn, type ProcHandle } from '../ipc';
import { argvLine, fail, fail as logFail } from '../brain/errlog';
import { asWords } from '../brain/clitext';
import { UnsupportedSetting } from './types';
import { ANTHROPIC_MIN_TOKENS } from './adapters';
import type { Effort, Health, ModelInfo, Msg, Provider, ProviderDef, StreamOpts, StreamResult, PlanUsage } from './types';

const IDLE_MS = 5 * 60_000;                                                                   
const SPAWN_TIMEOUT_MS = 25_000;
   
                                                                                                                                                                               
   


export const TURN_QUIET_MS = 180_000;
                                                               
export const TURN_CEILING_MS = 600_000;

export class CliError extends Error {
  constructor(message: string, public fix?: string) {
    super(message);
    this.name = 'CliError';
  }
}

function notLoggedIn(text: string) {
                                                                                                  
                                                                                   
  return /not logged in|please run \/login|run `claude \/login`|credentials? (not found|missing|expired)|unauthorized|failed to authenticate|login reached its time limit|run `claude auth login`/i.test(text);
}

   
                                                                                          
                                                                                               
                                                                                           
                                                                                                
                    
   
function launcherSaysMissing(text: string) {
  return /was not found on PATH|\bENOENT\b/i.test(text);
}

                                                                                                                                                                                          







function cmdMangled(text: string) {
  return /is not recognized as an internal or external command|The syntax of the command is incorrect|was unexpected at this time/i.test(text);
}

                                                                                            
                                                                                            
                                    
export type Which = { path: string | null; asked: boolean; why?: string };

export async function whichProgram(program: string): Promise<Which> {
  try {
    return { path: await ipc.which(program), asked: true };
  } catch (e: any) {
    return { path: null, asked: false, why: String(e?.message ?? e).slice(0, 160) };
  }
}

function cannotCheck(id: string, program: string, why: string | undefined, ms: number): Health {
  return {
    id,
    state: 'error',
    ok: false,
    ms,
    checkedAt: Date.now(),
    detail: `Wren could not ask Windows where ${program} is, so this route cannot be checked right now.${why ? ` (${why})` : ''}`,
    fix: `Get-Command ${program}`,
  };
}

                                                                                             

                                                                                                                                                                          







export function claudeCap(maxTokens: number | undefined): number | undefined {
  if (maxTokens == null || !Number.isFinite(maxTokens) || maxTokens <= 0) return undefined;
  return Math.max(Math.round(maxTokens), ANTHROPIC_MIN_TOKENS);
}

                                                                                          
                                                                                              
class ClaudeProc {
  private proc: ProcHandle | null = null;
  private idle: number | undefined;
  private onLine: ((j: any) => void) | null = null;
  private stderr = '';
  private dead = false;
  private exited: Promise<number | null> | null = null;
  readonly sig: string;

                                                                                               
                                                                           
  private readonly cap: number | undefined;

  constructor(private model: string, private effort: string, private system: string, private cwd?: string, maxTokens?: number, private noThinking = false, private fast = false, private noSearch = false) {
    this.cap = claudeCap(maxTokens);
    this.sig = `${model}|${effort}|${cwd ?? ''}|${this.cap ?? ''}|${noThinking ? 'nothink' : ''}|${fast ? 'fast' : ''}|${noSearch ? 'nosearch' : ''}|${hash(system)}`;
  }

  get alive() {
    return !!this.proc && !this.dead;
  }

                                                                                                 
  served = 0;

                                                                                             
  warmUp() {
    this.start();
    this.touch();
  }

  private args(): string[] {
    return [
      '-p',
      '--input-format', 'stream-json',
      '--output-format', 'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--model', this.model,
      '--effort', this.effort,
      '--no-session-persistence',
      '--strict-mcp-config',
      '--mcp-config', '{"mcpServers":{}}',
      '--system-prompt', this.system,
                                                                                 
      '--system-prompt-snapshot', 'off',
                                                                                               
                                                                                                 
                                                                             
                                                                                                      
                                                                                                  
                                                                                                 















      '--tools', this.noSearch ? '' : 'WebSearch',
      '--permission-mode', 'dontAsk',
      '--allowed-tools', this.noSearch ? '' : 'WebSearch',
      '--disallowed-tools', `Bash,Edit,Write,Read,Glob,Grep,WebFetch,${this.noSearch ? 'WebSearch,' : ''}NotebookEdit,Task`,
                                                                                                                                                                                                                                                          



      '--settings', JSON.stringify({ disableAllHooks: true, ...(this.fast ? { fastMode: true } : {}) }),
    ];
  }

  start() {
    if (this.alive) return;
    this.dead = false;
    this.stderr = '';
    const h = spawn('claude', this.args(), {
      cwd: this.cwd,
                                                                                        
                                                                                               
                                                                                        
      ...(this.cap || this.noThinking
        ? { env: { ...(this.cap ? { CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(this.cap) } : {}), ...(this.noThinking ? { MAX_THINKING_TOKENS: '0' } : {}) } }
        : {}),
      keepStdin: true,
      onOut: (line) => {
        if (!line.trim()) return;
        let j: any;
        try {
          j = JSON.parse(line);
        } catch {
          return;
        }
        this.onLine?.(j);
      },
      onErr: (line) => {
        if (this.stderr.length < 4000) this.stderr += line + '\n';
      },
    });
    this.proc = h;
    this.exited = h.done.then((code) => {
      this.dead = true;
      return code;
    });
  }

  kill() {
    window.clearTimeout(this.idle);
    this.dead = true;
    this.onLine = null;
    try {
      this.proc?.kill();
    } catch {}
    this.proc = null;
  }

  private touch() {
    window.clearTimeout(this.idle);
    this.idle = window.setTimeout(() => this.kill(), IDLE_MS);
  }

     
                                                                                                
                                                                                            
                                                                                            
                                                                                         
                                                                                          
                                                                                                
                                                                                               
                                                                 
     
  reset(): Promise<'cleared' | 'unsupported' | 'failed'> {
    const proc = this.proc;
    if (!proc || this.dead || this.onLine) return Promise.resolve('failed');
    return new Promise((resolve) => {
      let said = false;
      let settled = false;
      const finish = (how: 'cleared' | 'unsupported' | 'failed') => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (this.onLine === line) this.onLine = null;
        if (how === 'cleared') {
          this.served = 0;
          this.touch();
        }
        resolve(how);
      };
      const timer = window.setTimeout(() => finish('failed'), CLEAR_MS);
      const line = (j: any) => {
        if (j.type === 'conversation_reset') said = true;
                                                                              
        else if (j.type === 'stream_event' || j.type === 'assistant') finish('unsupported');
                                                                                               
                                                                                               
                                                                                             
        else if (j.type === 'result') finish(j.num_turns > 0 ? 'unsupported' : said && !j.is_error ? 'cleared' : 'failed');
      };
      this.onLine = line;
      void this.exited?.then(() => finish('failed'));
      proc.write(JSON.stringify({ type: 'user', message: { role: 'user', content: '/clear' } }) + '\n').catch(() => finish('failed'));
    });
  }

                                                                                              
  async turn(msgs: Msg[], onDelta: (t: string) => void, signal?: AbortSignal): Promise<StreamResult> {
    this.start();
    this.served++;
    if (!this.proc) throw new CliError('Could not start the claude CLI.');
    this.touch();
    const proc = this.proc;
    let text = '';
    let model: string | undefined;
    let plan: PlanUsage | undefined;
                                                                                                 
    let stop = '';
                                                                                          
    let gap = false;
    const usage: StreamResult['usage'] = {};

    let fail!: (e: unknown) => void;
    const done = new Promise<StreamResult>((resolve, reject) => {
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        this.onLine = null;
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        fn();
      };
      fail = (e) => finish(() => reject(e));
                                                                                                
                                                                                            
                                                              
      const began = Date.now();
      let timer = 0;
      const giveUp = () => {
                                                                                     
        logFail({ kind: 'provider', what: text.trim() ? 'a Claude plan answer was cut by time; the words written are kept' : 'the claude CLI did not answer in time', reason: `${Math.round((Date.now() - began) / 1000)} s into the turn, ${text.length} characters written`, provider: 'claude-plan', model });
        this.kill();
                                                                                                
                                              
        finish(() => (text.trim() ? resolve({ text, usage, model, plan, truncated: true, stop: 'timeout' }) : reject(new CliError('The claude CLI did not answer in time.'))));
      };
      const arm = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(giveUp, Math.max(0, Math.min(TURN_QUIET_MS, began + TURN_CEILING_MS - Date.now())));
                                                                                                  
                                                                                         
        this.touch();
      };
      arm();
      const onAbort = () => {
                                                                                
        this.kill();
        finish(() => reject(new DOMException('aborted', 'AbortError')));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      this.onLine = (j) => {
                                                                 
        arm();
        if (j.type === 'system' && j.subtype === 'init') model = j.model ?? model;
        else if (j.type === 'stream_event') {
          const e = j.event;
          if (e?.type === 'content_block_delta' && e.delta?.type === 'text_delta' && e.delta.text) {
                                                                                               
                                                                                               
            const piece = messageGap(text, e.delta.text, gap);
                                                                                                    
            if (/\S/.test(e.delta.text)) gap = false;
            text += piece;
            onDelta(piece);
          } else if (e?.type === 'message_start') {
            gap = true;
            usage.input = e.message?.usage?.input_tokens ?? usage.input;
          }
          else if (e?.type === 'message_delta') {
            usage.output = e.usage?.output_tokens ?? usage.output;
            if (typeof e.delta?.stop_reason === 'string') stop = e.delta.stop_reason;
          }
        } else if (j.type === 'rate_limit_event') {
          plan = readPlan(j.rate_limit_info) ?? plan;
        } else if (j.type === 'result') {
                                                                                                                                                                                                               






          if (j.is_error && stop === 'max_tokens' && text.trim()) {
            this.touch();
            finish(() => resolve({ text, usage, model, plan, truncated: true }));
            return;
          }
                                                                                              
                                                                                                    
                                                                                     
                                                                                                    
                                                                                            
                                                                                      
          if (stop === 'refusal') {
            this.kill();
            finish(() => resolve({ text, usage, model, plan, stop }));
            return;
          }
          if (j.is_error) {
            const msg = String(j.result ?? 'the claude CLI reported an error');
            if (notLoggedIn(msg)) {
              this.kill();
              finish(() => reject(new CliError('Your Claude plan is not signed in.', 'claude /login')));
              return;
            }
            finish(() => reject(new CliError(msg)));
            return;
          }
                                                                               
          if (!text && typeof j.result === 'string') {
            text = j.result;
            onDelta(text);
          }
          this.touch();
                                                                                    
          const truncated = stop === 'max_tokens' && !!text.trim();
          finish(() => resolve({ text, usage, model, plan, ...(truncated ? { truncated } : {}) }));
        }
      };

      this.exited?.then(() => {
        if (settled) return;
                                                                                                
        if (text.trim()) {
                                                                                             
          logFail({ kind: 'provider', what: 'the claude CLI stopped partway through an answer; the words written are kept', stderr: this.stderr.trim().slice(-600) || undefined, provider: 'claude-plan', model });
          finish(() => resolve({ text, usage, model, plan, truncated: true, stop: 'exit' }));
          return;
        }
        const err = this.stderr.trim();
                                                                                             
                                                                                               
                                                                       
        if (cmdMangled(err)) {
          finish(() =>
            reject(new CliError('Windows mangled the command Wren used to start claude, so the question never reached it. claude itself is fine. This is a bug in Wren.')),
          );
        } else if (launcherSaysMissing(err)) {
          finish(() => reject(new CliError('Wren could not start the claude CLI. Check whether it is installed.', 'Get-Command claude')));
        }
        else if (notLoggedIn(err)) finish(() => reject(new CliError('Your Claude plan is not signed in.', 'claude /login')));
        else finish(() => reject(new CliError(err.slice(0, 300) || 'The claude CLI stopped before answering.')));
      });
    });

    const record = JSON.stringify({ type: 'user', message: { role: 'user', content: claudeContent(msgs) } }) + '\n';
                                                                                                
                                                                                
                                                                                      
    proc.write(record).catch((e) => {
                                                                                                            
                                                                                         
                                                                                           
      fail(new CliError(`Could not reach the claude CLI: ${String(e).slice(0, 160)}`));
      this.kill();
    });
    return done;
  }
}

                                                               
function claudeContent(msgs: Msg[]) {
  const last = msgs[msgs.length - 1];
  const earlier = msgs.slice(0, -1);
  const out: any[] = [];
                                                                                                
                                                                                              
                                                                  
  if (earlier.length) {
    const t = earlier
      .map((m) => `${m.role === 'user' ? 'They said' : 'You said'}: ${m.content.filter((p) => p.type === 'text').map((p: any) => p.text).join(' ')}`)
      .join('\n');
    if (t.trim()) out.push({ type: 'text', text: `Earlier in this conversation:\n${t}` });
  }
  for (const p of last?.content ?? []) {
    if (p.type === 'text') out.push({ type: 'text', text: p.text });
    else out.push({ type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data } });
  }
                                                                                              
                                                                         
  for (const p of out) if (p.type === 'text') p.text = asWords(p.text);
  return out;
}

                                                                                                
                                                                                                  
export function readPlan(info: any): PlanUsage | undefined {
  const w = info?.unifiedWindows;
  if (!w) return undefined;
  const name = (k: string): '5h' | '7d' | null => (/five|5h|hour/i.test(k) ? '5h' : /seven|7d|week|day/i.test(k) ? '7d' : null);
  const out: PlanUsage = [];
  for (const [k, v] of Object.entries<any>(w)) {
                                                                                         
                                                                                        
                                                                           




    if (/overage/i.test(k)) continue;
    const window = name(k);
    if (!window || typeof v?.utilization !== 'number') continue;
    if (out.some((o) => o.window === window)) continue;                                         
    out.push({ window, usedPct: Math.round(v.utilization * 100), resetsAt: v.resetsAt ? v.resetsAt * 1000 : undefined });
  }
                                                                   
  out.sort((a, b) => (a.window === b.window ? 0 : a.window === '5h' ? -1 : 1));
  return out.length ? out : undefined;
}

                                                                                          
const lastUsage = new Map<string, PlanUsage>();

export function rememberUsage(id: string, usage?: PlanUsage) {
  if (usage?.length) lastUsage.set(id, usage);
}

export function lastSeenUsage(id: string): PlanUsage | null {
  return lastUsage.get(id) ?? null;
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

   
                                                                  
  
                                                                                           
                                                                                          
                                                                                 
                                                                                            
                                                                       
                                                                                           
                                                                            
   
const POOL_MAX = 3;
const pool: { proc: ClaudeProc; busy: number; used: number; clearing?: boolean }[] = [];

                                                                           
export function releaseCliWarm() {
  released++;
  for (const p of pool.splice(0)) p.proc.kill();
}

                                                                                        
let released = 0;

                                                                                             
                                                                                      
let clearWorks = true;

                                                                                                
const CLEAR_MS = 5_000;

   
                                                                                                
                                                                                               
                                                      
   
function slotFor(want: ClaudeProc) {
  let slot = pool.find((p) => p.busy === 0 && p.proc.sig === want.sig && p.proc.alive && p.proc.served === 0);
  if (slot) return slot;
  for (let i = pool.length - 1; i >= 0; i--) if (pool[i].busy === 0 && !pool[i].proc.alive) pool.splice(i, 1);
  while (pool.length >= POOL_MAX) {
    const idle = pool.filter((p) => p.busy === 0).sort((a, b) => a.used - b.used)[0];
    if (!idle) break;
    idle.proc.kill();
    pool.splice(pool.indexOf(idle), 1);
  }
  slot = { proc: want, busy: 0, used: Date.now() };
  pool.push(slot);
  return slot;
}

   
                                                                                                 
                                                                                                
                                                                         
   
function trimIdle() {
  while (pool.length > POOL_MAX) {
    const idle = pool.filter((p) => p.busy === 0).sort((a, b) => a.used - b.used)[0];
    if (!idle) break;
    idle.proc.kill();
    pool.splice(pool.indexOf(idle), 1);
  }
}

   
                                                                                                
                                                                              
                                                                                                   
                                                                           
   
export function claudeFastModel(model: string): boolean {
  return (model === 'claude-opus-5-5' || model.startsWith('claude-opus-5-5['));
}

export function claudeCli(def: ProviderDef): Provider {
  const shape = (o: StreamOpts) => {
    const model = o.model || def.defaultModel;
    return new ClaudeProc(model, o.effort ?? def.defaultEffort ?? 'low', o.system, o.cwd, o.maxTokens, o.thinking === 'off', o.speed === 'fast' && claudeFastModel(model), !!o.noSearch);
  };
  const provider: Provider = {
    def,
    async stream(o, onDelta) {
      const era = released;
      const slot = slotFor(shape(o));
      slot.busy++;
      slot.used = Date.now();
      let r: Awaited<ReturnType<ClaudeProc['turn']>>;
                                                                                                 
      const retire = () => {
        slot.proc.kill();
        const i = pool.indexOf(slot);
        if (i >= 0) pool.splice(i, 1);
                                                                                                
                                                                               
        if (era === released) provider.prepare?.(o);
      };
      let answered = false;
      try {
        r = await slot.proc.turn(o.messages, onDelta, o.signal);
        answered = true;
      } finally {
        slot.used = Date.now();
                                                                                                                                                                                                                                                                                    























        if (answered && clearWorks && era === released) {
          slot.clearing = true;
          void slot.proc.reset().then((how) => {
            slot.clearing = false;
            slot.busy--;
            slot.used = Date.now();
            if (how === 'cleared') {
              trimIdle();
              return;
            }
            if (how === 'unsupported') {
              clearWorks = false;
              fail({ kind: 'provider', what: 'this claude CLI did not take /clear, so every Claude plan request now starts a new process', provider: def.id });
            }
            retire();
          });
        } else {
          slot.busy--;
          retire();
        }
      }
      rememberUsage(def.id, r.plan);
      return { ...r, model: r.model ?? o.model };
    },
    prepare(o) {
                                                                                                
                                                                                  
      const want = shape(o);
                                                                                             
                                                          
      if (pool.some((p) => p.clearing && p.proc.sig === want.sig)) return;
      const slot = slotFor(want);
      if (slot.busy === 0) slot.proc.warmUp();
    },
    async listModels() {
      return def.suggested;
    },
    async health() {
      const t0 = performance.now();
      const base = { id: def.id, checkedAt: Date.now() };
      const ms = () => Math.round(performance.now() - t0);
      const found = await whichProgram('claude');
      if (!found.asked) return cannotCheck(def.id, 'claude', found.why, ms());
      const path = found.path;
      if (!path) {
        return { ...base, state: 'not-installed' as const, ok: false, ms: ms(), detail: 'The claude CLI is not on your PATH, so your Claude plan cannot be used yet.', fix: 'npm i -g @anthropic-ai/claude-code' };
      }

                                                                                              
                                                                                             
                                                                                                
                                                                                               
                                   
      const out: string[] = [];
      const err: string[] = [];
      const h = spawn('claude', ['auth', 'status', '--json'], {
        stdin: '',
        onOut: (l) => out.push(l),
        onErr: (l) => err.push(l),
      });
      const timeout = new Promise<'timeout'>((r) => window.setTimeout(() => r('timeout'), SPAWN_TIMEOUT_MS));
      const code = await Promise.race([h.done, timeout]);
      if (code === 'timeout') {
        h.kill();
        return { ...base, state: 'error' as const, ok: false, ms: ms(), detail: 'claude auth status did not answer within 25 seconds.', fix: 'claude auth status' };
      }

      const stdout = out.join('\n');
      const both = `${stdout}\n${err.join('\n')}`;
      if (cmdMangled(both)) {
        return { ...base, state: 'error' as const, ok: false, ms: ms(), detail: 'Windows mangled the command Wren used to ask claude about its sign-in. This is a bug in Wren.', fix: 'claude auth status' };
      }

      let info: { loggedIn?: boolean; authMethod?: string; apiProvider?: string; subscriptionType?: string; email?: string } | null = null;
      try {
        info = JSON.parse(stdout);
      } catch {
        info = null;
      }
      if (!info) {
        if (notLoggedIn(both)) {
          return { ...base, state: 'not-signed-in' as const, ok: false, ms: ms(), detail: 'The claude CLI is installed but not signed in to your Claude plan.', fix: 'claude auth login' };
        }
        return { ...base, state: 'error' as const, ok: false, ms: ms(), detail: `claude is installed but Wren could not read its sign-in status${code === 0 ? '' : ` (exit ${code})`}.`, fix: 'claude auth status' };
      }
      if (!info.loggedIn) {
        return { ...base, state: 'not-signed-in' as const, ok: false, ms: ms(), detail: 'The claude CLI is installed but not signed in to your Claude plan.', fix: 'claude auth login' };
      }
                                                                                              
      if (info.authMethod && !/claude\.ai|oauth|console/i.test(info.authMethod) && /api|key/i.test(info.authMethod)) {
        return {
          ...base,
          state: 'not-signed-in' as const,
          ok: false,
          ms: ms(),
          detail: 'claude is signed in with an API key rather than a Claude plan. Sign in with your plan, or use the Anthropic API key route instead.',
          fix: 'claude auth login',
        };
      }
      const tier = info.subscriptionType ? info.subscriptionType.replace(/^\w/, (c) => c.toUpperCase()) : '';
      return {
        ...base,
        state: 'ready' as const,
        ok: true,
        ms: ms(),
        detail: `Ready through your own claude CLI (${path.split(/[\\/]/).pop()}).`,
        plan: tier ? `Claude ${tier}` : 'Claude plan',
        usage: lastSeenUsage(def.id) ?? undefined,
      };
    },
  };
  return provider;
}

                                                                                                                                                                                                      












const CODEX_TURN_TIMEOUT_MS = 120_000;
const CODEX_GRACE_MS = 10_000;

                                                                                    
const PLAN_ENV: Record<string, string> = { OPENAI_API_KEY: '', CODEX_API_KEY: '' };

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const EFFORTS: Effort[] = ['none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

type TurnFiles = { dir: string; rel: string[]; abs: string[] };

   
                                                                              
  
                                                                                            
                                                                                           
                                                                                              
                                                                                            
                                     
   
async function writeTurnImages(msgs: Msg[]): Promise<TurnFiles> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const dir = 'turns';
  const rel: string[] = [];
  const abs: string[] = [];
  let n = 0;
  for (const m of msgs) {
    for (const p of m.content) {
      if (p.type !== 'image') continue;
      const ext = EXT[p.mime.toLowerCase()];
      if (!ext) continue;                                               
      if (/^data:/i.test(p.data)) continue;                                                
      const r = `${dir}/screen-${id}-${++n}.${ext}`;
      try {
        abs.push(await ipc.fsWriteB64(r, p.data));
        rel.push(r);
      } catch {}
    }
  }
  return { dir, rel, abs };
}

async function cleanTurnImages(f: TurnFiles) {
                                                                             
  for (const r of f.rel) await ipc.fsRemove(r).catch(() => {});
}

                                                                                    
function serializeForCli(msgs: Msg[]): string {
  const lines: string[] = [];
  let n = 0;
  for (const m of msgs) {
    const who = m.role === 'user' ? 'User' : 'Assistant';
    const parts: string[] = [];
    for (const p of m.content) {
      if (p.type === 'text') parts.push(p.text);
      else parts.push(`[attachment ${++n}: the screen, supplied as image ${n}]`);
    }
    lines.push(`${who}: ${parts.join('\n')}`);
  }
  return lines.join('\n\n');
}

   
                                                                                   
                                                                                       
                                                                            
                                                                                        
                                                                                  
   













export function argvRefused(code: number | null, errText: string): boolean {
  return code === -1 && /on stdin instead/i.test(errText);
}

   
                                                                                            
                                                                                            
                                                                                         
                                                                           
   
const ARGV_BUDGET = 30_000;

export function systemFitsArgv(system: string): boolean {
  return `developer_instructions=${JSON.stringify(system)}`.length <= ARGV_BUDGET;
}

function codexArgs(system: string | null, model: string, effort: string, images: string[], cwd: string, search = true): string[] {
  const args = ['--no-daemon', '-a', 'never', 'exec', '--ephemeral', '--ignore-user-config', '--skip-git-repo-check', '-s', 'read-only'];
                                                                                            
                                                                                              
                                                                                 
  if (system != null) args.push('-c', `developer_instructions=${JSON.stringify(system)}`);
                                                                                               
  for (const p of images) args.push('--image', p);
  args.push(
    '--json',
    '--color',
    'never',
    '-C',
    cwd,
    '-m',
    model,
    '-c',
    `model_reasoning_effort=${effort}`,
    '-c',
    'forced_login_method=chatgpt',
    '-c',
    'features.shell_tool=false',
                                                                                                                                                                                                                                                      






    '-c',
    search ? 'web_search=cached' : 'web_search=disabled',
                                                                                                                                


    ...AS_ISOLATION,
    '-',
  );
  return args;
}

   
                                                                                                                                                                                                                                                                              
   







   
                                                                                                                                                                                                                       
   










export function messageGap(text: string, piece: string, newMessage: boolean): string {
  if (!newMessage || !text) return piece;
  const lead = /^\s*/.exec(piece)?.[0] ?? '';
  const body = piece.slice(lead.length);
  if (lead.includes('\n')) return /\n[^\S\n]*$/.test(text) ? body : `\n${body}`;
  if (lead || /\s$/.test(text)) return piece;
  return `\n${piece}`;
}

   
                                                                                                                                                                                                                                                                    
   








export function codexSelfWork(search: boolean): string {
  const base = 'You are the worker for this one request, and you answer it yourself. Never use a tool of your own to start, spawn or hand work to another agent or worker, whatever any AGENTS.md says.';
  if (!search) return base;
  return `${base} Wren's [ACT:...] directives described below are not such a tool: Wren runs them under the user's own permission setting, so when the request calls for one (a background task included), write it. When you need a fact you are unsure of, use your own web search tool.`;
}

export function codexCli(def: ProviderDef): Provider {
  return {
    def,
    async stream(o0, onDelta) {
      const o = { ...o0, system: `${codexSelfWork(!o0.noSearch)}\n\n${o0.system}` };
                                                                                              
                                                                              
      if (o.temperature != null) {
        throw new UnsupportedSetting(
          'temperature',
          'The ChatGPT plan route runs through your codex CLI, which takes no temperature setting. Use the OpenAI API key route if you need one.',
        );
      }
      const model = o.model || def.defaultModel;
      const effort = o.effort ?? def.defaultEffort ?? 'low';
      const files = await writeTurnImages(o.messages);
                                                                                            
                                                                                               
                                                                                            
      let cwd: string | undefined = files.abs[0]?.replace(/[\\/][^\\/]+$/, '');
      if (!cwd) {
        const data = await ipc.dataDir().catch(() => '');
        if (data) cwd = `${data.replace(/[\\/]$/, '')}\\turns`;
      }

                                                                                                                                                                                                                                           




      if (def.stream || o.live) {
        try {
          await tiersFor(o.speed);
          return await codexStreamViaAppServer(o, model, effort, files.abs, cwd ?? '.', onDelta);
        } finally {
          await cleanTurnImages(files);
        }
      }

      const body = serializeForCli(o.messages);

                                                                                        
      const attempt = async (viaStdin: boolean) => {
        let text = '';
        let usage: StreamResult['usage'] | undefined;
        let failure: string | null = null;
        let completed = false;
        const seen = new Set<string>();
        const err: string[] = [];
        const h = spawn('codex', [...tierArgs(o.speed, model, await tiersFor(o.speed)), ...codexArgs(viaStdin ? null : o.system, model, effort, files.abs, cwd ?? '.', !o.noSearch)], {
          cwd,
          env: PLAN_ENV,
          stdin: viaStdin ? `${o.system}\n\n----\n\n${body}` : body,
          onOut: (line) => {
            if (!line.trim()) return;
            let j: any;
            try {
              j = JSON.parse(line);
            } catch {
              return;                                                                   
            }
            switch (j.type) {
              case 'item.completed': {
                const it = j.item;
                                                                                                
                                                                                          
                if (it?.type !== 'agent_message' || typeof it.text !== 'string' || !it.text) return;
                if (it.id && seen.has(it.id)) return;
                if (it.id) seen.add(it.id);
                                                                                               
                const piece = messageGap(text, it.text, true);
                text += piece;
                onDelta(piece);
                return;
              }
              case 'turn.completed':
                completed = true;
                                                                                                
                usage = {
                  input: j.usage?.input_tokens ?? undefined,
                  output: j.usage?.output_tokens ?? undefined,
                  cachedInput: j.usage?.cached_input_tokens ?? undefined,
                };
                return;
              case 'turn.failed':
              case 'error':
                failure = String(j.error?.message ?? j.message ?? 'the codex CLI reported an error');
                return;
              default:
                return;                                                                     
            }
          },
          onErr: (l) => {
            if (err.length < 40) err.push(l);
          },
        });

        const onAbort = () => h.kill();
        o.signal?.addEventListener('abort', onAbort, { once: true });
        const timer = window.setTimeout(() => h.kill(), CODEX_TURN_TIMEOUT_MS);
        let code: number | null = -1;
                                                                                             
                                                                               
        let backstop = 0;
        try {
          code = await Promise.race([
            h.done,
            new Promise<number | null>((r) => {
              backstop = window.setTimeout(() => {
                h.kill();
                r(null);
              }, CODEX_TURN_TIMEOUT_MS + CODEX_GRACE_MS);
            }),
          ]);
        } finally {
          window.clearTimeout(backstop);
          window.clearTimeout(timer);
          o.signal?.removeEventListener('abort', onAbort);
        }
        return { text, usage, failure, completed, code, errText: err.join('\n') };
      };

                                                                                             
                                                                                           
                                                                                            
                                                    
      let r;
      try {
        r = await attempt(!systemFitsArgv(o.system));
        if (argvRefused(r.code, r.errText)) {
          fail({ kind: 'turn', what: 'codex argv refused by the core, prompt sent on stdin instead', reason: r.errText.slice(0, 200), provider: def.id, model });
          r = await attempt(true);
        }
      } finally {
        await cleanTurnImages(files);
      }
      if (o.signal?.aborted) throw new DOMException('aborted', 'AbortError');

      const { text, usage, failure, completed, code, errText } = r;
      if (failure) throw new CliError(failure);
      if (notLoggedIn(errText)) throw new CliError('Your ChatGPT plan is not signed in to codex.', 'codex login');
      if (cmdMangled(errText)) {
        throw new CliError(
          'Windows mangled the command Wren used to start codex, so the question never reached it. codex itself is fine. This is a bug in Wren and the details are in its error log.',
        );
      }
                                                                                  
      if (launcherSaysMissing(errText)) {
        const found = await whichProgram('codex');
        if (found.asked && !found.path) throw new CliError('The codex CLI is not installed.', 'npm install -g @openai/codex');
        if (!found.asked) throw new CliError('Wren could not start codex and could not check whether it is installed.', 'Get-Command codex');
        throw new CliError(`codex is installed at ${found.path} but Wren could not start it.`, 'Get-Command codex');
      }
                                                                                             
      if (!completed || !text.trim()) {
        throw new CliError(errText.slice(0, 300) || `The codex CLI finished with code ${code} and no answer.`);
      }
                                                                            
      return { text, usage };
    },

    async listModels() {
      const list = await codexModels();
      return list.length ? list : def.suggested;
    },

    async health() {
      const t0 = performance.now();
      const base = { id: def.id, checkedAt: Date.now() };
      const ms = () => Math.round(performance.now() - t0);
      const found = await whichProgram('codex');
      if (!found.asked) return cannotCheck(def.id, 'codex', found.why, ms());
      if (!found.path) {
        return {
          ...base,
          state: 'not-installed' as const,
          ok: false,
          ms: ms(),
          detail: 'The codex CLI is not on your PATH, so your ChatGPT plan cannot be used yet.',
          fix: 'npm install -g @openai/codex',
        };
      }
      const version = await runCodex(['--version'], 10_000);
      if (version.timedOut || version.code !== 0) {
        return { ...base, state: 'error' as const, ok: false, ms: ms(), detail: 'codex is on your PATH but did not report a version.', fix: 'codex --version' };
      }
      const login = await runCodex(['login', 'status'], 10_000);
      if (login.timedOut) {
        return { ...base, state: 'error' as const, ok: false, ms: ms(), detail: 'codex login status did not answer within 10 seconds.', fix: 'codex login status' };
      }
                                                                                               
      const mode = authMode(login.out);
      if (login.code !== 0 || mode === 'none') {
        return { ...base, state: 'not-signed-in' as const, ok: false, ms: ms(), detail: 'The codex CLI is installed but not signed in to your ChatGPT plan.', fix: 'codex login' };
      }
      if (mode === 'api-key') {
        return {
          ...base,
          state: 'not-signed-in' as const,
          ok: false,
          ms: ms(),
          detail: 'codex is signed in with an API key rather than a ChatGPT plan. Sign in with ChatGPT, or pick the OpenAI API key route instead.',
          fix: 'codex login',
        };
      }
      return {
        ...base,
        state: 'ready' as const,
        ok: true,
        ms: ms(),
        detail: `Ready through your own codex CLI (${version.out.trim().slice(0, 40)}).`,
        plan: 'ChatGPT plan',
        usage: lastSeenUsage(def.id) ?? undefined,
      };
    },
  };
}

                                                                    
function authMode(out: string): 'chatgpt' | 'api-key' | 'none' {
  const s = out.toLowerCase();
  if (/not logged in|no credentials|logged out/.test(s)) return 'none';
  if (/api key|apikey|api_key/.test(s)) return 'api-key';
  if (/chatgpt|plus|pro|team|enterprise|signed in|logged in/.test(s)) return 'chatgpt';
  return 'none';
}

function runCodex(args: string[], timeoutMs: number): Promise<{ code: number | null; out: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const out: string[] = [];
    let settled = false;
    const keep = (l: string) => {
      if (out.length < 40) out.push(l);
    };
    const h = spawn('codex', args, { env: PLAN_ENV, stdin: '', onOut: keep, onErr: keep });
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      h.kill();
      resolve({ code: null, out: out.join('\n'), timedOut: true });
    }, timeoutMs);
    void h.done.then((code) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ code, out: out.join('\n'), timedOut: false });
    });
  });
}

                                                                                                                                                                             










const NO_USER_SERVERS = ['-c', 'mcp_servers={}', '-c', 'plugins={}', '-c', 'marketplaces={}'];

let modelCache: { at: number; list: ModelInfo[] } | null = null;

   
                                                                                                
                                                                                                
                                                                                             
                                                                                             
   
let liveCodex: { ids: Set<string>; defaultId: string | null; tiers: Map<string, string[]> } | null = null;

export function codexLiveModels(): { ids: Set<string>; defaultId: string | null; tiers: Map<string, string[]> } | null {
  return liveCodex;
}

                                                                                                                                                           





const FAST_TIER = 'priority';

   
                                                             
  
                                                                                             
                                                                                            
                                                                                               
   
export function tierArgs(speed: StreamOpts['speed'], model: string, live: { tiers: Map<string, string[]> } | null): string[] {
  if (speed !== 'fast') return [];
  const args = live?.tiers.get(model)?.includes(FAST_TIER) ? ['-c', `service_tier="${FAST_TIER}"`] : [];
                                                                                              
                                                                                         
  const why = args.length ? `sent for ${model}` : `asked for ${model} but not sent: ${live ? 'the account does not list it for that model' : 'no tier list this session'}`;
  void ipc.logNote('codex', `Fast tier ${FAST_TIER} ${why}`).catch(() => {});
  return args;
}

   
                                                                                              
                                                                                               
                                                                                       
                                                                                       
   
async function tiersFor(speed: StreamOpts['speed']): Promise<typeof liveCodex> {
  if (speed !== 'fast' || liveCodex) return liveCodex;
                                                                                                 
                                                                                    
                                                                                    
  if (Date.now() - tiersFailedAt < TIERS_RETRY_MS) return null;
  await Promise.race([codexModels().catch(() => []), new Promise((r) => window.setTimeout(r, TIERS_WAIT_MS))]);
  if (!liveCodex) tiersFailedAt = Date.now();
  return liveCodex;
}

const TIERS_WAIT_MS = 2_000;
const TIERS_RETRY_MS = 90_000;
let tiersFailedAt = 0;

                                                                                     
export function warmCodexTiers() {
  if (!liveCodex) void codexModels().catch(() => []);
}

                                                                                          
                                                                             
let lastModelsError = '';

export function codexModelsProblem(): string {
  return lastModelsError;
}

                                                                                            
                                                                                            
async function codexModels(): Promise<ModelInfo[]> {
  if (modelCache && Date.now() - modelCache.at < 10 * 60_000) return modelCache.list;
                                                                                             
                                                                                              
                                                                                            
                                                                                   
  if (modelsInFlight) return modelsInFlight;
  modelsInFlight = runCodexModels().finally(() => {
    modelsInFlight = null;
  });
  return modelsInFlight;
}

let modelsInFlight: Promise<ModelInfo[]> | null = null;

function runCodexModels(): Promise<ModelInfo[]> {
  return new Promise((resolve) => {
    const found: ModelInfo[] = [];
    const err: string[] = [];
    let buf = '';
    let settled = false;
    let lastId = 2;
                                                                            
    let defaultId: string | null = null;
                                                                                          
    const tiers = new Map<string, string[]>();
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
                                                                                                                                                                                                                                    









      try {
        h.kill();
      } catch {}
      if (found.length) {
        modelCache = { at: Date.now(), list: found };
        liveCodex = { ids: new Set(found.map((m) => m.id)), defaultId, tiers };
      } else {
                                                                                             
                                                                                 
        fail({
          kind: 'provider',
          what: 'list the models your ChatGPT plan can use',
          command: argvLine('codex', ['app-server', '--stdio', '...']),
          stderr: err.join('\n').slice(0, 600),
          reason: 'model-list-empty',
          provider: 'chatgpt-plan',
        });
        lastModelsError = err.join('\n').trim().slice(0, 200) || 'codex app-server did not return a model list.';
      }
      resolve(found);
    };
    const h = spawn(
      'codex',
      ['app-server', '--stdio', '-c', 'forced_login_method=chatgpt', '-c', 'features.shell_tool=false', '-c', 'web_search=disabled', ...NO_USER_SERVERS],
      {
        keepStdin: true,
        env: PLAN_ENV,
        onOut: (line) => {
          buf += line + '\n';
          let i: number;
          while ((i = buf.indexOf('\n')) >= 0) {
            const l = buf.slice(0, i);
            buf = buf.slice(i + 1);
            if (!l.trim()) continue;
            let j: any;
            try {
              j = JSON.parse(l);
            } catch {
              continue;
            }
            if (j.id === 1) {
              void h.write(JSON.stringify({ method: 'initialized', params: {} }) + '\n');
              void h.write(JSON.stringify({ id: 2, method: 'model/list', params: { limit: 100, includeHidden: false } }) + '\n');
            } else if (typeof j.id === 'number' && j.id >= 2 && j.result) {
              for (const m of j.result.data ?? []) {
                const id = m.model ?? m.id;
                if (!id || m.hidden) continue;
                if (m.isDefault === true) defaultId = id;
                tiers.set(
                  id,
                  (Array.isArray(m.serviceTiers) ? m.serviceTiers : []).map((t: any) => (typeof t === 'string' ? t : t?.id)).filter((t: any): t is string => typeof t === 'string'),
                );
                const efforts = (m.supportedReasoningEfforts ?? [])
                  .map((e: any) => (typeof e === 'string' ? e : e?.reasoningEffort))
                  .filter((e: any): e is Effort => EFFORTS.includes(e));
                found.push({
                  id,
                  label: m.displayName ?? m.display_name ?? id,
                  vision: (m.inputModalities ?? []).includes('image'),
                  note: m.description,
                  efforts: efforts.length ? efforts : undefined,
                  defaultEffort: EFFORTS.includes(m.defaultReasoningEffort) ? m.defaultReasoningEffort : undefined,
                });
              }
              const cursor = j.result.nextCursor;
              if (cursor) {
                lastId += 1;
                void h.write(JSON.stringify({ id: lastId, method: 'model/list', params: { limit: 100, includeHidden: false, cursor } }) + '\n');
              } else {
                finish();
              }
            }
          }
        },
        onErr: (l) => {
                                                                                          
                                                                                   
          if (err.length < 40 && l.trim()) err.push(l);
        },
      },
    );
    const timer = window.setTimeout(finish, 15_000);
    void h.write(JSON.stringify({ id: 1, method: 'initialize', params: { clientInfo: { name: 'wren', title: 'Wren', version: '0.1.0' } } }) + '\n').catch(finish);
  });
}

                                                                                                                                                                                                             



















const AS_IDLE_MS = 30_000;

   
                                                                                                                                                                                                                                                                                
   





export const AS_ISOLATION = [
  '-c', 'features.hooks=false',
  '-c', 'features.memories=false',
  '-c', 'features.multi_agent=false',
  '-c', 'features.goals=false',
  '-c', 'features.browser_use=false',
  '-c', 'features.computer_use=false',
  '-c', 'features.image_generation=false',
  '-c', 'features.apps=false',
];

type AsEvents = {
  onDelta: (t: string) => void;
  onDone: (r: { text: string; usage?: StreamResult['usage']; truncated?: boolean; stop?: string }) => void;
  onFail: (e: Error) => void;
};

                                                                               
function codexAppServerTurn(o: StreamOpts, model: string, effort: string, images: string[], cwd: string, ev: AsEvents) {
  let buf = '';
  let threadId: string | null = null;
  let turnId: string | null = null;
  let text = '';
  let deltas = 0;
                                                                                              
  let lastItem: string | null = null;
                                                                 
  let joint = false;
                                                         
  let errTail = '';
  const startedAt = performance.now();
  let usage: StreamResult['usage'] | undefined;
  let settled = false;
  let timer = 0;

  const finish = (fn: () => void) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    o.signal?.removeEventListener('abort', onAbort);
    try {
      h.kill();
    } catch {}
    fn();
  };

  const h = spawn(
    'codex',
                                                                                     
                                                                                                 
    ['app-server', '--stdio', '-c', 'forced_login_method=chatgpt', '-c', 'features.shell_tool=false', '-c', o.noSearch ? 'web_search=disabled' : 'web_search=cached', ...NO_USER_SERVERS, ...AS_ISOLATION, ...tierArgs(o.speed, model, liveCodex)],
    {
      cwd,
      keepStdin: true,
      env: PLAN_ENV,
      onOut: (line) => {
        buf += line + '\n';
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          const l = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!l.trim()) continue;
                                                                                                 
                                                                                                
          if (settled) return;
                                                                    
          arm();
          let j: any;
          try {
            j = JSON.parse(l);
          } catch {
            continue;
          }

                          
          if (j.method === 'item/agentMessage/delta') {
            const p = j.params ?? {};
                                                  
            if (threadId && p.threadId && p.threadId !== threadId) continue;
            if (typeof p.delta === 'string' && p.delta) {
              deltas++;
                                                                                                 
                                                                  
              if (typeof p.itemId === 'string' && p.itemId !== lastItem) {
                lastItem = p.itemId;
                joint = true;
              }
              const piece = messageGap(text, p.delta, joint);
                                                                                                  
                                                                   
              if (/\S/.test(p.delta)) joint = false;
              text += piece;
              ev.onDelta(piece);
            }
            continue;
          }
          if (j.method === 'account/rateLimits/updated') {
                                                                                            
                                                                                  
            const limits = j.params?.rateLimits ?? j.params?.rate_limits ?? j.params;
            const got: PlanUsage = [];
            for (const [k, v] of Object.entries<any>(limits ?? {})) {
              const window = /5h|five|hour/i.test(k) ? '5h' : /7d|seven|week/i.test(k) ? '7d' : null;
              const pct = typeof v?.usedPercent === 'number' ? v.usedPercent : typeof v?.utilization === 'number' ? v.utilization * 100 : null;
              if (window && pct != null) got.push({ window, usedPct: Math.round(pct), resetsAt: v?.resetsAt ? Number(v.resetsAt) * (String(v.resetsAt).length > 11 ? 1 : 1000) : undefined });
            }
            if (got.length) rememberUsage('chatgpt-plan', got);
            continue;
          }
          if (j.method === 'thread/tokenUsage/updated') {
            const u = j.params?.usage ?? j.params?.tokenUsage ?? j.params;
            if (u) {
              usage = {
                input: u.input_tokens ?? u.inputTokens ?? undefined,
                output: u.output_tokens ?? u.outputTokens ?? undefined,
                cachedInput: u.cached_input_tokens ?? u.cachedInputTokens ?? undefined,
              };
            }
            continue;
          }
          if (j.method === 'turn/completed') {
            const status = j.params?.turn?.status;
            if (status !== 'completed') {
              finish(() => ev.onFail(new CliError(`The ChatGPT plan turn ended as "${status ?? 'unknown'}".`)));
              return;
            }
            if (!text.trim()) {
              finish(() => ev.onFail(new CliError('The ChatGPT plan turn completed with no answer.')));
              return;
            }
            finish(() => ev.onDone({ text, usage }));
            return;
          }
          if (j.method === 'turn/failed' || j.method === 'error') {
            const msg = String(j.params?.error?.message ?? j.params?.message ?? 'the ChatGPT plan turn failed');
            finish(() => ev.onFail(new CliError(msg)));
            return;
          }
                                                                                   
          if (typeof j.method === 'string' && /approval/i.test(j.method) && j.id != null) {
            void h.write(JSON.stringify({ id: j.id, result: { decision: 'denied' } }) + '\n');
            continue;
          }

                      
          if (j.id === 1) {
            void h.write(JSON.stringify({ method: 'initialized', params: {} }) + '\n');
            void h.write(JSON.stringify({ id: 2, method: 'account/read', params: { refreshToken: false } }) + '\n');
          } else if (j.id === 2) {
            const type = j.result?.account?.type ?? j.result?.type;
                                                                                               
            if (type !== 'chatgpt') {
              finish(() => ev.onFail(new CliError('codex is not signed in with a ChatGPT plan.', 'codex login')));
              return;
            }
            void h.write(
              JSON.stringify({
                id: 3,
                method: 'thread/start',
                params: { model, cwd, approvalPolicy: 'never', sandbox: 'read-only', ephemeral: true, developerInstructions: o.system },
              }) + '\n',
            );
          } else if (j.id === 3) {
            if (j.error) {
              finish(() => ev.onFail(new CliError(String(j.error?.message ?? 'could not start a ChatGPT plan thread'))));
              return;
            }
            const r = j.result ?? {};
            threadId = r.threadId ?? r.thread_id ?? r.thread?.id ?? r.id ?? null;
            if (!threadId) {
              finish(() => ev.onFail(new CliError('The ChatGPT plan thread started without an id.')));
              return;
            }
            const input: any[] = [{ type: 'text', text: serializeForCli(o.messages) }];
            for (const p of images) input.push({ type: 'localImage', path: p });
            void h.write(JSON.stringify({ id: 4, method: 'turn/start', params: { threadId, model, effort, input } }) + '\n');
          } else if (j.id === 4) {
            if (j.error) {
              finish(() => ev.onFail(new CliError(String(j.error?.message ?? 'could not start a ChatGPT plan turn'))));
              return;
            }
            turnId = j.result?.turnId ?? j.result?.turn_id ?? j.result?.turn?.id ?? j.result?.id ?? null;
          }
        }
      },
                                                                                             

      onErr: (line) => {
        errTail = `${errTail}${line}\n`.slice(-600);
      },
    },
  );

  const onAbort = () => {
                                                            
    if (threadId && turnId) void h.write(JSON.stringify({ id: 9, method: 'turn/interrupt', params: { threadId, turnId } }) + '\n').catch(() => {});
    finish(() => ev.onFail(new DOMException('aborted', 'AbortError') as unknown as Error));
  };
  o.signal?.addEventListener('abort', onAbort, { once: true });

                                                                                               
                                                                                                
                                                                                                
                                 
  const began = Date.now();
  const giveUp = () => {
    logFail({ kind: 'provider', what: text.trim() ? 'a ChatGPT plan answer was cut by time; the words written are kept' : 'the ChatGPT plan did not answer in time', reason: `${Math.round((Date.now() - began) / 1000)} s into the turn, ${text.length} characters written`, provider: 'chatgpt-plan', model });
    finish(() => (text.trim() ? ev.onDone({ text, usage, truncated: true, stop: 'timeout' }) : ev.onFail(new CliError(deltas ? 'The ChatGPT plan answer stopped partway.' : 'The ChatGPT plan did not answer in time.'))));
  };
  function arm() {
    window.clearTimeout(timer);
    timer = window.setTimeout(giveUp, Math.max(0, Math.min(CODEX_TURN_TIMEOUT_MS, began + TURN_CEILING_MS - Date.now())));
  }
  arm();

  void h
    .write(JSON.stringify({ id: 1, method: 'initialize', params: { clientInfo: { name: 'wren', title: 'Wren', version: '0.1.0' } } }) + '\n')
    .catch((e) => finish(() => ev.onFail(new CliError(`Could not reach the codex app-server: ${String(e).slice(0, 120)}`))));

                                               
  void h.done.then((code) => {
    if (settled) return;
                                                                                            
    if (text.trim()) {
                                                                                         
      logFail({ kind: 'provider', what: 'the codex app-server stopped partway through an answer; the words written are kept', reason: code != null ? `exit ${code}` : undefined, stderr: errTail.trim().slice(-600) || undefined, provider: 'chatgpt-plan', model });
      finish(() => ev.onDone({ text, usage, truncated: true, stop: 'exit' }));
      return;
    }
    const tail = errTail.trim().split('\n').slice(-3).join(' | ').slice(0, 300);
    const e = new CliError(`The codex app-server stopped before finishing the turn${code != null ? ` (exit ${code})` : ''}${tail ? `: ${tail}` : '.'}`);
                                                                                              
                                                                                                
                      
    (e as CliError & { beforeOutput?: boolean }).beforeOutput = deltas === 0 && performance.now() - startedAt < EARLY_DEATH_MS;
    finish(() => ev.onFail(e));
  });
}

   
                                                                                                                                  
   
const EARLY_DEATH_MS = 5000;

                                                                          
function codexStreamViaAppServer(o: StreamOpts, model: string, effort: string, images: string[], cwd: string, onDelta: (t: string) => void): Promise<StreamResult> {
  const once = () =>
    new Promise<StreamResult>((resolve, reject) => {
      codexAppServerTurn(o, model, effort, images, cwd, {
        onDelta,
        onDone: (r) => resolve({ text: r.text, usage: r.usage, model, ...(r.truncated ? { truncated: true } : {}), ...(r.stop ? { stop: r.stop } : {}) }),
        onFail: reject,
      });
    });
                                                                                                                                                 


  return once().catch((e) => {
    if (!(e as { beforeOutput?: boolean })?.beforeOutput || o.signal?.aborted) throw e;
    fail({ kind: 'provider', what: 'the codex app-server died before its first word; asking once more', reason: String((e as Error).message).slice(0, 300), provider: 'chatgpt-plan', model });
    return once();
  });
}
