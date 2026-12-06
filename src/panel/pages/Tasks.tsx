import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, FileText, FolderOpen, ListTodo, Plus, Send, Square, X } from 'lucide-react';
import { Button, Card, EmptyState, ErrorNote, Field, FieldMark, IconButton, Markdown, Select, Sheet, Skeleton, TextArea, toast, type FieldMarkKind } from '../../ui';
import { Page } from '../shell';
import { brain, clearProblem, fmtDuration, ipc, inTauri, must, reportProblem, useAsync, useEvent, useSettings, type Task, type TaskStatus } from '../api';
import { isText, outputName, type Doc } from '../doc';

const tone: Record<TaskStatus, { badge: 'neutral' | 'accent' | 'success' | 'attention' | 'danger'; label: string }> = {
  starting: { badge: 'accent', label: 'Starting' },
  queued: { badge: 'neutral', label: 'Queued' },
  running: { badge: 'accent', label: 'Working' },
  'needs-you': { badge: 'attention', label: 'Needs you' },
  done: { badge: 'success', label: 'Done' },
  failed: { badge: 'danger', label: 'Failed' },
  cancelled: { badge: 'neutral', label: 'Stopped' },
  stopped: { badge: 'neutral', label: 'Stopped' },
  'timed-out': { badge: 'danger', label: 'Timed out' },
};
const LIVE: TaskStatus[] = ['starting', 'queued', 'running'];
                                                                         
const announced = new Set<string>();

                                                                                             
                                                                             
function elapsed(task: Task): string {
  if (task.endedAt) return fmtDuration(task.startedAt, task.endedAt);
  if (!task.startedAt) return '';
  const m = Math.floor((Date.now() - task.startedAt) / 60000);
  if (m < 1) return 'just started';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export default function Tasks() {
  const { s } = useSettings();
  const list = useAsync(async () => [...(await (await brain()).tasks.list())], []);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);

                                                                                       
  useEffect(() => {
    let off: (() => void) | undefined;
    brain()
      .then((b) => {
        off = b.tasks.onUpdate?.((t) => list.set(merge(list.data ?? [], t)));
      })
      .catch(() => {});
    return () => off?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);
  useEvent<Partial<Task> & { id: string }>('task:update', (u) => list.set(merge(list.data ?? [], u)));

                                                                                                
                                                                                                 
                                                                                            
                                                                           
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);

  const sorted = useMemo(() => {
    const order: TaskStatus[] = ['needs-you', 'starting', 'running', 'queued', 'done', 'failed', 'timed-out', 'cancelled', 'stopped'];
    return [...(list.data ?? [])].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || (b.startedAt ?? 0) - (a.startedAt ?? 0));
  }, [list.data]);

                                                                                     
  useEffect(() => {
    for (const t of list.data ?? []) {
      if (t.status !== 'needs-you' || announced.has(t.id)) continue;
      announced.add(t.id);
      void import('../../../shared/features').then((f) => f.sounds.play('needs-you'));
    }
  }, [list.data]);

  return (
    <Page
      title="Tasks"
      lede="Longer work in the background with Claude Code or Codex; it asks here when it needs you"
      wide
      actions={
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setOpen(true)}>
          New task
        </Button>
      }
    >
      {list.loading && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 rounded-md" />
          <Skeleton className="h-16 rounded-md" />
        </div>
      )}
      {!list.loading && list.error && <ErrorNote error={list.error} retry={list.reload} />}
      {                                                                             }
      {!list.loading && !list.error && sorted.length === 0 && (
        <div className="card">
          <EmptyState icon={<ListTodo />} title="Nothing running" description={`Hold your talk keys and say "do this in the background", or use New task`} />
        </div>
      )}
      <div className="flex flex-col gap-3">
        {sorted.map((t) => (
          <TaskCard key={t.id} task={t} onChange={list.reload} />
        ))}
      </div>
      <NewTask open={open} onClose={() => setOpen(false)} runner={s.models.agent.runner} onStarted={list.reload} />
    </Page>
  );
}

function merge(tasks: Task[], u: Partial<Task> & { id: string }): Task[] {
  const i = tasks.findIndex((t) => t.id === u.id);
  const base: Task = i >= 0 ? tasks[i] : { id: u.id, title: u.title ?? 'Task', status: 'running', lines: [], startedAt: Date.now() };
  const lines = u.lines ?? (u.line && u.line !== base.line ? [...base.lines, u.line].slice(-400) : base.lines);
  const next: Task = { ...base, ...u, lines };
  if (next.status !== 'needs-you' && !('question' in u)) next.question = undefined;
  if (['done', 'failed', 'cancelled', 'stopped', 'timed-out'].includes(next.status)) next.endedAt = next.endedAt ?? Date.now();
  const out = [...tasks];
  if (i >= 0) out[i] = next;
  else out.unshift(next);
  return out;
}

                                                              
function markOf(s: TaskStatus): FieldMarkKind {
  if (s === 'needs-you') return 'waiting';
  if (LIVE.includes(s)) return 'working';
  if (s === 'failed' || s === 'timed-out') return 'failed';
  return 'calm';
}

                                                                                                 
                                                                                                
                                                                                          
                                                                                                      
