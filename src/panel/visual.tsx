import { useEffect, useRef, useState } from 'react';
import { Box, ChartColumn, Maximize2, PenLine } from 'lucide-react';
import { Button, Sheet, toast } from '../ui';
import { emit } from '../../shared/ipc';
import { inTauri } from './api';

   
                                                                 
  
                                                                                                   
                                                                                                  
                                                                                                  
                                                                                                 
                                                                                          
  
                                                                                                
                      
   
export type StoredVisual =
  | { kind: 'scene3d'; v: 1; lines: string; title: string }
  | { kind: 'chart'; v: 1; spec: unknown }
  | { kind: 'card'; v: 1; script: string };

                                                                         
const TILE_W = 240;
const TILE_H = 180;

   
                                                                                                                                                                                                                                              
   


const previews = new Map<string, Promise<string>>();
const PREVIEW_MAX = 40;

   
                                                                                                                                                                                            
   



const DISK_PREFIX = 'wren.vt.';
const DISK_INDEX = 'wren.vt.index';

function diskGet(key: string): string | null {
  try {
    return localStorage.getItem(DISK_PREFIX + key);
  } catch {
    return null;
  }
}

function diskPut(key: string, url: string) {
  try {
    const index: string[] = JSON.parse(localStorage.getItem(DISK_INDEX) ?? '[]').filter((k: unknown) => typeof k === 'string' && k !== key);
    index.push(key);
    while (index.length > PREVIEW_MAX) localStorage.removeItem(DISK_PREFIX + index.shift());
    localStorage.setItem(DISK_PREFIX + key, url);
    localStorage.setItem(DISK_INDEX, JSON.stringify(index));
  } catch {
                                                                      
  }
}

   
                                                                                                 
                                                                                               
                             
   
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(make: () => Promise<T>): Promise<T> {
  const run = turn.then(() => new Promise<void>((r) => window.setTimeout(r, 16))).then(make);
  turn = run.catch(() => undefined);
  return run;
}

function previewOf(id: string, v: StoredVisual, dark: boolean): Promise<string> {
  const key = `${id}|${dark ? 'd' : 'l'}`;
  let p = previews.get(key);
  if (p) {
    previews.delete(key);
    previews.set(key, p);
    return p;
  }
  const saved = diskGet(key);
  if (saved) {
    p = Promise.resolve(saved);
  } else {
    p = inTurn(() =>
      v.kind === 'scene3d'
        ? import('../scene3d/mount').then((m) => m.previewStoredScene(v.lines, { width: TILE_W, height: TILE_H, backdrop: dark ? 'dark' : 'light', pixelRatio: 2 }))
        : v.kind === 'chart'
          ? import('../charts/mount').then((m) => m.previewStoredChart(v.spec, { theme: dark ? 'dark' : 'paper', maxWidth: TILE_W * 2 }))
          : Promise.resolve(''),
    );
  }
  const made: Promise<string> = p.catch(() => '').then((url) => {
    if (!url && previews.get(key) === made) previews.delete(key);
    else if (url && !saved) diskPut(key, url);
    return url;
  });
  if (previews.size >= PREVIEW_MAX) previews.delete(previews.keys().next().value as string);
  previews.set(key, made);
  return made;
}

