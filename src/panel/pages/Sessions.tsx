import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, FolderOpen, MessageSquare, Plus, Send, TerminalSquare } from 'lucide-react';
import { Button, Card, cx, EmptyState, ErrorNote, Field, Select, Sheet, Skeleton, Tabs, TextArea, Toggle, toast } from '../../ui';
import { Page } from '../shell';
import { brain, fmtAgo, inTauri, ipc, must, NotConnected, useAsync, useEvent, useSettings, type CreateSpec, type Session } from '../api';
import { SESSIONS_READ, SESSIONS_SHOWN, splitSessions } from '../../../shared/brain/sessionkinds';

                                                                                                 
                                                                                               
                                                                                               
                                                                                           
async function loadSessions(): Promise<{ rows: Session[]; problem: string }> {
  const b = await brain();
                                                                                                  
                                                                                              
  const rows = await b.sessions.list(SESSIONS_READ);
  return { rows, problem: b.sessions.problem?.() ?? '' };
}

export default function Sessions() {
  const { s } = useSettings();
  const list = useAsync(loadSessions, []);
  const cli = useAsync(async () => (inTauri ? { claude: await ipc.which('claude'), codex: await ipc.which('codex') } : Promise.reject(new NotConnected())), []);
  const [filter, setFilter] = useState<'all' | 'claude' | 'codex'>('all');
  const [newApp, setNewApp] = useState<CreateSpec['app'] | null>(null);

  useEvent<{ kind: string; id: string; title: string; cwd: string }>('sessions:finished', (e) => {
    toast({ title: `${e.kind === 'claude' ? 'Claude Code' : 'Codex'} finished a turn`, description: e.title, tone: 'success' });
    list.reload();
  });

  const items = useMemo(() => (list.data?.rows ?? []).filter((x) => filter === 'all' || x.kind === filter).sort((a, b) => b.updated_ms - a.updated_ms), [list.data, filter]);
  const indexProblem = list.data?.problem ?? '';
                                                                                      
                                                                                                                   
                                                                                              
  const dataDir = useAsync(async () => (inTauri ? ipc.dataDir().catch(() => '') : ''), []);
  const [withRuns, setWithRuns] = useState(false);
  const [showAll, setShowAll] = useState(false);
                                                                                               
                                                                             
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const { listed, folded } = useMemo(() => splitSessions(items, dataDir.data ?? '', withRuns), [items, dataDir.data, withRuns]);
  const shown = showAll ? listed : listed.slice(0, SESSIONS_SHOWN);
  const waiting = list.loading || dataDir.loading;
                                                                                          
                                                        
  const listEl = useRef<HTMLDivElement>(null);
  const focusCard = useRef<number | null>(null);
  useEffect(() => {
    if (focusCard.current == null) return;
    const at = focusCard.current;
    focusCard.current = null;
    listEl.current?.querySelectorAll<HTMLButtonElement>('button[aria-label^="Message "]')[at]?.focus();
  }, [showAll]);

  return (
    <Page
      title="Sessions"
      lede="Message a session, or start a new one"
      actions={
        <>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setNewApp('claude-code')} disabled={!s.sessions.claudeEnabled}>
            New Claude Code
          </Button>
          <Button icon={<Plus size={14} />} onClick={() => setNewApp('codex')} disabled={!s.sessions.codexEnabled}>
            New Codex
          </Button>
          <Button variant="ghost" icon={<ExternalLink size={14} />} onClick={() => setNewApp('claude-web')}>
            Web chat
          </Button>
        </>
      }
    >
      {cli.data && (!cli.data.claude || !cli.data.codex) && (
        <Card tone="attention">
          <p className="t-sm">
            {!cli.data.claude && (
              <>
                The <code className="t-mono">claude</code> command is not installed. Install Claude Code with <code className="t-mono select-text">npm i -g @anthropic-ai/claude-code</code>.{' '}
              </>
            )}
            {!cli.data.codex && (
              <>
                The <code className="t-mono">codex</code> command is not installed. Install it with <code className="t-mono select-text">npm i -g @openai/codex</code>.
              </>
            )}
          </p>
        </Card>
      )}
      <Tabs aria-label="Filter sessions" tabs={[{ id: 'all', label: 'All' }, { id: 'claude', label: 'Claude Code' }, { id: 'codex', label: 'Codex' }]} value={filter} onChange={(v) => setFilter(v as typeof filter)} className="self-start" />
      {waiting && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-md" />
          <Skeleton className="h-20 rounded-md" />
        </div>
      )}
      {!waiting && list.error && <ErrorNote error={list.error} retry={list.reload} />}
      {!waiting && !list.error && indexProblem && <ErrorNote error={indexProblem} retry={list.reload} />}
      {!waiting && !list.error && !indexProblem && listed.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<TerminalSquare />}
            title={folded ? 'No sessions of your own here' : 'No sessions found'}
            description={folded ? 'Only one-off runs were found. Sessions you start in a project folder appear here' : 'Sessions appear here once you have run Claude Code or Codex on this PC'}
            action={<Button size="sm" onClick={() => setNewApp('claude-code')}>Start one</Button>}
          />
        </div>
      )}
      {                                                                                 
                                                                                              
                                                             }
      {!waiting && (
        <div ref={listEl} className="flex flex-col gap-3">
          {shown.map((x) => {
            const key = `${x.kind}:${x.id}`;
            return <SessionCard key={key} session={x} replying={replyTo === key} onReply={(on) => setReplyTo(on ? key : null)} />;
          })}
        </div>
      )}
      {!waiting && (listed.length > shown.length || folded > 0) && (
        <div className="flex items-center gap-2 flex-wrap">
          {listed.length > shown.length && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                focusCard.current = shown.length;
                setShowAll(true);
              }}
            >
              Show all {listed.length}
            </Button>
          )}
          {folded > 0 && (
            <Button size="sm" variant="ghost" title="Single commands run in a temporary folder, and Wren's own tasks, which are on the Tasks page" onClick={() => setWithRuns(!withRuns)}>
              {withRuns ? 'Hide' : 'Show'} {folded} one-off {folded === 1 ? 'run' : 'runs'}
            </Button>
          )}
        </div>
      )}
      <NewSession app={newApp} onClose={() => setNewApp(null)} onDone={list.reload} />
    </Page>
  );
}

