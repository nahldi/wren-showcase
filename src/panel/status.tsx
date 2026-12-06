                                                                                                                  
                                                                                                     
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Badge, Button, cx, FieldMark, modelName, providerName, Sheet, type FieldMarkKind } from '../ui';
import { brain, fmtAgo, inTauri, useEvent, useProblems, useSettings, type Health } from './api';
import { go } from './App';

type Light = 'ok' | 'warn' | 'err' | 'wait';
type Part = { id: string; name: string; light: Light; detail: string; fix?: { label: string; page?: string } };

                                                                                                              
                                                                                                                  
                                                                                                                     
                                                                             
export function useStatus() {
  const { s, ready, error: settingsError } = useSettings();
  const [brainState, setBrainState] = useState<{ light: Light; detail: string }>({ light: 'wait', detail: 'Loading' });
  const [model, setModel] = useState<{ light: Light; detail: string; provider?: string }>({ light: 'wait', detail: 'Checking' });
  const [checkedAt, setCheckedAt] = useState(0);

  const check = useCallback(async () => {
    try {
      const b = await brain();
      setBrainState({ light: 'ok', detail: 'Loaded' });
      try {
        const pick = await b.providers.pick('chat');
        if (!pick?.provider) {
          setModel({ light: 'warn', detail: 'No chat model chosen' });
        } else {
          const h: Health | null = b.providers.cachedHealth?.(pick.provider) ?? (await b.providers.health(pick.provider));
                                                                                                                 
          const name = `${providerName(pick.provider)}${pick.model ? ` · ${modelName(pick.model)}` : ''}`;
          setModel(h?.ok ? { light: 'ok', detail: name, provider: pick.provider } : { light: 'err', detail: `${name}: ${h?.detail ?? 'not ready'}`, provider: pick.provider });
        }
      } catch (e) {
        setModel({ light: 'err', detail: (e as Error).message });
      }
    } catch (e) {
      setBrainState({ light: 'err', detail: (e as Error).message });
      setModel({ light: 'wait', detail: 'Needs the brain' });
    }
    setCheckedAt(Date.now());
  }, []);

  useEffect(() => {
    check();
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [check]);
  useEvent('settings', () => check());
  useEvent('secrets', () => check());

  const core: Part = !inTauri
    ? { id: 'core', name: 'Core', light: 'err', detail: 'Not connected. This page is open in a browser, not in the Wren window; nothing that needs the core will work here.' }
    : settingsError
      ? { id: 'core', name: 'Core', light: 'err', detail: `Settings could not be read: ${(settingsError as Error).message}` }
      : ready
        ? { id: 'core', name: 'Core', light: 'ok', detail: `Connected${s.localOnly ? ' · local only' : ''}` }
        : { id: 'core', name: 'Core', light: 'wait', detail: 'Connecting' };
  const brainPart: Part = { id: 'brain', name: 'Brain', light: brainState.light, detail: brainState.detail };
  const modelPart: Part = { id: 'model', name: 'Chat model', light: model.light, detail: model.detail, fix: model.light === 'ok' ? undefined : { label: 'Open Models', page: 'models' } };
  return { parts: [core, brainPart, modelPart], check, checkedAt };
}

const MARK: Record<Light, FieldMarkKind> = { ok: 'calm', warn: 'waiting', err: 'failed', wait: 'working' };

                                                                                                                           
export function StatusFooter() {
  const { parts, check, checkedAt } = useStatus();
  const problems = useProblems();
  const [open, setOpen] = useState(false);
  const worst: Light = parts.some((p) => p.light === 'err') || problems.length ? 'err' : parts.some((p) => p.light === 'warn') ? 'warn' : parts.some((p) => p.light === 'wait') ? 'wait' : 'ok';
  const broken = parts.filter((p) => p.light === 'err').length + problems.length;
  const summary = worst === 'ok' ? 'All working' : worst === 'wait' ? 'Checking' : broken === 0 ? `${parts.find((p) => p.light === 'warn')?.name} not set` : broken === 1 ? `${problems.length ? problems[0].where : parts.find((p) => p.light === 'err')?.name} not working` : `${broken} not working`;

  return (
    <>
      {                                                                                   
                                                                                      }
      <button type="button" onClick={() => setOpen(true)} aria-label={`Status: ${summary}`} title={summary} className={cx('pnav-link mt-auto', worst === 'err' && '!text-danger')}>
        <FieldMark mark={MARK[worst]} />
        <span className="pnav-text">{summary}</span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="What is working"
        footer={
          <>
            <span className="t-xs font-normal text-ink-3 flex-1">{checkedAt ? `Checked ${fmtAgo(checkedAt)}` : ''}</span>
            <Button icon={<RefreshCw size={14} />} onClick={check}>
              Check again
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          {parts.map((p) => (
            <div key={p.id} className="card px-3.5 py-3 flex items-start gap-3">
              <FieldMark mark={MARK[p.light]} />
              <div className="min-w-0 flex-1">
                <div className="t-sm font-medium">{p.name}</div>
                <div className={cx('t-xs font-normal select-text break-words', p.light === 'err' ? 'text-danger' : 'text-ink-2')}>{p.detail}</div>
              </div>
              {p.fix && (
                <Button
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    if (p.fix?.page) go(p.fix.page);
                  }}
                >
                  {p.fix.label}
                </Button>
              )}
            </div>
          ))}
          <div className="mt-2 t-micro text-ink-3 ml-1">Page loads that failed</div>
          {problems.length === 0 ? (
            <p className="t-sm text-ink-2 ml-1">None. Every page that was opened loaded its data.</p>
          ) : (
            problems.map((pr) => (
              <div key={pr.id} className="card px-3.5 py-3 flex items-start gap-3">
                <Badge tone="danger" dot>
                  {pr.where}
                </Badge>
                <div className="min-w-0 flex-1 t-xs font-normal text-ink-2 select-text break-words">
                  {pr.message}
                  <span className="text-ink-3"> · {fmtAgo(pr.at)}</span>
                </div>
                {pr.retry && (
                  <Button size="sm" variant="ghost" onClick={pr.retry}>
                    Retry
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Sheet>
    </>
  );
}

                                                                                                                   
export function BrainBanner() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    brain().then(
      () => alive && setMsg(null),
      (e) => alive && setMsg((e as Error).message),
    );
    return () => {
      alive = false;
    };
  }, []);
  if (!msg) return null;
  return (
    <div role="alert" className="flex items-center gap-2 px-4 py-2 bg-danger-soft text-danger t-xs font-medium">
      <AlertTriangle size={14} className="flex-none" />
      <span className="min-w-0 truncate select-text" title={msg}>
        Nothing can think right now: {msg}
      </span>
    </div>
  );
}
