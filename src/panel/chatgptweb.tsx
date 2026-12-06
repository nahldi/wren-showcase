                                                                                                               
                                                                                                                      
                                                                                            
import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, ListRestart, LogIn } from 'lucide-react';
import { showWindow, windowInfo, type WebProvider, type WindowInfo } from '../../shared/providers/chatgptweb';
import { makeProvider } from '../../shared/providers/registry';
import { Badge, Button, ErrorNote, toast } from '../ui';
import { brain, useSettings, type Health, type ModelInfo, type ProviderInfo } from './api';

export function ChatgptWebConnect({ p, health, onChanged }: { p: ProviderInfo; health: Health | null; onChanged: () => void }) {
  const { s } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [win, setWin] = useState<WindowInfo | null>(null);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const selected = (['chat', 'fast', 'vision'] as const).some((r) => s.models[r].provider === p.id);

  const readWindow = useCallback(async () => {
    try {
      setWin(await windowInfo());
    } catch {
      setWin(null);
    }
  }, []);
  useEffect(() => {
    readWindow();
  }, [readWindow, health]);

  const run = async (what: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(what);
    setErr(null);
    try {
      await fn();
      if (ok) toast({ title: ok, tone: 'success' });
      await readWindow();
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const readList = () =>
    run('models', async () => {
      await brain();
      const prov = makeProvider(p.id) as WebProvider | null;
      if (!prov || typeof prov.refreshModels !== 'function') throw new Error('The ChatGPT website route is not available in this build.');
      const list = await prov.refreshModels();
      setModels(list);
      toast({ title: list.length ? `${list.length} model${list.length === 1 ? '' : 's'} read from ChatGPT` : 'ChatGPT showed no model menu', tone: list.length ? 'success' : 'attention' });
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="t-sm text-ink-2 flex flex-col gap-1.5">
        <p>
          <strong className="text-ink">Spends your ordinary ChatGPT chat allowance.</strong> The other ChatGPT route (ChatGPT plan) spends your Codex allowance instead; this one does not touch it. Wren opens a real ChatGPT window, you sign in once by hand, and from then on it types your question there and reads the answer back, the way you would. You can watch that window or take it over at any time.
        </p>
        <p>
          Faster to the first word than the Codex route, by about one and a half seconds. The catch: it relies on the website's own layout, starting with the message box and the answer text, so it can stop working the day OpenAI changes the site. Wren never picks it for you; it runs only when you choose it here.
        </p>
        <p>
          Answers are plain text read off the page: code loses its language colouring and tables flatten into lines. For code-heavy work, pick one of the other routes.
        </p>
      </div>

      {                                                                                     
                                                                                          
                                                      }
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant={health?.state === 'not-signed-in' ? 'ghost' : 'secondary'} icon={<ListRestart size={13} />} loading={busy === 'models'} onClick={readList} title="Opens the ChatGPT window if needed and reads the model menu. Wren never does this on its own.">
          Read the model list
        </Button>
        {health?.state === 'not-signed-in' && (
          <Button variant="primary" size="sm" icon={<LogIn size={13} />} loading={busy === 'signin'} onClick={() => run('signin', () => showWindow())}>
            Sign in to ChatGPT
          </Button>
        )}
        {(selected || health?.ok || win?.open) && (
          <Button size="sm" icon={<ExternalLink size={13} />} loading={busy === 'show'} onClick={() => run('show', () => showWindow())}>
            Show window
          </Button>
        )}
        <span className="t-xs font-normal text-ink-3">
          {win ? (win.open ? (win.visible ? 'Window open and on screen.' : 'Window open, out of sight. It closes itself after five idle minutes.') : 'No window right now; one opens when needed.') : ''}
        </span>
      </div>

      {models && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="t-xs text-ink-2">Read from ChatGPT:</span>
          {models.length === 0 && <span className="t-xs font-normal text-ink-3">nothing found in the menu</span>}
          {models.map((m) => (
            <Badge key={m.id} tone={m.id === 'current' ? 'accent' : 'neutral'}>
              {m.label ?? m.id}
            </Badge>
          ))}
        </div>
      )}
      {err && <ErrorNote error={err} />}
    </div>
  );
}
