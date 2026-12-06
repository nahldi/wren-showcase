                                                                    
                                                                            
                                                                                   
                                              













import * as store from '../brain/store';
import { applyOutputDevice, chosenOutputDevice, outputPresence } from '../brain/speech';

export type Earcon = 'open' | 'send' | 'receive' | 'done' | 'needs-you' | 'close';

type Note = { hz: number; at: number; ms: number; gain: number };

                                                                            
const SCORE: Record<Earcon, Note[]> = {
                                                             
  open: [{ hz: 660, at: 0, ms: 90, gain: 0.5 }],
                                                            
  send: [
    { hz: 740, at: 0, ms: 70, gain: 0.5 },
    { hz: 988, at: 0.06, ms: 90, gain: 0.45 },
  ],
                                                                            
  receive: [
    { hz: 880, at: 0, ms: 70, gain: 0.4 },
    { hz: 660, at: 0.06, ms: 110, gain: 0.38 },
  ],
  close: [{ hz: 494, at: 0, ms: 110, gain: 0.4 }],
                                                                               
  done: [
    { hz: 587, at: 0, ms: 130, gain: 0.5 },
    { hz: 880, at: 0.11, ms: 220, gain: 0.45 },
  ],
                                                                                
  'needs-you': [
    { hz: 659, at: 0, ms: 90, gain: 0.5 },
    { hz: 784, at: 0.09, ms: 90, gain: 0.5 },
    { hz: 1047, at: 0.18, ms: 180, gain: 0.5 },
  ],
};

let ctx: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
                                                                                                  
let sinkFor: string | null = null;
                                                                                
let sinkReady: Promise<unknown> = Promise.resolve();

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = (window.AudioContext ?? (window as any).webkitAudioContext) as typeof AudioContext | undefined;
  if (!Ctor) return null;
  if (!ctx || ctx.state === 'closed') {
    try {
      ctx = new Ctor();
    } catch {
      ctx = null;
    }
    sinkFor = null;
    sinkReady = Promise.resolve();
  }
  return ctx;
}

   
                                                                                              
                                                                                           
                                                                                                
                                                                                       
   
function onChosenOutput(c: AudioContext): Promise<unknown> {
  const want = chosenOutputDevice();
  if (sinkFor === want) return sinkReady;
  const fresh = sinkFor === null;
  sinkFor = want;
  if (fresh && want === '') return sinkReady;
  sinkReady = applyOutputDevice(c, want, outputPresence).catch(() => 'unsupported');
  return sinkReady;
}

                                                                                            
function releaseSoon() {
  if (idleTimer !== undefined) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = undefined;
    const c = ctx;
    ctx = null;
    sinkFor = null;
    try {
      void c?.close();
    } catch {}
  }, 1500);
}

function volume(): number {
  if (!store.read('sounds.enabled', true)) return 0;
  const v = Number(store.read('sounds.volume', 0.5));
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
}

   
                                                                                               
                                                                                       
   
export function play(name: Earcon, opts?: { force?: boolean }): void {
  const master = opts?.force ? Math.max(0.25, volume() || 0.5) : volume();
  if (master <= 0) return;
  const c = context();
  if (!c) return;
  try {
    const ready = onChosenOutput(c);
                                                                                               
    releaseSoon();
    void ready.then(() => score(c, name, master));
  } catch {
                                                                 
  }
}

                                                                                                 
function score(c: AudioContext, name: Earcon, master: number): void {
  if (c !== ctx || c.state === 'closed') return;
  try {
    if (c.state === 'suspended') void c.resume();
    const now = c.currentTime + 0.01;
    for (const note of SCORE[name] ?? []) {
      const osc = c.createOscillator();
      const gain = c.createGain();
                                                                                        
      osc.type = 'triangle';
      osc.frequency.value = note.hz;
      const start = now + note.at;
      const end = start + note.ms / 1000;
      const peak = note.gain * master * 0.3;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(c.destination);
      osc.start(start);
      osc.stop(end + 0.02);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
    }
                                                                                          
    releaseSoon();
  } catch {
                                                                 
  }
}

                                                                                
export function preview(name: Earcon): void {
  play(name, { force: true });
}

export const names: Earcon[] = ['open', 'send', 'receive', 'done', 'needs-you', 'close'];

                                         
export const labels: Record<Earcon, string> = {
  open: 'Listening',
  send: 'Question sent',
  receive: 'Answer arrived',
  close: 'Closed',
  done: 'Task finished',
  'needs-you': 'Task needs you',
};
