                                                                                                                   
                                                                                                                     
                                                                                                      
                                                                                                    
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cx } from './cx';
import { revealInList, useFloating } from './float';

export type SelectOption = { value: string; label: string; disabled?: boolean; hint?: string };

                                                 

function useTypeahead(options: SelectOption[], onMatch: (index: number) => void) {
  const buf = useRef('');
  const timer = useRef(0);
  return useCallback(
    (key: string, from: number) => {
      if (key.length !== 1 || key === ' ') return false;
      clearTimeout(timer.current);
      buf.current += key.toLowerCase();
      timer.current = window.setTimeout(() => (buf.current = ''), 500);
      const q = buf.current;
      const n = options.length;
                                                                                                
      const start = q.length === 1 ? from + 1 : from;
      for (let i = 0; i < n; i++) {
        const idx = (start + i) % n;
        const o = options[idx];
        if (!o.disabled && o.label.toLowerCase().startsWith(q)) {
          onMatch(idx);
          return true;
        }
      }
      return true;
    },
    [options, onMatch],
  );
}

function nextEnabled(options: SelectOption[], from: number, dir: 1 | -1): number {
  const n = options.length;
  if (!n) return -1;
  let i = from;
  for (let k = 0; k < n; k++) {
    i = (i + dir + n) % n;
    if (!options[i].disabled) return i;
  }
  return from;
}

function edgeEnabled(options: SelectOption[], end: boolean): number {
  if (!options.length) return -1;
  if (end) {
    for (let i = options.length - 1; i >= 0; i--) if (!options[i].disabled) return i;
  } else {
    for (let i = 0; i < options.length; i++) if (!options[i].disabled) return i;
  }
  return -1;
}

                                                    

                                                                                                                   
                                                                                                                 
export function Listbox({ value, onChange, options, label, empty, className, maxHeight = 240, id }: { value: string; onChange: (v: string) => void; options: SelectOption[]; label?: string; empty?: ReactNode; className?: string; maxHeight?: number; id?: string }) {
  const auto = useId();
  const lid = id ?? auto;
  const selected = options.findIndex((o) => o.value === value);
  const [active, setActive] = useState(selected >= 0 ? selected : edgeEnabled(options, false));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected >= 0) setActive(selected);
  }, [selected]);
                                                                                              
                                                             
  useEffect(() => {
    revealInList(box.current, box.current?.querySelector<HTMLElement>(`[data-index="${active}"]`) ?? null);
  }, [active]);
  const typeahead = useTypeahead(options, setActive);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => nextEnabled(options, a, 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => nextEnabled(options, a, -1));
        return;
      case 'Home':
        e.preventDefault();
        setActive(edgeEnabled(options, false));
        return;
      case 'End':
        e.preventDefault();
        setActive(edgeEnabled(options, true));
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (options[active] && !options[active].disabled) onChange(options[active].value);
        return;
    }
    if (typeahead(e.key, active)) e.preventDefault();
  };
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && (
        <div id={`${lid}-l`} className="t-xs text-ink-2">
          {label}
        </div>
      )}
      <div ref={box} id={lid} role="listbox" tabIndex={0} aria-labelledby={label ? `${lid}-l` : undefined} aria-activedescendant={active >= 0 ? `${lid}-o${active}` : undefined} className="listbox listbox-inline" style={{ maxHeight }} onKeyDown={onKey}>
        {options.length === 0 && <div className="t-xs font-normal text-ink-3 px-2 py-1.5">{empty ?? 'Nothing to pick'}</div>}
        {options.map((o, i) => (
          <OptionRow key={o.value} id={`${lid}-o${i}`} index={i} option={o} selected={o.value === value} active={i === active} onHover={() => setActive(i)} onPick={() => !o.disabled && onChange(o.value)} />
        ))}
      </div>
    </div>
  );
}

