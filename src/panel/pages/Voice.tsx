import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Mic, RefreshCw, Square } from 'lucide-react';
import { Badge, Button, cx, ErrorNote, Field, IconButton, Select, Skeleton, Slider, SpeechPicker, Toggle, VoicePicker, toast } from '../../ui';
import { Page, Group, More, Row } from '../shell';
import { brain, useAsync, useEvent, useSettings } from '../api';
import { go } from '../App';
import { dictation } from '../../../shared/features';
import { useSecretNames } from '../providers';
import { OutputDeviceRow } from '../audiodevices';
import { LocalSpeechModel, LocalSpeechRecognition } from '../speechmodel';
import { ipc } from '../../../shared/ipc';
import { panelVoices } from '../voicesource';
import { listMics, revealMics, type MicDevice } from '../../ui/mics';
import { openMic } from '../../../shared/brain/recorder';

                                                                                               
                                                                                                 
                                                                       
const voiceModule = () => import('../../../shared/brain/voices');

const LANGS = [
                                                                      
                                                                                                         
  ['auto', 'Automatic'],
  ['en', 'English'],
  ['es', 'Spanish'],
  ['fr', 'French'],
  ['de', 'German'],
  ['pt', 'Portuguese'],
  ['it', 'Italian'],
  ['nl', 'Dutch'],
  ['ja', 'Japanese'],
  ['ko', 'Korean'],
  ['zh', 'Chinese'],
  ['hi', 'Hindi'],
  ['ar', 'Arabic'],
  ['ru', 'Russian'],
  ['tr', 'Turkish'],
  ['pl', 'Polish'],
  ['sv', 'Swedish'],
  ['uk', 'Ukrainian'],
  ['vi', 'Vietnamese'],
];

  
                                                                                                                                                                                                         
   






export default function VoicePage() {
  const { s, patch } = useSettings();
  const secrets = useSecretNames();

  return (
    <Page title="Voice" lede="The voice Wren speaks with, and how it hears yours">
      {                                                                                           }
      {secrets.problem && <ErrorNote error={`${secrets.problem} Online voices and speech engines that need a key are left out until it can be read.`} retry={secrets.reload} />}

      {                                                                                                                }


      <Group label="Wren speaking" note="The voice that reads answers aloud, and where it plays">
        <div className="row !grid-cols-1">
          {                                                                   }
          <VoicePicker source={panelVoices} value={s.voice.voice} onChange={(id) => patch({ voice: { voice: id } })} maxHeight={360} layout="popover" />
        </div>
        {                                                                                      
                                                                                 }
        <LocalVoiceTrouble />
        {                                                                                     
                                                                                                 
                                                                       }
        <OutputDeviceRow />
        <Row title="Speak answers" sub="Answers to voice questions are read aloud">
          <Toggle checked={s.voice.speak} onChange={(v) => patch({ voice: { speak: v } })} />
        </Row>
        <Row title="Speed" stack>
          <Slider value={s.voice.rate} min={-40} max={60} step={5} onChange={(v) => patch({ voice: { rate: v } })} format={(v) => `${+(1 + v / 100).toFixed(2)}x`} className="w-full" />
        </Row>
      </Group>

      <Group label="Wren listening" note="What turns your speech into text. Whisper listens; it is not Wren's voice">
        <div className="row !grid-cols-1">
          <SpeechPicker
            value={{ stt: s.voice.stt, whisperModel: s.voice.whisperModel }}
            onChange={(v) => patch({ voice: v })}
            keys={secrets.names}
            localOnly={s.localOnly}
            layout="popover"
          />
        </div>
        {s.voice.stt === 'whisper-local' && (
          <div className="row !grid-cols-1">
            <LocalSpeechRecognition />
          </div>
        )}
        {                                                                                        
                                                                                                }
        <Row title="Language you speak" sub="Heard from what you say, and kept for short phrases. Set one if it guesses wrong">
          <Select aria-label="Spoken language" value={s.voice.language} onChange={(v) => patch({ voice: { language: v } })} options={LANGS.map(([value, label]) => ({ value, label }))} size="sm" />
        </Row>
        <MicRow />
      </Group>

      <More id="voice">
        <Group label="Speaking">
          <Row title="Also speak typed answers" sub="Answers from the quick bar and this window">
            <Toggle checked={s.voice.speakTyped} onChange={(v) => patch({ voice: { speakTyped: v } })} />
          </Row>
          <Row title="Captions" sub="The words at the bottom of the screen while it talks">
            <Toggle checked={s.voice.captions} onChange={(v) => patch({ voice: { captions: v } })} />
          </Row>
        </Group>

        <Group label="Natural voice on this PC" note="Downloads come from huggingface.co and cdn.jsdelivr.net, once">
          <LocalVoiceTuning />
          <div className="row !grid-cols-1">
            <LocalSpeechModel />
          </div>
          <WindowsVoices />
        </Group>

        <BetterVoices />
        <Vocabulary />
        <DictationHistory />
      </More>
    </Page>
  );
}

  
                                                                                                                                                                                                                                                                                                                                                                                                                       
   









