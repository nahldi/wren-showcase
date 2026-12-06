import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AudioLines, Bell, BookOpen, Bot, Brain, CircleHelp, Cpu, Gauge, Info, Keyboard, ListTodo, MessageSquare, Minus, Palette, Plug, Repeat, Settings2, SlidersHorizontal, Shield, Square, TerminalSquare, X, Copy } from 'lucide-react';
import { applyCompanion, applyTheme, companionHex, cx, Spinner, toast, Toaster, useIsDark } from '../ui';
import { brain, inTauri, useEvent, useSettings, type TaskStatus } from './api';
import { BrainBanner, StatusFooter } from './status';
import { PageBoundary, signalMounted } from './boundary';
import { UsagePill } from './usage';

type PageDef = { id: string; label: string; icon: ComponentType<{ size?: number }>; group: string };

export const PAGES: PageDef[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, group: 'Work' },
  { id: 'tasks', label: 'Tasks', icon: ListTodo, group: 'Work' },
  { id: 'agents', label: 'Agents', icon: Bot, group: 'Work' },
  { id: 'routines', label: 'Routines', icon: Repeat, group: 'Work' },
  { id: 'reminders', label: 'Reminders', icon: Bell, group: 'Work' },
  { id: 'sessions', label: 'Sessions', icon: TerminalSquare, group: 'Work' },
  { id: 'general', label: 'General', icon: SlidersHorizontal, group: 'Settings' },
  { id: 'models', label: 'Models', icon: Cpu, group: 'Settings' },
  { id: 'voice', label: 'Voice', icon: AudioLines, group: 'Settings' },
  { id: 'memory', label: 'Memory', icon: Brain, group: 'Settings' },
  { id: 'connectors', label: 'Connectors', icon: Plug, group: 'Settings' },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, group: 'Settings' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Settings' },
  { id: 'privacy', label: 'Privacy', icon: Shield, group: 'Settings' },
  { id: 'tutorials', label: 'Tutorials', icon: BookOpen, group: 'Help' },
  { id: 'diagnostics', label: 'Diagnostics', icon: Gauge, group: 'Help' },
  { id: 'about', label: 'About', icon: Info, group: 'Help' },
];

                                                                                                                   
                                                                                                                     
                                                                                                         
type NavItem = { id: string; label: string; icon: ComponentType<{ size?: number }>; children?: string[]; landing?: string };
const NAV: NavItem[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: ListTodo, children: ['agents', 'routines', 'reminders'] },
  { id: 'sessions', label: 'Sessions', icon: TerminalSquare },
  { id: 'settings', label: 'Settings', icon: Settings2, children: ['general', 'models', 'voice', 'memory', 'privacy', 'appearance', 'shortcuts', 'connectors'], landing: 'general' },
  { id: 'help', label: 'Help', icon: CircleHelp, children: ['tutorials', 'diagnostics', 'about'], landing: 'tutorials' },
];

const ALIASES: Record<string, string> = { settings: 'general', help: 'tutorials', history: 'chat', integrations: 'connectors', jobs: 'tasks', welcome: 'welcome', onboarding: 'welcome' };

const views: Record<string, () => Promise<{ default: ComponentType<any> }>> = {
  chat: () => import('./pages/Chat'),
  tasks: () => import('./pages/Tasks'),
  agents: () => import('./pages/Agents'),
  routines: () => import('./pages/Routines'),
  connectors: () => import('./pages/Connectors'),
  diagnostics: () => import('./pages/Diagnostics'),
  sessions: () => import('./pages/Sessions'),
  general: () => import('./pages/General'),
  models: () => import('./pages/Models'),
  voice: () => import('./pages/Voice'),
  memory: () => import('./pages/Memory'),
  reminders: () => import('./pages/Reminders'),
  shortcuts: () => import('./pages/Shortcuts'),
  appearance: () => import('./pages/Appearance'),
  privacy: () => import('./pages/Privacy'),
  tutorials: () => import('./pages/Tutorials'),
  about: () => import('./pages/About'),
  welcome: () => import('./onboarding/Onboarding'),
};
const lazyViews = Object.fromEntries(Object.entries(views).map(([k, v]) => [k, lazy(v)])) as Record<string, ComponentType<any>>;

                                                                                 
  
                                                                                                
                                                                                                 
                                                                                             
                                                                                            
                                                                                                  
  
                                                                                              
                                                                                            
                                                                                                 
                                                                                               
                                                                      
  
                                                                                                
                                          
