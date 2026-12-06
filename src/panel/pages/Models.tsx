                                                                                                                                                                                                                                                      














import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { Badge, Button, cx, ErrorNote, holdOnCollapse, ModelPicker, ProviderLogo, Tabs, Toggle, toast, type ModelChoice, type ModelPick } from '../../ui';
import { Page, Group, Row } from '../shell';
import { brain, setLocalOnly, setRoleFast, setRoleModel, useAsync, useEvent, useSettings, type Health, type HistoryItem, type Proof, type ProviderInfo, type RoleChoice } from '../api';
import { isChatGPT, isClaude, listProviders, panelModelSource, providerHealth, ProviderConnect, UsageMeter } from '../providers';
import { ProjectBuildRows } from '../projectbuilds';
import { centsWords, DEFAULT_SHOWN, describeModel, effortWord, fastAvailable, fastCost, fastOn, MAKERS, ROLE_WORDS, routeWords, SHOWN_CHOICES, spendSince, type Spend } from '../../../shared/providers/catalog';

const STATE_LABEL: Record<string, string> = { ready: 'Ready', 'needs-key': 'Needs a key', 'keys-unreadable': 'Keys unreadable', 'not-installed': 'Not installed', 'not-signed-in': 'Not signed in', 'no-models': 'No models', offline: 'Not running', 'blocked-local-only': 'Off: local only', error: 'Error' };

                                                                                               
                                                                                              
                                                                                
                                                               
const LENGTHS = [
  { id: '1400', label: 'Standard', tokens: 1400 },
  { id: '3000', label: 'Long', tokens: 3000 },
  { id: '6000', label: 'Longest', tokens: 6000 },
];

type HealthMap = Record<string, Health | { error: string } | null>;

