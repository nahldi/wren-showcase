                                                                                        
  
                                                                                             
                                                                                                 
                                                                                               
                                                                             
  
                                                                                                   
                                                                                              
                                                                                         
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Mic } from 'lucide-react';
import { cx } from './cx';
import { useFloating } from './float';

export type SpeechValue = { stt: string; whisperModel: string };

type SpeechOption = { id: string; stt: string; whisperModel?: string; name: string; where: string; size?: string; key?: string; keyName?: string };

export const SPEECH_OPTIONS: SpeechOption[] = [
  { id: 'base', stt: 'whisper-local', whisperModel: 'onnx-community/whisper-base', name: 'Whisper Base', where: 'On this PC, private, live words while you talk', size: '145 MB' },
  { id: 'tiny', stt: 'whisper-local', whisperModel: 'onnx-community/whisper-tiny', name: 'Whisper Tiny', where: 'On this PC, quickest, less accurate', size: '75 MB' },
  { id: 'small', stt: 'whisper-local', whisperModel: 'onnx-community/whisper-small', name: 'Whisper Small', where: 'On this PC, most accurate, slower', size: '480 MB' },
  { id: 'groq', stt: 'groq', name: 'Groq Whisper', where: 'Online, free and fast, no live words', key: 'groq_key', keyName: 'Groq' },
  { id: 'openai', stt: 'openai', name: 'OpenAI transcription', where: 'Online, billed to your key, no live words', key: 'openai_key', keyName: 'OpenAI' },
];

                                                                                            
export function speechOptionOf(v: SpeechValue): SpeechOption {
  if (v.stt !== 'whisper-local') return SPEECH_OPTIONS.find((o) => o.stt === v.stt) ?? SPEECH_OPTIONS[0];
  return SPEECH_OPTIONS.find((o) => o.stt === 'whisper-local' && o.whisperModel === v.whisperModel) ?? SPEECH_OPTIONS[0];
}

export type SpeechPickerProps = {
  value: SpeechValue;
  onChange: (next: SpeechValue) => void;
                                                                                                 
  keys: string[];
  localOnly?: boolean;
  defaultOpen?: boolean;
  disabled?: boolean;
  className?: string;
                                                                                             
                                                                  
  layout?: 'inline' | 'popover';
};

export function SpeechPicker({ value, onChange, keys, localOnly, defaultOpen = false, disabled, className, layout = 'inline' }: SpeechPickerProps) {
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const current = localOnly && value.stt !== 'whisper-local' ? SPEECH_OPTIONS[0] : speechOptionOf(value);
  const options = SPEECH_OPTIONS.filter((o) => !localOnly || o.stt === 'whisper-local');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const floating = layout === 'popover';
  useFloating(open && floating, triggerRef, listRef, { width: 'anchor', listRef, listMax: 320, minList: 160, onScrollAway: () => setOpen(false) });
  useEffect(() => {
    if (!open || !floating) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open, floating]);
                                                                                                  
                                                          
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(t);
  }, [open]);
  const shut = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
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
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <Mic size={16} strokeWidth={1.5} className="text-ink-3 flex-none" aria-hidden />
        <span className="mp-field-text">
          <span className="mp-field-name">{current.name}</span>
          <span className="mp-field-sub">{current.where}</span>
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className={cx('mp-chev', open && 'mp-chev-open')} aria-hidden />
      </button>
      {open && (
        <div
          ref={listRef}
          id={`${uid}-list`}
          role="listbox"
          aria-label="Speech to text"
          className={cx('vp-list', floating && 'vp-pop')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              shut();
              return;
            }
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('.vp-choose:not(:disabled)') ?? []);
            const at = rows.indexOf(document.activeElement as HTMLButtonElement);
            rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus({ preventScroll: true });
            e.preventDefault();
          }}
        >
          {options.map((o) => {
            const selected = o.id === current.id;
            const missing = !!o.key && !keys.includes(o.key);
            return (
              <div key={o.id} className={cx('vp-row', selected && 'vp-row-on')}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="vp-choose"
                  disabled={missing}
                  onClick={() => {
                    onChange({ stt: o.stt, whisperModel: o.whisperModel ?? value.whisperModel });
                    shut();
                  }}
                >
                  <span className="vp-check" aria-hidden>{selected && <Check size={14} strokeWidth={2} />}</span>
                  <span className="vp-text">
                    <span className="vp-name">{o.name}</span>
                    <span className="vp-where">{missing ? `Needs a ${o.keyName} key, added on the Models page` : o.where}</span>
                  </span>
                </button>
                {o.size && <span className="vp-size">{o.size}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
