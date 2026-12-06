                                                                                                                    
                                                         
import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, KeyRound, RefreshCw } from 'lucide-react';
import { ipc } from '../../shared/ipc';
import { Badge, Button, ErrorNote, Field, Spinner, toast, type ModelSource } from '../ui';
import { brain, clearProblem, inTauri, reportProblem, type Brain, type Health, type ModelInfo, type PlanUsage, type ProviderInfo } from './api';
import { ChatgptWebConnect } from './chatgptweb';
import { ClaudeOwnSignIn } from './plansignin';
import { agoWords, usageWords, useRouteUsage } from './usage';

export function isClaude(p: ProviderInfo) {
  return p.auth === 'claude-cli' || p.auth === 'claude-sub' || p.id === 'claude-plan' || p.id === 'claude-sub';
}
export function isChatGPT(p: ProviderInfo) {
  return p.auth === 'codex-cli' || p.auth === 'chatgpt-sub' || p.id === 'chatgpt-plan' || p.id === 'chatgpt-sub';
}

export async function listProviders(): Promise<ProviderInfo[]> {
  return (await brain()).providers.list();
}

export async function providerHealth(p: ProviderInfo, force?: boolean): Promise<Health> {
  const h = await (await brain()).providers.health(p.id, force);
  return { ...h, signedIn: h.signedIn ?? (h.ok && (isClaude(p) || isChatGPT(p)) ? true : undefined) };
}

export async function providerModels(p: ProviderInfo): Promise<ModelInfo[]> {
  return (await brain()).providers.models(p.id);
}

                                                                                               
                                                                                              
                                                                                          
let loaded: Brain | null = null;
const withBrain = async () => (loaded = await brain());

   
                                                                                   
  
                                                                                                   
                                                                                                 
                                                                  
   
export const panelModelSource: ModelSource = {
  list: async () => (await withBrain()).providers.list(),
  models: async (id) => (await withBrain()).providers.models(id),
  efforts: async (id, model) => (await withBrain()).providers.efforts(id, model),
  cachedHealth: (id) => loaded?.providers.cachedHealth?.(id) ?? null,
  health: async (id, force) => (await withBrain()).providers.health(id, force),
  shown: () => loaded?.providers.shown?.() ?? null,
};

   
                                       
  
                                                                                            
                                                                                          
                                                                                               
                                   
   
