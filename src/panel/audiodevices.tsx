                                                                                                                                                                             

























import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { Button, ErrorNote, Select } from '../ui';
import { Row } from './shell';
import { useSettings } from './api';
import type { OutputList } from '../../shared/brain/speech';

                                                                                                               
                
const speechModule = () => import('../../shared/brain/speech');

                                                                      
export function canChooseOutput(): boolean {
  return typeof AudioContext !== 'undefined' && typeof (AudioContext.prototype as { setSinkId?: unknown }).setSinkId === 'function' && !!navigator.mediaDevices?.enumerateDevices;
}

   
                                                                                    
  
                                                                                                                   
                                                                                                                
                   
   
export function OutputDeviceRow() {
  const { s, patch } = useSettings();
  const [list, setList] = useState<OutputList | null>(null);
  const [busy, setBusy] = useState<'asking' | 'testing' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [follows, setFollows] = useState(true);
  const alive = useRef(true);
  const able = canChooseOutput();
  const chosen = s.voice.outputDeviceId ?? '';

  const read = useCallback(async () => {
    try {
      const next = await (await speechModule()).listOutputs();
      if (alive.current) setList(next);
    } catch (e) {
      if (alive.current) setErr((e as Error).message);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    if (able) {
      void read();
      navigator.mediaDevices?.addEventListener?.('devicechange', read);
    }
    return () => {
      alive.current = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', read);
    };
  }, [able, read]);

                                                                                                             
                                                                                                                  
                                                                                        
  useEffect(() => {
    let on = true;
    void speechModule().then((m) => on && m.pinOutputDevice(chosen));
    return () => {
      on = false;
      void speechModule().then((m) => m.pinOutputDevice(null));
    };
  }, [chosen]);

                                                                                             
  const voice = s.voice.voice ?? '';
  useEffect(() => {
    let on = true;
    void speechModule()
      .then((m) => m.voiceFollowsOutput(voice))
      .then((f) => on && setFollows(f))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [voice]);

                                                                                                               
                                                                                                                
  const askForNames = async () => {
    setBusy('asking');
    setErr(null);
    try {
      await (await speechModule()).revealOutputs();
      await read();
    } catch (e) {
      setErr(`${(e as Error).message || 'Windows refused the microphone.'} Without it Windows will not name your outputs, so Wren keeps using the Windows default.`);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const test = async () => {
    setBusy('testing');
    setErr(null);
    try {
      await (await speechModule()).testOutput(chosen);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  if (!able) {
    return (
      <Row title="Speakers" sub="This build of the Windows web runtime cannot send sound to a chosen device, so Wren plays through whatever Windows is using. Updating Microsoft Edge WebView2 adds it." icon={<Volume2 />} />
    );
  }

  const devices = list?.devices ?? [];
  const named = !!list && !list.hidden;
                                                                                                                 
                                                                       
  const missing = !!chosen && named && devices.length > 0 && !devices.some((d) => d.id === chosen);
  const options = [
    { value: '', label: 'Windows default', hint: list?.defaultLabel ? `Now ${list.defaultLabel}` : 'Follows whatever you pick in Windows' },
    ...devices.map((d) => ({ value: d.id, label: d.label })),
    ...(chosen && !devices.some((d) => d.id === chosen) ? [{ value: chosen, label: missing ? 'A device that is not plugged in' : 'The device chosen before' }] : []),
  ];

  return (
    <div className="row !grid-cols-1">
      <div className="flex items-center gap-3 flex-wrap">
        {                                                                                        
                                                                                                
                                                                                               
                                                                                                 
                                                      }
        <div className="min-w-[170px] flex-1">
          <div className="row-t">Speakers</div>
          <div className="row-s">{!chosen && list?.defaultLabel ? `Wren's voice and sounds play on ${list.defaultLabel}` : "Where Wren's voice and sounds play"}</div>
        </div>
        <Select
          aria-label="Speakers"
          value={chosen}
          onChange={(v) => patch({ voice: { outputDeviceId: v } })}
          options={options}
          size="sm"
          className="w-[220px] max-w-full"
        />
        {                                                                              }
        <Button size="sm" icon={<Volume2 size={13} />} loading={busy === 'testing'} onClick={test}>
          Test
        </Button>
      </div>
      {list?.hidden && (
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          <span className="t-xs font-normal text-ink-3">Windows names your speakers once Wren has the microphone</span>
          <Button size="sm" variant="ghost" loading={busy === 'asking'} onClick={askForNames}>
            Show my devices
          </Button>
        </div>
      )}
      {missing && <span className="t-xs font-normal text-attention mt-2">The device you picked is not plugged in right now, so Wren is using the Windows default until it is back.</span>}
      {!!chosen && !missing && !follows && <span className="t-xs font-normal text-attention mt-2">A Windows voice always plays on the Windows default. Pick a natural voice above and it plays on this device.</span>}
      {err && <ErrorNote error={err} className="mt-2" />}
    </div>
  );
}
