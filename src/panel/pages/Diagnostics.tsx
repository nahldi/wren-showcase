import { useEffect, useRef, useState } from 'react';
import { FolderOpen, RefreshCw } from 'lucide-react';
import { Badge, Button, ErrorNote, IconButton, modelName, providerName, Skeleton, SkeletonRows, Toggle, toast } from '../../ui';
import { Group, Page, Row } from '../shell';
import { brain, fmtAgo, fmtMs, inTauri, ipc, NotConnected, useAsync, type HistoryItem } from '../api';
import { gapCounts } from '../../../shared/brain/gap';

                                                                                                  
type LogRow = { at: number; kind: string; what: string; reason?: string; said?: string };
                                                                                                   
const GAPS_SHOWN = 5;

                                                                                               
                                                                                        
function fromCore<T>(fn: () => Promise<T>): () => Promise<T> {
  return () => (inTauri ? fn() : Promise.reject(new NotConnected()));
}

  
                                                                                                                                                                                           
   




const STAGES: { key: string; label: string }[] = [
  { key: 'spoke', label: 'You spoke for' },
  { key: 'stt', label: 'Heard the words' },
  { key: 'capture', label: 'Screen captured' },
  { key: 'smart', label: 'Screen read (OCR and UI tree)' },
  { key: 'prompt', label: 'Prompt assembled' },
  { key: 'firstToken', label: 'First token back' },
  { key: 'firstWord', label: 'First word spoken' },
  { key: 'stream', label: 'Whole answer streamed' },
  { key: 'total', label: 'Key up to done' },
];

                                                                              
const WINDOW_WORDS: Record<string, { title: string; sub: string }> = {
  overlay: { title: 'Notch and drawings', sub: 'The notch, the peek, the cursor companion and its marks' },
  quickbar: { title: 'Quick bar', sub: 'Where you type a question' },
  panel: { title: 'This window', sub: 'Chat, tasks, sessions and settings' },
};

