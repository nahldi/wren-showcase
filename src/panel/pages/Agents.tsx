import { useCallback, useEffect, useState } from 'react';
import { Archive, Bot, FolderOpen, Plus, Send, Trash2, Undo2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorNote, Field, IconButton, Select, Sheet, Skeleton, TextArea, Toggle, toast } from '../../ui';
import { Group, Page, Row } from '../shell';
import { clearProblem, fmtAgo, ipc, reportProblem, useAsync } from '../api';
import { go } from '../App';
import { agents as api, connectors as connectorsApi } from '../../../shared/features';
import type { Agent, Connector } from '../../../shared/features';

                                                                                                
                                                                                                
                                                                    

export default function Agents() {
  const list = useAsync(async () => {
    const [rows, conns] = await Promise.all([api.list(), connectorsApi.list()]);
    return { rows, conns };
  }, []);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const rows = (list.data?.rows ?? []).filter((a) => !a.archived);
  const archived = (list.data?.rows ?? []).filter((a) => a.archived);
  const chosen = list.data?.rows.find((a) => a.id === open) ?? null;

  return (
    <Page
      title="Agents"
      lede="Helpers you keep, each with its own folder, instructions and notes"
      actions={
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
          New agent
        </Button>
      }
    >
      {list.loading && <Skeleton className="h-16 rounded-md" />}
      {!list.loading && list.error && <ErrorNote error={list.error} retry={list.reload} />}

      {!list.loading && !list.error && (
        <>
          {                                                                      }
          {rows.length === 0 && (
            <div className="card">
              <EmptyState icon={<Bot />} title="No saved agents yet" description="For work that comes back, like keeping your notes tidy or writing a weekly summary. It remembers what it learned last time" />
            </div>
          )}

          {rows.length > 0 && (
            <Group label="Yours">
              {rows.map((a) => (
                <div key={a.id} className="row items-start">
                  <button type="button" className="min-w-0 text-left" onClick={() => setOpen(a.id)}>
                    <div className="row-t flex items-center gap-2">
                      {a.name}
                      <Badge>{a.runner}</Badge>
                      {a.external && <Badge tone="attention">your folder</Badge>}
                      {a.connectors.length > 0 && <Badge>{a.connectors.length} connected</Badge>}
                    </div>
                    <div className="row-s">{a.role || 'No role written down yet.'}</div>
                    <div className="row-s tnum">
                      {a.runs} runs{a.lastUsedAt ? `, last ${fmtAgo(a.lastUsedAt)}` : ''}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 flex-none">
                    <Button size="sm" icon={<Send size={13} />} onClick={() => setOpen(a.id)}>
                      Give it work
                    </Button>
                  </div>
                </div>
              ))}
            </Group>
          )}

          {archived.length > 0 && (
            <Group label="Archived">
              {archived.map((a) => (
                <Row key={a.id} title={a.name} sub={a.role}>
                  <IconButton
                    label="Bring it back"
                    onClick={() => api.archive(a.id, false).then(list.reload, (e: unknown) => toast({ title: 'Could not bring it back', description: (e as Error).message, tone: 'danger' }))}
                  >
                    <Undo2 size={15} />
                  </IconButton>
                </Row>
              ))}
            </Group>
          )}
        </>
      )}

      <CreateSheet open={creating} onClose={() => setCreating(false)} connectors={list.data?.conns ?? []} connectorsFailed={!!list.error} onDone={list.reload} />
      <AgentSheet agent={chosen} connectors={list.data?.conns ?? []} connectorsFailed={!!list.error} onClose={() => setOpen(null)} onChanged={list.reload} />
    </Page>
  );
}

                                                                               

