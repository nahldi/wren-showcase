                                                                                               
  
                                                                                                  
                                                                                                   
                                                                                                    
                                                                                               
                     
import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Terminal } from 'lucide-react';
import { emit, ipc } from '../../shared/ipc';
import { CLAUDE_TOKEN_SECRET, cleanToken } from '../../shared/plansignin';
import { Badge, Button, ErrorNote, Field, toast } from '../ui';
import { inTauri } from './api';

export function ClaudeOwnSignIn({ onChanged }: { onChanged: () => void }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const read = useCallback(() => {
    if (!inTauri) return setSaved(false);
    ipc.secretNames().then(
      (names) => setSaved(names.includes(CLAUDE_TOKEN_SECRET)),
                                                                                                  
      () => setSaved(null),
    );
  }, []);
  useEffect(read, [read]);

  const run = async (what: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(what);
    setErr(null);
    try {
      await fn();
      if (ok) toast({ title: ok, tone: 'success' });
      read();
      onChanged();
    } catch (e) {
      setErr(String((e as Error)?.message ?? e));
    } finally {
      setBusy(null);
    }
  };
  const save = () => {
    const c = cleanToken(token);
    if (!c.ok) return setErr(c.why);
                                                                                                
                                                                                  
    void run('save', async () => {
      await ipc.secretSet(CLAUDE_TOKEN_SECRET, c.token);
      await emit('plan:signed-in', { provider: 'claude-plan' }).catch(() => {});
    }, "Wren's sign-in saved").then(() => setToken(''));
  };

                                                                        
                                                                                               
                                                                                                  
                                                                                                  
                                                                      
  return (
    <div className="plan-signin flex flex-col gap-3" data-saved={saved === true ? 'true' : 'false'}>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="t-sm font-medium text-ink">Wren's own sign-in</span>
          {saved === true && <Badge>Saved</Badge>}
          {saved === false && <Badge>Not set up</Badge>}
        </div>
        <span className="t-xs font-normal text-ink-2">
          {saved
            ? 'Wren signs in to your Claude plan with a token of its own, so a login that runs out in your terminal does not stop it. The token lasts about a year; to change account, get a new one while signed in to the other.'
            : 'A token of its own keeps Wren answering when the login in your terminal runs out. Until then Wren uses that login.'}
        </span>
      </div>
      <ol className="flex flex-col gap-3">
        <li className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 items-start">
          <span className="w-5 h-5 rounded-full bg-surface-3 text-ink-2 grid place-items-center t-xs font-medium tnum mt-0.5" aria-hidden>
            1
          </span>
          <div className="flex flex-col items-start gap-1.5">
            <Button size="sm" variant="secondary" icon={<Terminal size={13} />} loading={busy === 'open'} onClick={() => void run('open', () => ipc.openSignIn('claude-token'))}>
              {saved ? 'Get a new token' : 'Get a token'}
            </Button>
            <span className="t-xs font-normal text-ink-3">
              Opens a terminal on <code className="t-mono">claude setup-token</code>. Sign in in your browser, and it prints the token.
            </span>
          </div>
        </li>
        <li className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 items-start">
          <span className="w-5 h-5 rounded-full bg-surface-3 text-ink-2 grid place-items-center t-xs font-medium tnum mt-0.5" aria-hidden>
            2
          </span>
          <div className="flex items-end gap-2 min-w-0">
            <Field
              label={saved ? 'Paste a new token to replace the saved one' : 'Paste the token here'}
              type="password"
              autoComplete="off"
              placeholder="sk-ant-oat..."
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="flex-1 min-w-0"
              prefix={<KeyRound size={14} />}
            />
            <Button variant="primary" className="!h-9" loading={busy === 'save'} disabled={!token.trim()} onClick={save}>
              Save
            </Button>
          </div>
        </li>
      </ol>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="t-xs font-normal text-ink-3">Kept with Windows DPAPI. Wren hands it only to the Claude Code program, when it starts it.</span>
        {saved && (
          <Button size="sm" variant="ghost" className="ml-auto" loading={busy === 'rm'} onClick={() => void run('rm', () => ipc.secretSet(CLAUDE_TOKEN_SECRET, null), "Wren's sign-in removed")}>
            Remove
          </Button>
        )}
      </div>
      {err && <ErrorNote error={err} />}
    </div>
  );
}