export default function Diagnostics() {
  const [live, setLive] = useState(false);
  const metrics = useAsync(fromCore(() => ipc.metrics()), []);
  const privacy = useAsync(fromCore(() => ipc.privacyCheck()), []);
  const bridge = useAsync(fromCore(() => ipc.bridgeInfo()), []);
  const paths = useAsync(fromCore(async () => ({ data: await ipc.dataDir(), home: await ipc.homeDir() })), []);
  const turns = useAsync(fromCore(async () => (await (await brain()).history.list(8)) as HistoryItem[]), []);
                                                                                
                                                                                                  
  const gaps = useAsync(
    fromCore(async () => {
      const b = (await brain()) as unknown as { errors?: { list(limit?: number): Promise<LogRow[]> } };
      const rows = (await b.errors?.list(500)) ?? [];
      return rows.filter((r) => r.kind === 'gap');
    }),
    [],
  );
  const [peak, setPeak] = useState<{ ws: number; at: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);

                                                                                                
                                                                                               
                                                                                                  
  useEffect(() => {
    const clear = () => {
      if (timer.current !== undefined) window.clearInterval(timer.current);
      timer.current = undefined;
    };
    const sync = () => {
      clear();
      if (live && document.visibilityState === 'visible') timer.current = window.setInterval(() => metrics.reload(), 2000);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('blur', sync);
    window.addEventListener('focus', sync);
    return () => {
      clear();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('blur', sync);
      window.removeEventListener('focus', sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  useEffect(() => {
    const m = metrics.data;
    if (!m) return;
    setPeak((p) => (!p || m.workingSetMB > p.ws ? { ws: m.workingSetMB, at: Date.now() } : p));
  }, [metrics.data]);

  const last = turns.data?.[0];

  return (
    <Page
      title="Diagnostics"
      lede="What Wren costs and where its time goes, read from the core itself"
      actions={
        <Button icon={<RefreshCw size={14} />} onClick={() => {
          metrics.reload();
          privacy.reload();
          turns.reload();
          gaps.reload();
        }}>
          Refresh
        </Button>
      }
    >
      <Group label="Right now" note="The whole app, core and webviews together, as Windows reports it">
        {                                                                    }
        {metrics.loading && <SkeletonRows rows={6} />}
        {metrics.error && <ErrorNote error={metrics.error} retry={metrics.reload} />}
        {metrics.data && (
          <>
            {                                                                               
                                                      }
            <Row title="Memory" sub={`${metrics.data.processes} processes, ${metrics.data.threads} threads${peak ? `, highest seen ${peak.ws.toFixed(1)} MB` : ''}`}>
              <span className="tnum t-sm diag-value">{metrics.data.workingSetMB.toFixed(1)} MB</span>
            </Row>
            <Row title="Committed" sub="Including what is paged out">
              <span className="tnum t-sm diag-value">{metrics.data.commitMB.toFixed(1)} MB</span>
            </Row>
            <Row title="Last screen capture" sub="One monitor, scaled and encoded">
              <span className="tnum t-sm diag-value">{metrics.data.captureMs ? `${metrics.data.captureMs} ms` : 'not yet'}</span>
            </Row>
            <Row title="Last screen read" sub="Text and window controls, read together">
              <span className="tnum t-sm diag-value">{metrics.data.contextMs ? `${metrics.data.contextMs} ms` : 'not yet'}</span>
            </Row>
            <Row title="Screen watches" sub="Two at most, each with an expiry">
              <span className="tnum t-sm diag-value">{metrics.data.watches}</span>
            </Row>
            <Row title="Keep sampling" sub="Every two seconds while this page is open and in front">
              <Toggle checked={live} onChange={setLive} />
            </Row>
          </>
        )}
      </Group>

      <Group label="Where the last turn's time went" note="Measured per stage on every turn, not estimated">
        {turns.loading && <SkeletonRows rows={4} />}
        {turns.error && <ErrorNote error={turns.error} retry={turns.reload} />}
        {turns.data && !last && <p className="t-sm text-ink-2 px-1">No turns yet. Hold the talk keys and ask something, then come back.</p>}
        {last && (
          <>
            <Row title={last.question?.slice(0, 90) || 'Last turn'} sub={`${fmtAgo(last.at)}${last.model ? ` with ${modelName(last.model)}` : ''}${last.provider ? ` on ${providerName(last.provider)}` : ''}`}>
              {last.error ? <Badge tone="danger">failed</Badge> : <Badge>{last.kind ?? 'voice'}</Badge>}
            </Row>
            {STAGES.filter((s) => last.timings?.[s.key] !== undefined).map((s) => (
              <Row key={s.key} title={s.label}>
                <span className="tnum t-sm diag-value">{fmtMs(last.timings?.[s.key])}</span>
              </Row>
            ))}
            {last.plan?.map((w) => (
              <Row key={w.window} title={`Plan used, ${w.window} window`} sub={w.resetsAt ? `resets ${new Date(w.resetsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : undefined}>
                <span className="tnum t-sm diag-value">{Math.round(w.usedPct)}%</span>
              </Row>
            ))}
          </>
        )}
      </Group>

      <Group label="What Wren said no to" note="Each answer that declined or was blocked is kept in the error log, so the gap can be closed">
        {gaps.loading && <SkeletonRows rows={2} />}
        {gaps.error && <ErrorNote error={gaps.error} retry={gaps.reload} />}
        {gaps.data && <Gaps rows={gaps.data} />}
      </Group>

      <Group label="Privacy, from the operating system" note="Read back from Windows, so this is what is true rather than what was asked for">
        {privacy.loading && <SkeletonRows rows={3} />}
        {privacy.error && <ErrorNote error={privacy.error} retry={privacy.reload} />}
        {privacy.data && (
          <>
            {                                                                                  
                                                                            }
            {Object.entries(privacy.data.windows).map(([name, w]) => (
              <Row key={name} title={WINDOW_WORDS[name]?.title ?? name} sub={WINDOW_WORDS[name]?.sub ?? w.state}>
                <Badge tone={w.hidden ? 'neutral' : 'attention'}>{w.hidden ? 'out of captures' : 'visible to captures'}</Badge>
              </Row>
            ))}
            <Row title="Local only mode" sub="On, the core refuses every request that leaves this PC">
              <Badge tone={privacy.data.localOnly ? 'neutral' : 'attention'}>{privacy.data.localOnly ? 'on' : 'off'}</Badge>
            </Row>
            <NetAudit />
          </>
        )}
      </Group>

      <Group label="This machine" note="Where Wren keeps things, and the local bridge your agents and hooks can call">
        {paths.data && (
          <>
            <Row title="Data folder" sub={paths.data.data}>
              <IconButton label="Open the folder" onClick={() => ipc.open(paths.data!.data).catch(() => {})}>
                <FolderOpen size={15} />
              </IconButton>
            </Row>
            <Row title="Logs" sub={`${paths.data.data}\\logs`}>
              <IconButton label="Open the logs folder" onClick={() => ipc.open(`${paths.data!.data}\\logs`).catch(() => {})}>
                <FolderOpen size={15} />
              </IconButton>
            </Row>
          </>
        )}
        <Row title="Local bridge" sub={bridge.data ? `listening on ${bridge.data.url}, token protected` : 'not running'}>
          {bridge.data && (
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(bridge.data!.url);
                toast({ title: 'Address copied', description: 'The token is in bridge.json in the data folder, and it is never shown here.' });
              }}
            >
              Copy the address
            </Button>
          )}
        </Row>
      </Group>
    </Page>
  );
}

                                                                                                
function Gaps({ rows }: { rows: LogRow[] }) {
  const counts = gapCounts(rows, Date.now());
  const earlier = counts.days.filter((d) => d.n > 0).slice(0, 7);
  const dayWord = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <>
      <Row title="Today" sub={earlier.length ? `By day: ${earlier.map((d) => `${dayWord(d.day)} ${d.n}`).join(', ')}` : 'Nothing in the log yet'}>
        <span className="tnum t-sm diag-value">{counts.today}</span>
      </Row>
      {rows.slice(0, GAPS_SHOWN).map((g, i) => (
        <Row key={`${g.at}-${i}`} title={g.what.slice(0, 90) || 'A question'} sub={`${fmtAgo(g.at)}${g.said ? `: ${g.said}` : ''}`}>
          <Badge tone={g.reason === 'blocked' ? 'attention' : 'neutral'}>{g.reason === 'blocked' ? 'blocked' : 'declined'}</Badge>
        </Row>
      ))}
    </>
  );
}

                                                                                 
function NetAudit() {
  const audit = useAsync(async () => {
    if (!inTauri) return null;
    const b = (await brain()) as unknown as { netAudit?: () => { localOnly: boolean; blocked: number; attempts: unknown[] } };
    return b.netAudit?.() ?? null;
  }, []);
  if (!audit.data) return null;
  return (
    <Row title="Outbound calls this window" sub="Counted by the guard every request from this window goes through">
      <span className="tnum t-sm diag-value">
        {audit.data.attempts.length} tried, {audit.data.blocked} refused
      </span>
    </Row>
  );
}
