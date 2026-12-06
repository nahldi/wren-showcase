import { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cx } from './cx';
import { dur, ease, spring } from './tokens';
import { IconButton } from './controls';

                                                                                                               
                                                                                                                     
                                                                                   
export type SheetProps = { open: boolean; onClose: () => void; title?: ReactNode; side?: 'right' | 'center' | 'bottom'; width?: number; children: ReactNode; footer?: ReactNode; className?: string };
export function Sheet({ open, onClose, title, side = 'center', width, children, footer, className }: SheetProps) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const prev = useRef<HTMLElement | null>(null);
  const labelId = useId();
  useEffect(() => {
    if (!open) return;
    prev.current = document.activeElement as HTMLElement;
    const t = setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])');
      (first ?? panel.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && panel.current) {
        const f = Array.from(panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'));
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      prev.current?.focus?.();
    };
  }, [open, onClose]);

  const w = width ?? (side === 'right' ? 420 : 480);
  const initial = reduced ? { opacity: 0 } : side === 'right' ? { opacity: 0, x: 24 } : side === 'bottom' ? { opacity: 0, y: 24 } : { opacity: 0, scale: 0.98, y: 6 };
  const animate = reduced ? { opacity: 1 } : side === 'right' ? { opacity: 1, x: 0 } : side === 'bottom' ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1, y: 0 };
  const place = side === 'right' ? 'inset-y-0 right-0 h-full' : side === 'bottom' ? 'inset-x-0 bottom-0 mx-auto rounded-b-none' : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';

  return createPortal(
                                                                                        
      
                                                                                        
                                                                                                 
                                                                                                 
                                                                                       
                                
      
                                                                                                  
                                                                                                
                                                                                  
      
                                                                                                  
                                                                                               
                                                                                 
    open ? (
      <motion.div
        key="scrim"
        className="fixed inset-0 z-50 bg-[var(--scrim)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: dur.base }}
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      >
        <motion.div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? labelId : undefined}
          tabIndex={-1}
          className={cx('absolute bg-surface shadow-3 flex flex-col outline-none', side === 'right' ? 'rounded-l-lg' : 'rounded-lg', side !== 'right' && 'max-h-[calc(100%-32px)]', place, className)}
          style={{ width: `min(${w}px, calc(100vw - ${side === 'right' ? 0 : 32}px))` }}
          initial={initial}
          animate={animate}
          transition={reduced ? { duration: dur.fast } : spring.settle}
        >
            {(title || true) && (
              <header className="flex items-center gap-2 pl-4 pr-2.5 pt-3 pb-2">
                <h2 id={labelId} className="t-lg flex-1 truncate">
                  {title}
                </h2>
                <IconButton data-close label="Close" onClick={onClose}>
                  <X size={16} />
                </IconButton>
              </header>
            )}
            <div className="flex-1 min-h-0 overflow-auto px-4 pb-4">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-2 px-4 py-3 border-t border-line">{footer}</footer>}
        </motion.div>
      </motion.div>
    ) : null,
    document.body,
  );
}

   
                                                                                                                                                                                        
   