function OptionRow({ id, index, option, selected, active, onHover, onPick }: { id: string; index: number; option: SelectOption; selected: boolean; active: boolean; onHover: () => void; onPick: () => void }) {
  return (
    <div
      id={id}
      role="option"
      data-index={index}
      aria-selected={selected}
      aria-disabled={option.disabled || undefined}
      className={cx('option', active && 'option-active', selected && 'option-selected', option.disabled && 'option-disabled')}
      onMouseEnter={onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
    >
      <span className="w-3.5 flex-none grid place-items-center">{selected && <Check size={13} />}</span>
      <span className="flex-1 truncate">{option.label}</span>
      {option.hint && <span className="t-xs font-normal text-ink-3 truncate max-w-[40%]">{option.hint}</span>}
    </div>
  );
}

                                                                    

                                                                                                               
                                                                                                            
                                                                                                                    
                                                                                         
export type SelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label?: string;
  placeholder?: string;
  size?: 'md' | 'sm';
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
                                                          
  rows?: number;
};
export function Select({ value, onChange, options, label, placeholder, size = 'md', disabled, className, id, name, rows = 7, ...rest }: SelectProps) {
  const auto = useId();
  const sid = id ?? auto;
  const [open, setOpen] = useState(false);
  const selected = options.findIndex((o) => o.value === value);
  const [active, setActive] = useState(selected >= 0 ? selected : edgeEnabled(options, false));
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current = selected >= 0 ? options[selected] : undefined;
  const rowH = size === 'sm' ? 28 : 32;

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  }, []);
  const pick = useCallback(
    (i: number) => {
      const o = options[i];
      if (!o || o.disabled) return;
      onChange(o.value);
      close();
    },
    [options, onChange, close],
  );
  const show = useCallback(() => {
    if (disabled) return;
    setActive(selected >= 0 ? selected : edgeEnabled(options, false));
    setOpen(true);
  }, [disabled, selected, options]);

                                                                                               
                                                                                                
                                                                                                  
                                     
  const listMax = rows * rowH + 8;
  useFloating(open, trigger, menu, { width: 'anchor', listRef: menu, listMax, minList: Math.min(rows, 4) * rowH + 8, gap: 4, onScrollAway: () => close(false) }, [options.length]);

  useEffect(() => {
    if (!open) return;
    revealInList(menu.current, menu.current?.querySelector<HTMLElement>(`[data-index="${active}"]`) ?? null);
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false);
    };
    const onFocus = (e: FocusEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('focusin', onFocus);
    };
  }, [open, close]);

  const typeahead = useTypeahead(options, (i) => {
    setActive(i);
    if (!open) pick(i);
  });

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) return show();
        setActive((a) => nextEnabled(options, a, 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) return show();
        setActive((a) => nextEnabled(options, a, -1));
        return;
      case 'Home':
        if (!open) return;
        e.preventDefault();
        setActive(edgeEnabled(options, false));
        return;
      case 'End':
        if (!open) return;
        e.preventDefault();
        setActive(edgeEnabled(options, true));
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!open) return show();
        pick(active);
        return;
      case 'Escape':
        if (!open) return;
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      case 'Tab':
        if (open) close(false);
        return;
    }
    if (typeahead(e.key, active)) e.preventDefault();
  };

  const listId = `${sid}-list`;
  const box = (
    <div ref={wrap} className={cx('relative', !label && className)}>
      <button
        ref={trigger}
        id={sid}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-o${active}` : undefined}
        aria-label={rest['aria-label']}
        aria-labelledby={label ? `${sid}-l` : undefined}
        disabled={disabled}
        className={cx('input select-trigger', size === 'sm' && '!h-7 !text-xs', open && 'select-open')}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
      >
        <span className={cx('flex-1 truncate text-left', !current && 'text-ink-3')}>{current?.label ?? placeholder ?? 'Choose'}</span>
        <ChevronDown size={size === 'sm' ? 13 : 15} className={cx('flex-none text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      {open && (
        <div ref={menu} id={listId} role="listbox" aria-labelledby={label ? `${sid}-l` : undefined} className="listbox listbox-menu">
          {options.length === 0 && <div className="t-xs font-normal text-ink-3 px-2 py-1.5">Nothing to pick</div>}
          {options.map((o, i) => (
            <OptionRow key={o.value} id={`${listId}-o${i}`} index={i} option={o} selected={o.value === value} active={i === active} onHover={() => setActive(i)} onPick={() => pick(i)} />
          ))}
        </div>
      )}
    </div>
  );
  if (!label) return box;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label id={`${sid}-l`} htmlFor={sid} className="t-xs text-ink-2">
        {label}
      </label>
      {box}
    </div>
  );
}

                                                                                                          
export function useOptions(values: readonly string[], labelOf: (v: string) => string = (v) => v): SelectOption[] {
  return useMemo(() => values.map((v) => ({ value: v, label: labelOf(v) })), [values, labelOf]);
}