type LocalVoiceKeys = { localUnsound?: unknown; localUnsoundStamp?: unknown; localQuality?: string; localGpu?: boolean };

                                                                                       
function localVoiceKey(v: LocalVoiceKeys): string {
  return [Array.isArray(v.localUnsound) ? v.localUnsound.join(',') : '', String(v.localUnsoundStamp ?? ''), v.localQuality ?? '', v.localGpu !== false].join('|');
}

function LocalVoiceTrouble() {
  const { s } = useSettings();
  const given = s.voice as typeof s.voice & LocalVoiceKeys;
  const [busy, setBusy] = useState(false);
  const words = useAsync(async () => {
    const m = await voiceModule();
    const state = await m.localVoiceState(given);
    return { where: state.unsound.map((k) => m.unsoundWords(k)), dead: state.dead };
  }, [localVoiceKey(given)], 'Voice, local voice trouble');
  const where = words.data?.where ?? [];
  if (!where.length) return null;
  const named = where.length > 1 ? `${where.slice(0, -1).join(', ')} and ${where[where.length - 1]}` : where[0];
  const again = async () => {
    setBusy(true);
    try {
      await (await voiceModule()).retryLocalVoice();
      words.reload();
      toast({ title: 'The natural voice will try again', description: 'The next spoken line starts from its first setting', tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not reset it', description: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row
      title={words.data?.dead ? 'The natural voice makes no sound on this PC' : `The natural voice made no sound on ${named}`}
      sub={words.data?.dead ? "So Windows' own voice is speaking. Try again after a graphics driver or Windows update" : 'So Wren runs it on another setting: the same voice. Try again after a graphics driver update'}
    >
      <Button size="sm" variant="ghost" icon={<RefreshCw size={14} strokeWidth={1.5} />} loading={busy} onClick={again}>
        Try again
      </Button>
    </Row>
  );
}

  
                                                                                                                                                                                                                                                                                     
   





function BetterVoices() {
  const secrets = useSecretNames();
  const gemini = secrets.names.includes('gemini_key');
  const eleven = secrets.names.includes('elevenlabs_key');
  return (
    <Group label="Online voices" note="Automatic picks the best voice you have. With no key, nothing is sent anywhere">
      <Row title="Gemini" sub={gemini ? 'Ready, in the voice list' : 'Better than the local voice, free on the Gemini free tier'}>
        {gemini ? (
          <Badge tone="accent">ready</Badge>
        ) : (
          <Button size="sm" onClick={() => go('models')}>
            Add a key
          </Button>
        )}
      </Row>
      <Row title="ElevenLabs" sub={eleven ? 'Ready, in the voice list' : 'The most natural voice there is, on a paid account'}>
        {eleven ? (
          <Badge tone="accent">ready</Badge>
        ) : (
          <Button size="sm" variant="ghost" icon={<ExternalLink size={14} strokeWidth={1.5} />} onClick={() => void ipc.open('https://elevenlabs.io/pricing')}>
            Pricing
          </Button>
        )}
      </Row>
    </Group>
  );
}

  
                                                                                                                                                                                     
   


function LocalVoiceTuning() {
  const { s, patch } = useSettings();
  const qualities = useAsync(async () => (await voiceModule()).localQualities(), [], 'Voice, local quality options');
  const voice = s.voice as typeof s.voice & LocalVoiceKeys;
                                                                                           
                                                                                    
  const patchVoice = (v: { localQuality?: string; localGpu?: boolean }) => patch({ voice: v } as Parameters<typeof patch>[0]);
  const current = voice.localQuality ?? 'balanced';
  return (
    <>
      <Row title="Quality" sub="Bigger sounds closer to full precision">
        <Select
          aria-label="Local voice quality"
          value={current}
          onChange={(v) => patchVoice({ localQuality: v })}
          options={(qualities.data ?? [{ id: 'balanced', label: 'Balanced', note: '' }]).map((q) => ({ value: q.id, label: q.label }))}
          size="sm"
          className="max-w-[300px]"
        />
      </Row>
      {                                                                        }
      {current !== 'best' && <FullPrecisionRow given={voice} localOnly={s.localOnly === true} />}
      {  
                                                                                                                            
   }
      <Row title="Use the GPU" sub="Use GPU acceleration when available; paused while a game is full screen">
        <Toggle checked={voice.localGpu !== false} onChange={(v) => patchVoice({ localGpu: v })} />
      </Row>
    </>
  );
}

  
                                                                                                                                                                            
   



function FullPrecisionRow({ given, localOnly }: { given: LocalVoiceKeys; localOnly: boolean }) {
  const [fetch, setFetch] = useState<{ state: string; pct: number }>({ state: 'idle', pct: 0 });
  useEffect(() => {
    let off: (() => void) | null = null;
    let gone = false;
    void voiceModule().then((m) => {
      if (gone) return;
      const read = () => setFetch(m.fullPrecisionProgress());
      if (m.fullPrecisionFetch() !== 'idle') read();
      off = m.onFullPrecisionFetch(read);
    });
    return () => {
      gone = true;
      off?.();
    };
  }, []);
                                                                                          
  useEvent<{ state: string; pct: number }>('voice:full-precision', (p) => {
    if (p && typeof p.state === 'string') setFetch({ state: p.state, pct: Number(p.pct) || 0 });
  });
  const state = useAsync(async () => {
    const m = await voiceModule();
    return { ...(await m.localVoiceState(given)), mb: m.FULL_PRECISION_MB };
  }, [localVoiceKey(given), fetch.state], 'Voice, full precision file');
  const st = state.data;
  if (!st) return null;
  const downloading = fetch.state === 'downloading' && !st.fullHere;
  const download = async () => {
    setFetch({ state: 'downloading', pct: 0 });
    await (await voiceModule()).fetchFullPrecision({ asked: true, localOnly });
    state.reload();
  };
  const sub = st.fullHere
    ? 'Downloaded. The natural voice speaks from it'
    : st.fullUseless
      ? 'It gave no sound on this PC either, so there is nothing to gain from it'
      : localOnly
        ? 'Local-only mode is on, so nothing is downloaded'
        : downloading
          ? `Downloading, ${fetch.pct}%`
          : fetch.state === 'failed'
            ? 'The download stopped. Press Download to try again'
            : `Says every sentence, and starts sooner on the GPU. ${st.mb} MB, once`;
  return (
    <Row title="Full precision voice file" sub={sub}>
      {st.fullHere ? (
        <Badge tone="accent">ready</Badge>
      ) : (
        <Button size="sm" loading={downloading} disabled={localOnly || st.fullUseless} onClick={() => void download()}>
          Download
        </Button>
      )}
    </Row>
  );
}

  
                                                                                                                                                
   

function WindowsVoices() {
  const nat = useAsync(async () => (await voiceModule()).naturalVoices(), [], 'Voice, Windows natural voices');
  const [scanning, setScanning] = useState(false);
  const info = nat.data;
  const rescan = async () => {
    setScanning(true);
    try {
      await (await brain()).voices.rescan();
      nat.reload();
      toast({ title: 'Voices refreshed', description: 'Newly installed Windows voices are in the voice list', tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not re-scan', description: (e as Error).message, tone: 'danger' });
    } finally {
      setScanning(false);
    }
  };
  if (!info) return null;
  return (
    <Row title="Windows voices" sub={info.installed.length ? `Installed: ${info.installed.join(', ')}` : 'Windows keeps its best voices for Narrator, so more may not help'}>
      <Button size="sm" variant="ghost" icon={<ExternalLink size={14} strokeWidth={1.5} />} onClick={() => void voiceModule().then((m) => m.openNaturalVoiceSettings())}>
        Add voices
      </Button>
      <Button size="sm" variant="ghost" icon={<RefreshCw size={14} strokeWidth={1.5} />} loading={scanning} onClick={rescan}>
        Re-scan
      </Button>
    </Row>
  );
}

                                                                                                  
                                                                                                 
function Vocabulary() {
  const list = useAsync(() => dictation.words(), [], 'Voice, dictation vocabulary');
  const [word, setWord] = useState('');
  const words = list.data ?? [];
  const add = async () => {
    const w = word.trim();
    if (!w) return;
    try {
      list.set(await dictation.addWord(w));
      setWord('');
    } catch (e) {
      toast({ title: 'Could not add that', description: (e as Error).message, tone: 'danger' });
    }
  };
  const remove = (w: string) => {
    dictation.removeWord(w).then(list.set, (e: unknown) => toast({ title: 'Could not remove that', description: (e as Error).message, tone: 'danger' }));
  };
  return (
    <Group label="Words it keeps getting wrong" note={`Names and jargon, up to ${dictation.MAX_WORDS}. Used as a hint and to correct near misses, never to invent words`}>
      <div className="row items-end gap-2">
        <Field aria-label="Add a word or a name" placeholder="Add a word or a name" value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} className="flex-1" />
        <Button onClick={add} disabled={!word.trim() || words.length >= dictation.MAX_WORDS} className="!h-9">
          Add
        </Button>
      </div>
      {                                                                                          
                                              }
      {list.error && (
        <div className="row !grid-cols-1">
          <ErrorNote error={list.error} retry={list.reload} />
        </div>
      )}
      {!list.error && words.length > 0 && (
        <div className="row !grid-cols-1">
          <div className="flex flex-wrap gap-1.5">
            {words.map((w) => (
              <button key={w} type="button" className="badge hover:text-danger" title={`Remove ${w}`} onClick={() => remove(w)}>
                {w} <span aria-hidden>x</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Group>
  );
}

  
                                                                                                         
   
function DictationHistory() {
  const list = useAsync(() => dictation.recent(12), [], 'Voice, dictation history');
  const rows = list.data ?? [];
  return (
    <Group label="Dictation history" note="Kept on this PC for fourteen days, never uploaded">
      {list.loading && <Skeleton className="h-10 rounded-md" />}
      {                                                                                           
                                                                                        }
      {list.error && <ErrorNote error={list.error} retry={list.reload} />}
      {rows.length === 0 && !list.loading && !list.error && <Row title="Nothing dictated yet" sub="Hold the dictation keys and say a sentence" />}
      {rows.map((d, i) => (
        <div key={`${d.at}-${i}`} className="row items-start">
          <div className="min-w-0">
            <div className="row-t select-text">{d.text}</div>
            <div className="row-s tnum">
              {new Date(d.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              {d.app ? `  into ${d.app}` : ''}
              {d.inserted ? '' : '  (copied, not typed)'}
              {d.fixed?.length ? `  fixed ${d.fixed.join(', ')}` : ''}
            </div>
          </div>
          <IconButton
            label="Copy"
            onClick={() => {
              void navigator.clipboard?.writeText(d.text);
              toast({ title: 'Copied' });
            }}
          >
            <Copy size={16} strokeWidth={1.5} />
          </IconButton>
        </div>
      ))}
      {rows.length > 0 && (
        <Row title="Clear the history" sub="Deletes every archived dictation on this PC">
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
                                                                                            
                                                                                                
              try {
                await dictation.clear();
                list.reload();
                toast({ title: 'Dictation history cleared' });
              } catch (e) {
                list.reload();
                toast({ title: 'Nothing was cleared', description: (e as Error).message, tone: 'danger' });
              }
            }}
          >
            Clear
          </Button>
        </Row>
      )}
    </Group>
  );
}

function MicRow() {
                                                                                                  
                                                                                    
  const { s, patch } = useSettings();
  const device = s.voice.micDeviceId ?? '';
  const setDevice = (id: string) => void patch({ voice: { micDeviceId: id } });
  const [devices, setDevices] = useState<MicDevice[]>([]);
  const [hidden, setHidden] = useState(false);
  const [level, setLevel] = useState(0);
  const [on, setOn] = useState(false);
  const [err, setErrText] = useState<string | null>(null);
                                                                                               
                                                  
  const [errKind, setErrKind] = useState<'none' | 'reveal' | 'test'>('none');
  const setErr = (msg: string | null, kind: 'none' | 'reveal' | 'test' = 'none') => {
    setErrText(msg);
    setErrKind(kind);
  };
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef(0);

  const stop = () => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctx.current?.close();
    ctx.current = null;
    setOn(false);
    setLevel(0);
  };
  useEffect(() => stop, []);

                                                                                                 
                                                      
  const read = async () => {
    try {
      const r = await listMics();
      setDevices(r.mics);
      setHidden(r.hidden);
      if (!r.hidden && r.mics.length === 0) setErr('No microphone found.');
                                                                                                 
      else if (r.mics.length > 0) setErrText((now) => (now === 'No microphone found.' ? null : now));
    } catch {
      setHidden(true);
    }
  };
  useEffect(() => {
    void read();
    navigator.mediaDevices?.addEventListener?.('devicechange', read);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', read);
  }, []);
  const reveal = async () => {
    setErr(null);
    try {
      await revealMics();
    } catch (e) {
      setErr((e as Error).message || 'Microphone access was refused.', 'reveal');
    }
    await read();
  };

  const start = async () => {
    setErr(null);
    try {
                                                                                              
      const st = await openMic(device);
      stream.current = st;
      await read();
      const ac = new AudioContext();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 256;
      ac.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const loop = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += (v - 128) * (v - 128);
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) / 30));
        raf.current = requestAnimationFrame(loop);
      };
      loop();
      setOn(true);
    } catch (e) {
      setErr((e as Error).message || 'Microphone access was refused.', 'test');
    }
  };

  return (
    <div className="row !grid-cols-1">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="row-t">Microphone</div>
          <div className="row-s">{on ? 'Say something and watch the meter' : 'Test it to see the level'}</div>
        </div>
        <Select
          aria-label="Microphone"
          value={device}
          onChange={setDevice}
          options={[{ value: '', label: 'Same as Windows' }, ...devices.map((d) => ({ value: d.id, label: d.label })), ...(device && !devices.some((d) => d.id === device) ? [{ value: device, label: 'A microphone that is not plugged in' }] : [])]}
          size="sm"
          className="w-[220px]"
        />
        {hidden && (
          <Button size="sm" variant="secondary" onClick={() => void reveal()}>
            Show all my microphones
          </Button>
        )}
        <Button size="sm" icon={on ? <Square size={12} /> : <Mic size={14} strokeWidth={1.5} />} onClick={on ? stop : start}>
          {on ? 'Stop' : 'Test'}
        </Button>
      </div>
      {on && (
        <div className="mt-2 flex items-center gap-1 h-5" aria-hidden>
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className={cx('flex-1 rounded-full transition-[height,background-color] duration-75', i / 24 < level ? (i > 19 ? 'bg-attention' : 'bg-listen') : 'bg-surface-3')} style={{ height: `${6 + Math.min(14, level * 40 * Math.max(0.3, 1 - Math.abs(i - 12) / 14))}px` }} />
          ))}
        </div>
      )}
      {                                                                                         
                                                                                                   
                                                                                                 
                                                                                                
                          }
      {err && (
        <div role="alert" className="trouble mt-2">
          <p className="trouble-title">Microphone not available</p>
          <p className="trouble-sub select-text">{/[.!?]$/.test(err) ? err : `${err}.`} Typing still works.</p>
          <div className="flex gap-2 flex-wrap mt-1">
            <Button
              variant="primary"
              onClick={() => {
                const opened =
                  errKind === 'none'
                    ? brain().then((b) => (b.openMicSettings ? b.openMicSettings() : Promise.reject(new Error('This build cannot open them from here.'))))
                    : ipc.open('ms-settings:privacy-microphone');
                void Promise.resolve(opened).catch((e) => toast({ title: 'Could not open Windows settings', description: (e as Error).message, tone: 'danger' }));
              }}
            >
              Open Windows settings
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const again = errKind === 'reveal' ? reveal : errKind === 'test' ? start : read;
                setErr(null);
                void again();
              }}
            >
              Try again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
