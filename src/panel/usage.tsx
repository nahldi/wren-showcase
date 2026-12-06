                                                                                                  
  
                                                                                                                   
                                                                       
  
                                                                                      
                                                                                                              
                                                                                                                 
                                                                                                                   
                                                                                                                
                                                                                               
  
                                                                                                                    
                                                                                                                     
                                                                                                     
                                                                                                             
  
                                                                                                                    
                                                                                                                    
                                                                                                             
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cx, ProviderLogo, providerName, Tooltip } from '../ui';
import { brain, useEvent, type HistoryItem, type PlanUsage, type ProviderInfo } from './api';

const WINDOW_WORDS: Record<string, string> = { '5h': 'five-hour', '7d': 'seven-day', '1h': 'hourly', '1d': 'daily' };
                                                                                                         
const WINDOW_MS: Record<string, number> = { '1h': 3600e3, '5h': 5 * 3600e3, '1d': 864e5, '7d': 7 * 864e5 };

function resetWords(at?: number): string {
  if (!at) return '';
  const mins = Math.max(0, Math.round((at - Date.now()) / 60000));
  if (mins < 60) return `resets in ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 48) return `resets in ${h} h`;
  return `resets ${new Date(at).toLocaleDateString([], { weekday: 'short' })}`;
}

                                                                                                       
export function agoWords(at: number): string {
  const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `on ${new Date(at).toLocaleDateString([], { weekday: 'long' })}`;
}

                                                             

export type Reading = { usage: PlanUsage; at: number };

                                                                                                    
const readings = new Map<string, Reading>();
const subs = new Set<() => void>();

                                                                                                                 
                                                     
const sig = (u: PlanUsage) => u.map((w) => `${w.window}:${Math.round(w.usedPct)}:${w.resetsAt ?? ''}`).join('|');

   
                                                                           
  
                                                                                                                   
                                                                                                                    
                                                                                                                     
                                                                                                        
   
export function rememberReading(provider: string | undefined, usage: PlanUsage | undefined, at: number) {
  if (!provider || !usage?.length) return;
  const prev = readings.get(provider);
  if (prev && sig(prev.usage) === sig(usage)) return;
  if (prev && prev.at > at) return;
  readings.set(provider, { usage, at });
  subs.forEach((f) => f());
}

                                                                                                                        
function sameState(a: UsageState, b: UsageState): boolean {
  if (a.kind !== b.kind) return false;
  if ('provider' in a && 'provider' in b && a.provider !== b.provider) return false;
  if (a.kind === 'numbers' && b.kind === 'numbers') return a.at === b.at && sig(a.usage) === sig(b.usage);
  if (a.kind === 'expired' && b.kind === 'expired') return a.at === b.at;
  if (a.kind === 'unreadable' && b.kind === 'unreadable') return a.why === b.why;
  return true;
}

                                                                                                                
                                                                                                                   
                                                        
export function freshWindows(usage: PlanUsage, at: number): PlanUsage {
  const now = Date.now();
  return usage.filter((w) => (w.resetsAt ? w.resetsAt > now : now - at < (WINDOW_MS[w.window] ?? WINDOW_MS['5h'])));
}

                                               

   
                                                                                                                    
                                                                              
  
                                                                     
                                                                                                     
                                                                                
                                                                                                              
                                                                                                                   
                         
                                                                                                  
                                                                                               
                                                              
                                            
                                                                                
   
export type UsageState =
  | { kind: 'numbers'; provider: string; usage: PlanUsage; at: number }
  | { kind: 'expired'; provider: string; at: number }
  | { kind: 'unread'; provider: string }
  | { kind: 'unreadable'; provider: string; why: string }
  | { kind: 'web-plan'; provider: string }
  | { kind: 'key'; provider: string }
  | { kind: 'local'; provider: string }
  | { kind: 'no-route' }
  | { kind: 'unavailable' }
  | { kind: 'loading' };

                                                                                                          
const HISTORY_DEPTH = 40;

const why = (e: unknown) => ((e as Error)?.message ?? String(e)).slice(0, 160);

   
                                                                                                               
                                                                                                                      
                                                                                                          
   
async function readingFor(b: Awaited<ReturnType<typeof brain>>, id: string): Promise<{ r: Reading | null; problem: string }> {
  let problem = '';
                                                                             
  try {
    const live = await b.providers.usage(id);
                                                                                                                   
                                    
    if (live?.length) return { r: { usage: live, at: Date.now() }, problem: '' };
  } catch (e) {
    problem = why(e);
  }
                                                              
  const seen = readings.get(id);
                                                                                                                    
                                                                                          
  try {
    const items = (await b.history.list(HISTORY_DEPTH)) as HistoryItem[];
    problem = b.history.problem?.() ?? '';
    for (const t of items ?? []) {
      if (t?.provider !== id || !t?.plan?.length) continue;
      const at = typeof t.at === 'number' ? t.at : 0;
      if (!seen || at > seen.at) return { r: { usage: t.plan, at }, problem: '' };
      break;
    }
  } catch (e) {
    problem = why(e);
  }
  return seen ? { r: seen, problem: '' } : { r: null, problem };
}

                                                                                                              
function unmetered(info: ProviderInfo | undefined, id: string): UsageState {
  if (info?.local) return { kind: 'local', provider: id };
  if (info?.auth === 'web-session') return { kind: 'web-plan', provider: id };
  return { kind: 'key', provider: id };
}

   
                                                                                                       
                                                                                                              
                                                          
   
export function useRouteUsage(explicit?: string): UsageState {
  const [state, setState] = useState<UsageState>({ kind: 'loading' });
  const read = useCallback(async () => {
    const put = (next: UsageState) => setState((cur) => (sameState(cur, next) ? cur : next));
    let b: Awaited<ReturnType<typeof brain>>;
    try {
      b = await brain();
    } catch {
      return put({ kind: 'unavailable' });
    }
    let id = explicit;
    if (!id) {
      try {
        id = (await b.providers.pick('chat'))?.provider;
      } catch {
        return put({ kind: 'unavailable' });
      }
    }
    if (!id) return put({ kind: 'no-route' });
    let info: ProviderInfo | undefined;
    try {
      info = (await b.providers.list()).find((p) => p.id === id);
    } catch {}
                                                                                                                
    if (info && info.transport !== 'cli') return put(unmetered(info, id));
    const { r, problem } = await readingFor(b, id);
    if (!r) {
      if (problem) return put({ kind: 'unreadable', provider: id, why: problem });
      return put(info ? { kind: 'unread', provider: id } : unmetered(info, id));
    }
    rememberReading(id, r.usage, r.at);
                                                                                           
    const got = readings.get(id) ?? r;
    const fresh = freshWindows(got.usage, got.at);
    put(fresh.length ? { kind: 'numbers', provider: id, usage: fresh, at: got.at } : { kind: 'expired', provider: id, at: got.at });
  }, [explicit]);

  useEffect(() => {
    read();
    const onVis = () => document.visibilityState === 'visible' && read();
    document.addEventListener('visibilitychange', onVis);
                                                                          
    subs.add(read);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      subs.delete(read);
    };
  }, [read]);

                                                                                                                  
  useEvent<{ at?: number; provider?: string; plan?: PlanUsage }>('turn:done', (p) => {
    rememberReading(p?.provider, p?.plan, typeof p?.at === 'number' ? p.at : Date.now());
    read();
  });
  useEvent('history:changed', read);
  useEvent('settings', read);
  useEvent('secrets', read);
  return state;
}

                                                               
export function useChatUsage(): UsageState {
  return useRouteUsage();
}

                                    

                                                                                                             
                                                                                 
export function usageWords(state: UsageState): { short: string; say: string } {
  const name = 'provider' in state ? providerName(state.provider) : '';
  switch (state.kind) {
    case 'loading':
      return { short: 'reading usage', say: 'Wren is looking up what your chat route has spent.' };
    case 'unavailable':
      return { short: 'usage unavailable', say: 'Wren could not ask which model is picked, so there is no allowance to show. The banner on the page says what went wrong.' };
    case 'no-route':
      return { short: 'no model picked', say: 'Nothing is picked for chat yet, so there is no allowance to show.' };
    case 'unreadable':
      return { short: 'usage not readable', say: `Wren could not look up what your ${name} plan has spent: ${state.why}. That is a failure to read, not an empty allowance, so no number is shown either way.` };
    case 'unread':
      return { short: 'no reading yet', say: `${name} reports what your plan has spent along with each answer, so there is no number until your first question. Waiting here spends nothing.` };
    case 'expired':
      return { short: 'no current reading', say: `The last reading of your ${name} allowance was taken ${agoWords(state.at)} and those windows have since refilled, so Wren has no number it can stand behind. Your next question reads it again.` };
    case 'web-plan':
      return { short: 'not metered', say: `This route spends your ordinary ChatGPT chat allowance, and the website never says how much of it is left, so there is no number to show.` };
    case 'local':
      return { short: 'no allowance', say: `${name} runs on this PC, so there is no plan allowance to spend and nothing to meter.` };
    case 'key':
      return { short: 'your own key', say: `This route runs on a key you pasted, so what it costs is between you and ${name || 'the provider'}. Wren is not told your balance.` };
    default:
      return { short: '', say: '' };
  }
}

                                                                                                                   
                                                                                                           
export function UsagePill({ className }: { className?: string }) {
  const state = useChatUsage();
                                                                                                 
                                                                                                   
                                                                   
  if (state.kind !== 'numbers' && state.kind !== 'expired' && state.kind !== 'unreadable') return null;
  return <UsageChip state={state} className={className} />;
}

                                                                                                                
                                                               
export function UsageChip({ state, className }: { state: UsageState; className?: string }) {
  const provider = 'provider' in state ? state.provider : '';
  const name = providerName(provider);
  const bars = state.kind === 'numbers';
  const explain = useMemo(() => {
    const hint = state.kind === 'loading' ? '' : ' Click to open Models.';
    if (state.kind !== 'numbers') return usageWords(state).say + hint;
    const per = state.usage.map((w) => `${Math.round(w.usedPct)}% of your ${WINDOW_WORDS[w.window] ?? w.window} ${name} allowance is used${w.resetsAt ? `, ${resetWords(w.resetsAt)}` : ''}`).join('. ');
    return `${name} plan usage: ${per}. Read ${agoWords(state.at)}, with your last answer.${hint}`;
  }, [state, name]);
  const short = bars ? '' : usageWords(state).short;
  return (
    <Tooltip content={explain} side="bottom">
      <button
        type="button"
        onClick={() => {
          location.hash = 'models';
        }}
        aria-label={explain}
        className={cx(
          'inline-flex items-center gap-2 h-[22px] pl-1.5 pr-2 rounded-full bg-[var(--fill)] t-xs text-ink-2 select-none hover:bg-[var(--fill-strong)] transition-colors',
          className,
        )}
        style={{ WebkitAppRegion: 'no-drag' } as any}
      >
        {provider && <ProviderLogo id={provider} size={13} className="text-ink-2" />}
        {                                                                                                          
                                                                                                                      }
        {name && <span className="hidden sm:inline text-ink-2">{name}</span>}
        {bars ? <Windows usage={(state as { usage: PlanUsage }).usage} /> : <span className="text-ink-3">{short}</span>}
      </button>
    </Tooltip>
  );
}

                                                            
function Windows({ usage }: { usage: PlanUsage }) {
  return (
    <>
      {usage.map((w) => {
        const pct = Math.max(0, Math.min(100, Math.round(w.usedPct)));
        const tone = pct >= 90 ? 'bg-danger' : pct >= 70 ? 'bg-attention' : 'bg-accent';
        return (
          <span key={w.window} className="inline-flex items-center gap-1 tnum">
            <span className="text-ink-3">{w.window}</span>
            <span className="inline-block w-9 h-1 rounded-full bg-surface-3 overflow-hidden">
              <span className={cx('block h-full', tone)} style={{ width: `${pct}%` }} />
            </span>
            <span>{pct}%</span>
          </span>
        );
      })}
    </>
  );
}

                                                                                                                     
                                          
export function UsageBars({ provider, usage, at, className }: { provider: string; usage: PlanUsage; at?: number; className?: string }) {
  return <UsageChip state={{ kind: 'numbers', provider, usage, at: at ?? Date.now() }} className={className} />;
}
