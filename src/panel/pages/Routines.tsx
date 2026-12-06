import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Check, Clock, Pause, Play, Plus, RefreshCw, Repeat, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorNote, Field, holdInPlace, IconButton, Select, Sheet, Skeleton, TextArea, toast } from '../../ui';
import { Group, Page, Row } from '../shell';
import { clearProblem, fmtAgo, reportProblem, useAsync, useEvent } from '../api';
import { agents as agentsApi, calendar, routines } from '../../../shared/features';
import type { Agent, Routine } from '../../../shared/features';

                                                                                                 
                                                                                         

                                                                                 
const ATTACH_PROBLEM = 'routines-attach';

const EVERY: { value: string; label: string }[] = [
  { value: '1440', label: 'Every day' },
  { value: '2880', label: 'Every two days' },
  { value: '10080', label: 'Every week' },
  { value: '60', label: 'Every hour' },
  { value: '240', label: 'Every four hours' },
  { value: '30', label: 'Every half hour' },
];

function fmtNext(ms?: number): string {
  if (!ms) return 'not scheduled';
  const d = new Date(ms);
  const soon = ms - Date.now();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (soon < 0) return 'due now';
  if (soon < 60 * 60 * 1000) return `in ${Math.max(1, Math.round(soon / 60000))} min`;
  const today = d.toDateString() === new Date().toDateString();
  return today ? `today at ${time}` : `${d.toLocaleDateString([], { weekday: 'short' })} at ${time}`;
}

