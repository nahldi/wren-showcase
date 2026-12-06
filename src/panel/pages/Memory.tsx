import { useState } from 'react';
import { Brain, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button, EmptyState, ErrorNote, Field, IconButton, Skeleton, Toggle, toast } from '../../ui';
import { Page, Group } from '../shell';
import { brain, useAsync, useSettings, type Fact, type ProfileEntry } from '../api';

const KIND: Record<ProfileEntry['kind'], string> = {
  about: 'About you',
  preference: 'Preference',
  project: 'Project',
  person: 'Person',
  recurring: 'Routine',
};

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

   
                                                                                     
                                                                                             
                                        
   
function Learned() {
  const { s, patch } = useSettings();
  const learn = (s as any)?.profile?.learn !== false;
  const data = useAsync(async () => {
    const b = await brain();
    if (!b.profile) return null;
    await b.profile.invalidate();
    const [rows, size] = await Promise.all([b.profile.list(), b.profile.size()]);
    return { rows, size, problem: b.profile.problem(), bad: b.profile.unreadableLines() };
  }, []);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data.loading && !data.error && data.data === null) return null;
  const rows = data.data?.rows ?? null;
  const size = data.data?.size;
  const held = data.data?.problem ?? '';

  const run = async (fn: (p: NonNullable<Awaited<ReturnType<typeof brain>>['profile']>) => Promise<{ ok: boolean; reason?: string } | boolean>) => {
    setBusy(true);
    try {
      const b = await brain();
      if (!b.profile) return;
      const r = await fn(b.profile);
      if (r === false || (typeof r === 'object' && !r.ok)) throw new Error((typeof r === 'object' && r.reason) || 'Not saved.');
      data.reload();
    } catch (e) {
      toast({ title: 'Profile change failed', description: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };
  const saveEdit = (e: ProfileEntry) => {
    const t = editText.trim();
    if (!t || t === e.text) return setEditing(null);
    run((p) => p.edit(e.id, t)).then(() => setEditing(null));
  };

  return (
    <Group label={`Learned from use${rows && !held ? ` (${rows.length})` : ''}`}>
      <div className="row">
        <Toggle
          className="flex-1"
          label="Learn from what you say"
          description={
            learn
              ? 'Preferences, projects, people and routines you mention, never what is on your screen or text you paste'
              : 'Off: nothing new is learned. What is below is still used in answers until you forget it'
          }
          checked={learn}
          onChange={(on) => void patch({ profile: { learn: on } })}
        />
      </div>
      {held && (
        <div className="p-3.5">
          <ErrorNote error={`${held} Nothing learned is written until Wren can read that file.`} retry={data.reload} />
        </div>
      )}
      {data.loading && (
        <div className="p-3.5 flex flex-col gap-2">
          <Skeleton className="w-3/4" />
          <Skeleton className="w-1/2" />
        </div>
      )}
      {!data.loading && data.error && (
        <div className="p-3.5">
          <ErrorNote error={data.error} retry={data.reload} />
        </div>
      )}
      {!data.loading && !data.error && !held && rows?.length === 0 && (
        <div className="p-3.5 t-sm text-ink-2">Nothing learned yet. Things like &quot;I prefer short answers&quot; or &quot;I&apos;m building a Godot game&quot; show up here</div>
      )}
      {rows?.map((e) => (
        <div key={e.id} className="row">
          {editing === e.id ? (
            <Field aria-label="Edit learned line" className="fact-edit" value={editText} onChange={(ev) => setEditText(ev.target.value)} autoFocus onKeyDown={(ev) => (ev.key === 'Enter' ? saveEdit(e) : ev.key === 'Escape' ? setEditing(null) : undefined)} />
          ) : (
            <div className="flex flex-col min-w-0">
              <div className="row-t font-normal select-text break-words">{e.text}</div>
              <div className="row-s tabular-nums">
                {KIND[e.kind] ?? e.kind}
                {e.hits > 1 ? ` · said ${e.hits} times` : ''}
              </div>
            </div>
          )}
          <div className="flex items-center gap-0.5">
            {editing === e.id ? (
              <>
                <IconButton label="Save" onClick={() => saveEdit(e)}>
                  <Check size={15} />
                </IconButton>
                <IconButton label="Cancel" onClick={() => setEditing(null)}>
                  <X size={15} />
                </IconButton>
              </>
            ) : (
              <>
                <IconButton
                  label="Edit"
                  onClick={() => {
                    setEditing(e.id);
                    setEditText(e.text);
                  }}
                >
                  <Pencil size={15} />
                </IconButton>
                <IconButton label="Forget" onClick={() => run((p) => p.forget(e.id))}>
                  <Trash2 size={15} />
                </IconButton>
              </>
            )}
          </div>
        </div>
      ))}
      {size && (
        <div className="row">
          <div className="row-s tabular-nums">
            {kb(size.bytes)} of {kb(size.maxBytes)}, {size.entries} of {size.maxEntries} lines. The weakest line goes when it is full
            {data.data?.bad ? `. ${data.data.bad} unreadable line${data.data.bad === 1 ? '' : 's'} left in the file as found` : ''}
          </div>
          {!!rows?.length && (
            <Button variant="ghost" onClick={() => run((p) => p.clear())} disabled={busy || !!held}>
              Forget all
            </Button>
          )}
        </div>
      )}
    </Group>
  );
}

function norm(list: Array<Fact | string>): Fact[] {
  return list.map((f, i) => (typeof f === 'string' ? { id: `${i}:${f}`, text: f } : f));
}

export default function Memory() {
                                                                                                
                                                                                                
                                                                                               
                                                                                    
  const facts = useAsync(async () => {
    const b = await brain();
    const rows = norm(await b.memory.list());
    return { rows, problem: b.memory.problem?.() ?? '' };
  }, []);
  const rows = facts.data?.rows ?? null;
  const held = facts.data?.problem ?? '';
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: (b: Awaited<ReturnType<typeof brain>>) => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn(await brain());
      facts.reload();
    } catch (e) {
      toast({ title: 'Memory change failed', description: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    run(async (b) => {
      const r = await b.memory.add(t, 'you');
      if (r && typeof r === 'object' && 'ok' in r && !r.ok) throw new Error(r.reason ?? 'Not saved.');
    }).then(() => setDraft(''));
  };
  const saveEdit = (f: Fact) => {
    const t = editText.trim();
    if (!t || t === f.text) return setEditing(null);
    run(async (b) => {
      if (b.memory.edit) {
        const r = await b.memory.edit(f.id, t);
        if (!r.ok) throw new Error(r.reason ?? 'Not saved.');
        return;
      }
      await b.memory.forget(f.text);
      await b.memory.add(t, 'you');
    }).then(() => setEditing(null));
  };

  return (
    <Page title="Memory" lede="Small facts Wren keeps about you and uses in answers">
      {                                                                                  
                                                                                              }
      {held && <ErrorNote error={`${held} Adding or changing a fact is switched off until Wren can read that file, so nothing can be written over it.`} retry={facts.reload} />}
      <div className="flex items-end gap-2">
        <Field label="Add a fact" placeholder="I answer to Sam and I work in Central time" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} className="flex-1" disabled={!!held} />
        <Button variant="primary" icon={<Plus size={14} />} onClick={add} disabled={!draft.trim() || busy || !!held} className="!h-9">
          Add
        </Button>
      </div>
      <p className="group-note -mt-4">Or hold the talk keys and say &quot;remember that I use Figma for mockups&quot;. Anything that looks like a secret is never stored</p>
      <Group label={`Saved facts${rows && !held ? ` (${rows.length})` : ''}`}>
        {facts.loading && (
          <div className="p-3.5 flex flex-col gap-2">
            <Skeleton className="w-3/4" />
            <Skeleton className="w-1/2" />
          </div>
        )}
        {!facts.loading && facts.error && (
          <div className="p-3.5">
            <ErrorNote error={facts.error} retry={facts.reload} />
          </div>
        )}
        {!facts.loading && !facts.error && !held && rows?.length === 0 && <EmptyState icon={<Brain />} title="Nothing remembered yet" description="Facts you ask it to remember show up here" />}
        {!facts.loading && !facts.error && held && rows?.length === 0 && <div className="p-3.5 t-sm text-ink-2 select-text">Wren has not shown your saved facts, because it could not read them. They are still in the file.</div>}
        {rows?.map((f) => (
          <div key={f.id} className="row">
            {editing === f.id ? (
                                                                                                    
                                                                                          
              <Field aria-label="Edit fact" className="fact-edit" value={editText} onChange={(e) => setEditText(e.target.value)} autoFocus onKeyDown={(e) => (e.key === 'Enter' ? saveEdit(f) : e.key === 'Escape' ? setEditing(null) : undefined)} />
            ) : (
              <div className="row-t font-normal select-text break-words">{f.text}</div>
            )}
            <div className="flex items-center gap-0.5">
              {editing === f.id ? (
                <>
                  <IconButton label="Save" onClick={() => saveEdit(f)}>
                    <Check size={15} />
                  </IconButton>
                  <IconButton label="Cancel" onClick={() => setEditing(null)}>
                    <X size={15} />
                  </IconButton>
                </>
              ) : (
                <>
                  <IconButton
                    label="Edit"
                    onClick={() => {
                      setEditing(f.id);
                      setEditText(f.text);
                    }}
                  >
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton label="Forget" onClick={() => run((b) => b.memory.forget(f.text))}>
                    <Trash2 size={15} />
                  </IconButton>
                </>
              )}
            </div>
          </div>
        ))}
      </Group>
      <Learned />
    </Page>
  );
}
