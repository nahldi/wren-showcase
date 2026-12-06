                                                                                             
                                                                                             
let stream: MediaStream | null = null;
                                                                                          
let streamMic = '';
let ctx: AudioContext | null = null;
                                                                                    
let registered: AudioContext | null = null;
let releaseTimer: number | undefined;

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('dth-tap', Tap);`;

                                                                                     
const TAP = 'dth-tap';

let workletUrl: string | null = null;

   
                                                                                                                                                                                                                                               
   












async function tapContext(): Promise<AudioContext> {
  if (ctx && ctx.state !== 'closed' && registered === ctx) return ctx;
  if (ctx && registered !== ctx) {
                                                                                  
    try {
      await ctx.close();
    } catch {}
    ctx = null;
  }
  const next = new AudioContext({ sampleRate: 16000 });
  workletUrl ??= URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
  try {
    await next.audioWorklet.addModule(workletUrl);
  } catch (e) {
                                                                                                
                                                                      
    try {
      if (workletUrl) URL.revokeObjectURL(workletUrl);
    } catch {}
    workletUrl = null;
    try {
      await next.close();
    } catch {}
    throw e;
  }
  ctx = next;
  registered = next;
  return next;
}

   
                                                  
  
                                                                                                 
                                                                                               
                                                                                              
                                                             
  
                                                                                                 
                                                                                       
   
export const MAX_SECONDS = 120;

export class Recording {
                                                                                              
                                           
  private readonly mic: string;
  constructor(mic = '') {
    this.mic = mic;
  }
  private chunks: Float32Array[] = [];
  private node: AudioWorkletNode | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private onCap?: () => void;
                                                                                          
  private onFrame?: (frame: Float32Array) => void;
  private onLevel?: (l: number) => void;
                                                                                         
                                                                                              
  tapFailed = '';
                                                                                       
  capped = false;
                                                                                                 
  private samples = 0;
  level = 0;
  peak = 0;
                                                                                              
                                                                                    
  frames = 0;
  startedAt = performance.now();

     
                                                                                             
                                                                               
    
                                                                                               
                                                                                               
                                                
    
                                                                                          
                                                                                                
                                                                                                
                                                                                                 
                                                                                                 
                                                                                           
                                                                                              
                                                                                              
                         
                                                                                                
                                                                                             
                                                                                       
    
                                                                                             
                                                  
     
  async start(onLevel: (l: number) => void, onCap?: () => void, onFrame?: (frame: Float32Array) => void) {
    this.onCap = onCap;
    this.onFrame = onFrame;
    this.tapFailed = '';
    window.clearTimeout(releaseTimer);
                                                                           
                                                                     
                                                                                   


    const mic = this.mic;
    if (stream && streamMic !== mic) releaseMic();
    if (!stream || stream.getAudioTracks().every((t) => t.readyState === 'ended')) {
      stream = await openMic(mic);
      streamMic = mic;
    }
    const audio = await tapContext();
    if (audio.state === 'suspended') await audio.resume();
    this.src = audio.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(audio, TAP);
    this.onLevel = onLevel;
    this.node.port.onmessage = (e) => this.accept(e.data as Float32Array);
    this.src.connect(this.node);
    this.startedAt = performance.now();
  }

     
                        
    
                                                                                               
                                                                                                
                                                                 
     
  private accept(f: Float32Array) {
    this.frames++;
    if (this.capped) return;
    if (this.samples + f.length > MAX_SECONDS * 16000) {
      this.cap();
      return;
    }
    this.chunks.push(f);
    this.samples += f.length;
                                                                                               
                                                                            
    const tap = this.onFrame;
    if (tap) {
      try {
        tap(f.slice(0));
      } catch (e) {
        this.onFrame = undefined;
        this.tapFailed = String((e as Error)?.message ?? e).slice(0, 200);
      }
    }
    let s = 0;
    for (let i = 0; i < f.length; i++) s += f[i] * f[i];
    const rms = Math.sqrt(s / f.length);
    this.level = this.level * 0.6 + Math.min(1, rms * 9) * 0.4;
    this.peak = Math.max(this.peak, rms);
    this.onLevel?.(this.level);
  }

                                                                                                 
  private cap() {
    this.capped = true;
                                                                                                
    this.onFrame = undefined;
    try {
      this.src?.disconnect();
      this.node?.disconnect();
    } catch {}
    const tell = this.onCap;
    this.onCap = undefined;
    try {
      tell?.();
    } catch {}
  }

                                       
  stop(): Float32Array {
    this.onCap = undefined;
                                                                                               
                                                                                  
    this.onFrame = undefined;
    this.onLevel = undefined;
    try {
      this.src?.disconnect();
      this.node?.disconnect();
    } catch {}
    this.node?.port.close();
    const total = this.chunks.reduce((n, c) => n + c.length, 0);
    const out = new Float32Array(total);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    this.chunks = [];
    this.samples = 0;
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(releaseMic, 45_000);
    return out;
  }

  get seconds() {
    return (performance.now() - this.startedAt) / 1000;
  }
}

                                                                                                      
export async function openMic(mic: string): Promise<MediaStream> {
  const base = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  if (mic) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: mic } } });
    } catch (e) {
      const name = (e as { name?: string })?.name;
      if (name !== 'OverconstrainedError' && name !== 'NotFoundError') throw e;
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: base });
}

export function releaseMic() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

                                            
export function toWav(samples: Float32Array, rate = 16000): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

export function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}
