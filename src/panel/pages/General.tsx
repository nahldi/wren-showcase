import { Play, Volume2 } from 'lucide-react';
import { Button, Slider, Toggle } from '../../ui';
import { Page, Group, More, Row } from '../shell';
import { useSettings } from '../api';
import { sounds } from '../../../shared/features';

   
                                                         
  
                                                                                                
                                                                                              
                                                                                                 
                                                                                          
   
export default function General() {
  const { s, patch } = useSettings();
                                                                                                
                                                                                           
  const testSound = () => sounds.preview('receive');

  return (
    <Page title="General" lede="How Wren tells you things, and how it starts">
      {                                                                              
                                                                            }
      <Group label="Notifications">
        {                                                                      
                                                                                                   
                                                                           }
        <Row title="Windows notifications" sub="Pop-ups in the corner of the screen. Off, they show only in the notch">
          <Toggle checked={s.notifications?.toasts !== false} onChange={(v) => patch({ notifications: { toasts: v } })} />
        </Row>
        {                                                                                         
                                                                                                 
                                  }
        <Row title="Say when a task or session finishes" sub="A short spoken line as well as the tone">
          <Toggle checked={s.sessions.speakFinished && s.tasks.speakAlerts} onChange={(v) => patch({ sessions: { speakFinished: v }, tasks: { speakAlerts: v } })} />
        </Row>
      </Group>

      <Group label="Sounds">
        <Row title="Sounds" sub="Short tones for listening, sending, answers and tasks">
          <Toggle checked={s.sounds.enabled} onChange={(v) => patch({ sounds: { enabled: v } })} />
        </Row>
        <Row title="Volume" stack>
          <div className="flex items-center gap-3 w-full">
            <Slider value={Math.round(s.sounds.volume * 100)} min={0} max={100} onChange={(v) => patch({ sounds: { volume: v / 100 } })} format={(v) => `${v}%`} disabled={!s.sounds.enabled} className="flex-1" />
            <Button size="sm" icon={<Volume2 size={14} strokeWidth={1.5} />} onClick={testSound} disabled={!s.sounds.enabled}>
              Test
            </Button>
          </div>
        </Row>
      </Group>

      <Group label="Starting up">
        <Row title="Start with Windows" sub="Runs quietly in the tray at sign-in">
          <Toggle checked={s.launchAtLogin} onChange={(v) => patch({ launchAtLogin: v })} />
        </Row>
        {                                                                                        
                                                                  }
        <Row title="Show in the taskbar" sub="Off, the notch, your hotkeys and wren:// links are the way in">
          <Toggle checked={s.taskbarEntry} onChange={(v) => patch({ taskbarEntry: v })} />
        </Row>
      </Group>

      <More id="general">
        <Group label="Every sound">
          <div className="row !grid-cols-1">
            <div className="flex flex-wrap gap-1.5 w-full">
              {sounds.names.map((n) => (
                <Button key={n} size="sm" icon={<Play size={12} />} disabled={!s.sounds.enabled} onClick={() => sounds.preview(n)}>
                  {sounds.labels[n]}
                </Button>
              ))}
            </div>
          </div>
        </Group>
      </More>
    </Page>
  );
}
