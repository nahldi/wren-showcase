                                                                                               
                                                                                              
  
                                                                                                  
                                                                                                
                                                                                               
                                                                                                 
                                                                         
  
                                                                                             
                                                                                              
                                                                                                  
                                                                                                 
import { cx } from '../ui';
import { hasInterim, type InterimView } from './interim';

export function LiveWords({ view, className }: { view: InterimView; className?: string }) {
  if (!hasInterim(view)) return null;
  return (
    <p className={cx('interim', className)} data-live={view.live ? 'true' : undefined}>
      {view.confirmed && <span className="interim-said">{view.confirmed}</span>}
      {view.guess && (
        <>
          {view.confirmed ? ' ' : null}
          <span className="interim-guess" aria-hidden="true">
            {view.guess}
          </span>
        </>
      )}
      {view.live && <span className="interim-caret" aria-hidden="true" />}
    </p>
  );
}
