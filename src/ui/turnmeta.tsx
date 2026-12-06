                                                                                                                     
                                                                             
import { useState, type ReactNode } from 'react';
import { AppWindow, Info } from 'lucide-react';
import { cx } from './cx';
import { Badge } from './layout';
import { IconButton } from './controls';
import { appName, ModelPill, type ProviderId } from './models';

export type TurnMetaProps = {
  provider?: string;
  model?: string;
                                                                                                                   
                                                                                                                     
  screenApp?: string;
                                                                        
  timings?: Record<string, number | undefined>;
                                                         
  pointed?: number;
  error?: boolean;
                                                     
  actions?: ReactNode;
  className?: string;
};

const TIMING_WORDS: Record<string, string> = {
  spoke: 'you spoke for',
  stt: 'heard in',
  capture: 'screen captured in',
  smart: 'screen read in',
  prompt: 'prompt built in',
  firstToken: 'first text after',
  firstWord: 'first word after',
  stream: 'streamed for',
  total: 'all done in',
};

function ms(v: number) {
  return v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`;
}

                                                                                                                    
                                                                                                                             
export function TurnMeta({ provider, model, screenApp, timings, pointed, error, actions, className }: TurnMetaProps) {
  const [open, setOpen] = useState(false);
  const rows = Object.entries(timings ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)) as [string, number][];
  const hasDetails = rows.length > 0 || !!provider || !!model;
  const app = appName(screenApp);
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-center gap-2 flex-wrap">
        {(provider || model) && <ModelPill provider={(provider ?? '') as ProviderId} model={model ?? ''} status={error ? 'err' : 'ok'} />}
        {app && (
          <span className="t-xs font-normal text-ink-3 inline-flex items-center gap-1 truncate max-w-[28ch]" title={`${app} was the app in front when you asked. The screenshot came from there.`}>
            <AppWindow size={12} className="flex-none" aria-hidden />
            <span className="truncate">while {app} was on screen</span>
          </span>
        )}
        {!!pointed && <Badge tone="accent">pointed at {pointed}</Badge>}
        <span className="flex-1" />
        {actions}
        {                                                                                                            
                                                                                                                  }
        {hasDetails && (
          <span className={cx('transition-opacity', open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 hover:opacity-100 focus-within:opacity-100')}>
            <IconButton size="sm" label={open ? 'Hide details' : 'Details: timings and ids'} active={open} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <Info size={14} />
            </IconButton>
          </span>
        )}
      </div>
      {open && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 t-xs font-normal text-ink-2 bg-surface-2 rounded-sm px-3 py-2 select-text tnum">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-3">{TIMING_WORDS[k] ?? k}</dt>
              <dd>{ms(v)}</dd>
            </div>
          ))}
          {(provider || model) && (
            <div className="contents">
              <dt className="text-ink-3">route and model</dt>
              <dd className="font-mono">
                {provider ?? ''}
                {model ? ` · ${model}` : ''}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}
