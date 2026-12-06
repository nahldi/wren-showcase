                                                                                                                               













import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { cx } from './cx';
import { useFloating } from './float';
import { flightTrace } from '../overlay/flighttrace';
import { ProviderLogo } from './models';
import { describeModel, describeModels, EFFORT_ORDER, effortWord, isShownOn, pickerKey } from '../../shared/providers/catalog';
import type { ModelChoice, ModelPick, ModelSource, PickerEffort } from './modelpicker';

                                                                                            
                                                                                       
const ROUTES = ['claude-plan', 'chatgpt-plan', 'anthropic-key', 'openai-key'] as const;
const ROUTE_TAG: Record<string, string> = { 'claude-plan': 'Claude plan', 'chatgpt-plan': 'ChatGPT plan', 'anthropic-key': 'API key', 'openai-key': 'API key' };
                                                                                 
const SHORT: Record<string, string> = { none: 'Off', low: 'Low', medium: 'Med', high: 'High', xhigh: 'X-high', max: 'Max', ultra: 'Ultra' };
                                                                                           
const LEAVE_MS = 450;
const ROW_H = 34;
const ROWS_SHOWN = 7;

type Row = { route: string; id: string; name: string };

                                                                                               
let lastRows: { key: string; rows: Row[] } | null = null;

                                                                                                  
                                                        
function mergeRows(per: (Row[] | undefined)[], value: ModelChoice | null): Row[] {
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const r of per.flatMap((x) => x ?? [])) {
    const k = pickerKey(r.id) ?? r.id.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  if (value?.provider && value.model && !out.some((r) => r.route === value.provider && r.id === value.model)) {
    out.unshift({ route: value.provider, id: value.model, name: describeModel(value.provider, value.model).name });
  }
  return out;
}

   
                                                                                             
                                                                                                    
                                                                                                 
   
async function buildRows(source: ModelSource, value: ModelChoice | null, onRows: (rows: Row[], done: boolean) => void): Promise<void> {
  const listed = new Set((await source.list()).map((r) => r.id));
  const shown = source.shown?.() ?? null;
  const per: (Row[] | undefined)[] = ROUTES.map(() => undefined);
  let left = ROUTES.length;
  await Promise.all(
    ROUTES.map(async (route, i) => {
      try {
        const h = source.cachedHealth?.(route);
                                                                                               
                                                                   
        const keyRoute = route === 'anthropic-key' || route === 'openai-key';
        if (!listed.has(route) || (h && !h.ok) || (keyRoute && !h?.ok)) per[i] = [];
        else {
          const models = await Promise.resolve(source.models(route)).catch(() => []);
          per[i] = describeModels(route, models)
            .filter((c) => isShownOn(route, c.id, shown))
            .map((c) => ({ route, id: c.id, name: c.name }));
        }
      } catch {
        per[i] = [];
      }
      left -= 1;
      onRows(mergeRows(per, value), left === 0);
    }),
  );
}

export type QuickModelMenuProps = {
  source: ModelSource;
  value: ModelChoice | null;
  onChange: (next: ModelPick) => void | Promise<void>;
                                                                                  
  side?: 'up' | 'down';
                                                        
  label?: string;
                                                               
  onManage?: () => void;
  placeholder?: string;
  disabled?: boolean;
};