export default function Routines() {
  const list = useAsync(async () => {
    const [rows, saved] = await Promise.all([routines.list(), agentsApi.list()]);
    return { rows, saved };
  }, []);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
                                                                                              
                                                                                
  const afterRun = useRef<number | undefined>(undefined);
  useEvent<{ kind?: string }>('reminder:due', (p) => {
    if (!(p?.kind ?? '').startsWith('routine:')) return;
    window.clearTimeout(afterRun.current);
    afterRun.current = window.setTimeout(() => list.reload(), 1500);
  });
  useEffect(() => () => window.clearTimeout(afterRun.current), []);

  useEffect(() => {
                                                                                             
                                                                                               
                                                                                              
                                                    
    let off: (() => void) | null = null;
    routines.attach().then(
      (stop) => {
        off = stop;
        clearProblem(ATTACH_PROBLEM);
      },
      (e: unknown) => {
        reportProblem(ATTACH_PROBLEM, 'Routines', `Routines are not armed, so none of them will run: ${(e as Error)?.message ?? String(e)}`);
      },
    );
    return () => off?.();
  }, []);

  const act = useCallback(
    async (id: string, what: string, fn: () => Promise<unknown>) => {
      setBusy(id);
      try {
        await fn();
        list.reload();
      } catch (e) {
        toast({ title: `Could not ${what}`, description: (e as Error).message, tone: 'danger' });
      } finally {
        setBusy(null);
      }
    },
    [list],
  );

  const runNow = (r: Routine) =>
    act(r.id, 'run that routine', async () => {
      const out = await routines.run(r.id, 'now');
      toast({ title: out.ok ? `${r.title} ran` : `${r.title} did not run`, description: out.detail, tone: out.ok ? 'success' : 'danger' });
    });

  const rows = list.data?.rows ?? [];
  const saved = list.data?.saved ?? [];

  return (
    <Page
      title="Routines"
      lede="Work that repeats on this PC. The core sleeps until each one is due, so a routine waiting for tomorrow costs nothing."
      actions={
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
          New routine
        </Button>
      }
    >
      {list.loading && <Skeleton className="h-16 rounded-md" />}
      {!list.loading && list.error && <ErrorNote error={list.error} retry={list.reload} />}

      {!list.loading && !list.error && (
        <>
          {                                                                                       
                                                                                                  
                                                                       }
          <Group label="Yours">
            {rows.length === 0 && (
                                                                                            
                                                                                                
                                                         
              <Row icon={<Repeat />} title="Nothing repeats yet" sub="A sentence and a time, like check my inbox every weekday at nine" />
            )}
              {rows.map((r) => (
                <div key={r.id} className="row items-start">
                  <div className="min-w-0">
                    <div className="row-t flex items-center gap-2 select-text">
                      {r.title}
                      {r.kind === 'briefing' && <Badge>briefing</Badge>}
                      {                                                                                    }
                      {r.origin === 'model' && <Badge>set up from chat</Badge>}
                      {!r.enabled && <Badge tone="attention">paused</Badge>}
                      {r.fails > 0 && r.enabled && <Badge tone="danger">{r.fails} failed</Badge>}
                    </div>
                    <div className="row-s tnum flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Repeat size={12} /> every {routines.describeEvery(r.everyMinutes)}
                        {routines.dayName(r) ? ` on ${routines.dayName(r)}` : ''}
                        {r.at ? ` at ${r.at}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> {r.enabled ? `next ${fmtNext(r.nextAt)}` : 'not scheduled'}
                      </span>
                      {r.runs > 0 && <span>{r.runs} runs</span>}
                      {r.agentId && <span>as {saved.find((a) => a.id === r.agentId)?.name ?? 'a saved agent'}</span>}
                    </div>
                    {r.prompt && <div className="row-s mt-1 line-clamp-2 select-text">{r.prompt}</div>}
                    {r.lastRun && (
                      <div className={`row-s mt-1 ${r.lastRun.ok ? '' : 'text-danger'}`}>
                        last run {fmtAgo(r.lastRun.at)}: {r.lastRun.detail}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-none">
                    <Button size="sm" icon={<Play size={13} />} loading={busy === r.id} onClick={() => runNow(r)}>
                      Run now
                    </Button>
                    <IconButton label={r.enabled ? 'Pause' : 'Turn back on'} onClick={() => act(r.id, 'change that routine', () => routines.setEnabled(r.id, !r.enabled))}>
                      {r.enabled ? <Pause size={15} /> : <Play size={15} />}
                    </IconButton>
                    <IconButton label="Delete" onClick={() => act(r.id, 'delete that routine', () => routines.remove(r.id))}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>
              ))}
          </Group>

          <Presets onAdded={list.reload} existing={rows} />
          <Briefing />
          <Feeds />
        </>
      )}

      <AddSheet open={adding} onClose={() => setAdding(false)} agents={saved} onAdded={list.reload} />
    </Page>
  );
}

                                                                               

                                                                                               
                                                                                                 
                                                   
function Presets({ existing, onAdded }: { existing: Routine[]; onAdded: () => void }) {
  return (
    <Group label="Start from one of these" note="Each becomes an ordinary routine you can edit, pause or delete">
      {routines.presets.map((p) => {
        const added = existing.some((r) => r.title === p.title);
        return (
          <Row key={p.title} title={p.title} sub={p.kind === 'briefing' ? `A spoken summary of your day, every day at ${p.at}` : p.prompt.slice(0, 120)}>
            {                                                                                 
                                                                                                  }
            <span className="inline-flex justify-end w-[76px]">
            {added ? (
              <span className="inline-flex items-center gap-1.5 h-[26px] px-2 t-xs text-ink-3">
                <Check size={13} aria-hidden />
                Added
              </span>
            ) : (
              <Button
                size="sm"
                icon={<Plus size={13} />}
                onClick={async (e) => {
                                                                                           
                  holdInPlace(e.currentTarget.closest('.row'));
                  try {
                    await routines.add(p);
                    onAdded();
                    toast({ title: `${p.title} added`, description: 'It is on from now. Run it once to see what it does.' });
                  } catch (err) {
                    toast({ title: 'Could not add it', description: (err as Error).message, tone: 'danger' });
                  }
                }}
              >
                Add
              </Button>
            )}
            </span>
          </Row>
        );
      })}
    </Group>
  );
}

                                                                               

function Briefing() {
  const brief = useAsync(() => routines.briefing(), [], 'Routines, briefing');
  return (
    <Group label="What a briefing would say right now" note="From your calendar, reminders, tasks and sessions; no model, so it works in local only">
      <div className="row items-start">
        <div className="min-w-0">
          {brief.loading && <Skeleton className="h-10 rounded-md" />}
          {brief.error && <ErrorNote error={brief.error} retry={brief.reload} />}
          {brief.data && (
            <>
              <div className="row-t select-text">{brief.data.spoken}</div>
              <div className="row-s mt-1 flex flex-col gap-0.5 tnum">
                {brief.data.lines.slice(0, 6).map((l, i) => (
                  <span key={i} className="select-text">
                    {l}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
        <IconButton label="Refresh" onClick={brief.reload}>
          <RefreshCw size={15} />
        </IconButton>
      </div>
    </Group>
  );
}

                                                                               

function Feeds() {
  const stored = useAsync(() => calendar.feeds(), [], 'Routines, calendar feed');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const peek = useAsync(() => calendar.upcoming(3), [stored.data?.length], 'Routines, calendar feed');

  useEffect(() => {
                                                                                              
                                                                
    if (stored.data) setValue(stored.data.join(' '));
  }, [stored.data]);

  const save = async () => {
    setSaving(true);
    try {
      const next = await calendar.setFeeds(value.split(/\s+/).filter(Boolean)).then(() => calendar.feeds());
      stored.set(next);
      peek.reload();
      toast({ title: next.length ? 'Calendar feed saved' : 'Calendar feeds cleared', description: next.length ? 'Wren reads it when you open this page or a routine runs, never on a timer.' : undefined });
    } catch (e) {
      toast({ title: 'Could not save that', description: (e as Error).message, tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Group
      label="Calendar feed"
      note="Google, Outlook and Apple each give a private ICS address, read only with no sign in. Up to five, with a space between them."
    >
      {                                                                                      
                                                                                               
                                                                              }
      <div className="row items-end gap-2">
        <Field
          label="Private ICS address"
          placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="flex-1"
        />
        <Button onClick={save} loading={saving} className="!h-9">
          Save
        </Button>
      </div>
      {peek.data && peek.data.meetings.length > 0 && (
        <div className="row items-start">
          <div className="min-w-0">
            <div className="row-t flex items-center gap-2">
              <CalendarClock size={14} /> Next up
            </div>
            <div className="row-s mt-1 flex flex-col gap-0.5 tnum">
              {peek.data.meetings.map((m, i) => (
                <span key={i} className="select-text">
                  {new Date(m.start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}  {m.title}
                </span>
              ))}
            </div>
            {peek.data.skipped > 0 && <div className="row-s mt-1">{peek.data.skipped} events use a repeat rule Wren does not expand, so they are not shown.</div>}
          </div>
        </div>
      )}
      {peek.data && peek.data.errors.length > 0 && <ErrorNote error={peek.data.errors.join(' ')} retry={() => peek.reload()} />}
    </Group>
  );
}

                                                                                 

function AddSheet({ open, onClose, agents, onAdded }: { open: boolean; onClose: () => void; agents: Agent[]; onAdded: () => void }) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState<'task' | 'briefing'>('task');
  const [every, setEvery] = useState('1440');
  const [at, setAt] = useState('09:00');
  const [agentId, setAgentId] = useState('');
  const [runner, setRunner] = useState<'claude' | 'codex'>('claude');
  const [saving, setSaving] = useState(false);

  const daily = useMemo(() => Number(every) % 1440 === 0, [every]);
  const ready = title.trim().length > 0 && (kind === 'briefing' || prompt.trim().length > 0);

  const add = async () => {
    setSaving(true);
    try {
      await routines.add({ title, prompt, kind, everyMinutes: Number(every), at: daily ? at : undefined, agentId: agentId || undefined, runner });
      onAdded();
      onClose();
      setTitle('');
      setPrompt('');
      toast({ title: 'Routine added', description: 'The core will wake it when it is due.' });
    } catch (e) {
      toast({ title: 'Could not add it', description: (e as Error).message, tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New routine"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={add} disabled={!ready} loading={saving}>
            Add it
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Call it" placeholder="Inbox sweep" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Select
          label="What it does"
          value={kind}
          onChange={(v) => setKind(v as 'task' | 'briefing')}
          options={[
            { value: 'task', label: 'Give a background agent the work' },
            { value: 'briefing', label: 'Say where the day stands (no model, no network)' },
          ]}
        />
        {kind === 'task' && (
          <>
            <TextArea label="The work, in your words" placeholder="Look through my mail for anything that needs an answer today and write me a short list. Draft nothing and send nothing." value={prompt} onChange={(e) => setPrompt(e.target.value)} maxRows={6} />
            <Select
              label="Who does it"
              value={agentId}
              onChange={setAgentId}
              options={[{ value: '', label: 'A fresh task each time' }, ...agents.filter((a) => !a.archived).map((a) => ({ value: a.id, label: `${a.name} (keeps its notes)` }))]}
            />
            {!agentId && (
              <Select label="Runner" value={runner} onChange={(v) => setRunner(v as 'claude' | 'codex')} options={[{ value: 'claude', label: 'Claude Code, on your plan' }, { value: 'codex', label: 'Codex, on your plan' }]} />
            )}
          </>
        )}
        {kind === 'briefing' && <TextArea label="Anything to add at the end (optional)" placeholder="And remind me to stand up." value={prompt} onChange={(e) => setPrompt(e.target.value)} maxRows={3} />}
        <div className="flex gap-2">
          <Select label="How often" value={every} onChange={setEvery} options={EVERY} className="flex-1" />
          {daily && <Field label="At" type="time" value={at} onChange={(e) => setAt(e.target.value)} className="w-[120px]" />}
        </div>
        <p className="t-xs text-ink-3">
          Routines run while Wren is running. Nothing waits in the cloud, and a routine that fails three times in a row pauses itself instead of starting tasks forever.
        </p>
      </div>
    </Sheet>
  );
}