function readHash(): { page: string; missing: string } {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
  const id = ALIASES[raw] ?? raw;
  if (views[id]) return { page: id, missing: '' };
  return { page: 'chat', missing: raw };
}

                                                                     
export function go(page: string) {
  location.hash = page;
}

export function App() {
  const [route, setRoute] = useState(readHash);
  const page = route.page;
  const { s, ready } = useSettings();
  const dark = useIsDark();

  useEffect(() => {
    signalMounted();
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

                                                                                                  
                                                                                       
  useEffect(() => {
    if (!route.missing) return;
    const asked = route.missing.length > 32 ? `${route.missing.slice(0, 31)}…` : route.missing;
    toast({
      title: `There is no page called "${asked}"`,
      description: 'Wren opened Chat instead. Check the link, or find the page under Settings or Help.',
      tone: 'attention',
    });
  }, [route.missing]);
  useEvent<string>('panel:page', (p) => go(ALIASES[p] ?? p));
                                                                                                         
  useEvent<string>('ptt', (state) => {
    if (state === 'down') toast({ title: 'Wren is listening', description: 'Keys held. Talk until you let go.', duration: 1500 });
  });

                                                                                        
  useEffect(() => {
    if (ready && !s.onboarded && page !== 'welcome' && inTauri) go('welcome');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    applyTheme(s.appearance.theme);
    try {
      localStorage.setItem('dth.theme', s.appearance.theme);
    } catch {}
  }, [s.appearance.theme]);
  useEffect(() => {
    applyCompanion(companionHex(s.companion.color, dark));
  }, [s.companion.color, dark]);

  const View = lazyViews[page];
  const onboarding = page === 'welcome';
  const inNotch = useHostSurface() === 'notch';

  return (
    <div className="panel-root h-full flex flex-col">
      {!inNotch && <TitleBar compact={onboarding} />}
      <div className={cx('flex-1 min-h-0 flex', inNotch && 'flex-col')}>
        {!onboarding && (inNotch ? <NotchNav page={page} /> : <Sidebar page={page} />)}
        <main id="main" className={cx('flex-1 min-w-0 min-h-0 overflow-auto', !inNotch && 'layer', onboarding && !inNotch && 'ml-2')} tabIndex={-1}>
          <BrainBanner />
          <Suspense
            fallback={
              <div className="h-full grid place-items-center">
                <Spinner label="Loading" />
              </div>
            }
          >
            <PageBoundary key={page} name={PAGES.find((p) => p.id === page)?.label ?? page}>
              <View />
            </PageBoundary>
          </Suspense>
        </main>
      </div>
      {                                                                                 
                                                                                              
                                                                                               
                                                                                              
                                                                                                
                                                                                              
                                                                                                 
                       }
      {!inNotch && <Toaster />}
    </div>
  );
}

                                     

function TitleBar({ compact }: { compact?: boolean }) {
  const [max, setMax] = useState(false);
  const win = useCallback(async () => {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow();
  }, []);
  useEffect(() => {
    if (!inTauri) return;
    let un: (() => void) | null = null;
    win().then(async (w) => {
      setMax(await w.isMaximized());
      un = await w.onResized(async () => setMax(await w.isMaximized()));
    });
    return () => un?.();
  }, [win]);
  const ctl = (fn: (w: Awaited<ReturnType<typeof win>>) => Promise<unknown>) => () => {
    if (inTauri) win().then(fn).catch(() => {});
  };
  return (
    <header data-tauri-drag-region className="ptitle flex items-center flex-none select-none" style={{ WebkitAppRegion: 'drag' } as any}>
      {                                                                                           
                                                                         }
      <div data-tauri-drag-region className="flex items-center gap-2 pointer-events-none">
        <span className="ptitle-brand">Wren</span>
      </div>
      <div data-tauri-drag-region className="flex-1 h-full" />
      {!compact && <UsagePill className="mr-3" />}
      <div className="flex h-full" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <WinButton label="Minimize" onClick={ctl((w) => w.minimize())}>
          <Minus size={16} strokeWidth={1.5} />
        </WinButton>
        <WinButton label={max ? 'Restore' : 'Maximize'} onClick={ctl((w) => w.toggleMaximize())}>
          {max ? <Copy size={16} strokeWidth={1.5} className="-scale-x-100" /> : <Square size={16} strokeWidth={1.5} />}
        </WinButton>
        <WinButton label="Close" danger onClick={ctl((w) => w.close())}>
          <X size={16} strokeWidth={1.5} />
        </WinButton>
      </div>
    </header>
  );
}

function WinButton({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cx('pwin', danger && 'pwin-close')}>
      {children}
    </button>
  );
}

                                                          

                                                                                                                                                                   
















export type HostSurface = 'window' | 'notch';

export function useHostSurface(): HostSurface {
  const read = () => (document.documentElement.dataset.surface === 'notch' ? 'notch' : 'window');
  const [surface, setSurface] = useState<HostSurface>(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setSurface(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-surface'] });
    return () => obs.disconnect();
  }, []);
  return surface;
}

                                                                                                 
  
                                                                                                
                                                                                              
                                                                                      
function NotchNav({ page }: { page: string }) {
                                                                                                
                                                                                                 
                                                                                           
                                                                                               
                                                                                               
                                                                                         
  const owner = NAV.find((n) => page === n.id || !!n.children?.includes(page));
  const kids = owner?.children ? [owner.landing && owner.landing !== owner.id ? owner.landing : owner.id, ...owner.children.filter((c) => c !== owner.landing)] : [];
                                                                                                 
                                                                                           
                                                                                     
  const subRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = subRef.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on) return;
    const left = on.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft) row.scrollLeft = Math.max(0, left - 16);
    else if (left + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left + on.offsetWidth - row.clientWidth + 16;
  }, [page]);
  return (
    <div className="flex-none flex flex-col gap-1 pb-2">
      <nav aria-label="Pages" className="notch-nav flex items-center gap-0.5 px-1.5">
        {NAV.map((n) => {
          const here = owner?.id === n.id;
          return (
            <a
              key={n.id}
              href={`#${n.landing ?? n.id}`}
              aria-current={here ? 'page' : undefined}
              className={cx(
                'notch-nav-link flex items-center gap-1.5 h-7 px-2.5 rounded-full t-xs no-underline whitespace-nowrap transition-colors',
                here ? 'bg-surface-3 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
              )}
            >
              <n.icon size={14} />
              {n.label}
            </a>
          );
        })}
      </nav>
      {kids.length > 1 && (
        <nav ref={subRef} aria-label={`${owner!.label} pages`} className="notch-nav notch-subnav flex items-center gap-0.5 px-1.5">
          {kids
            .map((id) => pageById(id))
            .filter((p): p is PageDef => !!p)
            .map((p) => {
              const active = page === p.id;
              return (
                <a key={p.id} href={`#${p.id}`} aria-current={active ? 'page' : undefined} className={cx('notch-subnav-link no-underline whitespace-nowrap', active && 'notch-subnav-on')}>
                  {p.label}
                </a>
              );
            })}
        </nav>
      )}
    </div>
  );
}

                                   