function CreateSheet({ open, onClose, connectors, connectorsFailed, onDone }: { open: boolean; onClose: () => void; connectors: Connector[]; connectorsFailed?: boolean; onDone: () => void }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [runner, setRunner] = useState<'claude' | 'codex'>('claude');
  const [folder, setFolder] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const create = async () => {
    setSaving(true);
    try {
      const a = await api.create({ name, role, runner, connectors: picked, folder: folder.trim() || undefined });
      onDone();
      onClose();
      setName('');
      setRole('');
      setFolder('');
      setPicked([]);
      toast({ title: `${a.name} is ready`, description: a.external ? 'It works in the folder you named. Wren writes nothing there by itself.' : 'Its folder and instructions are set up. Give it work when you are ready.' });
    } catch (e) {
      toast({ title: 'Could not create it', description: (e as Error).message, tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New agent"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={create} disabled={!name.trim()} loading={saving}>
            Create
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Call it" placeholder="Notes" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="What it is for" placeholder="Keeps my notes tidy and answers questions about them" value={role} onChange={(e) => setRole(e.target.value)} />
        <Select label="Who does its work" value={runner} onChange={(v) => setRunner(v as 'claude' | 'codex')} options={[{ value: 'claude', label: 'Claude Code, on your plan' }, { value: 'codex', label: 'Codex, on your plan' }]} />
        <Field
          label="Folder (optional)"
          placeholder="C:\Users\you\Documents\Vault"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          hint="Leave this empty and Wren gives it a folder of its own. Name a folder of yours, such as a notes vault or a project, and it works there instead."
        />
        {connectors.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="t-xs text-ink-2">What it can reach</span>
            {connectors.map((c) => (
              <Toggle
                key={c.id}
                label={c.name}
                description={c.lastCheck?.ok ? `${c.lastCheck.tools.length} tools` : 'not checked yet'}
                checked={picked.includes(c.id)}
                onChange={(on) => setPicked((p) => (on ? [...p, c.id] : p.filter((x) => x !== c.id)))}
              />
            ))}
          </div>
        )}
        {connectors.length === 0 && connectorsFailed && (
          <p className="t-xs text-danger">Wren could not read your connector list, so it cannot say what this agent could reach. The sidebar has the reason.</p>
        )}
        {connectors.length === 0 && !connectorsFailed && (
          <p className="t-xs text-ink-3">
            To let an agent reach your mail, calendar, notes or trackers, add a connector first.{' '}
            <button type="button" className="underline" onClick={() => go('connectors')}>
              Connectors
            </button>
          </p>
        )}
      </div>
    </Sheet>
  );
}

                                                                                

function AgentSheet({ agent, connectors, connectorsFailed, onClose, onChanged }: { agent: Agent | null; connectors: Connector[]; connectorsFailed?: boolean; onClose: () => void; onChanged: () => void }) {
  const [work, setWork] = useState('');
  const [instructions, setInstructions] = useState('');
  const [folder, setFolder] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const problemId = 'agents-open';

                                                                                              
                                                                                    
  useEffect(() => {
    setWork('');
    setDirty(false);
    setLoadError(null);
    if (!agent) {
      clearProblem(problemId);
      return;
    }
    let alive = true;
    const load = async () => {
      const [text, where] = await Promise.all([
        api.readInstructions(agent),
        agent.external ? Promise.resolve(agent.folder) : import('../../../shared/features').then((f) => f.dataPath(`agents/${agent.id}`)),
      ]);
      return { text, where };
    };
    load().then(
      ({ text, where }) => {
        if (!alive) return;
        setInstructions(text);
        setFolder(where);
        setLoadError(null);
        clearProblem(problemId);
      },
      (e) => {
        if (!alive) return;
        const message = `Could not read ${agent.name}'s own files: ${(e as Error).message}`;
        setInstructions('');
        setFolder('');
        setLoadError(message);
        reportProblem(problemId, 'Agents', message);
      },
    );
    return () => {
      alive = false;
    };
  }, [agent]);
  useEffect(() => () => clearProblem(problemId), []);

  const guard = useCallback(
    async (what: string, fn: () => Promise<unknown>) => {
      setBusy(true);
      try {
        await fn();
        onChanged();
      } catch (e) {
        toast({ title: `Could not ${what}`, description: (e as Error).message, tone: 'danger' });
      } finally {
        setBusy(false);
      }
    },
    [onChanged],
  );

  if (!agent) return null;

  const give = () =>
    guard('start that', async () => {
      const r = await api.start(agent.id, work);
      if (!r.ok) throw new Error(r.error ?? 'It did not start.');
      setWork('');
      onClose();
      toast({ title: `${agent.name} is on it`, description: 'Watch it on the Tasks page.' });
      go('tasks');
    });

  return (
    <Sheet
      open={!!agent}
      onClose={onClose}
      title={agent.name}
      width={620}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" icon={<Send size={14} />} onClick={give} disabled={!work.trim()} loading={busy}>
            Give it this
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextArea label="What should it do?" placeholder="Go through this week's notes and pull out anything I said I would do." value={work} onChange={(e) => setWork(e.target.value)} maxRows={5} onSubmit={give} />

        <div className="flex flex-col gap-1.5">
          <span className="t-xs text-ink-2">Its instructions and notes</span>
          {loadError ? (
            <ErrorNote error={loadError} />
          ) : agent.external ? (
            <p className="t-sm text-ink-2">This agent works in a folder of yours, so Wren keeps no instructions file there. Put an AGENTS.md in that folder yourself if you want it to have standing instructions.</p>
          ) : (
            <>
              <TextArea
                value={instructions}
                onChange={(e) => {
                  setInstructions(e.target.value);
                  setDirty(true);
                }}
                maxRows={14}
                hint="The agent reads this before every run and adds its own dated notes at the bottom. Never put a key or a password here."
              />
              {dirty && (
                <div className="flex justify-end">
                  <Button size="sm" variant="primary" loading={busy} onClick={() => guard('save that', async () => {
                    await api.writeInstructions(agent, instructions);
                    setDirty(false);
                    toast({ title: 'Saved' });
                  })}>
                    Save instructions
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {connectors.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="t-xs text-ink-2">What it can reach</span>
            {connectors.map((c) => (
              <Toggle
                key={c.id}
                label={c.name}
                description={c.lastCheck?.ok ? `${c.lastCheck.tools.length} tools` : 'not checked yet'}
                checked={agent.connectors.includes(c.id)}
                disabled={agent.external}
                onChange={(on) =>
                  guard('change that', async () => {
                    const next = on ? [...agent.connectors, c.id] : agent.connectors.filter((x) => x !== c.id);
                    const updated = await api.update(agent.id, { connectors: next });
                    if (updated) {
                      const synced = await api.syncConnectors(updated);
                      if (synced.needsEnv.length) toast({ title: 'One thing to set', description: `These servers expect ${synced.needsEnv.join(', ')} in your Windows environment.` });
                    }
                  })
                }
              />
            ))}
            {agent.external && <p className="t-xs text-ink-3">Wren writes no files in a folder of yours, so connectors have to be configured there by hand.</p>}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="t-xs text-ink-2">Where it works</span>
          <div className="row">
            <div className="min-w-0">
              <div className="row-s select-text break-all">{folder || (loadError ? 'Wren could not work out where, see above' : 'Working it out')}</div>
            </div>
            <IconButton label="Open the folder" disabled={!folder} onClick={() => ipc.open(folder).catch(() => {})}>
              <FolderOpen size={15} />
            </IconButton>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button icon={<Archive size={14} />} onClick={() => guard('archive it', async () => {
            await api.archive(agent.id, true);
            onClose();
          })}>
            Archive
          </Button>
          <Button
            variant="danger"
            icon={<Trash2 size={14} />}
            onClick={() =>
              guard('remove it', async () => {
                const { folder: left } = await api.forget(agent.id);
                onClose();
                toast({ title: `${agent.name} removed`, description: `Its files are still in ${left}, because they are your work.` });
              })
            }
          >
            Remove
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