export function QuickModelMenu({ source, value, onChange, side = 'up', label = 'Answers', onManage, placeholder = 'Choose a model', disabled }: QuickModelMenuProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [efforts, setEfforts] = useState<{ list: string[]; def?: string } | null>(null);
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef<number | null>(null);

                                                                                    
  const tracedOpen = useRef(false);
  useEffect(() => {
    if (tracedOpen.current === open) return;
    tracedOpen.current = open;
    flightTrace()?.menu(`${label} model`, open);
  }, [open, label]);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
    if (refocus) triggerRef.current?.focus();
  }, []);

                                                                   
  useEffect(() => {
    if (!open) return;
    let live = true;
    const key = JSON.stringify(source.shown?.() ?? null);
    setRows(lastRows?.key === key ? lastRows.rows : mergeRows([], value));
    void buildRows(source, value, (r, done) => {
      if (done) lastRows = { key, rows: r };
                                                                                    
      if (live) setRows((was) => (done || !was || r.length >= was.length ? r : was));
    });
    return () => {
      live = false;
    };
  }, [open, source, value]);

                                                          
  useEffect(() => {
    if (!open || !value?.provider || !value.model) {
      setEfforts(null);
      return;
    }
    let live = true;
    void Promise.resolve(source.efforts(value.provider, value.model))
      .then((e) => {
        if (!live) return;
        const list = [...(e?.list ?? [])].sort((a, b) => EFFORT_ORDER.indexOf(a as PickerEffort) - EFFORT_ORDER.indexOf(b as PickerEffort));
        setEfforts(list.length > 1 ? { list, def: e?.def } : null);
      })
      .catch(() => live && setEfforts(null));
    return () => {
      live = false;
    };
  }, [open, source, value?.provider, value?.model]);

                                                    
  useEffect(() => {
    if (!open || !rows) return;
    const i = rows.findIndex((r) => r.route === value?.provider && r.id === value?.model);
    setActive(i >= 0 ? i : 0);
  }, [open, rows, value?.provider, value?.model]);

  useFloating(open, triggerRef, menuRef, { prefer: side, width: 252, listRef, listMax: ROW_H * ROWS_SHOWN, minList: ROW_H * 3, onScrollAway: () => close() }, [rows?.length, !!efforts]);

                                                                      
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const onBlur = () => close();
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [open, close]);

  const away = () => {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => close(), LEAVE_MS);
  };
  const back = () => {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
  };
  useEffect(() => () => back(), []);

  const pickModel = async (r: Row) => {
    close(true);
    if (r.route === value?.provider && r.id === value?.model) return;
                                                                                              
    const e = await Promise.resolve(source.efforts(r.route, r.id)).catch(() => ({ list: [] as string[] }));
    const keep = value?.effort && e?.list?.includes(value.effort) ? value.effort : null;
    await onChange({ provider: r.route, model: r.id, effort: keep });
  };

  const pickEffort = async (e: string) => {
    if (!value) return;
    close(true);
    await onChange({ provider: value.provider, model: value.model, effort: e === efforts?.def ? null : (e as PickerEffort) });
  };

  const onMenuKey = (e: ReactKeyboardEvent) => {
    if (!rows?.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = rows.length;
      setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : rows.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const r = rows[active];
      if (r) void pickModel(r);
    }
  };

                                                               
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const chosen = value?.provider && value.model ? describeModel(value.provider, value.model) : null;
  const effortText = value?.effort ? effortWord(value.effort) : '';
  const effortNow = value?.effort ?? efforts?.def;

  return (
    <span className="qm" onPointerLeave={open ? away : undefined} onPointerEnter={open ? back : undefined}>
      <button
        ref={triggerRef}
        type="button"
        className={cx('mp-pill', open && 'mp-pill-open')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${uid}-menu` : undefined}
        aria-label={`${label}: ${chosen ? `${chosen.name}${effortText ? `, ${effortText} effort` : ''}` : placeholder}`}
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <ProviderLogo id={value?.provider ?? ''} size={13} className="text-ink-2" />
        <span className="mp-pill-name">{chosen ? chosen.name : placeholder}</span>
        {effortText && <span className="mp-pill-effort">{effortText}</span>}
        <ChevronDown size={13} className={cx('mp-chev', open && 'mp-chev-open')} aria-hidden />
      </button>
      {open && (
        <div ref={menuRef} id={`${uid}-menu`} className="qm-pop" data-side={side} role="menu" aria-label={`${label} model`} tabIndex={-1} onKeyDown={onMenuKey} onPointerEnter={back} onPointerLeave={away}>
          <div ref={listRef} className="qm-list" role="group" aria-label="Models">
            {rows === null ? (
              <div className="qm-note">Reading your models</div>
            ) : rows.length === 0 ? (
              <div className="qm-note">No models chosen yet</div>
            ) : (
              rows.map((r, i) => {
                const on = r.route === value?.provider && r.id === value?.model;
                return (
                  <button
                    key={`${r.route}:${r.id}`}
                    type="button"
                    role="menuitemradio"
                    aria-checked={on}
                    data-i={i}
                    className={cx('qm-row', i === active && 'qm-active', on && 'qm-on')}
                    onPointerMove={() => setActive(i)}
                    onClick={() => void pickModel(r)}
                  >
                    <span className="qm-check" aria-hidden>
                      {on && <Check size={13} />}
                    </span>
                    <span className="qm-name">{r.name}</span>
                    <span className="qm-tag">{ROUTE_TAG[r.route] ?? r.route}</span>
                  </button>
                );
              })
            )}
          </div>
          {efforts && (
            <div className="qm-effort" role="radiogroup" aria-label={`Effort for ${chosen?.name ?? 'this model'}`}>
              {efforts.list.map((e) => (
                <button key={e} type="button" role="radio" aria-checked={e === effortNow} className={cx('qm-eff', e === effortNow && 'qm-eff-on')} title={effortWord(e as PickerEffort)} onClick={() => void pickEffort(e)}>
                  {SHORT[e] ?? e}
                </button>
              ))}
            </div>
          )}
          {onManage && (
            <button
              type="button"
              className="qm-foot"
              onClick={() => {
                close();
                onManage();
              }}
            >
              All models
              <ChevronRight size={13} aria-hidden />
            </button>
          )}
        </div>
      )}
    </span>
  );
}
