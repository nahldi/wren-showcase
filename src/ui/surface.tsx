   
                                                                                 
  
                                                                                                                                                                                                                                                                          
   































import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import { IconButton } from './controls';

                                                                                      
  
                                                                                              
                                                                  
export type SurfaceProps = {
  hanging?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className' | 'style'>;

export function Surface({ hanging = true, className, children, ...rest }: SurfaceProps) {
  return (
    <div className={cx('sheet', hanging && 'sheet-hang lip', className)} {...rest}>
      {children}
    </div>
  );
}

                                                                  
  
                                                                                                
                                                                                             
export type SurfaceHeadProps = {
  title: string;
                                                                     
  state?: 'idle' | 'listening' | 'thinking' | 'speaking' | 'dictating' | 'working' | 'error' | 'attention';
  actions?: ReactNode;
  className?: string;
};

   
                                                                                                                                                                                                                                                             
   

















export function SurfaceHead({ title, sub, state = 'idle', actions, className }: SurfaceHeadProps & { sub?: ReactNode }) {
  return (
    <div className={cx('sheet-head', className)}>
      <span className="sheet-dot" data-state={state} aria-hidden />
      <span className="sheet-head-title" role="status" aria-live="polite" title={title}>
        {title}
        {                                                                          
                                                                                       }
        {sub && <span className="sheet-head-sub">{sub}</span>}
      </span>
      {actions && <span className="sheet-actions">{actions}</span>}
    </div>
  );
}

                                                                                           
                                                                         
export function SurfaceAction({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <IconButton size="sm" label={label} active={active} onClick={onClick}>
      {children}
    </IconButton>
  );
}

                                                                   
export function SurfaceBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('sheet-body', className)}>{children}</div>;
}

                                                                                           
                                                                                               
                                                        
export function Turn({ children }: { children: ReactNode }) {
  return <div className="sheet-turn">{children}</div>;
}

                                                                                    
export function Ask({ children }: { children: ReactNode }) {
  return <p className="sheet-ask">{children}</p>;
}

                                                                                              
                                                 
export function Answer({ children }: { children: ReactNode }) {
  return <div className="sheet-answer">{children}</div>;
}

                                                                                               
                                                                                                  
export function Suggestions({ items, max = 2, disabled, onPick }: { items: string[]; max?: number; disabled?: boolean; onPick: (q: string) => void }) {
  const shown = items.slice(0, max);
  if (!shown.length) return null;
  return (
    <div className="suggest" role="group" aria-label="Suggested follow-ups">
      {shown.map((q) => (
        <button key={q} type="button" disabled={disabled} title={q} onClick={() => onPick(q)}>
          {q}
        </button>
      ))}
    </div>
  );
}

                                                                           
export function QuietRow({ title, detail, tone = 'working', actions }: { title: string; detail?: string; tone?: 'working' | 'attention' | 'danger'; actions?: ReactNode }) {
  return (
    <div className="quiet-row" role="listitem">
      {                                                                                          
                                                                                     }
      <span className="quiet-row-dot" data-tone={tone} aria-hidden />
      <span className="min-w-0">
        <span className="quiet-row-t block" title={title}>
          {title}
        </span>
        {detail && (
          <span className="quiet-row-s block" title={detail}>
            {detail}
          </span>
        )}
      </span>
      {actions ?? <span />}
    </div>
  );
}

                                                                                 
export function Composer({ value, onChange, onSend, placeholder = 'Ask Wren', busy, onStop, inputRef }: { value: string; onChange: (v: string) => void; onSend: () => void; placeholder?: string; busy?: boolean; onStop?: () => void; inputRef?: React.Ref<HTMLInputElement> }) {
                                                                                              
                                                                                                 
                                                                                          
                                                                                            
  const inner = useRef<HTMLInputElement | null>(null);
  const setRef = useCallback(
    (el: HTMLInputElement | null) => {
      inner.current = el;
      if (typeof inputRef === 'function') inputRef(el);
      else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el;
    },
    [inputRef],
  );
  useEffect(() => {
    const el = inner.current;
    if (el && el.value !== value) el.value = value;
  }, [value]);
  return (
    <div className="composer">
      <input
        ref={setRef}
        className="input"
        type="text"
                                                                                               
                                                                                                   
                                                                                                 
                                                                                        
        name="wren-ask"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={placeholder}
        defaultValue={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSend();
          }
        }}
      />
      {busy ? (
        <button type="button" className="composer-send" onClick={onStop} aria-label="Stop">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <rect x="5" y="5" width="14" height="14" rx="2" />
          </svg>
        </button>
      ) : (
        <button type="button" className="composer-send" disabled={!value.trim()} onClick={onSend} aria-label="Ask">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </div>
  );
}

                                                                                      
export function SurfaceFoot({ children }: { children: ReactNode }) {
  return <div className="sheet-foot">{children}</div>;
}

export function SurfaceFootSpacer() {
  return <span className="sheet-foot-spacer" />;
}
