import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

                                                                                            
                                                                                           
                                                                                
export type CardProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode; padded?: boolean; lead?: ReactNode; tone?: 'default' | 'attention' | 'danger' | 'accent' };
export function Card({ title, description, actions, padded = true, lead, tone = 'default', className, children, ...rest }: CardProps) {
  const toneCls = tone === 'attention' ? 'card-attention' : tone === 'danger' ? 'card-danger' : tone === 'accent' ? 'card-accent' : '';
  return (
    <section className={cx('card', toneCls, className)} {...rest}>
      {(title || actions) && (
        <header className={cx('flex items-start gap-2 px-4 pt-4', !children && 'pb-4')}>
          {lead}
          <div className="min-w-0 flex-1">
            {title && <h3 className="card-title truncate">{title}</h3>}
            {description && <div className="card-sub">{description}</div>}
          </div>
          {actions && <div className="flex items-center gap-2 flex-none">{actions}</div>}
        </header>
      )}
      {children !== undefined && children !== null && <div className={cx(padded ? 'p-4' : undefined, title && padded ? 'pt-3' : undefined)}>{children}</div>}
    </section>
  );
}

                                                                                             
                                                                                                  
                                                                                              
                                                                                       
export type FieldMarkKind = 'waiting' | 'working' | 'failed' | 'calm';
export function FieldMark({ mark, label, className }: { mark: FieldMarkKind; label?: string; className?: string }) {
  return (
    <span className={cx('fmark', className)} data-mark={mark} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="fmark-shape" />
    </span>
  );
}

                                                                                                                      
export type TabItem = { id: string; label: string; icon?: ReactNode };
export type TabsProps = { tabs: TabItem[]; value: string; onChange: (id: string) => void; className?: string; 'aria-label'?: string };
export function Tabs({ tabs, value, onChange, className, ...rest }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === value);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = tabs[(i + d + tabs.length) % tabs.length];
    onChange(next.id);
    (ref.current?.querySelector<HTMLButtonElement>(`[data-id="${next.id}"]`))?.focus({ preventScroll: true });
  };
  return (
    <div ref={ref} role="tablist" aria-label={rest['aria-label']} className={cx('tabs', className)} onKeyDown={onKey}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" data-id={t.id} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} className="tab" onClick={() => onChange(t.id)}>
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

                                                                                                                          
export type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'accent' | 'success' | 'attention' | 'danger' | 'info'; dot?: boolean };
export function Badge({ tone = 'neutral', dot, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx('badge', tone !== 'neutral' && `badge-${tone}`, className)} {...rest}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

                                                                                                       
export function Spinner({ size = 16, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label ?? 'Loading'} className={cx('inline-flex items-center gap-2 text-ink-2 t-sm', className)}>
      <span className="spinner" style={{ width: size, height: size }} />
      {label}
    </span>
  );
}

                                            
export function Dots({ className }: { className?: string }) {
  return (
    <span className={cx('dots inline-flex gap-1', className)} aria-hidden>
      <span />
      <span />
      <span />
    </span>
  );
}

                                                                                        
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton h-4', className)} aria-hidden />;
}

                                                                                                
                                                                                              
                                                                                             
                                                                                              
       
export function SkeletonRows({ rows = 3, sub = true }: { rows?: number; sub?: boolean }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="row" aria-hidden>
          <div className="min-w-0 flex flex-col">
            <div className="h-[18px] flex items-center">
              <Skeleton className="h-3 w-36 max-w-full" />
            </div>
            {sub && (
              <div className="h-4 mt-0.5 flex items-center">
                <Skeleton className="h-2.5 w-56 max-w-full" />
              </div>
            )}
          </div>
          <Skeleton className="h-3 w-12" />
        </div>
      ))}
    </>
  );
}

                                                                                   
  
                                                                                               
                                                                                            
                                                                                                 
                                                                                         
                           
export function EmptyState({ icon, title, description, action, className, layout = 'row' }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string; layout?: 'row' | 'center' }) {
  if (layout === 'center')
    return (
      <div className={cx('flex flex-col items-center justify-center text-center gap-2 py-10 px-6', className)}>
        {icon && <div className="text-ink-3 mb-1 [&>svg]:w-5 [&>svg]:h-5">{icon}</div>}
        <p className="t-sm font-medium text-ink">{title}</p>
        {description && <p className="t-sm text-ink-2 max-w-[36ch]">{description}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    );
  return (
    <div className={cx('empty-row', className)}>
      {icon && <span className="empty-row-icon" aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="empty-row-title">{title}</span>
        {description && <span className="empty-row-sub">{description}</span>}
      </span>
      {action && <span className="flex-none">{action}</span>}
    </div>
  );
}

                                                                                                                   
   
                                                                                                                                                                                                    
   





const TECHNICAL = /Cannot read propert|is not a function|is not defined|undefined is not|null is not|\b(?:Type|Reference|Syntax|Range)Error\b|\bat [A-Za-z$_][\w$.]* \(|os error \d+|ENOENT|\(reading '/;

                                                                                    
  
                                                                                                 
                                                                                            
export function splitError(message: string): { plain: string; detail?: string } {
  const at = message.search(/:\s/);
  if (at > 0) {
    const head = message.slice(0, at).trim();
    const tail = message.slice(at + 1).trim();
                                                                                                  
                                                                                               
                                   
    if (head.length >= 12 && TECHNICAL.test(tail) && !TECHNICAL.test(head)) return { plain: head.endsWith('.') ? head : `${head}.`, detail: tail };
  }
  return { plain: message };
}

export function ErrorNote({ error, retry, className }: { error: unknown; retry?: () => void; className?: string }) {
  const msg = error instanceof Error ? error.message : String(error);
  const { plain, detail } = splitError(msg);
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-md bg-danger-soft text-danger px-3 py-2.5 t-sm select-text', className)}>
      <span className="flex-1 min-w-0 break-words">
        {plain}
        {                                                                                        
                                                                    }
        {detail && (
          <details className="mt-1">
            <summary className="t-xs font-medium opacity-70 cursor-default select-none">What went wrong technically</summary>
            <span className="block t-xs font-normal opacity-80 mt-1 break-words">{detail}</span>
          </details>
        )}
      </span>
      {retry && (
        <button type="button" className="btn btn-sm btn-ghost !text-danger flex-none" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