function SessionCard({ session, replying, onReply }: { session: Session; replying: boolean; onReply: (on: boolean) => void }) {
  const [msg, setMsg] = useState('');
  const messageButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const t = msg.trim();
    if (!t) return;
    setBusy(true);
    try {
      const b = await brain();
      const r = must(await b.sessions.send(session.id, t));
      toast({ title: `Sent to ${session.title || session.id.slice(0, 8)}`, description: (r as any)?.detail, tone: 'success' });
      setMsg('');
      onReply(false);
                                                                           
      requestAnimationFrame(() => messageButton.current?.focus());
    } catch (e) {
      toast({ title: 'Could not send', description: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card
      title={session.title || 'Untitled session'}
      description={
                                                                                                  
                                                                            
        <span className="card-facts flex items-center gap-x-3 gap-y-1 flex-wrap">
          <span className="tnum">
            {session.kind === 'claude' ? 'Claude Code' : 'Codex'}, {fmtAgo(session.updated_ms)}
          </span>
          <button type="button" className="inline-flex items-center gap-1 hover:text-ink truncate max-w-[36ch]" title={session.cwd} onClick={() => inTauri && ipc.open(session.cwd)}>
            <FolderOpen size={16} strokeWidth={1.5} /> {session.cwd}
          </button>
        </span>
      }
      actions={
        <Button ref={messageButton} size="sm" variant="ghost" icon={<MessageSquare size={16} />} aria-expanded={replying} aria-label={`Message ${session.title || 'this session'}`} onClick={() => onReply(!replying)}>
          Message
        </Button>
      }
    >
      {session.last_prompt || replying ? (
        <>
          {session.last_prompt && <p className={cx('t-sm text-ink-2 truncate select-text', replying && 'mb-3')}>Last: {session.last_prompt}</p>}
          {replying && (
            <div className="flex items-end gap-2">
              <TextArea autoFocus aria-label={`Message to ${session.title}`} placeholder="Say something to this session" value={msg} onChange={(e) => setMsg(e.target.value)} onSubmit={send} maxRows={4} className="flex-1" />
              <Button variant="primary" icon={<Send size={16} />} loading={busy} disabled={!msg.trim()} onClick={send} aria-label="Send">
                Send
              </Button>
            </div>
          )}
        </>
      ) : null}
    </Card>
  );
}

const APPS: { value: CreateSpec['app']; label: string }[] = [
  { value: 'claude-code', label: 'Claude Code (terminal in a folder)' },
  { value: 'codex', label: 'Codex (terminal in a folder)' },
  { value: 'claude-web', label: 'claude.ai chat in the browser' },
  { value: 'chatgpt-web', label: 'chatgpt.com chat in the browser' },
];

function NewSession({ app, onClose, onDone }: { app: CreateSpec['app'] | null; onClose: () => void; onDone: () => void }) {
  const [cwd, setCwd] = useState('');
  const [prompt, setPrompt] = useState('');
  const [a, setA] = useState<CreateSpec['app']>('claude-code');
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = app !== null;
  const eff = app ?? a;
  const web = eff === 'claude-web' || eff === 'chatgpt-web';
  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const b = await brain();
      const r = must(await b.sessions.create({ app: eff, cwd: web ? undefined : cwd.trim() || undefined, prompt: prompt.trim() || undefined, visible }));
      toast({ title: (r as any)?.say ?? 'Started', description: (r as any)?.detail ?? (web ? 'Opened in your browser.' : cwd), tone: 'success' });
      setPrompt('');
      onDone();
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
      title={web ? 'Open a web chat' : 'Start a new session'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} disabled={web ? !prompt.trim() : !cwd.trim()} onClick={start}>
            {web ? 'Open' : 'Start'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select label="Where" value={eff} onChange={(v) => setA(v as CreateSpec['app'])} options={APPS} />
        {!web && <Field label="Folder" value={cwd} onChange={(e) => setCwd(e.target.value)} placeholder="C:\Users\you\Desktop\projects\my-app" autoFocus hint="The session runs in this folder." />}
        <TextArea label={web ? 'Prompt' : 'First message (optional)'} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Explain the build setup in this repo" maxRows={6} autoFocus={web} />
        {!web && <Toggle label="Open a visible terminal" description="Off runs it in the background and reports here" checked={visible} onChange={setVisible} />}
        {err && <ErrorNote error={err} />}
      </div>
    </Sheet>
  );
}
