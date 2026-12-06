                                                                                                                                                                                                                                               
  
                                                                                                                                                                                                















import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AudioLines, Check, ChevronDown, Loader2, Play, RotateCw } from 'lucide-react';
import { cx } from './cx';
import { revealInList, useFloating } from './float';
import { Listbox } from './select';
import type { LocalFetchState, VoiceOpt } from '../../shared/brain/voices';
import type { OutputList } from '../../shared/brain/speech';
import { byLanguage, sampleLine } from '../../shared/brain/voicelang';

export type VoiceSource = {
  list(): Promise<VoiceOpt[]>;
                                                                              
                                                                                 
  automatic(): Promise<string>;
  preview(id: string, line?: string): Promise<unknown>;
  fetchState(): LocalFetchState;
  onFetch(fn: (s: LocalFetchState) => void): () => void;
  fetchNow(): Promise<void>;
};

export type VoicePickerProps = {
  source: VoiceSource;
                                                         
  value: string;
  onChange: (id: string) => void;
                                     
  label?: string;
                                                                                          
  maxHeight?: number;
  defaultOpen?: boolean;
  disabled?: boolean;
  className?: string;
                                                                                               
                                                                                               
                                                        
  layout?: 'inline' | 'popover';
};

                                                                                                
                                                                             
export const previewLine = (v: Pick<VoiceOpt, 'lang'> | undefined): string => sampleLine(v?.lang);

                                                                                                 
                               
const noSound = (needs: string | undefined) => !!needs && /no sound/i.test(needs);

                                                                                                   
export function voiceName(v: Pick<VoiceOpt, 'label'> | undefined): string {
  if (!v) return '';
  return v.label.replace(/\s+-\s+(local neural|Windows (natural|basic)|ElevenLabs|Gemini|OpenAI)$/i, '').trim();
}

                                                            
export function voiceWhere(v: Pick<VoiceOpt, 'engine' | 'realistic'>): string {
  switch (v.engine) {
    case 'kokoro':
      return 'Natural, on this PC';
    case 'phonon':
      return 'Natural, on this PC, no GPU needed';
    case 'eleven':
      return 'ElevenLabs, billed to your key';
    case 'gemini':
      return 'Gemini, free tier';
    case 'openai':
      return 'OpenAI, billed to your key';
    default:
      return v.realistic ? 'Windows natural voice' : 'Windows voice, sounds synthetic';
  }
}

                                                                                                
                                                                      
export type VoiceGroup<T> = { key: string; where: string; title: string; items: T[]; lead: boolean };

   
                                                                                        
                                                                                                  
                                                                                               
                                                                                             
                                                                                           
                                                                                                
                                       
   
export function languageGroups<T extends { lang?: string }>(groups: readonly { key: string; title: string; items: T[] }[]): VoiceGroup<T>[] {
  return groups.flatMap((g) => {
    const runs = g.key === 'online' ? [] : byLanguage(g.items);
    if (runs.length <= 1) return [{ key: g.key, where: g.key, title: g.title, items: g.items, lead: true }];
    return runs.map((r, i) => ({ key: `${g.key}-${r.lang}`, where: g.key, title: `${g.title}, ${r.name}`, items: r.items, lead: i === 0 }));
  });
}

                                                                                   
                                                                                                
                                                                              
export function automaticWords(list: VoiceOpt[], fetch: LocalFetchState, auto: string | null): string {
  if (auto == null) return 'Finding the best voice';
  if (!auto.startsWith('system:')) {
    const v = list.find((x) => x.id === auto);
    return `${v ? voiceName(v) : auto.replace(/^[a-z]+:/, '')}, the best voice ready`;
  }
  if (fetch.state === 'downloading') return `Windows voice until ${fetch.voice === 'phonon' ? 'Hadley' : 'Heart'} is downloaded`;
  return 'Windows voice for now';
}

                                                                                  
                                                                                               
const fetchSecondVoice = async () => (await import('../../shared/brain/voices')).fetchPhonon();
                                                                                            
export const SECOND_MB = 65;

                                                                                     
export function fetchWords(f: LocalFetchState): string | null {
  switch (f.state) {
    case 'downloading':
      return `Getting the natural voice${f.pct != null ? `, ${f.pct}%` : ''} of ${f.mb} MB`;
    case 'waiting':
      return f.detail ?? 'Waiting to download the natural voice';
    case 'failed':
      return f.detail ?? 'The natural voice did not download';
    default:
      return null;
  }
}