export function useSecretNames() {
  const [names, setNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const reload = useCallback(() => {
    if (!inTauri) return;
    ipc.secretNames().then(
      (n) => {
        setNames(n);
        setProblem(null);
        clearProblem(SECRETS_PROBLEM);
      },
      (e) => {
        const message = `Wren could not read the file your keys are saved in, so it cannot tell which ones you have saved. Nothing has been changed: ${(e as Error).message}`;
        setProblem(message);
        reportProblem(SECRETS_PROBLEM, 'Keys', message, reload);
      },
    );
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => () => clearProblem(SECRETS_PROBLEM), []);
  return { names, problem, reload };
}

const SECRETS_PROBLEM = 'secret-names';

function resetWords(at?: number): string {
  if (!at) return '';
  const mins = Math.max(0, Math.round((at - Date.now()) / 60000));
  if (mins < 60) return `resets in ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 48) return `resets in ${h} h`;
  return `resets ${new Date(at).toLocaleDateString([], { weekday: 'short', hour: 'numeric' })}`;
}

const WINDOW_LABEL: Record<string, string> = { '5h': 'Five hours', '7d': 'Seven days', '1d': 'Today', '1h': 'This hour' };

                                                                                                           
                                                     
export function UsageMeter({ usage, compact }: { usage: PlanUsage; compact?: boolean }) {
  return (
    <div className={compact ? 'flex items-center gap-3 flex-wrap' : 'flex flex-col gap-1.5'} aria-label="Plan usage">
      {usage.map((w) => {
        const pct = Math.max(0, Math.min(100, Math.round(w.usedPct)));
        const tone = pct >= 90 ? 'bg-danger' : pct >= 70 ? 'bg-attention' : 'bg-accent';
        const label = WINDOW_LABEL[w.window] ?? w.window;
        if (compact)
          return (
            <span key={w.window} className="t-xs font-normal text-ink-3 tnum inline-flex items-center gap-1.5" title={`${label}: ${pct}% used${w.resetsAt ? `, ${resetWords(w.resetsAt)}` : ''}`}>
              <span className="inline-block w-10 h-1 rounded-full bg-surface-3 overflow-hidden align-middle">
                <span className={`block h-full ${tone}`} style={{ width: `${pct}%` }} />
              </span>
              {w.window} {pct}%
            </span>
          );
        return (
          <div key={w.window} className="flex items-center gap-2">
            <span className="t-xs text-ink-2 w-[76px] flex-none">{label}</span>
            <span className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} used`}>
              <span className={`block h-full rounded-full ${tone} transition-[width] duration-300`} style={{ width: `${pct}%` }} />
            </span>
            <span className="t-xs font-normal text-ink-3 tnum w-[136px] text-right flex-none">
              {pct}% used{w.resetsAt ? ` · ${resetWords(w.resetsAt)}` : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}

   
                                                                                        
  
                                                                                                                    
                                                                                                                   
                                                                                                              
                                                                  
   
function PlanAllowance({ id }: { id: string }) {
  const u = useRouteUsage(id);
  if (u.kind === 'loading') return null;
  if (u.kind === 'numbers')
    return (
      <div className="flex flex-col gap-1.5">
        <UsageMeter usage={u.usage} />
        <span className="t-xs font-normal text-ink-3">Read {agoWords(u.at)}, with the last answer this route gave.</span>
      </div>
    );
  return <span className="t-xs font-normal text-ink-3">{usageWords(u).say}</span>;
}

function Cmd({ children }: { children: string }) {
  return <code className="t-mono bg-surface-2 rounded-xs px-1.5 py-0.5 mx-1 select-text inline-block">{children}</code>;
}

                                                                                                                       
                                                                                                                   
                                                                                                                  
export function ProviderConnect({ p, health, onChanged, baseUrl, onBaseUrl }: { p: ProviderInfo; health: Health | null; onChanged: () => void; baseUrl?: string; onBaseUrl?: (v: string) => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async (what: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(what);
    setErr(null);
    try {
      await fn();
      if (ok) toast({ title: ok, tone: 'success' });
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const open = (url: string) => (inTauri ? ipc.open(url) : window.open(url, '_blank'));
  const fix = health?.fix;

  if (isClaude(p) || isChatGPT(p)) {
    const claude = isClaude(p);
    const program = p.program ?? (claude ? 'claude' : 'codex');
    const install = p.install ?? (claude ? 'npm i -g @anthropic-ai/claude-code' : 'npm i -g @openai/codex');
    return (
      <div className="flex flex-col gap-2.5">
        {health?.ok ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="success" dot>
                Signed in
              </Badge>
              {health.plan && <Badge tone="accent">{health.plan}</Badge>}
              {                                                                                     
                                                                                       }
              {!claude && (
                <span className="t-xs font-normal text-ink-3">
                  To switch accounts, run <Cmd>{program}</Cmd> and sign out there.
                </span>
              )}
            </div>
            <PlanAllowance id={p.id} />
          </div>
        ) : health?.state === 'not-installed' ? (
          <div className="t-sm text-ink-2">
            Install {claude ? 'Claude Code' : 'Codex'} once, in a terminal:
            <Cmd>{install}</Cmd>
            then run <Cmd>{program}</Cmd> and sign in. Wren reuses that login.
          </div>
        ) : (
          <div className="t-sm text-ink-2">
            {                                                                                      
                                                     }
            {claude ? (
              <>
                Uses your Claude plan through the Claude Code you already have. Give Wren its own sign-in below, or run <Cmd>{program}</Cmd> in a terminal and sign in there, then click Check again.
              </>
            ) : (
              <>
                Uses your ChatGPT plan through the Codex you already have, and spends its Codex allowance; the ChatGPT website route below spends your ordinary chat allowance instead. Open a terminal, run <Cmd>{program}</Cmd>, sign in once, then click Check again. Nothing is typed into Wren.
              </>
            )}
          </div>
        )}
        {fix && !health?.ok && health?.state !== 'not-installed' && (
          <div className="t-xs font-normal text-ink-2">
            Fix: <Cmd>{fix}</Cmd>
          </div>
        )}
        {                                                                 }
        {claude && health?.state !== 'not-installed' && <ClaudeOwnSignIn onChanged={onChanged} />}
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} onClick={() => open(claude ? 'https://docs.anthropic.com/en/docs/claude-code' : 'https://github.com/openai/codex')}>
            About {claude ? 'Claude Code' : 'Codex'}
          </Button>
          <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={onChanged}>
            Check again
          </Button>
        </div>
        {err && <ErrorNote error={err} />}
      </div>
    );
  }

  if (p.id === 'chatgpt-web') return <ChatgptWebConnect p={p} health={health} onChanged={onChanged} />;

  if (p.auth === 'key') {
                                                                                                
                                                                                                 
                                                                                                
                             
    if (health?.state === 'keys-unreadable') {
      return (
        <div className="flex flex-col gap-2.5">
          <ErrorNote error={`${health.detail} Wren has not asked you for a key, because pasting one now could replace a key you already have. Check that %APPDATA%\\DTHelper is readable, then check again.`} retry={onChanged} />
          <span className="t-xs font-normal text-ink-3">Your keys are still in that file. Nothing has been removed.</span>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-2.5">
        {p.id === 'custom' && <Field label="Server address" placeholder="http://127.0.0.1:8080/v1" value={baseUrl ?? ''} onChange={(e) => onBaseUrl?.(e.target.value)} hint="Any OpenAI-compatible chat endpoint. Local servers are fine." />}
        <div className="flex items-end gap-2">
          <Field
            label={health?.ok ? 'Replace the key' : 'API key'}
            type="password"
            autoComplete="off"
            placeholder={health?.ok ? 'Saved. Paste a new one to replace it.' : 'Paste your key'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="flex-1"
            prefix={<KeyRound size={14} />}
          />
          <Button size="sm" variant="primary" className="!h-9" loading={busy === 'key'} disabled={!key.trim()} onClick={() => run('key', () => ipc.secretSet(p.secret!, key.trim()), 'Key saved').then(() => setKey(''))}>
            Save
          </Button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {p.keyUrl && (
            <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} onClick={() => open(p.keyUrl!)}>
              Get a {p.free ? 'free ' : ''}key
            </Button>
          )}
          {health?.ok && (
            <Button size="sm" variant="ghost" loading={busy === 'rm'} onClick={() => run('rm', () => ipc.secretSet(p.secret!, null), 'Key removed')}>
              Remove key
            </Button>
          )}
          <span className="t-xs font-normal text-ink-3">Stored with Windows DPAPI. Sent only to this provider.</span>
        </div>
        {err && <ErrorNote error={err} />}
      </div>
    );
  }

                  
  return (
    <div className="flex flex-col gap-2.5">
      {p.id === 'ollama' && (
        <div className="t-sm text-ink-2">
          Install Ollama, then in a terminal run
          <Cmd>ollama pull qwen2.5vl:7b</Cmd>
          once, and keep
          <Cmd>ollama serve</Cmd>
          running. Wren finds it on port 11434.
        </div>
      )}
      {p.id === 'lmstudio' && (
        <div className="t-sm text-ink-2">
          In LM Studio open the <strong>Developer</strong> tab, load a vision model and click <strong>Start server</strong>. Wren finds it on port 1234.
        </div>
      )}
      {p.id === 'llamacpp' && (
        <div className="t-sm text-ink-2">
          Start the server with
          <Cmd>llama-server -m your-model.gguf --port 8080</Cmd>
          and Wren finds it on port 8080.
        </div>
      )}
      {fix && !health?.ok && (
        <div className="t-xs font-normal text-ink-2">
          Fix: <Cmd>{fix}</Cmd>
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap">
        {p.id === 'ollama' && (
          <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} onClick={() => open('https://ollama.com/download')}>
            Get Ollama
          </Button>
        )}
        {p.id === 'lmstudio' && (
          <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} onClick={() => open('https://lmstudio.ai')}>
            Get LM Studio
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={onChanged}>
          Check again
        </Button>
        {busy && <Spinner size={12} />}
      </div>
      {err && <ErrorNote error={err} />}
    </div>
  );
}
