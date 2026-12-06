import { useState } from 'react';
import { CheckCircle2, Plug, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { Badge, Button, ErrorNote, Field, holdInPlace, IconButton, Select, Sheet, Skeleton, TextArea, Toggle, toast } from '../../ui';
import { Group, Page, Row } from '../shell';
import { fmtAgo, useAsync } from '../api';
import { connectors as api } from '../../../shared/features';
import type { Connector } from '../../../shared/features';

                                                                                          
                                                                                                 
                                                                                     

export default function Connectors() {
  const list = useAsync(() => api.list(), []);
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);

                                                                                             
  const change = (what: string, run: () => Promise<unknown>) => {
    run().then(list.reload, (e: unknown) => toast({ title: `Could not ${what}`, description: (e as Error).message, tone: 'danger' }));
  };

  const verify = async (c: Connector) => {
    setChecking(c.id);
    try {
      const r = await api.verify(c.id);
      list.reload();
      toast({
        title: r.ok ? `${c.name} works` : `${c.name} did not answer`,
        description: r.ok ? `${r.tools.length} tools${r.server ? ` from ${r.server}` : ''}, in ${(r.ms / 1000).toFixed(1)} s` : [r.detail, r.fix].filter(Boolean).join(' '),
        tone: r.ok ? 'success' : 'danger',
        duration: r.ok ? 4000 : 9000,
      });
    } finally {
      setChecking(null);
    }
  };

  const rows = list.data ?? [];

  return (
    <Page
      title="Connectors"
      lede="Your own servers, so an agent can reach your mail, calendar, notes or trackers"
      actions={
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
          Add a connector
        </Button>
      }
    >
      {list.loading && <Skeleton className="h-16 rounded-md" />}
      {!list.loading && list.error && <ErrorNote error={list.error} retry={list.reload} />}

      {!list.loading && !list.error && (
        <>
          {                                                                                   
                                                                                                 
                                                                                      
                                                                                                     }
          {                                                                                      
                                                            }
          <Group label="Yours" note="Give one to an agent on the Agents page">
            {rows.length === 0 && (
              <Row icon={<Plug />} title="No connectors yet" sub="Add one of the servers below, or your own with Add a connector" />
            )}
              {rows.map((c) => (
                <div key={c.id} className="row items-start">
                  <div className="min-w-0">
                    <div className="row-t flex items-center gap-2">
                      {c.name}
                      <Badge>{c.kind === 'url' ? 'remote' : 'on this PC'}</Badge>
                      {c.lastCheck && (
                        <span className={`inline-flex items-center gap-1 t-xs ${c.lastCheck.ok ? 'text-success' : 'text-danger'}`}>
                          {c.lastCheck.ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {c.lastCheck.ok ? `${c.lastCheck.tools.length} tools` : 'did not answer'}
                        </span>
                      )}
                    </div>
                    <div className="row-s break-all select-text">{c.kind === 'url' ? c.url : [c.command, ...(c.args ?? [])].join(' ')}</div>
                    {c.lastCheck && (
                      <div className={`row-s mt-0.5 ${c.lastCheck.ok ? '' : 'text-danger'}`}>
                        checked {fmtAgo(c.lastCheck.at)}: {c.lastCheck.ok ? c.lastCheck.tools.slice(0, 6).map((t) => t.name).join(', ') || 'no tools' : [c.lastCheck.detail, c.lastCheck.fix].filter(Boolean).join(' ')}
                      </div>
                    )}
                    {(c.inheritEnv ?? []).length > 0 && <div className="row-s mt-0.5">needs {(c.inheritEnv ?? []).join(', ')} set in your Windows environment</div>}
                  </div>
                  <div className="flex items-center gap-1 flex-none">
                    <Toggle aria-label={`Use ${c.name || 'this connector'}`} checked={c.enabled} onChange={(on) => change(on ? 'turn that on' : 'turn that off', () => api.update(c.id, { enabled: on }))} />
                    <Button size="sm" icon={<RefreshCw size={13} />} loading={checking === c.id} onClick={() => verify(c)}>
                      Check
                    </Button>
                    <IconButton label="Remove" onClick={() => change('remove that connector', () => api.remove(c.id))}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>
              ))}
          </Group>

          <Group label="Ones worth having" note="Open servers you install yourself; Wren downloads and runs nothing until you add one">
            {api.suggestions.map((s) => (
              <Row key={s.name} title={s.name} sub={`${s.what}${s.note ? `. ${s.note}` : ''}`}>
                <Button
                  size="sm"
                  icon={<Plus size={13} />}
                  onClick={(e) =>
                                                                                              
                                             
                    (holdInPlace(e.currentTarget.closest('.row')), change(`add ${s.name}`, async () => {
                      await api.add({ name: s.name, kind: 'command', command: s.command, args: s.args });
                      toast({ title: `${s.name} added`, description: 'Edit the arguments to point it at your own folders, then press Check.' });
                    }))
                  }
                >
                  Add
                </Button>
              </Row>
            ))}
          </Group>

          <p className="t-xs text-ink-3">
            Keys: a remote server's token is kept in Windows credential storage and only the core ever sees it. A server that runs on this PC inherits your own environment, so a token you have already set as a Windows environment variable works without Wren holding a copy of it.
          </p>
        </>
      )}

      <AddSheet open={adding} onClose={() => setAdding(false)} onDone={list.reload} />
    </Page>
  );
}

function AddSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'command' | 'url'>('command');
  const [command, setCommand] = useState('npx');
  const [args, setArgs] = useState('');
  const [url, setUrl] = useState('');
  const [headerName, setHeaderName] = useState('Authorization');
  const [headerValue, setHeaderValue] = useState('');
  const [inherit, setInherit] = useState('');
  const [saving, setSaving] = useState(false);

  const ready = name.trim() && (kind === 'url' ? /^https?:\/\//i.test(url.trim()) : command.trim());

  const add = async () => {
    setSaving(true);
    try {
      if (kind === 'url') {
        const c = await api.add({ name, kind: 'url', url: url.trim(), headers: {} });
        if (headerValue.trim() && headerName.trim()) {
                                                                                                
                                                               
          const secret = api.secretNameFor(c.id, headerName.trim());
          const { ipc } = await import('../../../shared/ipc');
          await ipc.secretSet(secret, headerValue.trim());
          await api.update(c.id, { headers: { [headerName.trim()]: `{{secret:${secret}}}` } });
        }
      } else {
        await api.add({
          name,
          kind: 'command',
          command: command.trim(),
          args: args.split(/\r?\n/).map((a) => a.trim()).filter(Boolean),
          inheritEnv: inherit.split(/[\s,]+/).filter(Boolean),
        });
      }
      onDone();
      onClose();
      setName('');
      setArgs('');
      setUrl('');
      setHeaderValue('');
      setInherit('');
      toast({ title: 'Connector added', description: 'Press Check to start it once and read its tool list.' });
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
      title="Add a connector"
      width={560}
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
        <Field label="Call it" placeholder="Gmail" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="Where it runs"
          value={kind}
          onChange={(v) => setKind(v as 'command' | 'url')}
          options={[
            { value: 'command', label: 'A command on this PC' },
            { value: 'url', label: 'A hosted server, over https' },
          ]}
        />
        {kind === 'command' ? (
          <>
            <Field label="Command" placeholder="npx" value={command} onChange={(e) => setCommand(e.target.value)} hint="Anything on your PATH. Wren finds .exe, .cmd and .bat." />
            <TextArea label="Arguments, one per line" placeholder={'-y\n@modelcontextprotocol/server-filesystem\nC:\\Users\\you\\Documents'} value={args} onChange={(e) => setArgs(e.target.value)} maxRows={6} />
            <Field
              label="Environment variables it needs (optional)"
              placeholder="GITHUB_TOKEN"
              value={inherit}
              onChange={(e) => setInherit(e.target.value)}
              hint="Names only. A server Wren starts inherits your environment, so Wren never has to hold the value."
            />
          </>
        ) : (
          <>
            <Field label="Server URL" placeholder="https://mcp.example.com/mcp" value={url} onChange={(e) => setUrl(e.target.value)} />
            <div className="flex gap-2">
              <Field label="Header" value={headerName} onChange={(e) => setHeaderName(e.target.value)} className="w-[160px]" />
              <Field label="Value" type="password" placeholder="Bearer ..." value={headerValue} onChange={(e) => setHeaderValue(e.target.value)} className="flex-1" hint="Kept in Windows credential storage. Only the core reads it, and it never reaches this page again." />
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
