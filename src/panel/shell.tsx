                                                                         
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { ControlName, cx, holdOnCollapse } from '../ui';

                                                                                                               
  
                                                                                                    
                                                                                                   
                                                                                                
                                                                                               
                                                                                                 
                                                                                               
export function Page({ title, lede, actions, children, wide, className }: { title: string; lede?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean; className?: string }) {
  return (
                                                                                              
                                                                                                   
    <div className={cx('page page-body w-full flex flex-col', wide ? 'page-wide' : 'page-narrow', className)}>
      <header className="page-head flex items-start gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{title}</h1>
          {lede && <p className="page-lede max-w-[62ch]">{lede}</p>}
        </div>
        {actions && <div className="page-actions flex items-center gap-2 flex-none">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

                                                                                       
  
                                                                                             
                                                                                              
                                                                                           
                                                                                                  
                                                                                               
                                 
export function Group({ label, children, note, className, boxed }: { label?: string; children: ReactNode; note?: ReactNode; className?: string; boxed?: boolean }) {
  return (
    <section className={cx('group-block', className)}>
      {label && <h2 className="group-title">{label}</h2>}
      <div className={cx('card', boxed ? 'card-boxed' : 'card-flush')}>{children}</div>
      {note && <p className="group-note">{note}</p>}
    </section>
  );
}

   
                                                                                        
                                                                                                 
                                           
   
export function More({ id, label = 'More options', children }: { id: string; label?: string; children: ReactNode }) {
  const key = `wren.more.${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  const toggle = (e: { currentTarget: Element }) => {
                                                                                  
    if (open) holdOnCollapse(e.currentTarget);
    setOpen((o) => {
      try {
        localStorage.setItem(key, o ? '0' : '1');
      } catch {}
      return !o;
    });
  };
  return (
    <section className="more">
      <button type="button" className="more-toggle" aria-expanded={open} onClick={toggle}>
        <ChevronRight size={16} strokeWidth={1.5} className={cx('more-chev', open && 'more-chev-open')} aria-hidden />
        {label}
      </button>
      {open && <div className="more-body">{children}</div>}
    </section>
  );
}

                                                                                                                     
export function Row({ title, sub, children, stack, icon, className }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; stack?: boolean; icon?: ReactNode; className?: string }) {
  return (
    <div className={cx('row', stack && '!grid-cols-1', className)}>
      <div className="min-w-0 flex items-start gap-3">
        {icon && <span className="text-ink-2 mt-0.5 flex-none [&>svg]:w-4 [&>svg]:h-4">{icon}</span>}
        {                                                                                       
                                                                                                  
                       }
        <div className="min-w-0 flex-1">
          <div className="row-t">{title}</div>
          {sub && <div className="row-s">{sub}</div>}
        </div>
      </div>
      {                                                                               }
      {children && (
        <div className={cx('flex items-center gap-2 min-w-0', stack ? 'w-full mt-1' : 'justify-end')}>
          <ControlName.Provider value={typeof title === 'string' ? title : undefined}>{children}</ControlName.Provider>
        </div>
      )}
    </div>
  );
}
