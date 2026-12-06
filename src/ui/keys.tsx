import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { cx } from './cx';

                                                                                                                                 
                                                                 
export const keyLabel: Record<string, string> = {
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Shift',
  win: 'Win',
  space: 'Space',
  enter: 'Enter',
  esc: 'Esc',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  home: 'Home',
  end: 'End',
  pageup: 'PgUp',
  pagedown: 'PgDn',
  capslock: 'Caps',
  printscreen: 'PrtSc',
};

const MODS = ['ctrl', 'alt', 'shift', 'win'];

                                                                               
export function keyName(e: KeyboardEvent | ReactKeyboardEvent): string | null {
  switch (e.key) {
    case 'Control':
      return 'ctrl';
    case 'Alt':
    case 'AltGraph':
      return 'alt';
    case 'Shift':
      return 'shift';
    case 'Meta':
    case 'OS':
      return 'win';
    case 'Escape':
      return 'esc';
    case ' ':
      return 'space';
    case 'Enter':
      return 'enter';
    case 'Tab':
      return 'tab';
    case 'Backspace':
      return 'backspace';
    case 'Delete':
      return 'delete';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'Home':
    case 'End':
    case 'PageUp':
    case 'PageDown':
    case 'CapsLock':
    case 'PrintScreen':
      return e.key.toLowerCase();
  }
  const code = e.code;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code.toLowerCase();
  if (/^Numpad[0-9]$/.test(code)) return 'num' + code.slice(6);
  const punct: Record<string, string> = { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`' };
  return punct[code] ?? null;
}

                                                                       
export function normalizeChord(keys: string[]): string[] {
  const set = Array.from(new Set(keys));
  const mods = MODS.filter((m) => set.includes(m));
  const rest = set.filter((k) => !MODS.includes(k)).sort();
  return [...mods, ...rest];
}

                                                                                                                   
export function Keycaps({ keys, suffix, className }: { keys: string[]; suffix?: string; className?: string }) {
  if (!keys.length) return <span className={cx('t-xs text-ink-3', className)}>Not set</span>;
  return (
    <span className={cx('inline-flex items-center gap-1', className)}>
      {keys.map((k, i) => (
        <span key={k} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-ink-3 text-[11px]">+</span>}
          <kbd className="keycap">{keyLabel[k] ?? (k.length === 1 ? k.toUpperCase() : k.toUpperCase())}</kbd>
        </span>
      ))}
      {suffix && <span className="t-xs text-ink-3 ml-1">{suffix}</span>}
    </span>
  );
}

                                                                         
  
                                                                                                                      
                                                                                                                    
                                                                                                             
export type ChordMode = 'hold' | 'press' | 'tap';

                                                                                                          
export function tapWords(taps: number): string {
  return taps <= 1 ? 'tap' : taps === 2 ? 'tap twice' : `tap ${taps} times`;
}

function gestureWord(mode: ChordMode, taps: number): string | undefined {
  if (mode === 'hold') return 'hold';
  if (mode === 'tap') return tapWords(taps);
  return undefined;
}

                                                                                                                   
                                                                                                                
  
                                                                                                               
                                                                                                                  
                                                                                                                      
                                                                                                                 
                                                                      
export type KeyChordProps = { value: string[]; onChange: (keys: string[]) => void; mode?: ChordMode; taps?: number; conflict?: string; disabled?: boolean; className?: string; label?: string };
export function KeyChord({ value, onChange, mode = 'press', taps = 2, conflict, disabled, className, label }: KeyChordProps) {
  const [listening, setListening] = useState(false);
  const btnId = useId();
  const [draft, setDraft] = useState<string[]>([]);
  const down = useRef(new Set<string>());
  const seen = useRef<string[]>([]);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!listening) return;
    const stop = () => {
      setListening(false);
      down.current.clear();
      seen.current = [];
      setDraft([]);
    };
    const onDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.key === 'Escape' && !seen.current.length) return stop();
      if ((e.key === 'Backspace' || e.key === 'Delete') && !seen.current.length) {
        onChange([]);
        return stop();
      }
      const k = keyName(e);
      if (!k) return;
      down.current.add(k);
      if (!seen.current.includes(k)) seen.current.push(k);
      setDraft(normalizeChord(seen.current));
                                                             
      if (mode === 'press' && !MODS.includes(k)) {
        onChange(normalizeChord(seen.current));
        stop();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      e.preventDefault();
      const k = keyName(e);
      if (k) down.current.delete(k);
      if (down.current.size === 0 && seen.current.length) {
        onChange(normalizeChord(seen.current));
        stop();
      }
    };
    const onBlur = () => stop();
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [listening, mode, onChange]);

  const gesture = gestureWord(mode, taps);
                                                                                                              
  const spoken = value.length ? `${value.join(' + ')}${gesture ? `, ${gesture}` : ''}` : 'not set';
  const prompt = mode === 'hold' ? 'Hold the keys, then let go' : mode === 'tap' ? 'Press the keys you want to tap, then let go' : 'Press the keys';

                                                                                               
                                                                                                  
                                                                                                 
                                                                                                  
                                      
  return (
    <div className={cx('relative flex flex-col items-end gap-1', className)}>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-label={label ? `${label}: ${spoken}. Click to change.` : undefined}
        aria-describedby={listening ? `${btnId}-hint` : undefined}
        className={cx('inline-flex items-center gap-2 h-8 px-2 rounded-sm transition-colors', listening ? 'bg-accent-soft ring-1 ring-accent' : 'hairline hover:bg-surface-2')}
        onClick={() => !listening && setListening(true)}
      >
        {listening ? (
          draft.length ? (
            <Keycaps keys={draft} suffix={mode === 'press' ? '' : 'release to save'} />
          ) : (
            <>
              <span className="opacity-40 inline-flex">
                <Keycaps keys={value} suffix={gesture} />
              </span>
              <span className="w-3 h-3 grid place-items-center flex-none" aria-hidden>
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              </span>
            </>
          )
        ) : (
          <>
            <Keycaps keys={value} suffix={gesture} />
            {                                                                                     
                                                                                                   
                                                                                                  
                                                                                                   
                                                                                                 
                                                                                                   
                                                     }
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-ink-3" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </>
        )}
      </button>
      {listening && (
        <span id={`${btnId}-hint`} role="status" className="keychord-hint">
          <span className="text-ink">{prompt}</span>
          <span className="text-ink-3">Esc cancels, Backspace clears</span>
        </span>
      )}
      {conflict && <span className="t-xs font-normal text-attention">{conflict}</span>}
    </div>
  );
}