export function Tooltip({ content, children, side = 'top' }: { content: string; children: ReactElement<any>; side?: 'top' | 'bottom' }) {
  const [box, setBox] = useState<{ cx: number; top: number; bottom: number } | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const tip = useRef<HTMLSpanElement | null>(null);
  const timer = useRef<number>(0);
  const anchor = useRef<HTMLElement | null>(null);
  const show = useCallback(
    (now = false) => {
      const go = () => {
        const r = anchor.current?.getBoundingClientRect();
        if (!r) return;
        setAt(null);
        setBox({ cx: r.left + r.width / 2, top: r.top, bottom: r.bottom });
      };
      clearTimeout(timer.current);
      if (now) go();
      else timer.current = window.setTimeout(go, 400);
    },
    [side],
  );
                                                                                                            
  useLayoutEffect(() => {
    const el = tip.current;
    if (!box || !el) return;
    const t = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const above = box.top - 6 - t.height;
    const below = box.bottom + 6;
    let top = side === 'top' ? above : below;
    if (top < 4) top = below;
    if (top + t.height > vh - 4) top = Math.max(4, above);
    setAt({ left: Math.max(8, Math.min(box.cx - t.width / 2, vw - t.width - 8)), top });
  }, [box, side, content]);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setBox(null);
    setAt(null);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const child = cloneElement(children, {
    ref: (el: HTMLElement | null) => {
      anchor.current = el;
      const r = (children as any).ref;
      if (typeof r === 'function') r(el);
      else if (r) r.current = el;
    },
    onMouseEnter: (e: any) => {
      children.props.onMouseEnter?.(e);
      show();
    },
    onMouseLeave: (e: any) => {
      children.props.onMouseLeave?.(e);
      hide();
    },
    onFocus: (e: any) => {
      children.props.onFocus?.(e);
      show(true);
    },
    onBlur: (e: any) => {
      children.props.onBlur?.(e);
      hide();
    },
    onMouseDown: (e: any) => {
      children.props.onMouseDown?.(e);
      hide();
    },
    title: undefined,
  });
  return (
    <>
      {child}
      {box &&
        createPortal(
          <span ref={tip} role="tooltip" className="tooltip" style={{ left: at?.left ?? box.cx, top: at?.top ?? box.bottom + 6, visibility: at ? 'visible' : 'hidden' }}>
            {content}
          </span>,
          document.body,
        )}
    </>
  );
}

                                 

export type ToastTone = 'neutral' | 'success' | 'attention' | 'danger';
export type ToastInput = { title: string; description?: string; tone?: ToastTone; action?: { label: string; onClick: () => void }; duration?: number };
type ToastItem = ToastInput & { id: number };

let toasts: ToastItem[] = [];
const subs = new Set<() => void>();
let nextId = 1;
const emit = () => subs.forEach((s) => s());

                                                                                                               
                                                                           
export function toast(input: ToastInput): () => void {
  const id = nextId++;
  toasts = [...toasts, { ...input, id }].slice(-4);
  emit();
  const dismiss = () => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  };
  const ms = input.duration ?? 5000;
  if (ms > 0) setTimeout(dismiss, ms);
  return dismiss;
}

                                                                                                
                                                                                          
  
                                                                                                
                                                                                                 
                                                                                                  
                                                                                                
                                                           
  
                            
  
                                                                                               
                                                                                            
                                                                                                
                      
  
                                                                                              
                                                                                                
                                                                                             
                                                                                           
                                                       
export function Toaster() {
  const items = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => toasts,
  );
  const reduced = useReducedMotion();
  const onNotch = typeof document !== 'undefined' && document.documentElement.dataset.surface === 'notch';
  return createPortal(
    <div
      className={cx(
        'fixed z-[70] flex flex-col gap-2 w-[min(360px,calc(100vw-24px))] pointer-events-none',
        onNotch ? 'bottom-4 left-1/2 -translate-x-1/2 items-center' : 'bottom-3 right-3',
      )}
      aria-live="polite"
    >
      {                                                                                          
                                                                                                
                                                                                               
                                                                                                
                                                                                               
                                                                                   }
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout={!reduced}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: dur.base, ease: ease.in } }}
            transition={reduced ? { duration: dur.fast } : spring.settle}
                                                                                                   
                                                                                      
            className={cx('toast pointer-events-auto card p-3 flex items-start gap-3 border-l-[3px]', t.tone === 'success' ? 'border-l-success' : t.tone === 'attention' ? 'border-l-attention' : t.tone === 'danger' ? 'border-l-danger' : 'border-l-accent')}
            data-tone={t.tone ?? 'neutral'}
            role="status"
          >
            <div className="toast-body flex-1 min-w-0">
              <p className="toast-title t-sm font-medium">{t.title}</p>
              {t.description && <p className="toast-desc t-xs font-normal text-ink-2 mt-0.5 break-words">{t.description}</p>}
              {t.action && (
                <button
                  type="button"
                  className="toast-act btn btn-sm btn-ghost mt-1.5 -ml-2.5 !text-accent"
                  onClick={() => {
                    t.action!.onClick();
                    toasts = toasts.filter((x) => x.id !== t.id);
                    emit();
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <IconButton
              size="sm"
              label="Dismiss"
              onClick={() => {
                toasts = toasts.filter((x) => x.id !== t.id);
                emit();
              }}
            >
              <X size={14} />
            </IconButton>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
