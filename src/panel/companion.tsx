                                                                                                         




import { Button, Select, Toggle, toast } from '../ui';
import { Row } from './shell';
import { useSettings } from './api';

                                                                                             
                                                                                                  
                                                                                                    
                                                                                                   
                                                          
export const SHAKE_LEVELS = [
  { value: 'firm', number: 0.2, label: 'Firm', hint: 'six fast changes of direction', sub: 'Six fast changes of direction; ordinary flicks never set it off' },
  { value: 'normal', number: 0.5, label: 'Normal', hint: 'five changes of direction', sub: 'Five quick changes of direction within 0.6 s' },
  { value: 'light', number: 0.8, label: 'Light', hint: 'four gentle changes of direction', sub: 'Four gentle changes of direction; the easiest to set off by accident' },
] as const;

export function shakeLevelOf(n: number): (typeof SHAKE_LEVELS)[number]['value'] {
  return n < 0.34 ? 'firm' : n < 0.67 ? 'normal' : 'light';
}

                                                                                           
                                                                                                
                                                                                                    
                                                                                                    
                                              
export function CompanionNotchRows() {
  const { s, patch } = useSettings();
  const level = SHAKE_LEVELS.find((l) => l.value === shakeLevelOf(s.companion.shakeSensitivity)) ?? SHAKE_LEVELS[1];
  return (
    <>
      <Row title="Rest in the notch" sub="Waits in the notch instead of beside the cursor, and still flies out to point">
        <Toggle aria-label="Rest in the notch" checked={s.companion.docked} onChange={(v) => patch({ companion: v ? { docked: true } : { docked: false, followCursor: true } })} />
      </Row>
      <Row title="Shake the mouse to put it away" sub="A quick side-to-side shake sends it to rest in the notch">
        <Toggle aria-label="Shake the mouse to put it away" checked={s.companion.shakeToDetach} onChange={(v) => patch({ companion: { shakeToDetach: v } })} />
      </Row>
      {                                                                                          
                                                                                               }
      <Row title="How hard a shake" sub={level.sub}>
        <Select aria-label="How hard a shake" size="sm" value={level.value} disabled={!s.companion.shakeToDetach} options={SHAKE_LEVELS.map((l) => ({ value: l.value, label: l.label, hint: l.hint }))} onChange={(v) => patch({ companion: { shakeSensitivity: SHAKE_LEVELS.find((l) => l.value === v)?.number ?? 0.5 } })} className="w-[150px]" />
      </Row>
    </>
  );
}

                                                                                                 
                                                                                                   
export function NotchRows() {
  const { s, patch } = useSettings();
  return (
    <>
      <Row title="Draw while you talk" sub="Circle what you mean while holding the talk keys; the circled part goes with your question">
        <Toggle aria-label="Draw while you talk" checked={s.companion.highlightWhileTalking} onChange={(v) => patch({ companion: { highlightWhileTalking: v } })} />
      </Row>
      <NotchPlaceRow />
    </>
  );
}

                                                                                                
                                                                                                 
                                                                                                 
                                                    
function NotchPlaceRow() {
  const { s, patch } = useSettings();
  const moved = Object.keys(s.notch?.positions ?? {}).length;
  const centre = async () => {
    try {
      await patch({ notch: { positions: null } } as Parameters<typeof patch>[0]);
      toast({ title: 'The notch is back in the middle', description: 'On every screen. Drag it along the top edge to move it again.', tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not move the notch', description: (e as Error).message, tone: 'danger' });
    }
  };
  return (
    <Row title="Where the notch sits" sub={moved ? `Moved on ${moved === 1 ? 'one screen' : `${moved} screens`}; double-click it to centre one` : 'Centred; drag it along the top edge to move it'}>
      <Button size="sm" disabled={!moved} onClick={centre}>
        Centre everywhere
      </Button>
    </Row>
  );
}