export function TaskCard({ task, onChange, onOpenDoc }: { task: Task; onChange: () => void; onOpenDoc?: (d: Doc) => void }) {
  const [reply, setReply] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const t = tone[task.status] ?? tone.queued;
  const live = LIVE.includes(task.status);
  const lines = showAll ? task.lines : task.lines.slice(-3);
  const result = task.result ?? task.summary;

  const act = async (fn: (b: Awaited<ReturnType<typeof brain>>) => Promise<unknown> | unknown, okMsg?: string) => {
    try {
      must(await fn(await brain()));
      if (okMsg) toast({ title: okMsg, tone: 'success' });
      onChange();
      return true;
    } catch (e) {
      toast({ title: 'That did not work', description: (e as Error).message, tone: 'danger' });
      return false;
    }
  };
  const send = async (text: string) => {
    if (await act((b) => b.tasks.reply(task.id, text))) setReply('');
  };

  return (
    <Card
      lead={<FieldMark mark={markOf(task.status)} />}
      title={task.title}
      description={
        <span className="card-facts flex items-center gap-x-3 gap-y-1 flex-wrap">
          <span className="tnum">{[t.label, task.runner === 'claude' ? 'Claude Code' : task.runner === 'codex' ? 'Codex' : task.runner, task.startedAt ? elapsed(task) : ''].filter(Boolean).join(', ')}</span>
          {task.cwd && (
            <button type="button" className="inline-flex items-center gap-1 hover:text-ink truncate max-w-[40ch]" onClick={() => inTauri && ipc.open(task.cwd!)} title={task.cwd}>
              <FolderOpen size={16} strokeWidth={1.5} /> {task.cwd}
            </button>
          )}
          {                                                                             
                                                                                                  
                                                                     }
          {inTauri && !live && task.status !== 'needs-you' && task.runner === 'claude' && task.sessionId && task.cwd && (
            <button
              type="button"
              className="inline-flex items-center gap-1 hover:text-ink"
              onClick={() => void ipc.openInClaudeApp(task.cwd!, task.sessionId!).then(() => toast({ title: 'Handed to the Claude app' }), (e) => toast({ title: 'Could not open it in the Claude app', description: String(e), tone: 'attention' }))}
            >
              <ExternalLink size={16} strokeWidth={1.5} /> Open in the Claude app
            </button>
          )}
        </span>
      }
      actions={
        live || task.status === 'needs-you' ? (
          <Button size="sm" variant="secondary" icon={<Square size={16} />} onClick={() => act((b) => b.tasks.stop(task.id), 'Stopped')}>
            Stop
          </Button>
        ) : (
          <IconButton size="sm" label="Remove from the list" onClick={() => act((b) => b.tasks.forget?.(task.id))}>
            <X size={16} />
          </IconButton>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {task.brief && <p className="t-sm text-ink-2 select-text line-clamp-2">{task.brief}</p>}
        {                                                                                          
                                                                                              }
        {task.lines.length > 0 && (
          <div className="card-said-quiet flex flex-col gap-0.5 select-text">
            {lines.map((l, i) => (
              <div key={i} className="truncate">
                {l}
              </div>
            ))}
            {task.lines.length > 3 && (
              <button type="button" className="self-start t-xs text-ink-2 hover:text-ink mt-1 font-sans" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show less' : `Show all ${task.lines.length} lines`}
              </button>
            )}
          </div>
        )}
        {task.lines.length === 0 && live && <p className="card-said-quiet">{task.line || 'Starting'}</p>}
        {task.status === 'needs-you' && <p className="card-said select-text">{task.question ?? 'The task has a question for you.'}</p>}
        {task.status === 'needs-you' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <TextArea aria-label="Your reply" placeholder="Type your answer" value={reply} onChange={(e) => setReply(e.target.value)} maxRows={4} className="flex-1" onSubmit={() => reply.trim() && send(reply.trim())} />
              <Button variant="primary" icon={<Send size={16} />} disabled={!reply.trim()} onClick={() => send(reply.trim())}>
                Reply
              </Button>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => send('yes')}>
                Yes, go ahead
              </Button>
              <Button size="sm" variant="ghost" onClick={() => send('no')}>
                No
              </Button>
            </div>
          </div>
        )}
        {                                                                              
                                                                                            }
        {task.status === 'running' && task.runner === 'claude' && (
          <div className="flex items-end gap-2">
            <TextArea
              aria-label={`Something else for ${task.title} to do`}
              placeholder="Tell it something else to do"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              maxRows={3}
              className="flex-1"
              onSubmit={() => reply.trim() && send(reply.trim())}
            />
            <Button variant="secondary" icon={<Send size={16} />} disabled={!reply.trim()} onClick={() => send(reply.trim())}>
              Send
            </Button>
          </div>
        )}
        {task.error && <ErrorNote error={task.error} />}
        {result && (
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <span className="t-xs text-ink-3">Result</span>
              <Markdown text={result} className="!text-[13px] !leading-[18px] text-ink-2" />
            </div>
            <IconButton
              size="sm"
              label="Copy result"
              onClick={async () => {
                await navigator.clipboard.writeText(result);
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            >
              {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
            </IconButton>
          </div>
        )}
      </div>
      {!live && <Artifacts task={task} onOpenDoc={onOpenDoc} />}
    </Card>
  );
}

                                                                                                 
                                                                                               
                                                                                   
                                        
function Artifacts({ task, onOpenDoc }: { task: Task; onOpenDoc?: (d: Doc) => void }) {
  const [found, setFound] = useState<ArtifactRow[]>([]);
  const [dataDir, setDataDir] = useState('');
  useEffect(() => {
    if (!onOpenDoc || !inTauri) return;
    let alive = true;
    ipc.dataDir().then(
      (d) => alive && setDataDir(d),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [onOpenDoc]);
  const [failed, setFailed] = useState<string | null>(null);
  const problemId = `artifacts-${task.id}`;
  useEffect(() => {
    let alive = true;
    const look = async () => {
      const { artifacts } = await import('../../../shared/features');
                                                                                   
      const rel = /[\\/]tasks[\\/]([A-Za-z0-9]+)$/.exec(task.cwd ?? '')?.[0]?.replace(/^[\\/]/, '').replace(/\\/g, '/');
      return artifacts.find(task, rel ? rel : undefined);
    };
    look().then(
      (list) => {
        if (!alive) return;
        setFound(list);
        setFailed(null);
        clearProblem(problemId);
      },
      (e) => {
        if (!alive) return;
                                                                                               
                                                                                                  
        const message = `Could not look for what "${task.title}" made: ${(e as Error).message}`;
        setFailed(message);
        reportProblem(problemId, 'Tasks', message);
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, task.status, task.summary, task.result, task.lines.length]);
  useEffect(() => () => clearProblem(problemId), [problemId]);
  if (failed) return <p className="mt-3 t-xs text-danger select-text">{failed}</p>;
  if (found.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {found.map((a) => {
        const name = onOpenDoc && a.kind === 'file' && isText(a.target) ? outputName(a.target, dataDir, task.id) : null;
        return (
          <Button
            key={a.target}
            size="sm"
            icon={a.kind === 'link' ? <ExternalLink size={12} /> : a.kind === 'folder' ? <FolderOpen size={12} /> : <FileText size={12} />}
            title={a.target}
            onClick={() => (name && onOpenDoc ? onOpenDoc({ kind: 'file', taskId: task.id, title: name, name, abs: a.target }) : inTauri && ipc.open(a.target).catch(() => {}))}
          >
            {a.label}
          </Button>
        );
      })}
    </div>
  );
}

type ArtifactRow = { kind: 'file' | 'folder' | 'link'; label: string; target: string; detail: string };

function NewTask({ open, onClose, runner, onStarted }: { open: boolean; onClose: () => void; runner: 'claude' | 'codex'; onStarted: () => void }) {
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [cwd, setCwd] = useState('');
  const [r, setR] = useState<'claude' | 'codex'>(runner);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const b = await brain();
      must(await b.tasks.start({ title: title.trim() || brief.trim().slice(0, 60), brief: brief.trim(), runner: r, cwd: cwd.trim() || undefined }));
      toast({ title: 'Task started', description: title || brief.slice(0, 60), tone: 'success' });
      setTitle('');
      setBrief('');
      onStarted();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New background task"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} disabled={!brief.trim()} onClick={start}>
            Start
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextArea label="What should it do?" placeholder="Rename every screenshot on my desktop by date, then zip them" value={brief} onChange={(e) => setBrief(e.target.value)} maxRows={8} autoFocus />
        <Field label="Short title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tidy screenshots" />
        <Field label="Folder to work in (optional)" value={cwd} onChange={(e) => setCwd(e.target.value)} placeholder="C:\Users\you\Desktop" hint="Leave empty to use your home folder." />
        <Select label="Run with" value={r} onChange={(v) => setR(v as 'claude' | 'codex')} options={[{ value: 'claude', label: 'Claude Code (your Claude subscription)' }, { value: 'codex', label: 'Codex (your ChatGPT subscription)' }]} />
        {err && <ErrorNote error={err} />}
      </div>
    </Sheet>
  );
}
