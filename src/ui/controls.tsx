import { createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import { Spinner } from './layout';

   
                                                                                                 
                                                                                              
                                                                                                        
                                                                       
   
export const ControlName = createContext<string | undefined>(undefined);

                                                                                               
                                                                                            
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  icon?: ReactNode;
  loading?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner size={14} /> : icon}
      {children}
    </button>
  );
});

                                                                                                       
                                                                   
export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: 'md' | 'sm'; active?: boolean };
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, size = 'md', active, className, type = 'button', ...rest }, ref) {
  return <button ref={ref} type={type} aria-label={label} title={label} data-active={active ? 'true' : undefined} className={cx('iconbtn', size === 'sm' && 'iconbtn-sm', className)} {...rest} />;
});

                                                                                                  
                                                                                 
export type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
  prefix?: ReactNode;
  suffix?: ReactNode;
};
                                                                                                  
  
                                                 
  
                                                                                                 
                                                                                                
                                                                                                 
                                                 
  
                                                                                            
                                                                                             
                                                                                            
                                                                                         
                                                                                               
                                                                                             
                                                                            
  
                                                                                             
                                                                                              
                                                                                                
                                                  
  
                                                                                                
                                                                                 
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, prefix, suffix, className, id, name, autoComplete, value, onChange, ...rest }, ref) {
  const auto = useId();
  const inputId = id ?? auto;

                                                            
    
                                                                                                  
                                                                                                
                                                                                                
                                                     
    
                                                                                                 
                                                                                                
                                                                                               
                                                                                               
                                                                       
    
                                                                                             
                                                                      
  const inner = useRef<HTMLInputElement | null>(null);
  const semi = value !== undefined && onChange !== undefined;
  const setRef = useCallback(
    (el: HTMLInputElement | null) => {
      inner.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
    },
    [ref],
  );
  useEffect(() => {
    if (!semi) return;
    const el = inner.current;
    const next = value == null ? '' : String(value);
    if (el && el.value !== next) el.value = next;
  }, [semi, value]);
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={inputId} className="t-xs text-ink-2">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {prefix && <span className="absolute left-2.5 text-ink-3 pointer-events-none flex">{prefix}</span>}
        <input
          ref={setRef}
          id={inputId}
          name={name ?? inputId}
          autoComplete={autoComplete ?? 'off'}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={hint || error ? `${inputId}-d` : undefined}
          className={cx('input', prefix ? 'pl-8' : undefined, suffix ? 'pr-9' : undefined)}
          onChange={onChange}
          {...(semi ? { defaultValue: value == null ? '' : String(value) } : { value })}
          {...rest}
        />
        {suffix && <span className="absolute right-1.5 flex items-center">{suffix}</span>}
      </div>
      {(error || hint) && (
        <p id={`${inputId}-d`} className={cx('t-xs font-normal', error ? 'text-danger' : 'text-ink-3')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});

                                                                                                    
                                                                                 
export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
  maxRows?: number;
  onSubmit?: () => void;
};
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea({ label, hint, error, maxRows = 8, onSubmit, className, id, name, autoComplete, onKeyDown, onInput, ...rest }, ref) {
  const auto = useId();
  const taId = id ?? auto;
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const setRef = useCallback(
    (el: HTMLTextAreaElement | null) => {
      inner.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  const fit = useCallback(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = 'auto';
    const max = 19 * maxRows + 16;
    el.style.height = Math.min(el.scrollHeight, max) + 'px';
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }, [maxRows]);
  useEffect(fit, [fit, rest.value]);
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={taId} className="t-xs text-ink-2">
          {label}
        </label>
      )}
      <textarea
        ref={setRef}
        id={taId}
                                                                                               
                                                                           
        name={name ?? taId}
        autoComplete={autoComplete ?? 'off'}
        rows={1}
        aria-invalid={error ? 'true' : undefined}
        className="input"
        onInput={(e) => {
          fit();
          onInput?.(e);
        }}
        onKeyDown={(e) => {
          if (onSubmit && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSubmit();
          }
          onKeyDown?.(e);
        }}
        {...rest}
      />
      {(error || hint) && <p className={cx('t-xs font-normal', error ? 'text-danger' : 'text-ink-3')}>{error ?? hint}</p>}
    </div>
  );
});

                                                                                                             
                                        
export type ToggleProps = { checked: boolean; onChange: (next: boolean) => void; label?: string; description?: ReactNode; disabled?: boolean; className?: string; id?: string; 'aria-label'?: string };
export function Toggle({ checked, onChange, label, description, disabled, className, id, 'aria-label': named }: ToggleProps) {
  const auto = useId();
  const tid = id ?? auto;
  const rowName = useContext(ControlName);
  const sw = (
    <button type="button" role="switch" id={tid} aria-checked={checked} aria-label={label ? undefined : (named ?? rowName ?? 'Toggle')} disabled={disabled} className="switch" onClick={() => onChange(!checked)} />
  );
  if (!label) return sw;
  return (
    <div className={cx('flex items-center justify-between gap-4', className)}>
      <label htmlFor={tid} className="flex flex-col min-w-0">
        <span className="row-t">{label}</span>
        {description && <span className="row-s">{description}</span>}
      </label>
      {sw}
    </div>
  );
}

                                                                                                                          
export type SliderProps = { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label?: string; format?: (v: number) => string; disabled?: boolean; className?: string };
export function Slider({ value, min, max, step = 1, onChange, label, format = String, disabled, className }: SliderProps) {
  const id = useId();
  const rowName = useContext(ControlName);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      {label && (
        <div className="flex justify-between t-xs text-ink-2">
          <label htmlFor={id}>{label}</label>
          <span className="tnum text-ink-3">{format(value)}</span>
        </div>
      )}
      <input id={id} type="range" className="slider" style={{ ['--slider-fill' as string]: `${pct}%` }} min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label ? undefined : rowName} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