export default function Models() {
  const { s, patch } = useSettings();
  const providers = useAsync(listProviders, []);
  const [healths, setHealths] = useState<HealthMap>({});
                                                                                                  
                                                                                                
                                                                                
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const [tick, setTick] = useState(0);
  const [proof, setProof] = useState<Proof | { error: string } | null>(null);
  const [proving, setProving] = useState(false);
                                                                                                
                                                                                            
                                                    
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  useEvent('secrets', () => setTick((t) => t + 1));

  const check = useCallback(async (p: ProviderInfo, force?: boolean) => {
    setChecking((c) => ({ ...c, [p.id]: true }));
    try {
      const r = await providerHealth(p, force);
      if (!r.usage && (isClaude(p) || isChatGPT(p))) {
        try {
          const u = await (await brain()).providers.usage(p.id);
          if (u && u.length) r.usage = u;
        } catch {}
      }
      setHealths((h) => ({ ...h, [p.id]: r }));
    } catch (e) {
      setHealths((h) => ({ ...h, [p.id]: { error: (e as Error).message } }));
    } finally {
      setChecking((c) => ({ ...c, [p.id]: false }));
    }
  }, []);
  useEffect(() => {
    providers.data?.forEach((p) => check(p, tick > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers.data, tick]);

  const localOnly = s.localOnly;

  const flipLocal = async (on: boolean) => {
    try {
      await setLocalOnly(on);
      setProof(null);
      toast({ title: on ? 'Local only is on' : 'Local only is off', description: on ? 'No request leaves this PC until you turn it off.' : 'Cloud providers you connected may be used again.', tone: on ? 'success' : 'neutral' });
    } catch (e) {
      toast({ title: 'Could not change local only', description: (e as Error).message, tone: 'danger' });
    }
  };
  const prove = async () => {
    setProving(true);
    try {
      const b = await brain();
      if (!b.localOnly) throw new Error('The brain has no local-only proof yet.');
      setProof(await b.localOnly.proof());
    } catch (e) {
      setProof({ error: (e as Error).message });
    } finally {
      setProving(false);
    }
  };

                                                             
  const usedFor = (id: string) => {
    const out: string[] = [];
    if (s.models.chat.provider === id) out.push(ROLE_WORDS.chat.title);
    if (s.models.voice?.provider === id) out.push(ROLE_WORDS.voice.title);
    if (s.models.draw?.provider === id) out.push(ROLE_WORDS.draw.title);
    if (s.models.fast.provider === id) out.push(ROLE_WORDS.fast.title);
    return out;
  };

  const toggleRoute = useCallback((id: string) => {
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

                                                                                                
                                                                                              
                                                                                                
  const manage = useCallback((routeId?: string) => {
    if (!routeId) return;
    setOpen((o) => new Set(o).add(routeId));
    requestAnimationFrame(() => {
      const el = document.getElementById(`route-${routeId}`);
      const sc = el?.closest<HTMLElement>('#main');
      if (!el || !sc) return;
      const r = el.getBoundingClientRect();
      const box = sc.getBoundingClientRect();
      if (r.top < box.top + 8 || r.bottom > box.bottom - 8) sc.scrollTo({ top: sc.scrollTop + r.top - box.top - 16, behavior: 'smooth' });
    });
  }, []);

  const byMakerGroups = useMemo(() => {
    const list = providers.data ?? [];
    return MAKERS.map((m) => ({ maker: m, routes: m.routes.map((id) => list.find((p) => p.id === id)).filter((p): p is ProviderInfo => !!p) })).filter((g) => g.routes.length);
  }, [providers.data]);

                                                                                                 
                                                                                                  
                                                                                         
  const spend = useAsync(async () => {
    const rows = (await (await brain()).history.list(400)) as HistoryItem[];
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return spendSince(rows.map((r) => ({ at: r.at, provider: r.provider ?? '', model: r.model ?? '', usage: r.usage, error: r.error })), 'anthropic-key', midnight.getTime());
  }, []);

  const lengthNow = LENGTHS.find((l) => l.tokens === s.answer.maxTokens)?.id ?? '';

  return (
    <Page
      title="Models"
      lede="Who thinks for each job: your plans, your keys, or a model on this PC"
      actions={
        <Button size="sm" icon={<RefreshCw size={14} />} onClick={() => setTick((t) => t + 1)}>
          Check all
        </Button>
      }
    >
      <Group label="Who does what">
        <RoleRow role="chat" choice={s.models.chat} onManage={manage} />
        <RoleRow role="voice" choice={s.models.voice ?? NONE} onManage={manage} />
        <RoleRow role="draw" choice={s.models.draw ?? NONE} onManage={manage} />
        <RoleRow role="fast" choice={s.models.fast} onManage={manage} />
        <Row title={ROLE_WORDS.agent.title} sub={ROLE_WORDS.agent.sub}>
          <Tabs aria-label="Background task agent" tabs={[{ id: 'claude', label: 'Claude Code' }, { id: 'codex', label: 'Codex' }]} value={s.models.agent.runner} onChange={(v) => patch({ models: { agent: { runner: v as 'claude' | 'codex' } } })} />
        </Row>
        <ProjectBuildRows s={s} patch={patch} />
        <Row title="Answer length" sub="How long an answer may run; longer costs more on a key">
          <Tabs aria-label="Answer length" tabs={LENGTHS.map((l) => ({ id: l.id, label: l.label }))} value={lengthNow} onChange={(v) => patch({ answer: { maxTokens: Number(v) } })} />
        </Row>
      </Group>

      <ShownModels />

      {                                                                                          
                                                                                       
                                                                                                 
                                                                                            
                                }
      <Group>
        <Row icon={<ShieldCheck />} title="Local only" sub="Every answer comes from a model on this PC, and the network guard blocks everything else">
          {localOnly && (
            <Button size="sm" variant="ghost" loading={proving} onClick={prove}>
              Prove it
            </Button>
          )}
          <Toggle checked={localOnly} onChange={flipLocal} aria-label="Local only" />
        </Row>
        {localOnly && proof && (
          <div className="row !grid-cols-1">
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {'error' in proof && <span className="t-xs text-danger">{proof.error}</span>}
                {'passed' in proof && (
                  <Badge tone={proof.passed ? 'success' : 'danger'} dot>
                    {proof.passed ? `All ${proof.lines.length} cloud calls blocked` : 'A call got through'}
                  </Badge>
                )}
              </div>
              {'lines' in proof && (
                <ul className="flex flex-col gap-1 list-none p-0 m-0">
                  {proof.lines.map((l) => (
                    <li key={l.label} className="t-xs font-normal flex items-start gap-2">
                      {l.ok ? <Check size={12} className="text-success mt-0.5 flex-none" /> : <X size={12} className="text-danger mt-0.5 flex-none" />}
                      <span className="text-ink">{l.label}</span>
                      <span className="text-ink-3 min-w-0">{l.detail}</span>
                    </li>
                  ))}
                  <li className="t-xs font-normal text-ink-3 tnum">
                    {proof.attempted} outbound attempt{proof.attempted === 1 ? '' : 's'} seen, {proof.blocked} blocked
                  </li>
                </ul>
              )}
            </div>
          </div>
        )}
      </Group>

      <div className="flex flex-col gap-1">
        <h2 className="t-lg">Connections</h2>
        <p className="t-sm text-ink-2">Your plans, keys and local models, grouped by whose model they run. Open one to connect it.</p>
      </div>
      {providers.loading && <div className="card p-4 t-sm text-ink-3">Reading your routes</div>}
      {providers.error && <ErrorNote error={providers.error} retry={providers.reload} />}
      {byMakerGroups.map(({ maker, routes }) => (
        <Group boxed key={maker.id} label={`${maker.label} · ${maker.sub}`}>
          {routes.map((p) => (
            <RouteRow key={p.id} p={p} health={healths[p.id]} checking={!!checking[p.id]} onCheck={() => check(p, true)} disabled={localOnly && !p.local} roles={usedFor(p.id)} open={open.has(p.id)} onToggle={() => toggleRoute(p.id)} spend={p.id === 'anthropic-key' ? (spend.data ?? undefined) : undefined} />
          ))}
        </Group>
      ))}
    </Page>
  );
}

                                                                                                      

                                                                                                           




function ShownModels() {
  const { s, patch } = useSettings();
  const stored = (s as { picker?: { shown?: unknown } }).picker?.shown;
  const now: string[] = Array.isArray(stored) ? stored.filter((x): x is string => typeof x === 'string') : DEFAULT_SHOWN;
  const flip = (key: string) => {
    const next = now.includes(key) ? now.filter((k) => k !== key) : [...now, key];
    void patch({ picker: { shown: next } });
  };
  return (
    <Group label="Models in the picker">
      {(['claude', 'gpt'] as const).map((maker) => (
        <Row key={maker} title={maker === 'claude' ? 'Claude' : 'ChatGPT'} sub={maker === 'claude' ? 'Shown first in the picker, on every Claude route' : 'Shown first in the picker, on every OpenAI route'} stack>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${maker === 'claude' ? 'Claude' : 'ChatGPT'} models in the picker`}>
            {SHOWN_CHOICES.filter((c) => c.maker === maker).map((c) => {
              const on = now.includes(c.key);
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => flip(c.key)}
                  className={cx('inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border t-sm transition-colors', on ? 'bg-surface-2 border-line text-ink' : 'border-transparent text-ink-3 hover:text-ink-2')}
                >
                  <Check size={12} strokeWidth={1.75} className={on ? '' : 'invisible'} aria-hidden />
                  {c.name}
                </button>
              );
            })}
          </div>
        </Row>
      ))}
    </Group>
  );
}

                                                                                

const NONE: RoleChoice = { provider: '', model: '' };

type Job = 'chat' | 'voice' | 'draw' | 'fast';

function RoleRow({ role, choice, onManage }: { role: Job; choice: RoleChoice; onManage: (routeId?: string) => void }) {
  const words = ROLE_WORDS[role];
  const value: ModelChoice | null = choice.provider && choice.model ? { provider: choice.provider, model: choice.model, effort: choice.effort } : null;
                                                                                                                                                                                  



  const { s } = useSettings();
  const follows = role !== 'chat';
  const answersName = s.models.chat.provider && s.models.chat.model ? describeModel(s.models.chat.provider, s.models.chat.model).name : '';
  const sameAsAnswers = answersName ? `${ROLE_WORDS.fast.empty} (${answersName})` : ROLE_WORDS.fast.empty;
                                                                                                
                                                                            
  const sight = useAsync(async () => {
    const b = await brain();
    return b.providers.visionNote?.(role) ?? '';
  }, [role, choice.provider, choice.model, s.models.chat.provider, s.models.chat.model]);
                                                                                                   
  const answersEffort = effortWord(s.models.chat.effort);
  const answersVia = answersName ? [routeWords(s.models.chat.provider).name, answersEffort && `${answersEffort} effort`].filter(Boolean).join(' · ') : '';

  const onChange = async (pick: ModelPick) => {
    try {
      await setRoleModel(role, pick);
    } catch (e) {
      toast({ title: `Could not set ${words.title.toLowerCase()}`, description: (e as Error).message, tone: 'danger' });
    }
  };

                                                                                         
                                                                                                   
  const runsOn = value ?? (follows && s.models.chat.provider && s.models.chat.model ? { provider: s.models.chat.provider, model: s.models.chat.model } : null);
  const canFast = !!runsOn && fastAvailable(runsOn.provider, runsOn.model);
  const fastIsOn = !!runsOn && fastOn(choice, role, runsOn.provider);
  const flipFast = async (on: boolean) => {
    try {
      if (runsOn) await setRoleFast(role, on, runsOn.provider);
    } catch (e) {
      toast({ title: `Could not change Fast mode for ${words.title.toLowerCase()}`, description: (e as Error).message, tone: 'danger' });
    }
  };

  const followAnswers = async () => {
    try {
      await setRoleModel(role, { provider: '', model: '', effort: null });
      toast({ title: answersName ? `${words.title} use ${answersName} again` : `${words.title} use the Answers model again`, tone: 'success' });
    } catch (e) {
      toast({ title: `Could not change ${words.title.toLowerCase()}`, description: (e as Error).message, tone: 'danger' });
    }
  };

  return (
    <Row title={words.title} sub={words.sub} stack>
      <div className="flex flex-col gap-1.5 w-full">
        <ModelPicker
          source={panelModelSource}
          value={value}
          onChange={onChange}
          role={role}
          trigger="field"
                                                                                                  
                                                                                                 
                                                                                        
                                                                                              
                                                                                  
          layout="popover"
          menuWidth="anchor"
          maxHeight={300}
          label={words.title}
          placeholder={follows ? sameAsAnswers : 'Choose a model'}
          emptyHint={follows ? (answersVia || 'Runs the model Answers uses') : 'Nothing is chosen, so Wren uses the first route that can answer'}
          onManage={onManage}
        />
        {follows && value && (
          <button type="button" className="mp-link self-start" onClick={followAnswers}>
            {answersName ? `Use ${answersName}, as Answers does` : 'Use the Answers model instead'}
          </button>
        )}
        {canFast && runsOn && <Toggle checked={fastIsOn} onChange={flipFast} label="Fast mode" description={fastCost(runsOn.provider)} />}
        {sight.data && <span className="row-s">{sight.data}</span>}
      </div>
    </Row>
  );
}

                                                                                  

                                                                                            
                                                                                              
                                                                    
function spendLine(sp: Spend): string {
  const n = `${sp.answers} ${sp.answers === 1 ? 'answer' : 'answers'}`;
  if (!sp.priced) return `Today: ${n}, none with usage to price.`;
  const money = sp.cents > 0 ? `${sp.full < sp.answers ? 'at least' : 'about'} ${centsWords(sp.cents)}` : 'under 1 cent';
  return `Today: ${money} over ${n}, at list price.`;
}

function RouteRow({ p, health, checking, onCheck, disabled, roles, open, onToggle, spend }: { p: ProviderInfo; health: Health | { error: string } | null | undefined; checking: boolean; onCheck: () => void; disabled: boolean; roles: string[]; open: boolean; onToggle: () => void; spend?: Spend }) {
  const { s, patch } = useSettings();
  const rw = routeWords(p.id, p.label);
  const baseUrl = s.providers[p.id]?.baseUrl ?? p.baseUrl ?? '';
  const isErr = !!health && 'error' in health;
  const h = health && !isErr ? (health as Health) : null;

  const badge = disabled ? (
    <Badge>Off: local only</Badge>
  ) : health === undefined || health === null ? (
    <Badge>Checking</Badge>
  ) : isErr ? (
    <Badge tone="danger" dot>
      Check failed
    </Badge>
  ) : h!.ok ? (
    <Badge tone="success" dot>
      {STATE_LABEL[h!.state ?? 'ready'] ?? 'Ready'}
    </Badge>
  ) : (
    <Badge tone={h!.state === 'error' || h!.state === 'keys-unreadable' ? 'danger' : 'neutral'} dot>
      {STATE_LABEL[h!.state ?? ''] ?? 'Not connected'}
    </Badge>
  );

  return (
    <div id={`route-${p.id}`} className={cx('route', open && 'route-open', disabled && 'opacity-60')}>
      <button
        type="button"
        className="route-head"
        aria-expanded={open}
        aria-controls={`route-${p.id}-body`}
        onClick={(e) => {
                                                                                   
          if (open) holdOnCollapse(e.currentTarget);
          onToggle();
        }}
      >
        <ProviderLogo id={p.id} size={18} className="text-ink-2 mt-px" />
        <span className="route-text">
          <span className="route-name">
            {rw.name}
            {roles.map((r) => (
              <span key={r} className="route-role">
                {r}
              </span>
            ))}
          </span>
          <span className="route-how">{rw.how || p.blurb}</span>
          {spend && spend.answers > 0 && <span className="route-spend tnum">{spendLine(spend)}</span>}
        </span>
        {                                                                                       
                                                                                        }
        <span className="route-state" data-checking={checking && health != null ? 'true' : undefined} aria-busy={checking || undefined}>
          {badge}
        </span>
        <ChevronDown size={15} className={cx('route-chev', open && 'route-chev-open')} aria-hidden />
      </button>
      {open && (
        <div id={`route-${p.id}-body`} className="route-body">
          {p.blurb && <p className="t-sm text-ink-2">{p.blurb}</p>}
          {spend && spend.answers > 0 && (
            <p className="t-xs font-normal text-ink-3">
              Today's figure is an estimate: the tokens Anthropic reported for each answer, thinking included, at list price. Dictation tidy-ups and screen checks are not in it. Your bill is the one in the Anthropic console.
            </p>
          )}
          {h?.usage && h.usage.length > 0 && !h.ok && <UsageMeter usage={h.usage} />}
          <ProviderConnect p={p} health={h} onChanged={onCheck} baseUrl={baseUrl} onBaseUrl={(v) => patch({ providers: { [p.id]: { baseUrl: v } } })} />
          {                                                                                  
                                                                                             
                                             }
          {h && h.detail && h.detail !== STATE_LABEL[h.state ?? ''] && (
            <p className={cx('t-xs font-normal select-text', h.ok ? 'text-ink-3' : 'text-ink-2')}>
              {h.detail}
              {typeof h.ms === 'number' && h.ok && <span className="text-ink-3 tnum"> · {h.ms} ms</span>}
            </p>
          )}
          {isErr && <ErrorNote error={(health as { error: string }).error} retry={onCheck} />}
        </div>
      )}
    </div>
  );
}