function isDark(): boolean {
  const t = document.documentElement.dataset.theme;
  if (t === 'dark') return true;
  if (t === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

const KIND_WORD: Record<StoredVisual['kind'], string> = { scene3d: '3D model', chart: 'Chart', card: 'Card' };

                                                                                           
export function VisualTile({ id, visual, onAsk }: { id: string; visual: StoredVisual; onAsk?: (q: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const tile = useRef<HTMLButtonElement | null>(null);
  const dark = isDark();

                                                                                    
                                                           
  useEffect(() => {
    const el = tile.current;
    if (near || !el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (visual.kind === 'card' || !near) return;
    let on = true;
    void previewOf(id, visual, dark).then((u) => on && setSrc(u));
    return () => {
      on = false;
    };
  }, [id, visual, dark, near]);

  if (visual.kind === 'card') {
                                                                                              
    const again = () => {
      if (!inTauri) return;
      emit('visual:redraw', { kind: 'card', script: visual.script }).catch((e) => toast({ title: 'Could not draw it again', description: String(e), tone: 'danger' }));
    };
    return (
      <div className="vt vt-card">
        <PenLine size={16} strokeWidth={1.5} aria-hidden className="text-ink-3" />
        <span className="t-sm text-ink-2">Wren drew a card for this answer</span>
        <Button size="sm" variant="secondary" onClick={again}>
          Draw it again
        </Button>
      </div>
    );
  }

                                                                                                  
                                                                 
  if (src === '') return null;

  return (
    <>
      <button ref={tile} type="button" className="vt" onClick={() => setOpen(true)} aria-label={`Open the ${KIND_WORD[visual.kind].toLowerCase()}`}>
        {src ? <img src={src} alt="" width={TILE_W} height={TILE_H} className="vt-img" /> : <span className="vt-wait" aria-hidden />}
        <span className="vt-tag">
          {visual.kind === 'scene3d' ? <Box size={12} strokeWidth={1.75} aria-hidden /> : <ChartColumn size={12} strokeWidth={1.75} aria-hidden />}
          {KIND_WORD[visual.kind]}
          <Maximize2 size={12} strokeWidth={1.75} aria-hidden className="vt-open" />
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={visual.kind === 'scene3d' ? visual.title || '3D model' : 'Chart'} width={720}>
        {open && <VisualFull visual={visual} dark={dark} onAsk={onAsk ? (q) => (setOpen(false), onAsk(q)) : undefined} />}
      </Sheet>
    </>
  );
}

                                                                                          
function VisualFull({ visual, dark, onAsk }: { visual: StoredVisual; dark: boolean; onAsk?: (q: string) => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  const [problem, setProblem] = useState('');
  const [picked, setPicked] = useState<string>('');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dispose: (() => void) | null = null;
    let gone = false;
    const width = Math.min(672, el.clientWidth || 672);
    if (visual.kind === 'scene3d') {
      void import('../scene3d/mount')
        .then((m) =>
          m.mountStoredScene(el, visual.lines, {
            width,
            height: Math.round((width * 3) / 4),
            backdrop: dark ? 'dark' : 'light',
            onPick: (p) => setPicked(p.name),
          }),
        )
        .then((h) => {
          if (gone) return h.dispose();
          if (!h.parts) setProblem('Nothing in this model could be drawn again.');
          dispose = h.dispose;
        })
        .catch((e) => !gone && setProblem(`It could not be drawn: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
    } else if (visual.kind === 'chart') {
      void import('../charts/mount').then((m) => {
        if (gone) return;
        const r = m.mountStoredChart(el, visual.spec, { theme: dark ? 'dark' : 'paper', maxWidth: width });
        if (!r.ok) setProblem('This chart could not be drawn again.');
        dispose = r.dispose;
      });
    }
                                                                        
    return () => {
      gone = true;
      dispose?.();
    };
  }, [visual, dark]);

  const ask = async (name: string) => {
    if (!onAsk || visual.kind !== 'scene3d') return;
    const m = await import('../scene3d/prompt');
    onAsk(m.partAsk(name, visual.title));
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={host} className="vt-full" />
      {problem && <p className="t-sm text-ink-2">{problem}</p>}
      {visual.kind === 'scene3d' && !problem && (
        <div className="flex items-center gap-3 min-h-8">
          <p className="t-sm text-ink-3 flex-1">{picked ? picked : 'Drag to turn it, scroll to zoom, click a part to ask about it'}</p>
          {picked && onAsk && (
            <Button size="sm" onClick={() => void ask(picked)}>
              Ask about {picked.length > 24 ? `${picked.slice(0, 23)}…` : picked}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
