                                                                                                
                                                                                                         
                                                       
  
                                                                                                 
                                                                                            
                                                                                               
                                                                                                
                                                                               
import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Ear, HardDrive, Trash2 } from 'lucide-react';
import { Badge, Button, cx, ErrorNote, toast } from '../ui';
import { brain, useSettings, type Brain, type DownloadProgress } from './api';

export function fmtBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (n >= 1024 * 1024) return `${Math.round(n / (1024 * 1024))} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

type Kind = 'voice' | 'speech';
type State = { phase: 'checking' | 'missing' | 'downloading' | 'ready' | 'error'; pct: number | null; detail?: string; bytes?: number; error?: string };

function api(b: Brain, kind: Kind) {
  return kind === 'voice'
    ? { ready: () => b.voices.available(), download: (f?: (p: DownloadProgress) => void) => b.voices.download(f), onProgress: (f: (p: DownloadProgress) => void) => b.voices.onProgress(f), cacheSize: () => b.voices.cacheSize(), clearCache: () => b.voices.clearCache() }
    : { ready: () => b.speech.ready(), download: (f?: (p: DownloadProgress) => void) => b.speech.download(f), onProgress: (f: (p: DownloadProgress) => void) => b.speech.onProgress(f), cacheSize: () => b.speech.cacheSize(), clearCache: () => b.speech.clearCache() };
}

                                                                                         
export function useLocalModel(kind: Kind) {
  const [st, setSt] = useState<State>({ phase: 'checking', pct: null });
  const off = useRef<(() => void) | null>(null);

  const check = useCallback(async () => {
    try {
      const a = api(await brain(), kind);
      const ok = await a.ready();
      const bytes = await a.cacheSize().catch(() => undefined);
      setSt((s) => (s.phase === 'downloading' ? s : { phase: ok ? 'ready' : 'missing', pct: null, bytes }));
    } catch (e) {
      setSt({ phase: 'error', pct: null, error: (e as Error).message });
    }
  }, [kind]);
  useEffect(() => {
    check();
    return () => off.current?.();
  }, [check]);

  const download = useCallback(async () => {
    setSt({ phase: 'downloading', pct: null, detail: 'Starting' });
    try {
      const a = api(await brain(), kind);
      const onP = (p: DownloadProgress) => {
        const raw = p.pct ?? p.progress ?? (p.loaded && p.total ? (p.loaded / p.total) * 100 : null);
        if (p.status === 'done' || p.status === 'ready') return;
        setSt({ phase: 'downloading', pct: raw === null || raw === undefined ? null : Math.max(0, Math.min(100, raw)), detail: p.file ?? p.status });
      };
      off.current?.();
      off.current = a.onProgress(onP);
      await a.download(onP);
      off.current?.();
      off.current = null;
      const bytes = await a.cacheSize().catch(() => undefined);
      setSt({ phase: 'ready', pct: 100, bytes });
      toast({ title: kind === 'voice' ? 'Local voice ready' : 'Local speech recognition ready', description: 'It now works with no network at all.', tone: 'success' });
    } catch (e) {
      off.current?.();
      off.current = null;
      setSt({ phase: 'error', pct: null, error: (e as Error).message });
    }
  }, [kind]);

  const clear = useCallback(async () => {
    try {
      await api(await brain(), kind).clearCache();
      toast({ title: kind === 'voice' ? 'Local voice removed' : 'Speech model removed', tone: 'neutral' });
      await check();
    } catch (e) {
      toast({ title: 'Could not clear', description: (e as Error).message, tone: 'danger' });
    }
  }, [check, kind]);

  return { ...st, check, download, clear };
}

                                                                                                
                                                                                              
function useVoiceMb(kind: Kind): number | null {
  const { s } = useSettings();
  const quality = s.voice.localQuality;
  const [mb, setMb] = useState<number | null>(null);
  useEffect(() => {
    if (kind !== 'voice') return;
    let alive = true;
    void import('../../shared/brain/voices')
      .then((m) => {
        if (alive) setMb(m.localDownloadMb());
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [kind, quality]);
  return mb;
}

                                                                                                               
                                                                                                          
export function useLocalVoiceMb(): number | null {
  return useVoiceMb('voice');
}

type Copy = { title: string; mb: string; readyLine: string; missingLine: string; compactTitle: string; compactMissing: string };

function copyFor(kind: Kind, voiceMb: number | null): Copy {
  if (kind === 'speech') return COPY.speech;
                                                                                      
  const long = voiceMb ? `A one-time download of ${voiceMb} MB` : 'One download';
  const short = voiceMb ? `One download of ${voiceMb} MB` : 'One download';
                                                                                     
                                                                        
  return {
    title: 'Natural voice download',
    mb: voiceMb ? `${voiceMb} MB` : 'one download',
    readyLine: 'Speaks with no network at all',
    missingLine: `${long}. Wren gets it by itself shortly after it starts`,
    compactTitle: 'Local voice for offline use',
    compactMissing: `${short}, then it never needs the internet. Optional: Windows voices work without it.`,
  };
}

const COPY: Record<'speech', Copy> = {
  speech: {
    title: 'Speech model download',
    mb: 'about 145 MB',
    readyLine: 'Runs on this PC, your voice never leaves it',
    missingLine: 'Downloads once, the first time you talk',
    compactTitle: 'Local speech recognition',
    compactMissing: 'Downloaded once the first time you talk; get it now to be ready offline.',
  },
};

function ModelCard({ kind, compact, className }: { kind: Kind; compact?: boolean; className?: string }) {
  const m = useLocalModel(kind);
  const c = copyFor(kind, useVoiceMb(kind));
  const busy = m.phase === 'downloading';
  const Icon = kind === 'voice' ? HardDrive : Ear;
  const bar = (
    <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={m.pct ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-label="Download progress">
      {                                                                                      
                                                                   }
      <div className="h-full w-full rounded-full bg-accent origin-left transition-transform duration-300 ease-out" style={{ transform: `scaleX(${m.pct === null ? 0.33 : Math.max(0, Math.min(100, m.pct)) / 100})`, opacity: m.pct === null ? 0.6 : 1 }} />
    </div>
  );

  if (compact) {
    return (
      <div className={cx('card p-3.5 flex flex-col gap-2', className)}>
        <div className="flex items-center gap-3 flex-wrap">
          <Icon size={16} className="text-ink-2 flex-none" />
          <div className="flex-1 min-w-[16ch]">
            <div className="t-sm font-medium">{c.compactTitle}</div>
            <div className="t-xs font-normal text-ink-2">{m.phase === 'ready' ? 'Downloaded. Works with no network.' : m.phase === 'downloading' ? `Downloading${m.pct !== null ? ` ${Math.round(m.pct)}%` : ''}${m.detail ? ` · ${m.detail}` : ''}` : c.compactMissing}</div>
          </div>
          {m.phase === 'ready' ? (
            <Badge tone="success" dot>
              Ready
            </Badge>
          ) : (
            <Button size="sm" variant="primary" icon={<Download size={13} />} loading={busy} disabled={m.phase === 'checking'} onClick={m.download}>
              Download now
            </Button>
          )}
        </div>
        {busy && bar}
        {m.phase === 'error' && <ErrorNote error={m.error} retry={m.download} />}
      </div>
    );
  }

  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div className="row !px-0 !py-0 !min-h-0">
        <div>
          <div className="row-t flex items-center gap-2">
            {c.title}
            {m.phase === 'ready' && (
              <Badge tone="success" dot>
                Installed
              </Badge>
            )}
            {m.phase === 'missing' && <Badge>Not downloaded</Badge>}
            {m.phase === 'downloading' && <Badge tone="accent">Downloading</Badge>}
          </div>
          <div className="row-s">{m.phase === 'ready' ? `${c.readyLine}, ${m.bytes ? fmtBytes(m.bytes) : c.mb} on disk` : c.missingLine}</div>
        </div>
        <div className="flex items-center gap-2">
          {m.phase === 'ready' ? (
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} strokeWidth={1.5} />} onClick={m.clear}>
              Clear {m.bytes ? fmtBytes(m.bytes) : ''}
            </Button>
          ) : (
            <Button size="sm" icon={<Download size={14} strokeWidth={1.5} />} loading={busy} disabled={m.phase === 'checking'} onClick={m.download}>
              Download
            </Button>
          )}
        </div>
      </div>
      {busy && (
        <div className="flex flex-col gap-1">
          {bar}
          <div className="t-xs font-normal text-ink-3 tnum">
            {m.pct !== null ? `${Math.round(m.pct)}%` : 'Working'}
            {m.detail ? ` · ${m.detail}` : ''}
          </div>
        </div>
      )}
      {m.phase === 'error' && <ErrorNote error={m.error} retry={m.check} />}
    </div>
  );
}

                                                                                             
export function LocalSpeechModel(props: { compact?: boolean; className?: string }) {
  return <ModelCard kind="voice" {...props} />;
}

                                                                                              
export function LocalSpeechRecognition(props: { compact?: boolean; className?: string }) {
  return <ModelCard kind="speech" {...props} />;
}
