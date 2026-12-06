import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, CornerDownRight, FileText, FolderOpen, Image as ImageIcon, MessageSquare, RotateCcw, Search, Send, Trash2, X } from 'lucide-react';
import { Badge, Button, cx, Dots, EmptyState, ErrorNote, Field, FieldMark, IconButton, Keycaps, Markdown, providerName, QuickModelMenu, Sheet, Skeleton, TextArea, toast, Tooltip, TurnMeta, type FieldMarkKind, type ModelPick } from '../../ui';
import { VisualTile } from '../visual';
import { asHistory, brain, fmtAgo, fmtDay, fmtTime, inTauri, ipc, must, setRoleModel, useAsync, useEvent, useSettings, useShot, type HistoryItem, type Session, type TaskStatus } from '../api';
import { panelModelSource } from '../providers';
import { TaskCard } from './Tasks';
import { answerTitle, isLongAnswer, type Doc } from '../doc';
import { DocPane } from '../docpane';
                                                                                                  
import { continueQuestion } from '../../../shared/brain/continue';
import { SESSIONS_READ, splitSessions } from '../../../shared/brain/sessionkinds';

                                                                                           
const LONGER = [1400, 3000, 6000];

                                                                                        
const SIDE_SESSIONS = 8;

                                                                                      
const SIDE_FINISHED = 5;

                                                                                           
type Pick = { kind: 'wren'; id: string | null } | { kind: 'session'; key: string } | { kind: 'task'; id: string };

                                                                                                  
type WrenChat = { id: string; at: number; title: string; turns: HistoryItem[] };

const OPEN_TASK: TaskStatus[] = ['starting', 'queued', 'running', 'needs-you'];

                                                              
export function taskMark(s: TaskStatus): FieldMarkKind {
  if (s === 'needs-you') return 'waiting';
  if (s === 'starting' || s === 'queued' || s === 'running') return 'working';
  if (s === 'failed' || s === 'timed-out') return 'failed';
  return 'calm';
}

                                                                               
function when(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return fmtDay(ms);
}

