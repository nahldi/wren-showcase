import { useMemo, useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorNote, Field, IconButton, Skeleton, toast } from '../../ui';
import { Page, Group } from '../shell';
import { brain, useAsync, useEvent, type Reminder } from '../api';

async function load(): Promise<Reminder[]> {
  return (await brain()).reminders.list(true);
}

function fmtWhen(ms: number) {
  const d = new Date(ms);
  return d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function localInput(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function Reminders() {
  const list = useAsync(load, []);
  const [text, setText] = useState('');
  const [when, setWhen] = useState(() => localInput(Date.now() + 30 * 60 * 1000));
  const [busy, setBusy] = useState(false);
  useEvent('reminder:due', () => list.reload());

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const all = [...(list.data ?? [])].sort((a, b) => a.at - b.at);
    return { upcoming: all.filter((r) => r.at >= now && !r.done), past: all.filter((r) => r.at < now || r.done).reverse() };
  }, [list.data]);

  const change = async (fn: (b: Awaited<ReturnType<typeof brain>>) => Promise<void>) => {
    setBusy(true);
    try {
      await fn(await brain());
      list.reload();
    } catch (e) {
      toast({ title: 'Reminder change failed', description: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const t = text.trim();
    const at = new Date(when).getTime();
    if (!t || Number.isNaN(at)) return;
    change(async (b) => {
      const r = await b.reminders.add(t, { at: when });
      if (!r) throw new Error('That time could not be read. Use the picker.');
    }).then(() => setText(''));
  };
  const remove = (r: Reminder) => change(async (b) => void (await b.reminders.remove(r.id)));

  return (
    <Page title="Reminders" lede="Say &quot;remind me in twenty minutes to check the oven&quot;, or set one here">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
        <Field label="What" placeholder="Check the oven" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} className="flex-1" />
        <Field label="When" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="sm:w-[220px]" />
        <Button variant="primary" icon={<Plus size={14} />} onClick={add} disabled={!text.trim() || busy} className="!h-9">
          Add
        </Button>
      </div>
      {list.loading && <Skeleton className="h-12 rounded-md" />}
      {!list.loading && list.error && <ErrorNote error={list.error} retry={list.reload} />}
      {!list.loading && !list.error && (
        <>
          <Group label="Upcoming">
            {upcoming.length === 0 && <EmptyState icon={<Bell />} title="Nothing scheduled" description="Reminders you set by voice or here show up in order" />}
            {upcoming.map((r) => (
              <div key={r.id} className="row">
                <div>
                  <div className="row-t select-text">{r.text}</div>
                  <div className="row-s tnum">{fmtWhen(r.at)}</div>
                </div>
                <IconButton label="Remove" onClick={() => remove(r)}>
                  <Trash2 size={15} />
                </IconButton>
              </div>
            ))}
          </Group>
          {past.length > 0 && (
            <Group label="Past">
              {past.slice(0, 30).map((r) => (
                <div key={r.id} className="row">
                  <div>
                    <div className="row-t text-ink-2 select-text">{r.text}</div>
                    <div className="row-s tnum flex items-center gap-2">
                      {fmtWhen(r.at)} <Badge>{r.done ? 'done' : 'passed'}</Badge>
                    </div>
                  </div>
                  <IconButton label="Remove" onClick={() => remove(r)}>
                    <Trash2 size={15} />
                  </IconButton>
                </div>
              ))}
            </Group>
          )}
        </>
      )}
    </Page>
  );
}
