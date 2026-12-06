                                                                                                       
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { ArrowUp, Check, Square } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Badge, Button, Card, ControlName, Dots, dur, ErrorNote, KeyChord, Keycaps, keyName, Markdown, modelName, normalizeChord, providerName, Skeleton, Slider, spring } from '../../ui';
import { asVoice, brain, chooseRole, useAsync, useSettings, type Health, type ProviderInfo, type TurnResult, type Voice } from '../api';
import { LocalSpeechModel } from '../speechmodel';
import { listProviders, providerHealth, ProviderConnect } from '../providers';
import { go } from '../App';

const STEPS = ['Welcome', 'The key', 'Thinking', 'Voice', 'Try it'] as const;

                                                                        
const FOOT_NOTE: Partial<Record<number, string>> = {
  2: 'Not sure? Ollama keeps everything on this PC. Gemini is free and quick to set up.',
};

export default function Onboarding() {
  const { s, patch } = useSettings();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const reduced = useReducedMotion();

                                                                                                                                                                     




  const scroller = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [step]);

  const finish = useCallback(async () => {
    await patch({ onboarded: true });
    go('chat');
  }, [patch]);
  const next = () => {
    setDir(1);
    setStep((x) => Math.min(STEPS.length - 1, x + 1));
  };
  const back = () => {
    setDir(-1);
    setStep((x) => Math.max(0, x - 1));
  };

  const screens: ReactNode[] = [
    <Welcome key="w" onNext={next} />,
    <HotkeyStep key="k" talk={s.hotkeys.talk} onChange={(k) => patch({ hotkeys: { talk: k } })} />,
    <ThinkStep key="t" />,
    <VoiceStep key="v" />,
    <TryStep
      key="y"
      talk={s.hotkeys.talk}
      onDone={finish}
      onFix={() => {
        setDir(-1);
        setStep(2);
      }}
    />,
  ];

  return (
                                                                                                                                              



    <div className="page h-full flex flex-col items-center overflow-hidden px-5 pt-2 pb-4">
      <div className="w-full max-w-[640px] flex-1 min-h-0 flex flex-col">
        {                                                                                        
                                                                                               
                                                                      }
        <div className="flex-none flex items-center gap-1 mb-6" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((name, i) => (
            <button key={name} type="button" aria-label={name} aria-current={i === step ? 'step' : undefined} onClick={() => (i < step ? (setDir(-1), setStep(i)) : undefined)} className="onb-step h-6 w-8 grid items-center p-0 bg-transparent border-0" style={{ cursor: i < step ? 'pointer' : 'default' }}>
              <span aria-hidden className="block h-1 w-8 rounded-[2px]" style={{ background: i <= step ? 'var(--ink)' : 'var(--fill-strong)' }} />
            </button>
          ))}
          <span className="flex-1" />
          <Button variant="ghost" size="sm" onClick={finish}>
            Skip setup
          </Button>
        </div>
        {                                                                                           
                                                                                                 
                                                                                            
                                                                                                 
                                                                                            
                                                                                              
                                                                                                 
                                                

                                                                                                
                                                                                                 
                                                                                              
                                                                                                
                                                                                                 
                                                                                  }
        <div ref={scroller} className="flex-1 min-h-0 overflow-auto relative">
          <motion.div
            key={step}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16 * dir }}
            animate={{ opacity: 1, x: 0 }}
            transition={reduced ? { duration: dur.fast } : spring.settle}
            className="flex flex-col gap-5 min-h-full"
          >
            {screens[step]}
          </motion.div>
        </div>
        {                                                                                    
                                                                                                
                                                                                               
                                                                                                  }
        <div className="onb-foot">
          <p className="onb-foot-note">{FOOT_NOTE[step] ?? ''}</p>
          {step > 0 && (
            <Button variant="secondary" onClick={back}>
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button variant="primary" onClick={next}>
              {step === 0 ? 'Start' : 'Continue'}
            </Button>
          ) : (
            <Button variant="primary" onClick={finish}>
              Finish
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

                                                                                   
                                                                                                
function Hero({ title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="onb-title m-0 text-ink" style={{ font: 'var(--type-display)', letterSpacing: 'var(--track-display)' }}>
        {title}
      </h1>
      {children && (
        <p className="onb-lede m-0 text-ink-2 max-w-[56ch]" style={{ font: 'var(--type-body)' }}>
          {children}
        </p>
      )}
    </div>
  );
}

                                                                                             
function Welcome({ onNext }: { onNext: () => void }) {
  return (
    <>
      <Hero title="A quiet helper in the top edge of your screen">Hold one key, ask about anything on your screen, and Wren answers out loud and points at the real thing. Longer jobs run in the background while you keep working.</Hero>
      {                                                                                    
                                                                          }
      <div role="img" aria-label="A screen with Wren's notch at the top centre" className="relative h-[220px] rounded-t-[12px]" style={{ background: 'var(--surface)', boxShadow: 'inset 0 0 0 1px var(--hairline)' }}>
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[126px] h-[22px]" style={{ background: 'var(--bezel)', borderRadius: '0 0 11px 11px', boxShadow: '0 0 0 1px var(--bezel-line)' }} />
        <svg className="absolute left-[46%] top-[96px]" width="16" height="22" viewBox="0 0 16 22" aria-hidden>
          <path d="M1 1v16l4.5-4 3 7 2.5-1-3-7h6z" fill="#ffffff" stroke="#000000" strokeWidth="1" strokeLinejoin="round" />
        </svg>
        <svg className="absolute left-[calc(46%+20px)] top-[116px]" width="14" height="14" viewBox="0 0 14 14" aria-hidden>
          <path d="M2 2l10 4.5-4.2 1.3L6.5 12z" fill="var(--companion)" stroke="var(--mark-casing)" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="m-0 text-ink-3" style={{ font: 'var(--type-small)' }}>
        Four more screens, about a minute. Everything here is in Settings later.
      </p>
      <button type="button" className="sr-only" onClick={onNext}>
        Continue
      </button>
    </>
  );
}

                                                                                               
                                                                                      
function HotkeyStep({ talk, onChange }: { talk: string[]; onChange: (k: string[]) => void }) {
  const [held, setHeld] = useState(false);
  const [done, setDone] = useState(false);
  const down = useRef(new Set<string>());
  const t0 = useRef(0);
  const raf = useRef(0);
  const chord = useMemo(() => normalizeChord(talk), [talk]);

  useEffect(() => {
    const check = () => {
      const have = chord.every((k) => down.current.has(k));
      if (have && !t0.current) {
        t0.current = performance.now();
        setHeld(true);
                                                                       
        const loop = () => {
          if (performance.now() - t0.current >= 700) setDone(true);
          else raf.current = requestAnimationFrame(loop);
        };
        raf.current = requestAnimationFrame(loop);
      } else if (!have && t0.current) {
        cancelAnimationFrame(raf.current);
        t0.current = 0;
        setHeld(false);
      }
    };
    const onDown = (e: KeyboardEvent) => {
      const k = keyName(e);
      if (!k) return;
      if (chord.includes(k)) e.preventDefault();
      down.current.add(k);
      check();
    };
    const onUp = (e: KeyboardEvent) => {
      const k = keyName(e);
      if (k) down.current.delete(k);
      check();
    };
    const onBlur = () => {
      down.current.clear();
      check();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      cancelAnimationFrame(raf.current);
    };
  }, [chord]);

                                                                                                   
                                                                                        
  const word = done ? 'Hotkey works' : 'Listening';
  return (
    <>
      <Hero title="One key does everything">Hold the keys, ask, let go. Try it now: hold them and watch the notch.</Hero>
      <div className="onb-key">
        <div className="onb-key-try">
          <span className="onb-caps" data-down={held || done ? 'true' : undefined}>
            <Keycaps keys={chord} />
          </span>
          <div className="onb-notch" aria-label="The notch while you hold the keys" role="img">
            <span className="onb-notch-bars" aria-hidden>
              <span style={{ height: 4 }} />
              <span style={{ height: 9 }} />
              <span style={{ height: 13 }} />
              <span style={{ height: 7 }} />
              <span style={{ height: 11 }} />
            </span>
            <span>{word}</span>
          </div>
          {                                                                                        
                                                                                  }
          <p className="onb-key-say" role="status">
            {done ? 'That is it. You can let go.' : held ? 'Keep holding' : ''}
          </p>
        </div>
        <div className="onb-row">
          <div className="min-w-0 flex-1">
            <p className="onb-row-t">Prefer other keys?</p>
            <p className="onb-row-s">Any chord with Ctrl, Alt, Shift or Win. Change it here, or later in Shortcuts</p>
          </div>
          <KeyChord label="Talk" value={talk} mode="hold" onChange={onChange} />
        </div>
        <p className="onb-small">Your talk keys plus Space opens a box to type instead. Esc stops anything.</p>
      </div>
    </>
  );
}

                                         
const QUICK: Array<{ id: string; title: string; sub: string }> = [
  { id: 'claude-plan', title: 'Claude subscription', sub: 'Through Claude Code, if you have it' },
  { id: 'chatgpt-plan', title: 'ChatGPT subscription', sub: 'Through Codex, if you have it' },
  { id: 'gemini', title: 'Free: Gemini', sub: 'A free Google AI Studio key' },
  { id: 'groq', title: 'Free: Groq', sub: 'Very fast. Free key' },
  { id: 'ollama', title: 'Local: Ollama', sub: 'Private, offline. Runs on this PC' },
];

function ThinkStep() {
  const { s, patch } = useSettings();
  const providers = useAsync(listProviders, []);
  const [pick, setPick] = useState<string>(s.models.chat.provider || '');
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState<string | null>(null);
                                                                                               
                                                                                                 
                                 
  const [saved, setSaved] = useState<false | 'new' | 'kept' | 'replaced' | null>(null);
  const [replaced, setReplaced] = useState('');
  const [nowModel, setNowModel] = useState('');
  const p: ProviderInfo | undefined = providers.data?.find((x) => x.id === pick);

                                                                                                 
                                                                                                  
                            
  const roles = useRef({ fast: s.models.fast.provider, vision: s.models.vision.provider, chat: s.models.chat });
  roles.current = { fast: s.models.fast.provider, vision: s.models.vision.provider, chat: s.models.chat };

                                                                                                 
                                                                                                 
                                                                                            
                               
  const picker = useRef<HTMLDivElement | null>(null);
  const onPickerKey = (e: ReactKeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const at = Math.max(0, QUICK.findIndex((q) => q.id === pick));
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? QUICK.length - 1 : (at + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + QUICK.length) % QUICK.length;
    setPick(QUICK[next].id);
    picker.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  const check = useCallback(async () => {
    if (!p) return;
    setHealth(null);
    setErr(null);
    try {
      const h = await providerHealth(p);
      setHealth(h);
      if (h.ok) {
                                                                                                                                                                                                                         










        const was = roles.current.chat;
        const keep = was.provider === p.id && was.model ? was.model : '';
        await chooseRole('chat', p.id, keep || (p.defaultModel ?? ''));
        if (!roles.current.fast) await chooseRole('fast', p.id, p.defaultModel ?? '');
        if (!roles.current.vision) await chooseRole('vision', p.id, p.defaultModel ?? '');
        setSaved(keep ? 'kept' : was.model ? 'replaced' : 'new');
        setReplaced(keep ? '' : was.model);
        setNowModel(keep || (p.defaultModel ?? ''));
      } else {
                                                                                                 
                                                                                              
                                                                              
        setSaved(false);
      }
    } catch (e) {
      setErr((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id, s.providers]);
  useEffect(() => {
    check();
  }, [check]);

  return (
    <>
      {                                                                                         
                                                                                                  
                                           }
      <Hero title="Pick how it thinks">One is enough to start. Each one is checked before it is saved. Add more in Models later.</Hero>
      {                                                                                       
                                                                                              
                                                                                                
                                                                                       
                                                                                              
                                              

                                                                                              
                                                                                        }
      <div role="radiogroup" aria-label="How it thinks" ref={picker} className="onb-routes" onKeyDown={onPickerKey}>
        {QUICK.map((q, i) => {
          const on = pick === q.id;
                                                                                                
                                                                                             
          const stop = pick ? on : i === 0;
                                                                                                     
                                                                                          
          return (
            <button key={q.id} type="button" role="radio" aria-checked={on} tabIndex={stop ? 0 : -1} onClick={() => setPick(q.id)} className="onb-radio">
              <span className="onb-dot" aria-hidden />
              <span className="min-w-0">
                <span className="onb-radio-t">{q.title}</span>
                <span className="onb-radio-s">{q.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      {providers.error && <ErrorNote error={providers.error} retry={providers.reload} />}
      {p && (
        <Card
          title={p.label}
          description={
            health === null && !err ? (
              <span className="inline-flex items-center gap-2">
                <Dots /> checking
              </span>
            ) : health?.ok ? (
              <Badge tone="success" dot>
                {health.detail}
              </Badge>
            ) : (
              <Badge dot>{health?.detail ?? 'Not connected'}</Badge>
            )
          }
        >
          {err && <ErrorNote error={err} retry={check} className="mb-3" />}
          <ProviderConnect p={p} health={health} onChanged={check} baseUrl={s.providers[p.id]?.baseUrl ?? p.baseUrl} onBaseUrl={(v) => patch({ providers: { [p.id]: { baseUrl: v } } })} />
          {health?.ok && saved && saved !== 'replaced' && (
            <p className="onb-row-s mt-3 inline-flex items-center gap-1.5">
              <Check size={16} strokeWidth={1.5} aria-hidden />
              {saved === 'kept' ? `Saved, keeping ${modelName(nowModel)}.` : 'Saved as your chat model.'} {p.local ? 'Turn on local only in Models to block all cloud traffic.' : ''}
            </p>
          )}
          {                                                                                   
                                                                                                
                                         }
          {health?.ok && saved === 'replaced' && (
            <p className="t-xs font-normal text-attention mt-3">
              Saved. This changed your chat model from {modelName(replaced)} to {modelName(p.defaultModel ?? '')}, because {modelName(replaced)} belongs to the route you had before. Pick a different one in Models at any time.
            </p>
          )}
          {                                                                                    
                                                                                               
                                                                                                 
                                                            }
          {health && !health.ok && saved === false && (
            <p className="t-xs font-normal text-attention mt-3">
              Not saved yet. {p.label} has to answer once before Wren will use it, so this choice is not stored. Connect it above and it saves itself, or pick another one. You can also set it later in Models.
            </p>
          )}
        </Card>
      )}
    </>
  );
}

                                                                                               
                                                                                                    
                                                                   
function VoiceStep() {
  const { s, patch } = useSettings();
  const voices = useAsync(async () => (await (await brain()).voices.list()).map(asVoice), []);
  const [playing, setPlaying] = useState<string | null>(null);
  const group = useRef<HTMLDivElement | null>(null);
                                                                                                   
                                                                                                
                                                                               
  const picks = useMemo(() => {
    const all = voices.data ?? [];
    const en = all.filter((v) => !v.locale || v.locale.startsWith('en'));
    const rank = (v: Voice) => (v.local && v.engine !== 'system' ? 0 : v.engine === 'system' ? 1 : v.realistic ? 2 : 3);
    const byKind = new Map<string, Voice>();
    for (const v of [...en].sort((a, b) => rank(a) - rank(b))) {
      const kind = v.engine ?? v.id;
      if (!byKind.has(kind)) byKind.set(kind, v);
    }
                                                                  
    const cur = all.find((v) => v.id === s.voice.voice);
    if (cur && byKind.has(cur.engine ?? cur.id)) byKind.set(cur.engine ?? cur.id, cur);
    const list = [...byKind.values()].slice(0, 3);
    if (s.voice.voice && !list.some((v) => v.id === s.voice.voice)) {
      const cur = all.find((v) => v.id === s.voice.voice);
      if (cur) list.unshift(cur);
    }
    return list;
  }, [voices.data, s.voice.voice]);

  const choose = (v: Voice) => {
    if (s.voice.voice !== v.id) patch({ voice: { voice: v.id } });
  };
  const play = async (v: Voice) => {
    if (playing === v.id) return;
    setPlaying(v.id);
    setErr(null);
    try {
      const b = await brain();
      await b.voices.preview(v.id, 'Hi, I am Wren. Hold the key and ask me anything.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPlaying(null);
    }
  };
  const [err, setErr] = useState<string | null>(null);

                                                                                     
  const onGroupKey = (e: ReactKeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(e.key) || !picks.length || !(e.target as HTMLElement).matches('[role="radio"]')) return;
    e.preventDefault();
    const at = Math.max(0, picks.findIndex((v) => v.id === s.voice.voice));
    const n = picks.length;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (at + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    choose(picks[next]);
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  const chosenShown = picks.some((v) => v.id === s.voice.voice);
  const rate = (v: number) => `${+(1 + v / 100).toFixed(2)}x`;

  return (
    <>
      {                                                                                              
                                                                                        }
      <Hero title="Pick a voice">Choose one; Hear it plays a line. The full list, speed and captions are in Voice.</Hero>
      {voices.error && <ErrorNote error={voices.error} retry={voices.reload} />}
      {err && <ErrorNote error={err} />}
      <div className="onb-voices">
        <div role="radiogroup" aria-label="Voice" ref={group} onKeyDown={onGroupKey}>
          {voices.loading && [0, 1, 2].map((i) => <div key={i} className="onb-vrow"><Skeleton className="w-[50%] h-8" /></div>)}
          {picks.map((v, i) => {
            const on = s.voice.voice === v.id;
            const stop = chosenShown ? on : i === 0;
            return (
              <div key={v.id} className="onb-vrow">
                <button type="button" role="radio" aria-checked={on} aria-label={v.name} tabIndex={stop ? 0 : -1} onClick={() => choose(v)} className="onb-vradio">
                  <span className="onb-dot" aria-hidden />
                </button>
                <div className="min-w-0 flex-1" onClick={() => choose(v)}>
                  <p className="onb-row-t truncate">{v.name}</p>
                  <p className="onb-row-s">{voiceSub(v)}</p>
                </div>
                <Button variant="secondary" onClick={() => play(v)} aria-label={`Hear ${v.name}`} disabled={!!playing && playing !== v.id}>
                  {playing === v.id ? 'Playing' : 'Hear it'}
                </Button>
              </div>
            );
          })}
        </div>
        <div className="onb-vrow onb-speed">
          <p className="onb-row-t flex-1">Speed</p>
          <ControlName.Provider value="Speed">
            <Slider value={s.voice.rate} min={-40} max={60} step={5} onChange={(v) => patch({ voice: { rate: v } })} format={rate} className="onb-speed-slider" />
          </ControlName.Provider>
          <span className="onb-val" aria-hidden>
            {rate(s.voice.rate)}
          </span>
        </div>
      </div>
      <LocalSpeechModel compact />
    </>
  );
}

                                                                                                 
                                                                        
function voiceSub(v: Voice): string {
  const where = v.engine === 'system' ? 'A Windows voice, already installed' : v.local ? 'Runs on this PC. Nothing is sent' : 'An online voice';
  return [where, v.locale, v.gender ? v.gender.toLowerCase() : ''].filter(Boolean).join(', ');
}

                          
function TryStep({ talk, onDone, onFix }: { talk: string[]; onDone: () => void; onFix: () => void }) {
  const { s } = useSettings();
  const [q, setQ] = useState('What is on my screen right now? Point at the most important thing.');
  const [res, setRes] = useState<TurnResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const ask = async () => {
    setBusy(true);
    setErr(null);
    setRes(null);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const b = await brain();
      const r = await b.runTurn({ kind: 'typed', text: q, signal: ac.signal });
      if (r.error) throw new Error(r.error);
      if (!r.answer?.trim()) throw new Error(r.provider ? `${providerName(r.provider)} returned an empty answer.` : 'No answer came back: no provider is connected yet.');
      setRes(r);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => () => abort.current?.abort(), []);
  const pointed = (res?.directives ?? []).length;
                                                                                                   
                                                                
  const meta = res
    ? [providerName(res.provider), res.model ? modelName(res.model) : '', pointed > 0 ? `pointed at ${pointed} thing${pointed === 1 ? '' : 's'}` : 'no pointing this time', res.timings?.total !== undefined ? `${(res.timings.total / 1000).toFixed(1)} s` : ''].filter(Boolean).join(', ')
    : '';
  return (
    <>
      <Hero title="Ask one real thing">
        Type it here, or hold <Keycaps keys={talk} /> and say it.
      </Hero>
      <div className="onb-try">
        {                                                                                           
                                                                           }
        <div className="onb-ask">
          <input aria-label="Your question" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && q.trim() && ask()} className="onb-ask-input" />
          {busy ? (
            <button type="button" className="onb-ask-go" aria-label="Stop" onClick={() => abort.current?.abort()}>
              <Square size={12} strokeWidth={1.5} aria-hidden />
            </button>
          ) : (
            <button type="button" className="onb-ask-go" aria-label="Ask" onClick={ask} disabled={!q.trim()}>
              <ArrowUp size={16} strokeWidth={1.5} aria-hidden />
            </button>
          )}
        </div>
        {busy && (
          <p className="onb-row-s inline-flex items-center gap-2" role="status">
            <Dots /> Looking at your screen
          </p>
        )}
        {err && (
          <div className="flex flex-col gap-2">
            <ErrorNote error={err} retry={ask} />
            <p className="onb-row-s">
              {s.models.chat.provider ? 'The provider you picked did not answer. Check its card, or pick another one.' : 'No provider is connected yet, so there is nothing to answer with.'} You can still finish; the app works as soon as one provider is ready.
            </p>
            <div>
              <Button size="sm" onClick={onFix}>
                {s.models.chat.provider ? 'Back to the provider' : 'Pick a provider'}
              </Button>
            </div>
          </div>
        )}
        {res && (
          <div className="flex flex-col gap-2 select-text">
            <Markdown text={res.answer} />
            <p className="onb-mono">{meta}</p>
          </div>
        )}
        <div className="onb-set">
          <p className="onb-row-t">You are set</p>
          <p className="onb-row-s">Tutorials has five short lessons when you want more</p>
        </div>
      </div>
      <button type="button" className="sr-only" onClick={onDone}>
        Finish
      </button>
    </>
  );
}