export default function Chat() {
  const { s, patch, ready: settingsReady, error: settingsError } = useSettings();
                                                                                                 
                                                                                                  
                                                                                                 
                                     
  const hist = useAsync(async () => {
    const b = await brain();
    const rows = (await b.history.list(300)).map(asHistory);
    return { rows, problem: b.history.problem?.() ?? '' };
  }, []);
  const histProblem = hist.data?.problem ?? '';
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<{ question: string; answer: string; error?: string; truncated?: boolean; timedOut?: boolean } | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [pick, setPick] = useState<Pick>({ kind: 'wren', id: null });
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchRef2 = useRef<HTMLInputElement>(null);

  useEvent('history:changed', () => hist.reload());
  useEvent('turn:done', () => hist.reload());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
                                                                                                    
        const box = [searchRef.current, searchRef2.current].find((el) => el && el.offsetParent !== null);
        box?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

                                                                                                   
                                                                     
  const chats = useMemo<WrenChat[]>(() => {
    const needle = q.trim().toLowerCase();
    const by = new Map<string, HistoryItem[]>();
    for (const h of hist.data?.rows ?? []) {
      if (needle && !h.question.toLowerCase().includes(needle) && !h.answer.toLowerCase().includes(needle)) continue;
      const id = h.threadId ?? h.id;
      const list = by.get(id) ?? [];
      list.push(h);
      by.set(id, list);
    }
    return [...by.entries()]
      .map(([id, turns]) => {
        turns.sort((a, b) => a.at - b.at);
        const title = (turns.find((t) => t.question.trim())?.question ?? 'Untitled chat').replace(/\s+/g, ' ').trim();
        return { id, at: turns[turns.length - 1].at, title, turns };
      })
      .sort((a, b) => b.at - a.at);
  }, [hist.data, q]);

                                                                                     
                                                                                   
  const sess = useAsync(async () => {
    const b = await brain();
    const rows = await b.sessions.list(SESSIONS_READ);
    const dir = inTauri ? await ipc.dataDir().catch(() => '') : '';
    return splitSessions([...rows].sort((a, c) => c.updated_ms - a.updated_ms), dir, false).listed.slice(0, SIDE_SESSIONS);
  }, []);
  useEvent('sessions:changed', () => sess.reload());
  useEvent('sessions:finished', () => sess.reload());
  const tasks = useAsync(async () => [...(await (await brain()).tasks.list())], []);
  const reloadTasks = tasks.reload;
  const later = useCallback(() => void setTimeout(reloadTasks, 0), [reloadTasks]);
  useEvent('task:update', later);
  useEvent('tasks:all', later);
                                                                                                
                                                                                               
                                                                      
  const openTasks = useMemo(() => {
    const all = tasks.data ?? [];
    const open = all.filter((t) => OPEN_TASK.includes(t.status) || (pick.kind === 'task' && pick.id === t.id));
    const day = Date.now() - 86_400_000;
    const ended = all
      .filter((t) => !open.includes(t) && (t.endedAt ?? t.startedAt ?? 0) >= day)
      .sort((a, b) => (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0))
      .slice(0, SIDE_FINISHED);
    return [...open, ...ended];
  }, [tasks.data, pick]);

                                                                                                 
                                                                                                  
                                                                         
  const chat = pick.kind === 'wren' && pick.id ? (chats.find((c) => c.id === pick.id) ?? null) : null;
  const allTurns = useMemo(() => chats.flatMap((c) => c.turns).sort((a, b) => a.at - b.at), [chats]);
  const session = pick.kind === 'session' ? (sess.data ?? []).find((x) => `${x.kind}:${x.id}` === pick.key) ?? null : null;
  const task = pick.kind === 'task' ? (tasks.data ?? []).find((t) => t.id === pick.id) ?? null : null;

                                                                                        
                                                            
  const [doc, setDoc] = useState<Doc | null>(null);
  const pickKey = pick.kind === 'session' ? `s:${pick.key}` : `${pick.kind}:${pick.id ?? ''}`;
  useEffect(() => setDoc(null), [pickKey]);
  useEffect(() => {
    if (doc?.kind === 'file' && tasks.data && !tasks.data.some((t) => t.id === doc.taskId)) setDoc(null);
  }, [doc, tasks.data]);
                                                                                               
                                                                   
  useEffect(() => {
    if (doc?.kind === 'answer' && hist.data && !hist.data.rows.some((h) => h.id === doc.id)) setDoc(null);
  }, [doc, hist.data]);
  const openAnswer = useCallback((h: HistoryItem) => setDoc({ kind: 'answer', id: h.id, title: answerTitle(h.question), text: h.answer, at: h.at, meta: [fmtDay(h.at), fmtTime(h.at), h.provider ? providerName(h.provider) : ''].filter(Boolean).join(', ') }), []);

  useEffect(() => {
    const el = listRef.current;
    if (el && !q && pick.kind === 'wren') el.scrollTop = el.scrollHeight;
  }, [chat?.turns.length, chat?.id, allTurns.length, busy, q, pick.kind]);

                                                                                                  
                                                                                         
  const ask = async (text: string, suggested = false) => {
    const t = text.trim();
    if (!t || busy) return;
    setDraft('');
                                                                                       
    setPick({ kind: 'wren', id: null });
    const ac = new AbortController();
    abort.current = ac;
    setBusy({ question: t, answer: '' });
    try {
      const b = await brain();
      const r = await b.runTurn({ kind: 'typed', text: t, signal: ac.signal, ...(suggested ? { suggested: true } : {}) });
      if (r.error) throw new Error(r.error);
      if (!r.answer?.trim()) throw new Error(r.provider ? `${providerName(r.provider)} returned an empty answer.` : 'No answer came back: connect a provider in Models first.');
      setBusy({ question: t, answer: r.answer, truncated: r.truncated, timedOut: r.timedOut });
      hist.reload();
      setBusy(null);
    } catch (e) {
      if ((e as Error).name === 'AbortError') setBusy(null);
      else setBusy({ question: t, answer: '', error: (e as Error).message });
    } finally {
      abort.current = null;
    }
  };

                                                                                         
  const nextLonger = LONGER.find((n) => n > (s.answer?.maxTokens ?? 1400));

  const onModel = async (p: ModelPick) => {
    try {
      await setRoleModel('chat', p);
    } catch (e) {
      toast({ title: 'Could not change the model', description: (e as Error).message, tone: 'danger' });
    }
  };
  const chatModel = s.models.chat;
  const noModel = settingsReady && !settingsError && !chatModel.provider;

  const turns = chat ? chat.turns : allTurns;
                                                                                             
                                                                                       
                                                        
  const lastId = turns.at(-1)?.id;
  const hasHistory = (hist.data?.rows?.length ?? 0) > 0;
  const searchBox = (ref: typeof searchRef, cls?: string) =>
    (q.length > 0 || hasHistory) && (
      <Field ref={ref} aria-label="Search history" placeholder="Search" prefix={<Search size={16} strokeWidth={1.5} />} value={q} onChange={(e) => setQ(e.target.value)} className={cls} suffix={q ? <IconButton size="sm" label="Clear search" onClick={() => setQ('')}><X size={16} /></IconButton> : undefined} />
    );

  const deleteTurn = async (h: HistoryItem) => {
    try {
      const b = await brain();
      if (!b.history.remove) throw new Error('Deleting one turn is not supported by the brain yet.');
      await b.history.remove(h.id);
                                                 
      setDoc((d) => (d?.kind === 'answer' && d.id === h.id ? null : d));
      hist.reload();
    } catch (e) {
      toast({ title: 'Could not delete', description: (e as Error).message, tone: 'danger' });
    }
  };

  return (
                                                                                                    
                                                                                          
    <div className="page h-full">
      <div className="chat-layout" data-doc={doc ? 'open' : undefined}>
        {                                                                                  
                                                                                                  }
        <section className="convo" aria-label="Conversations">
          <h1 className="page-title convo-title">Chat</h1>
          {                                                                                     
                                                                                                   
                                                                                   }
          {searchBox(searchRef)}
          <ul className="convo-list" aria-label="Wren's chats">
            {chats.length > 1 && (
              <li>
                <button type="button" className="convo-item" aria-current={pick.kind === 'wren' && !pick.id ? 'true' : undefined} onClick={() => setPick({ kind: 'wren', id: null })}>
                  <span className="convo-item-t">All chats</span>
                  <span className="convo-item-m">
                    {chats.length} chats, {when(chats[0].at)}
                  </span>
                </button>
              </li>
            )}
            {chats.map((c) => (
              <li key={c.id}>
                <button type="button" className="convo-item" aria-current={pick.kind === 'wren' && (pick.id === c.id || (!pick.id && chats.length === 1)) ? 'true' : undefined} onClick={() => setPick({ kind: 'wren', id: c.id })}>
                  <span className="convo-item-t">{c.title}</span>
                  <span className="convo-item-m">{when(c.at)}</span>
                </button>
              </li>
            ))}
            {!hist.loading && chats.length === 0 && <li className="convo-empty">{q ? 'No chats match' : 'No chats yet'}</li>}
          </ul>
          {(sess.data?.length ?? 0) > 0 && (
            <>
              <h2 className="convo-head">Sessions</h2>
              <ul className="convo-list" aria-label="Sessions">
                {sess.data!.map((x) => {
                  const key = `${x.kind}:${x.id}`;
                  return (
                    <li key={key}>
                      <button type="button" className="convo-item" aria-current={pick.kind === 'session' && pick.key === key ? 'true' : undefined} onClick={() => setPick({ kind: 'session', key })}>
                        <span className="convo-item-t">{x.title || 'Untitled session'}</span>
                        <span className="convo-item-m">
                          {x.kind === 'claude' ? 'Claude Code' : 'Codex'}, {when(x.updated_ms)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {openTasks.length > 0 && (
            <>
              <h2 className="convo-head">Tasks</h2>
              <ul className="convo-list" aria-label="Tasks">
                {openTasks.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="convo-item" data-lead="true" aria-current={pick.kind === 'task' && pick.id === t.id ? 'true' : undefined} onClick={() => setPick({ kind: 'task', id: t.id })}>
                      <FieldMark mark={taskMark(t.status)} />
                      <span className="convo-item-t">{t.title}</span>
                      <span className="convo-item-m">
                        {TASK_WORD[t.status]}
                        {t.startedAt ? `, ${when(t.startedAt)}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="chat-main" aria-label="Answers">
          {                                                                                        
                                                                         }
          <div className="page-head chat-head chat-pad">
            <h1 className="page-title flex-1 min-w-[8ch]">Chat</h1>
            {searchBox(searchRef2, 'w-[min(220px,100%)]')}
          </div>

          {pick.kind === 'session' && <SessionPane session={session} />}
          {pick.kind === 'task' && (
            <div className="chat-pad chat-scroll pt-6">
              <div className="chat-col">{task ? <TaskCard task={task} onChange={reloadTasks} onOpenDoc={setDoc} /> : <EmptyState title="This task is gone" description="It finished and was taken off the list." />}</div>
            </div>
          )}

          {pick.kind === 'wren' && (
            <div ref={listRef} className="chat-pad chat-scroll chat-list">
              <div className="chat-col">
                {hist.loading && (
                  <div className="flex flex-col gap-3 pt-2">
                    <Skeleton className="w-[45%] h-6" />
                    <Skeleton className="w-[70%] h-20" />
                  </div>
                )}
                {!hist.loading && hist.error && <ErrorNote error={hist.error} retry={hist.reload} />}
                {                                                                                 
                                                                        }
                {!hist.loading && !hist.error && histProblem && <ErrorNote error={histProblem} retry={hist.reload} />}
                {                                                                              
                                                                                                    
                                                                                                 }
                {!hist.loading && !hist.error && !histProblem && turns.length === 0 && !busy && !q && noModel && (
                  <div className="trouble">
                    <p className="trouble-title">No models chosen yet</p>
                    <p className="trouble-sub">Pick how Wren thinks. One is enough to start. Until you choose, Wren answers with the first connection that can.</p>
                    <Button variant="primary" className="mt-1" onClick={() => (location.hash = '#models')}>
                      Open Models
                    </Button>
                  </div>
                )}
                {!hist.loading && !hist.error && !histProblem && turns.length === 0 && !busy && (q || !noModel) && (
                  <EmptyState
                    layout="center"
                    icon={<MessageSquare />}
                    title={q ? 'No matches' : 'Nothing yet'}
                    description={
                      q ? (
                        'Try a different word.'
                      ) : (
                        <span>
                          Everything you ask, by voice or text, lands here. Hold <Keycaps keys={s.hotkeys.talk} /> to talk, or type below.
                        </span>
                      )
                    }
                  />
                )}
                {turns.map((h, i) => (
                  <div key={h.id} className="flex flex-col gap-3">
                    {(i === 0 || fmtDay(turns[i - 1].at) !== fmtDay(h.at)) && <div className="chat-day">{fmtDay(h.at)}</div>}
                    <Turn item={h} quiet={h.id !== lastId} onOpenDoc={!h.error && isLongAnswer(h.answer) ? () => openAnswer(h) : undefined} docOpen={doc?.kind === 'answer' && doc.id === h.id} onAsk={(t) => ask(t, true)} onRetry={() => ask(h.question, true)} onContinue={() => ask(continueQuestion(h.answer), true)} onLonger={nextLonger ? () => patch({ answer: { maxTokens: nextLonger } }) : undefined} onShot={setShot} onDelete={() => deleteTurn(h)} />
                  </div>
                ))}
                {busy && (
                  <div className="chat-turn">
                    <Bubble me>{busy.question}</Bubble>
                    <Bubble>
                      {busy.error ? (
                        <ErrorNote error={busy.error} retry={() => ask(busy.question, true)} />
                      ) : busy.answer ? (
                        <>
                          <Markdown text={busy.answer} />
                          {busy.truncated && <CutOff onContinue={() => ask(continueQuestion(busy.answer), true)} onLonger={nextLonger && !busy.timedOut ? () => patch({ answer: { maxTokens: nextLonger } }) : undefined} />}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-ink-2 t-sm">
                          <Dots /> Wren is thinking
                        </span>
                      )}
                    </Bubble>
                  </div>
                )}
              </div>
            </div>
          )}

          {pick.kind === 'wren' && (
            <div className="chat-dock chat-pad chat-foot">
              {                                                                                                             }




              <div className="card chat-composer">
                <TextArea aria-label="Ask something" placeholder={`Ask about what is on screen, or hold ${s.hotkeys.talk.map((k: string) => k[0].toUpperCase() + k.slice(1)).join(' ')} to talk`} value={draft} onChange={(e) => setDraft(e.target.value)} onSubmit={() => ask(draft)} maxRows={6} className="[&_textarea]:!shadow-none [&_textarea]:!bg-transparent [&_textarea]:!px-0 [&_textarea]:!outline-none" />
                <div className="flex items-center gap-2 min-w-0">
                  <QuickModelMenu
                    source={panelModelSource}
                    value={chatModel.provider && chatModel.model ? { provider: chatModel.provider, model: chatModel.model, effort: chatModel.effort } : null}
                    onChange={onModel}
                    side="up"
                    label="Answers"
                    onManage={() => (location.hash = '#models')}
                  />
                  <span className="flex-1" />
                  {busy && !busy.error ? (
                    <Button size="sm" variant="secondary" onClick={() => abort.current?.abort()} icon={<X size={16} />}>
                      Stop
                    </Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => ask(draft)} disabled={!draft.trim()} icon={<Send size={16} />} aria-label="Send">
                      Send
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {doc && <DocPane doc={doc} onClose={() => setDoc(null)} />}
      </div>

      <Sheet open={!!shot} onClose={() => setShot(null)} title="Screen at the time" width={900}>
        {shot && <img src={shot.startsWith('data:') || shot.includes('://') ? shot : `data:image/jpeg;base64,${shot}`} alt="Screenshot taken with the question" className="w-full rounded-sm hairline" />}
      </Sheet>
    </div>
  );
}

const TASK_WORD: Record<TaskStatus, string> = { starting: 'Starting', queued: 'Queued', running: 'Working', 'needs-you': 'Needs you', done: 'Done', failed: 'Failed', cancelled: 'Stopped', stopped: 'Stopped', 'timed-out': 'Timed out' };

                                                                                          
                                                                                               
function SessionPane({ session }: { session: Session | null }) {
  const tail = useAsync(async () => (session && inTauri ? ipc.sessionsTail(session.kind, session.id, 6) : []), [session?.kind, session?.id, session?.updated_ms]);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  if (!session) return <div className="chat-pad chat-scroll pt-6"><EmptyState title="This session is no longer listed" description="Open the Sessions page for every session on this PC." /></div>;
  const name = session.title || 'Untitled session';
  const agent = session.kind === 'claude' ? 'Claude Code' : 'Codex';
  const send = async () => {
    const t = msg.trim();
    if (!t) return;
    setSending(true);
    try {
      const b = await brain();
      const r = must(await b.sessions.send(session.id, t));
      toast({ title: `Sent to ${name}`, description: (r as any)?.detail, tone: 'success' });
      setMsg('');
      tail.reload();
    } catch (e) {
      toast({ title: 'Could not send', description: (e as Error).message, tone: 'danger' });
    } finally {
      setSending(false);
    }
  };
  return (
    <>
      <div className="chat-pad chat-scroll pt-6">
        <div className="chat-col">
          <header className="flex flex-col gap-1">
            <h2 className="t-lg">{name}</h2>
            <p className="card-facts flex items-center gap-2 flex-wrap">
              <span>
                {agent}, {fmtAgo(session.updated_ms)}
              </span>
              <button type="button" className="inline-flex items-center gap-1 hover:text-ink truncate max-w-[48ch]" title={session.cwd} onClick={() => inTauri && ipc.open(session.cwd)}>
                <FolderOpen size={16} strokeWidth={1.5} /> {session.cwd}
              </button>
            </p>
          </header>
          {tail.loading && <Skeleton className="w-[70%] h-16" />}
          {tail.error && <ErrorNote error={tail.error} retry={tail.reload} />}
          {!tail.loading && !tail.error && (tail.data ?? []).length === 0 && <EmptyState title="Nothing said here yet" description={session.last_prompt ? `Last: ${session.last_prompt}` : 'Its transcript has no exchanges Wren can show.'} />}
          {(tail.data ?? []).map((m, i) => (
            <div key={i} className="sess-said select-text">
              <span className="sess-who">
                {m.role === 'user' ? 'You' : agent}
                {m.at_ms ? `, ${fmtTime(m.at_ms)}` : ''}
              </span>
              {m.role === 'user' ? <p className="t-md text-ink-2">{m.text}</p> : <Markdown text={m.text} />}
            </div>
          ))}
        </div>
      </div>
      <div className="chat-pad chat-foot">
        <div className="flex items-end gap-2">
          <TextArea aria-label={`Message to ${name}`} placeholder="Say something to this session" value={msg} onChange={(e) => setMsg(e.target.value)} onSubmit={send} maxRows={4} className="flex-1" />
          <Button variant="primary" icon={<Send size={16} />} loading={sending} disabled={!msg.trim()} onClick={send} aria-label="Send">
            Send
          </Button>
        </div>
      </div>
    </>
  );
}

                                                                                                   
                                                     
function Bubble({ me, children }: { me?: boolean; children: React.ReactNode }) {
  return <div className={cx('select-text', me ? 'chat-you' : 'chat-answer')}>{children}</div>;
}

                                                                                               
                                                                               
function CutOff({ onContinue, onLonger }: { onContinue: () => void; onLonger?: () => void }) {
  return (
    <div className="cutoff" role="note">
      <span className="cutoff-text">The answer was cut off here.</span>
      <span className="cutoff-acts">
        <button type="button" className="cutoff-act" onClick={onContinue}>
          <CornerDownRight size={16} strokeWidth={1.5} aria-hidden />
          Continue
        </button>
        {onLonger && (
          <button type="button" className="cutoff-act cutoff-quiet" onClick={onLonger} title="Raises the answer length on the Models page for every answer after this one">
            Allow longer answers
          </button>
        )}
      </span>
    </div>
  );
}

function Turn({ item, quiet, onRetry, onContinue, onLonger, onShot, onDelete, onAsk, onOpenDoc, docOpen }: { item: HistoryItem; quiet?: boolean; onRetry: () => void; onContinue: () => void; onLonger?: () => void; onShot: (s: string) => void; onDelete: () => void; onAsk?: (q: string) => void; onOpenDoc?: () => void; docOpen?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch (e) {
      toast({ title: 'Copy failed', description: String(e), tone: 'danger' });
    }
  };
  const shot = useShot(item);
  return (
    <div className="chat-turn group">
      {shot && (
        <button type="button" onClick={() => onShot(shot)} className="w-24 h-[60px] rounded-[6px] overflow-hidden hairline hover:opacity-90" aria-label="Open the screenshot">
          <img src={shot.startsWith('data:') || shot.includes('://') ? shot : `data:image/jpeg;base64,${shot}`} alt="" className="w-full h-full object-cover" onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = 'none')} />
        </button>
      )}
      <Bubble me>
        {item.question}
        <div className="chat-when mt-1 flex items-center gap-2">
          <span className="tnum">{fmtTime(item.at)}</span>
          {item.kind === 'voice' && <Badge>voice</Badge>}
        </div>
      </Bubble>
      <Bubble>
        {item.error ? <ErrorNote error={item.error} /> : <Markdown text={item.answer} />}
        {                                                                                      }
        {!item.error && item.truncated && <CutOff onContinue={onContinue} onLonger={item.timedOut ? undefined : onLonger} />}
        {                                                                                     }
        {onOpenDoc && (
          <button type="button" className="doc-open" onClick={onOpenDoc} aria-pressed={docOpen ? 'true' : 'false'}>
            <FileText size={16} strokeWidth={1.5} aria-hidden />
            Read beside the chat
          </button>
        )}
        {                                                                       }
        {!item.error && item.visual && <VisualTile id={item.id} visual={item.visual} onAsk={onAsk} />}
        {                                                                                        
                                                                                               
                                                                                     }
        <TurnMeta
                                                                                        
          className={cx('mt-2', quiet && !item.error && 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity')}
          provider={item.provider}
          model={item.model}
          screenApp={item.app}
          timings={item.timings}
          pointed={item.pointed}
          error={!!item.error}
          actions={
            <span className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              {shot && (
                <Tooltip content="Screenshot">
                  <IconButton size="sm" label="Screenshot" onClick={() => onShot(shot)}>
                    <ImageIcon size={16} />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip content={copied ? 'Copied' : 'Copy answer'}>
                <IconButton size="sm" label="Copy answer" onClick={copy}>
                  {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                </IconButton>
              </Tooltip>
              <Tooltip content="Ask again">
                <IconButton size="sm" label="Ask again" onClick={onRetry}>
                  <RotateCcw size={16} />
                </IconButton>
              </Tooltip>
              <Tooltip content="Delete">
                <IconButton size="sm" label="Delete this turn" onClick={onDelete}>
                  <Trash2 size={16} />
                </IconButton>
              </Tooltip>
            </span>
          }
        />
      </Bubble>
    </div>
  );
}
