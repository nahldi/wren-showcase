                                                                                                              
                                                                                                              
                                                                                                           
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, FolderOpen, Power, RotateCcw } from 'lucide-react';
import { emit, ipc } from '../../shared/ipc';
import { inTauri } from './api';

let signalled = false;
                                                                                                                  
                                                                                                                
export function signalMounted() {
  if (signalled) return;
  signalled = true;
  window.__wrenMounted = true;
  document.documentElement.dataset.mounted = 'true';
  if (inTauri) emit('panel:mounted', { at: Date.now() }).catch(() => {});
}

declare global {
  interface Window {
    __wrenMounted?: boolean;
    __wrenBootFail?: (why: string) => void;
  }
}

type State = { error: Error | null };

function record(where: string, error: Error, info?: ErrorInfo) {
  if (!inTauri) return;
  ipc.errorLogAdd('panel', `${where} failed to render: ${error.message}`, { stack: error.stack, component: info?.componentStack }).catch(() => {});
}

async function openLogFolder() {
  try {
    const p = await ipc.logPath();
    await ipc.open(p.replace(/[\\/][^\\/]*$/, ''));
  } catch {}
}

function Guidance({ title, error, where, onRetry }: { title: string; error: Error; where: 'app' | 'page'; onRetry: () => void }) {
  return (
    <div role="alert" className="h-full w-full grid place-items-center p-6 bg-bg text-ink">
      <div className="card max-w-[480px] w-full p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2 t-lg">
          <AlertTriangle size={18} className="text-danger flex-none" />
          {title}
        </div>
        <p className="t-sm text-ink-2">
          {where === 'app' ? 'The window broke, but Wren itself is still running: the companion and the hotkeys work, and the tray icon is there. ' : 'The rest of the window still works. '}
          The error is written to the log.
        </p>
        <pre className="t-mono text-danger bg-danger-soft rounded-sm px-3 py-2 whitespace-pre-wrap break-words select-text max-h-40 overflow-auto">{error.message || String(error)}</pre>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            <RotateCcw size={14} />
            {where === 'app' ? 'Reload the window' : 'Try the page again'}
          </button>
          {inTauri && (
            <button type="button" className="btn btn-secondary" onClick={openLogFolder}>
              <FolderOpen size={14} />
              Open the log folder
            </button>
          )}
          {where === 'app' && inTauri && (
            <button type="button" className="btn btn-ghost" onClick={() => ipc.quit().catch(() => {})}>
              <Power size={14} />
              Quit Wren
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

                                                                                                                      
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    record('The panel', error, info);
  }
  render() {
    if (this.state.error) return <Guidance title="The window could not draw" error={this.state.error} where="app" onRetry={() => location.reload()} />;
    return this.props.children;
  }
}

                                                                                                    
export class PageBoundary extends Component<{ children: ReactNode; name: string }, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    record(`The ${this.props.name} page`, error, info);
  }
  render() {
    if (this.state.error) return <Guidance title={`The ${this.props.name} page could not draw`} error={this.state.error} where="page" onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