export function VoicePicker({ source, value, onChange, label = 'Voices', maxHeight = 280, defaultOpen = false, disabled, className, layout = 'inline' }: VoicePickerProps) {
  const src = useRef(source);
  src.current = source;
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [list, setList] = useState<VoiceOpt[] | null>(null);
  const [auto, setAuto] = useState<string | null>(null);
  const [fetch, setFetch] = useState<LocalFetchState>(() => source.fetchState());
  const [playing, setPlaying] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const floating = layout === 'popover';
                                                                                            
  useFloating(open && floating, triggerRef, listRef, { width: 'anchor', listRef, listMax: maxHeight, minList: 160, onScrollAway: () => setOpen(false) }, [list === null]);
  useEffect(() => {
    if (!open || !floating) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open, floating]);

                                                                                               
                            
  const reload = () => {
    src.current.list().then(setList, () => setList([]));
    src.current.automatic().then(setAuto, () => setAuto(null));
  };
  useEffect(reload, []);
                                                                                               
  useEffect(() => src.current.onFetch((s) => {
    setFetch(s);
    if (s.state === 'ready') reload();
  }), []);

                                                                                                                                                                              

  const groups = useMemo(() => {
    const all = list ?? [];
    const local = all.filter((v) => v.local);
    const natural = local.filter((v) => v.engine === 'kokoro').sort((a, b) => Number(b.id === 'kokoro:af_heart') - Number(a.id === 'kokoro:af_heart'));
                                                                                                 
                                                                          
    const second = local.filter((v) => v.engine === 'phonon');
    const others = local.filter((v) => v.engine !== 'kokoro' && v.engine !== 'phonon');
    const waiting = natural.length > 0 && natural.every((v) => v.needs);
    const secondWaiting = second.length > 0 && second.every((v) => v.needs);
    return {
                                                                                  
      dead: natural.some((v) => noSound(v.needs)),
      waiting: waiting ? natural.length : 0,
      second: secondWaiting ? { count: second.length, lead: voiceName(second[0]).replace(/\s*\(.*$/, ''), dead: second.some((v) => noSound(v.needs)) } : null,
      list: languageGroups(
        [
          { key: 'here', title: 'On this PC', items: [...(secondWaiting ? [] : second), ...(waiting ? [] : natural), ...others] },
          { key: 'online', title: 'Online', items: all.filter((v) => !v.local) },
        ].filter((g) => g.items.length || (g.key === 'here' && (waiting || secondWaiting))),
      ),
    };
  }, [list]);

  const chosen = value ? list?.find((v) => v.id === value) : undefined;
  const title = value === '' ? 'Automatic' : chosen ? voiceName(chosen) : value.replace(/^[a-z]+:/, '');
  const sub = value === '' ? automaticWords(list ?? [], fetch, auto) : chosen ? voiceWhere(chosen) : 'Not available on this PC right now';
  const status = fetchWords(fetch);

  const preview = async (id: string) => {
    setProblem(null);
    setPlaying(id);
    try {
      await src.current.preview(id, previewLine(list?.find((v) => v.id === id)));
    } catch (e) {
      setProblem({ id, text: String((e as Error)?.message ?? e).slice(0, 140) });
    } finally {
      setPlaying((p) => (p === id ? null : p));
    }
  };

                                                                                         
  const shut = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  const pick = (id: string) => {
    onChange(id);
    shut();
  };

                                                               
  const onListKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      shut();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('.vp-choose:not(:disabled)') ?? []);
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
    next?.focus({ preventScroll: true });
    revealInList(listRef.current, next ?? null);
    e.preventDefault();
  };

                                                                                               
                                                                                               
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      const on = listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      on?.focus({ preventScroll: true });
      revealInList(listRef.current, on ?? null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const row = (v: { id: string; name: string; where: string; needs?: string }) => {
    const selected = v.id === value;
    return (
      <div key={v.id || 'auto'} className={cx('vp-row', selected && 'vp-row-on')}>
        <button
          type="button"
          role="option"
          aria-selected={selected}
          className="vp-choose"
          disabled={!!v.needs && v.id !== ''}
          title={v.needs}
          onClick={() => pick(v.id)}
        >
          <span className="vp-check" aria-hidden>{selected && <Check size={14} strokeWidth={2} />}</span>
          <span className="vp-text">
            <span className="vp-name">{v.name}</span>
            <span className={cx('vp-where', problem?.id === v.id && 'vp-where-bad')}>
              {problem?.id === v.id ? problem.text : v.needs ? (noSound(v.needs) ? 'Gives no sound on this PC' : fetch.state === 'downloading' && v.id.startsWith(fetch.voice === 'phonon' ? 'phonon:' : 'kokoro:') ? 'Downloading now' : 'Not downloaded yet') : v.where}
            </span>
          </span>
        </button>
        {v.id !== '' && (
          <button
            type="button"
            className="vp-play"
            aria-label={`Hear ${v.name}`}
            title={v.needs ? 'Hear it once it is downloaded' : `Hear ${v.name}`}
            disabled={!!v.needs || (playing !== null && playing !== v.id)}
            onClick={() => void preview(v.id)}
          >
            {playing === v.id ? <Loader2 size={14} className="vp-spin" aria-hidden /> : <Play size={14} strokeWidth={1.5} aria-hidden />}
          </button>
        )}
      </div>
    );
  };

  return (
    <div ref={rootRef} className={cx('vp', className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cx('mp-field', open && 'mp-field-open')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-list`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <AudioLines size={16} strokeWidth={1.5} className="text-ink-3 flex-none" aria-hidden />
        <span className="mp-field-text">
          <span className="mp-field-name">{title}</span>
          <span className="mp-field-sub">{sub}</span>
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className={cx('mp-chev', open && 'mp-chev-open')} aria-hidden />
      </button>

      {status && (
        <div className={cx('vp-status', fetch.state === 'failed' && 'vp-status-bad')} role="status">
          <span className="vp-status-text">{status}</span>
          {fetch.state === 'downloading' && (
            <span className="vp-bar" aria-hidden>
              <span className="vp-bar-fill" style={{ transform: `scaleX(${(fetch.pct ?? 0) / 100})` }} />
            </span>
          )}
          {fetch.state === 'failed' && (
            <button type="button" className="vp-retry" onClick={() => void src.current.fetchNow()}>
              <RotateCw size={12} strokeWidth={1.5} aria-hidden />
              Try again
            </button>
          )}
        </div>
      )}

      {open && (
        <div ref={listRef} id={`${uid}-list`} role="listbox" aria-label={label} className={cx('vp-list', floating && 'vp-pop')} style={floating ? undefined : { maxHeight }} onKeyDown={onListKey}>
          {row({ id: '', name: 'Automatic', where: automaticWords(list ?? [], fetch, auto) })}
          {list === null && <div className="vp-empty">Finding voices</div>}
          {groups.list.map((g) => (
            <div key={g.key} role="group" aria-label={g.title} className="vp-group">
              <div className="vp-group-title">{g.title}</div>
              {g.where === 'here' && g.lead && groups.second && (
                <div className="vp-row">
                  <button type="button" role="option" aria-selected={false} className="vp-choose" disabled>
                    <span className="vp-check" aria-hidden />
                    <span className="vp-text">
                      <span className="vp-name">{groups.second.lead} and {groups.second.count - 1} more natural voices</span>
                      <span className="vp-where">
                        {groups.second.dead
                          ? 'They give no sound on this PC'
                          : fetch.state === 'downloading' && fetch.voice === 'phonon'
                            ? 'Downloading now'
                            : `A newer voice model, no GPU needed. Not downloaded yet, ${SECOND_MB} MB once`}
                      </span>
                    </span>
                  </button>
                  {!(fetch.state === 'downloading' && fetch.voice === 'phonon') && !groups.second.dead && (
                    <button type="button" className="vp-retry vp-get" onClick={() => void fetchSecondVoice()}>
                      Download
                    </button>
                  )}
                </div>
              )}
              {g.where === 'here' && g.lead && groups.waiting > 0 && (
                <div className="vp-row">
                  <button type="button" role="option" aria-selected={false} className="vp-choose" disabled>
                    <span className="vp-check" aria-hidden />
                    <span className="vp-text">
                      <span className="vp-name">Heart and {groups.waiting - 1} more natural voices</span>
                      <span className="vp-where">{groups.dead ? 'They give no sound on this PC. Voice, More options can try them again' : fetch.state === 'downloading' ? 'Downloading now, Automatic uses Heart when it lands' : `Not downloaded yet, ${fetch.mb} MB once`}</span>
                    </span>
                  </button>
                  {fetch.state !== 'downloading' && !groups.dead && (
                    <button type="button" className="vp-retry vp-get" onClick={() => void src.current.fetchNow()}>
                      Download
                    </button>
                  )}
                </div>
              )}
              {g.items.map((v) => row({ id: v.id, name: voiceName(v), where: voiceWhere(v), needs: v.needs }))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

                                                                                                                                                                                                   






















const speechModule = () => import('../../shared/brain/speech');

                                                              
export function speakerWords(value: string, list: Pick<OutputList, 'hidden' | 'devices' | 'defaultLabel'> | null): string {
  if (!value) return list?.defaultLabel ? `Same as Windows: ${list.defaultLabel}` : 'Same as Windows';
  const found = list?.devices.find((d) => d.id === value);
  if (found) return found.label;
                                                                                           
  return list && !list.hidden && list.devices.length > 0 ? 'Not plugged in, so Windows default' : 'A chosen device';
}

                                                                                             
                                                                                    
export function speakerNote(value: string, list: Pick<OutputList, 'able' | 'hidden' | 'devices'> | null, follows: boolean): string {
  if (list && !list.able) return 'This Windows web runtime cannot send sound to a chosen device, so Wren plays on the Windows default.';
  if (value && list && !list.hidden && list.devices.length > 0 && !list.devices.some((d) => d.id === value)) return 'The device you chose is not plugged in, so Wren is using the Windows default until it is back.';
  if (value && !follows) return 'A Windows voice always plays on the Windows default. A natural voice plays on the device chosen here.';
  if (list && !list.hidden && list.devices.length === 0) return 'No output device found';
  return '';
}

export type SpeakerRowProps = {
                                                                            
  value: string;
  onChange: (id: string) => void;
                                                                                               
  voice?: string;
};

export function SpeakerRow({ value, onChange, voice = '' }: SpeakerRowProps) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<OutputList | null>(null);
  const [asking, setAsking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [follows, setFollows] = useState(true);
                                                                              
  const [problem, setProblem] = useState('');
  const rowRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);
  useFloating(open, triggerRef, menuRef, { prefer: 'down', width: 'anchor', listMax: 160, minList: 96, onScrollAway: () => close(false) });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
                                                                                                
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, close]);

  const read = useCallback(async () => {
    try {
      const next = await (await speechModule()).listOutputs();
      if (alive.current) setList(next);
    } catch {
      if (alive.current) setList({ able: true, hidden: true, devices: [], defaultLabel: '' });
    }
  }, []);
  useEffect(() => {
    void read();
    const md = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    md?.addEventListener?.('devicechange', read);
    return () => md?.removeEventListener?.('devicechange', read);
  }, [read]);

  useEffect(() => {
    let on = true;
    void speechModule()
      .then((m) => m.voiceFollowsOutput(voice))
      .then((f) => on && setFollows(f))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [voice]);

  const reveal = async () => {
    setAsking(true);
    setProblem('');
    let failed = '';
    try {
      await (await speechModule()).revealOutputs();
    } catch {
                                                                                    
      failed = 'Windows did not allow it, so the devices stay unnamed';
    }
    await read();
    if (!alive.current) return;
    if (failed) setProblem(failed);
    setAsking(false);
  };

  const test = async (id: string) => {
    setTesting(true);
    setProblem('');
    try {
      await (await speechModule()).testOutput(id);
    } catch (e) {
      if (alive.current) setProblem(String((e as Error)?.message ?? e).slice(0, 140));
    } finally {
      if (alive.current) setTesting(false);
    }
  };

  const options = [
    { value: '', label: 'Same as Windows', hint: list?.defaultLabel || undefined },
    ...(list?.devices ?? []).map((d) => ({ value: d.id, label: d.label })),
    ...(value && list && !list.devices.some((d) => d.id === value) ? [{ value, label: 'The device chosen before' }] : []),
  ];
  const note = problem || speakerNote(value, list, follows);

  return (
    <div ref={rowRef} className="qs-row qs-row-stack">
      <button ref={triggerRef} type="button" className="qs-disclose" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((v) => !v)}>
        <span className="qs-row-t">Speakers</span>
        <span className="qs-row-v">{speakerWords(value, list)}</span>
        <ChevronDown size={16} strokeWidth={1.5} className="qs-chev" aria-hidden />
      </button>
      {open && (
        <div ref={menuRef} className="qs-pop">
          {list?.able !== false && (
            <Listbox
              label="Speakers"
              value={value}
              options={options}
              maxHeight={160}
              onChange={(v) => {
                onChange(v);
                close(true);
                                                                                         
                void test(v);
              }}
            />
          )}
          {list?.able !== false && (
            <button type="button" className="qs-reveal" onClick={() => void test(value)} disabled={testing}>
              {testing ? 'Playing' : 'Play a test sound'}
            </button>
          )}
          {list?.hidden && list.able && (
            <button type="button" className="qs-reveal" onClick={() => void reveal()} disabled={asking}>
              {asking ? 'Asking Windows' : 'Show all my speakers'}
            </button>
          )}
        </div>
      )}
      {                                                                                         
                                                                                                
                                                                                                  }
      {note && (
        <p className="qs-note" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
