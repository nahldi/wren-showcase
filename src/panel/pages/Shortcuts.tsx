import { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, KeyChord, Keycaps, normalizeChord, toast } from '../../ui';
import { Page, Group, Row } from '../shell';
import { defaultSettings, useSettings, type Hotkeys } from '../api';

   
                                                                                                                
   
type ExtraHotkeys = { dictateToggle?: string[] };
type HotkeyRepair = { from?: string; to?: string; at?: string; why?: string };

const MODS = ['ctrl', 'alt', 'shift', 'win'];

type Def = { key: keyof Hotkeys; title: string; sub: string; mode: 'hold' | 'press' };

const ROWS: Def[] = [
  { key: 'talk', title: 'Talk', sub: 'Hold, ask, let go. It answers out loud and points.', mode: 'hold' },
  { key: 'dictate', title: 'Dictate', sub: 'Hold and speak; cleaned-up text lands in the focused field', mode: 'hold' },
  { key: 'panel', title: 'Open this window', sub: 'Brings up chat, tasks and settings', mode: 'press' },
  { key: 'clear', title: 'Clear the screen', sub: 'Removes any pointing or drawing, cancels a turn', mode: 'press' },
];

export default function Shortcuts() {
  const { s, patch } = useSettings();
  const h = s.hotkeys;
  const extra = h as Hotkeys & ExtraHotkeys;
  const toggle = Array.isArray(extra.dictateToggle) ? extra.dictateToggle : ['ctrl', 'win'];
                                                                                             
                                                                                                  
                                                                                             
                                                                                                 
                                                                           
  const repair = (s as unknown as { notices?: { hotkeyRepair?: HotkeyRepair | null } }).notices?.hotkeyRepair ?? null;
  const clearNotice = (also?: Record<string, string[]>) => {
    void patch(also ? { hotkeys: hotkeyPatch(also), notices: { hotkeyRepair: null } } : { notices: { hotkeyRepair: null } });
  };

  const conflicts = useMemo(() => {
    const seen = new Map<string, string>();
    const out: Record<string, string> = {};
    const entries: Array<[string, string[]]> = [
      ['talk', h.talk],
      ['dictate', h.dictate],
      ['dictateToggle', toggle],
      ['panel', h.panel],
      ['clear', h.clear],
      ['quickbar', [...h.talk, h.quickbarKey]],
    ];
    for (const [name, keys] of entries) {
      const sig = normalizeChord(keys).join('+');
      if (!sig) continue;
      const prev = seen.get(sig);
      if (prev) out[name] = `Same keys as ${label(prev)}`;
      else seen.set(sig, name);
    }
    return out;
  }, [h, toggle]);

  const set = (key: keyof Hotkeys | 'dictateToggle', keys: string[]) => {
    const needsModifier = key === 'talk' || key === 'dictateToggle';
    if (needsModifier && keys.length && keys.some((k) => !MODS.includes(k))) {
      toast({
        title: key === 'talk' ? 'Talk needs a modifier' : 'Hands-free dictation needs a modifier chord',
        description:
          key === 'talk'
            ? 'Use a chord such as Ctrl + Alt so typing normally never triggers it.'
            : 'Use modifier keys only, such as Ctrl + Win. A double tap of an ordinary key would fire while you were typing.',
        tone: 'attention',
      });
      return;
    }
    patch({ hotkeys: hotkeyPatch({ [key]: keys }) });
  };

                                                                                              
                                                                               
  const putBack = (from: string) => {
    const keys = chordOf(from);
    if (!keys.length) return;
    clearNotice({ dictate: keys, dictateToggle: [] });
    toast({ title: 'Hold to dictate is back on your keys', description: 'The double tap is off, so nothing will move it again.' });
  };

  return (
    <Page
      title="Shortcuts"
      lede="Every key Wren listens for. Click one and press the new keys."
      actions={
        <Button icon={<RotateCcw size={14} />} onClick={() => patch({ hotkeys: defaultSettings.hotkeys })}>
          Reset to defaults
        </Button>
      }
    >
      {                                                                                          
                                                                                                  
                                                                                              
                                                                               }
      {repair && (
        <div role="status" className="flex flex-col gap-2 rounded-md bg-attention-soft text-attention px-3.5 py-3 t-sm select-text">
          <div className="flex items-center gap-2 flex-wrap">
            <b className="font-medium">Wren moved your dictation keys.</b>
            <Keycaps keys={chordOf(repair.from)} />
            <span aria-hidden>to</span>
            <Keycaps keys={chordOf(repair.to)} />
          </div>
          <p className="text-ink-2">
            {repair.why ? capitalise(repair.why) : 'Hold to dictate was on the same keys as the double tap that toggles it, so holding could never fire.'}
            {repair.from && ` A double tap of ${chordOf(repair.from).map(nice).join(' + ')} still starts hands-free dictation.`}
            {whenText(repair.at) && ` Changed ${whenText(repair.at)}.`}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" onClick={() => clearNotice()}>
              Keep the new keys
            </Button>
            {repair.from && (
              <Button size="sm" variant="ghost" onClick={() => putBack(repair.from!)}>
                Put {chordOf(repair.from).map(nice).join(' + ')} back on hold
              </Button>
            )}
          </div>
        </div>
      )}

      <Group label="Voice and typing">
        {ROWS.map((r) => (
          <Row key={r.key} title={r.title} sub={r.sub}>
            <KeyChord label={r.title} value={h[r.key] as string[]} mode={r.mode} onChange={(k) => set(r.key, k)} conflict={conflicts[r.key]} />
          </Row>
        ))}
        {                                                                                     
                                                                                               
                                                                                             
                                                                                                
                                                                                              
                                }
        <Row title="Dictate hands-free" sub="Double tap to start dictation, again to stop; clear it to turn this off">
          <KeyChord label="Dictate hands-free" value={toggle} mode="press" onChange={(k) => set('dictateToggle', k)} conflict={conflicts.dictateToggle} />
        </Row>
        <Row title="Type instead" sub={<span>Your talk keys plus one more key opens the quick bar</span>}>
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              <Keycaps keys={h.talk} />
              <span className="text-ink-3 text-[11px]">+</span>
              <KeyChord label="Quick bar key" value={[h.quickbarKey]} mode="press" onChange={(k) => patch({ hotkeys: { quickbarKey: k.filter((x) => !MODS.includes(x))[0] ?? 'space' } })} conflict={conflicts.quickbar} />
            </div>
          </div>
        </Row>
      </Group>
      <Group label="Always on" note="These cannot be changed">
        <Row title="Stop" sub="Stops the voice, clears pointing, cancels a running answer">
          <Keycaps keys={['esc']} />
        </Row>
        <Row title="Send a typed question" sub="In the quick bar and the chat box">
          <Keycaps keys={['enter']} />
        </Row>
        <Row title="New line" sub="In any text box">
          <Keycaps keys={['shift', 'enter']} />
        </Row>
      </Group>
    </Page>
  );
}

                                                                                            
                                                                                             
                                                                                              
                                                     
function hotkeyPatch(p: Record<string, string[]>): Partial<Hotkeys> {
  return p as Partial<Hotkeys>;
}

function label(id: string) {
  return { talk: 'Talk', dictate: 'Dictate', dictateToggle: 'Dictate hands-free', panel: 'Open this window', clear: 'Clear the screen', quickbar: 'Type instead' }[id] ?? id;
}

                                                                                                
                                                                           
function chordOf(s?: string): string[] {
  if (typeof s !== 'string') return [];
  return normalizeChord(
    s
      .split('+')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean),
  );
}

function nice(k: string) {
  return k === 'win' ? 'Win' : k.charAt(0).toUpperCase() + k.slice(1);
}

                                                                                              
                                                                                         
function whenText(at?: string): string {
  const m = typeof at === 'string' ? /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/.exec(at) : null;
  return m ? `on ${m[1]} at ${m[2]}` : '';
}

function capitalise(s: string) {
  const t = s.trim();
  if (!t) return '';
  const out = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(out) ? out : `${out}.`;
}
