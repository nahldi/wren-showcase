import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, ErrorNote, Select, Sheet, Toggle, toast } from '../../ui';
import { Page, Group, More, Row } from '../shell';
import { inTauri, ipc, useSettings } from '../api';
import { go } from '../App';
import { useLocalVoiceMb } from '../speechmodel';

const PERMISSION_SUB: Record<'ask' | 'allow' | 'auto', string> = {
  ask: 'Opening programs, typing with Enter, remembering and starting agents ask you first',
  auto: 'A quick check decides from what you said, and asks you only when unsure',
  allow: 'Nothing asks; text a page put on screen still never runs by itself',
};

export default function Privacy() {
  const { s, patch } = useSettings();
  const voiceMb = useLocalVoiceMb();
  const [wipe, setWipe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const doWipe = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (!inTauri) throw new Error('Not connected to Wren core.');
      const files = await ipc.fsList('');
      let removed = 0;
      for (const f of files) {
        if (f === 'settings.json') continue;
        try {
          await ipc.fsRemove(f);
          removed++;
        } catch {}
      }
      for (const sub of ['history', 'screens', 'memory', 'tasks', 'logs']) {
        for (const f of await ipc.fsList(sub)) {
          try {
            await ipc.fsRemove(`${sub}/${f}`);
            removed++;
          } catch {}
        }
      }
                                                                                                                   
                                                                                                                   
      try {
        const { lessons } = await ipc.lessonList();
        for (const l of lessons) {
          try {
            await ipc.lessonDelete(l.id);
            removed++;
          } catch {}
        }
      } catch {}
      const secrets = await ipc.secretNames();
      for (const n of secrets) {
        try {
          await ipc.secretSet(n, null);
        } catch {}
      }
      toast({ title: 'Local data wiped', description: `${removed} file${removed === 1 ? '' : 's'} and ${secrets.length} key${secrets.length === 1 ? '' : 's'} removed.`, tone: 'success' });
      setWipe(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Privacy" lede="What leaves this PC, and when">
      {                                                                    
                                                                                                  
                                                                                       }
      <Group label="What Wren sees">
        <Row title="Microphone" sub="Only while you hold the talk or dictate keys; turned into text on this PC, then thrown away" />
        <Row title="Screen" sub="One picture when you press the keys, sent with your question to the model you chose" />
        <Row title="Never" sub="No background recording, no keystroke logging, no telemetry" />
        {                                                                                                            
                                                                                                                   }
        <Row
          title="Local only"
          sub={s.localOnly ? 'On: nothing leaves this PC' : `Needs a model on this PC${voiceMb ? ` and the ${voiceMb} MB natural voice` : ''}; then no network at all`}
        >
          <Button size="sm" onClick={() => go('models')}>
            {s.localOnly ? 'Change' : 'Turn on'}
          </Button>
        </Row>
      </Group>

      {                                                                                
                                                                                                 
                                                                                                  }
      <Group label="Actions">
        <Row title="Before Wren acts" sub={PERMISSION_SUB[s.actions?.permission ?? 'ask']}>
          <Select
            size="sm"
            value={s.actions?.permission ?? 'ask'}
            onChange={(v) => patch({ actions: { permission: v as 'ask' | 'allow' | 'auto' } })}
            options={[
              { value: 'ask', label: 'Ask me' },
              { value: 'auto', label: 'Decide for me' },
              { value: 'allow', label: 'Never ask' },
            ]}
          />
        </Row>
        {                                                                              
                                                                                 }
        <Row title="A list of steps on one yes" sub="Wren shows the whole list first. Off, it asks at every click">
          <Toggle checked={s.actions?.planRuns !== false} onChange={(v) => patch({ actions: { planRuns: v } })} />
        </Row>
      </Group>

      <Group label="History">
        {                                                                                 
                                                                                                     }
        <Row title="Keep a history" sub="Off, nothing is written to disk and Chat forgets when Wren quits">
          <Toggle checked={s.privacy.history} onChange={(v) => patch({ privacy: { history: v } })} />
        </Row>
        <Row title="Keep screenshots in history" sub="The picture is stored with each turn">
          <Toggle checked={s.privacy.keepScreensInHistory && s.privacy.history} disabled={!s.privacy.history} onChange={(v) => patch({ privacy: { keepScreensInHistory: v } })} />
        </Row>
      </Group>

      <Group label="Screen">
        <Row title="Hide from screen recordings and shares" sub="Invisible in Teams, Zoom, OBS and the Snipping Tool">
          <Toggle checked={!s.privacy.showInRecordings} onChange={(v) => patch({ privacy: { showInRecordings: !v } })} />
        </Row>
        <Row title="Mark the cursor in the screenshot" sub={<>A small ring where your pointer was, so &quot;this one&quot; means something</>}>
          <Toggle checked={s.privacy.markCursor} onChange={(v) => patch({ privacy: { markCursor: v } })} />
        </Row>
        <Row title="Capture every monitor" sub="Off, only the screen under the cursor">
          <Toggle checked={s.privacy.allMonitors} onChange={(v) => patch({ privacy: { allMonitors: v } })} />
        </Row>
        <Row title="Know the active app" sub="The window title and app name go with your question">
          <Toggle checked={s.smartContext.activeWindow} onChange={(v) => patch({ smartContext: { activeWindow: v } })} />
        </Row>
      </Group>

      <More id="privacy">
        <Group label="Reading the screen" note="Runs on this PC so pointing lands on the real thing">
          <Row title="Read text on screen" sub="Lets it quote and find words exactly">
            <Toggle checked={s.smartContext.ocr} onChange={(v) => patch({ smartContext: { ocr: v } })} />
          </Row>
          <Row title="Read window controls" sub="Buttons and fields by name">
            <Toggle checked={s.smartContext.uia} onChange={(v) => patch({ smartContext: { uia: v } })} />
          </Row>
        </Group>

        {                                                                                         
                                                                                                  }
        <Group label="Saved drawings" note={`Keeps the newest ${s.lessons.maxCount}. A label can name what you had open, like "the Send button in Acme Payroll"`}>
          <Row title="Keep the drawings Wren makes" sub="Watch a pointing again later; marks and timing only, never a picture">
            <Toggle checked={s.lessons.save} onChange={(v) => patch({ lessons: { save: v } })} />
          </Row>
        </Group>

        <Group label="Diagnostics">
          {                                                                                          
                                                                                        
                                                                                         
                                                                                                    
                                                                }
          <Row title="Write a step-by-step trace" sub="The notch's last 200 steps in notch-trace.txt, for a bug report; nothing is sent">
            <Toggle checked={!!s.diagnostics?.notchTrace} onChange={(v) => patch({ diagnostics: { notchTrace: v } })} />
          </Row>
        </Group>

        <Group label="Erase">
          <Row title="Erase local data" sub="History, screenshots, memory, reminders, drawings, task logs and keys; settings stay">
            <Button variant="danger" icon={<Trash2 size={14} strokeWidth={1.5} />} onClick={() => setWipe(true)}>
              Erase
            </Button>
          </Row>
        </Group>
      </More>

      <Sheet
        open={wipe}
        onClose={() => !busy && setWipe(false)}
        title="Erase local data?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setWipe(false)} disabled={busy}>
              Keep it
            </Button>
            <Button variant="danger" loading={busy} onClick={doWipe}>
              Erase everything
            </Button>
          </>
        }
      >
        <p className="t-sm text-ink-2">This removes every conversation, screenshot, remembered fact, reminder, saved drawing, task log and saved key from this PC. It cannot be undone. Your settings and sign-ins through Claude Code or Codex are left alone.</p>
        {err && <ErrorNote error={err} className="mt-3" />}
      </Sheet>
    </Page>
  );
}