const pageById = (id: string) => PAGES.find((p) => p.id === id);

                                                                                             
                                                                                                  
                                                                                             
                                                                                                 
                                                                                              
                                                            
const SIDE_TOP = ['chat', 'tasks', 'sessions', 'agents', 'tutorials'];
const SIDE_SETTINGS = ['general', 'appearance', 'voice', 'models', 'privacy', 'shortcuts', 'memory', 'reminders', 'routines', 'connectors', 'diagnostics', 'about'];

function Sidebar({ page }: { page: string }) {
  const open = useOpenTaskCount();
  const link = (id: string, sub?: boolean) => {
    const p = pageById(id);
    if (!p) return null;
    const count = id === 'tasks' && open > 0 ? open : null;
    return (
      <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined} title={p.label} aria-label={count != null ? `${p.label}, ${count} open` : undefined} className={cx('pnav-link', sub && 'pnav-sub')}>
        <p.icon size={16} />
        <span className="pnav-text">{p.label}</span>
        {count != null && (
          <span className="pnav-count" aria-hidden>
            {count}
          </span>
        )}
      </a>
    );
  };
  return (
    <nav aria-label="Pages" className="pnav">
      {SIDE_TOP.map((id) => link(id))}
      <p className="pnav-label">Settings</p>
      <span className="pnav-rule" aria-hidden />
      {SIDE_SETTINGS.map((id) => link(id, true))}
      <StatusFooter />
    </nav>
  );
}

                                                                                             
                                                                                                    
function useOpenTaskCount(): number {
  const [n, setN] = useState(0);
  const read = useCallback(() => {
    brain()
      .then(async (b) => {
        const all = await b.tasks.list();
        setN(all.filter((t) => OPEN_TASK.includes(t.status)).length);
      })
      .catch(() => {});
  }, []);
  useEffect(read, [read]);
                                                                                              
  const later = useCallback(() => void setTimeout(read, 0), [read]);
  useEvent('task:update', later);
  useEvent('tasks:all', later);
  return n;
}

const OPEN_TASK: TaskStatus[] = ['starting', 'queued', 'running', 'needs-you'];
