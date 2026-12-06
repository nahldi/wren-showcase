/// <reference lib="webworker" />
                                                                                                                                                                                                                                                                                                                                                    


















import { KokoroTTS, env } from 'kokoro-js';

                                                                                                                                                                                                                                                                                                                                                                                                                                                                               

















import { cachedDTypes, keyOf, plan } from './voiceplan';

export { plan } from './voiceplan';

const ORT_WEB_WASM = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0-dev.20250409-89f8206ba4/dist/';
let tts: any = null;
let loading: Promise<any> | null = null;
let ran: { device: string; dtype: string } | null = null;

                                                                                               
                                                                                          
const unsound = new Set<string>();

                                                                                             
                                                           
const flaky = new Set<string>();

                                                                                              
                                                         
export const SILENT_PEAK = 0.003;

                                                                                                                                                                   


export const LOUD_PEAK = 4;

export type Soundness = { ok: boolean; why: '' | 'not finite' | 'out of range' | 'silent'; nonFinite: number; peak: number; samples: number };

   
                                                                                              
                                                                                                
                                                                                                  
                                                               
   
export function soundness(pcm: ArrayLike<number>, words = true): Soundness {
  let nonFinite = 0;
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    if (!Number.isFinite(v)) {
      nonFinite++;
      continue;
    }
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  const why = nonFinite > 0 ? 'not finite' : peak > LOUD_PEAK ? 'out of range' : pcm.length === 0 || (words && peak < SILENT_PEAK) ? 'silent' : '';
  return { ok: why === '', why, nonFinite, peak, samples: pcm.length };
}

                                                                                               
                                                                                                      
async function precisionsHere(model: string): Promise<string[]> {
  try {
    if (typeof caches === 'undefined') return [];
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      if (!/transformers|onnx|kokoro/i.test(name)) continue;
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
    }
    return cachedDTypes(urls, model);
  } catch {
    return [];
  }
}

                                                                                      
export function hasWords(text: string): boolean {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3;
}

function pcmOf(audio: any): { data: Float32Array; rate: number | undefined } {
  const raw = audio?.audio ?? audio?.data ?? audio;
  return { data: raw instanceof Float32Array ? raw : new Float32Array(raw ?? []), rate: audio?.sampling_rate ?? audio?.sampleRate };
}

                                                                                      
async function drop(engine: any = tts) {
  if (engine === tts) {
    tts = null;
    ran = null;
  }
  try {
    await engine?.model?.dispose?.();
  } catch {
                                                             
  }
}

                                                                                                                                        






const WARM_LINES = [
  'Ready.',
  'The tallest mountain on Earth is Everest.',
  'It sits on the border between Nepal and China, and is far harder to climb than most people think.',
];

                                                                                         
type Unsound = { device: string; dtype: string; why: string; nonFinite: number; peak: number; samples: number; at: 'load' | 'say' };

                                                                                                
                                                                             
export const NO_SOUND = 'The local voice gives no sound on this PC';

                                                                                               
                                                                                             
export const LINE_UNSAID = 'The local voice could not say this line';

   
                                                                                              
                                                                                                  
                                                                                                   
                                                                                                   
                                                                                              
                                                        
   
async function load(model: string, dtype: string, gpu: boolean, onProgress: (p: any) => void, onRuntime: (r: { device: string; dtype: string; isolated?: boolean }) => void, onUnsound: (u: Unsound) => void = () => {}, tried: ReadonlySet<string> = new Set(), fetchChosen = false) {
                                                                                  
  if (tts && ran && unsound.has(keyOf(ran))) await drop();
  if (tts && ran && !tried.has(keyOf(ran))) return tts;
  if (loading) {
    await loading.catch(() => undefined);
    return load(model, dtype, gpu, onProgress, onRuntime, onUnsound, tried, fetchChosen);
  }
  loading = (async () => {
    env.wasmPaths = ORT_WEB_WASM;
    if (!KokoroTTS?.from_pretrained) throw new Error('The local voice package does not expose KokoroTTS.');
    let last: unknown = null;
    const here = await precisionsHere(model);
    const attempts = plan(dtype, gpu, fetchChosen ? [...here, dtype] : here);
                                                                                            
    const open = attempts.filter((a) => !unsound.has(keyOf(a)) && !tried.has(keyOf(a)));
    const order = [...open.filter((a) => !flaky.has(keyOf(a))), ...open.filter((a) => flaky.has(keyOf(a)))];
    if (!order.length && tts) throw new Error(`${LINE_UNSAID} (tried ${[...tried].join(', ')}).`);
                                                        
    if (tts) await drop();
    for (const attempt of order) {
      try {
        const engine = await KokoroTTS.from_pretrained(model, { dtype: attempt.dtype, device: attempt.device, progress_callback: onProgress });
                                                                                                 
                                                                                                 
                                         
        let heard: Soundness | null = null;
        try {
          for (const line of attempt.device === 'webgpu' ? WARM_LINES : WARM_LINES.slice(0, 1)) {
            heard = soundness(pcmOf(await engine.generate(line, { voice: 'af_heart' })).data);
            if (!heard.ok) break;
          }
        } catch {
                                                                                         
        }
        if (heard && !heard.ok) {
          unsound.add(keyOf(attempt));
          onUnsound({ ...attempt, why: heard.why, nonFinite: heard.nonFinite, peak: heard.peak, samples: heard.samples, at: 'load' });
          last = new Error(`${keyOf(attempt)} gave audio that is ${heard.why}`);
          await drop(engine);
          continue;
        }
        tts = engine;
        ran = attempt;
                                                                                                                                                                                   



        onRuntime({ ...attempt, isolated: (self as any).crossOriginIsolated === true });
        return tts;
      } catch (e) {
        last = e;
      }
    }
                                                                                              
                                                                                                 
                                                                                                  
                                                                            
                                                                                             
    if (attempts.some((a) => tried.has(keyOf(a)) && !unsound.has(keyOf(a)))) throw new Error(`${LINE_UNSAID} (tried ${[...tried].join(', ')}).`);
    if (attempts.some((a) => unsound.has(keyOf(a)))) throw new Error(`${NO_SOUND} (tried ${attempts.map(keyOf).join(', ')}).`);
    throw new Error(`The local voice could not start: ${String((last as any)?.message ?? last).slice(0, 180)}`);
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

                                                                                   
function pieces(text: string, max = 220): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of text.split(/(?<=[.!?;:])\s+/)) {
    if ((cur + ' ' + part).trim().length > max && cur) {
      out.push(cur.trim());
      cur = part;
    } else {
      cur = cur ? `${cur} ${part}` : part;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.length ? out : [text];
}

                                                           
  
                                                                                              
                                                                                           
                                                                  
function speechSpan(pcm: Float32Array, rate: number): [number, number] {
  const frame = Math.max(1, Math.round(rate * 0.01));
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.abs(pcm[i]);
    if (v > peak) peak = v;
  }
  if (peak <= 0) return [0, pcm.length];
  const floor = Math.max(1e-4, peak * 0.02);
  const loud = (start: number) => {
    let sum = 0;
    const end = Math.min(pcm.length, start + frame);
    for (let i = start; i < end; i++) sum += pcm[i] * pcm[i];
    return Math.sqrt(sum / Math.max(1, end - start)) > floor;
  };
  let first = -1;
  for (let i = 0; i + frame <= pcm.length; i += frame) {
    if (loud(i)) {
      first = i;
      break;
    }
  }
  if (first < 0) return [0, pcm.length];
  let last = first;
  for (let i = pcm.length - frame; i >= first; i -= frame) {
    if (loud(i)) {
      last = i + frame;
      break;
    }
  }
                                                                                         
                                                                                               
                                                                                                 
                                                                                                
                                                                                                 
                                                                  
  const lead = Math.round(rate * 0.06);
  const tail = Math.round(rate * 0.06);
  return [Math.max(0, first - lead), Math.min(pcm.length, last + tail)];
}

                                                                                   
export function trim(pcm: Float32Array, rate: number): Float32Array {
  const [a, b] = speechSpan(pcm, rate);
  return b - a < pcm.length ? pcm.subarray(a, b) : pcm;
}

                                                                                      
                                                                                                     
const cancelled = new Set<number>();
                                                                                                 
                                                 
const running = new Set<number>();

                                                                     
  
                                                                                                  
                                                                                                 
                                                                                                 
                                                                                             
let sayChain: Promise<unknown> = Promise.resolve();

const onMessage = async (e: MessageEvent) => {
  const { id, type } = e.data;
  const post = (m: any, transfer: Transferable[] = []) => (self as any).postMessage({ id, ...m }, transfer);
  const onProgress = (p: any) => post({ type: 'progress', p });
  const onRuntime = (r: { device: string; dtype: string; isolated?: boolean }) => post({ type: 'runtime', ...r });
  if (type === 'cancel') {
    if (running.has(id)) cancelled.add(id);
    return;
  }
  if (type === 'say') {
                                                                                          
    running.add(id);
    const turn = sayChain.then(() => handle(e.data, post, onProgress, onRuntime));
    sayChain = turn.catch(() => undefined);
    return turn;
  }
  return handle(e.data, post, onProgress, onRuntime);
};

async function handle(
  data: any,
  post: (m: any, transfer?: Transferable[]) => void,
  onProgress: (p: any) => void,
  onRuntime: (r: { device: string; dtype: string; isolated?: boolean }) => void,
) {
  const { id, type, model, text, voice, speed, dtype, gpu, avoid, fetch: fetchChosen } = data;
  const dropped = () => {
    if (!cancelled.has(id)) return false;
    cancelled.delete(id);
    post({ type: 'error', message: 'cancelled' });
    return true;
  };
                                                                                               
                                              
  if (Array.isArray(avoid)) for (const k of avoid) if (typeof k === 'string') unsound.add(k);
  const onUnsound = (u: Unsound) => post({ type: 'unsound', ...u });
  const bring = (tried?: ReadonlySet<string>) => load(model, dtype ?? 'fp16', gpu !== false, onProgress, onRuntime, onUnsound, tried, type === 'load' && fetchChosen === true);
  try {
    if (type === 'load') {
      await bring();
      post({ type: 'ready', ...(ran ?? {}) });
      return;
    }
    if (type === 'say') {
      const chunks: Float32Array[] = [];
      let rate = 24000;
      for (const piece of pieces(String(text ?? ''))) {
                                                                                                
                                                                                                
                                                                                                  
                                                                             
        const tried = new Set<string>();
        for (let pass = 0; ; pass++) {
          if (dropped()) return;
                                                                                              
          if (pass > 8) throw new Error(`${LINE_UNSAID}.`);
          const engine = await bring(tried);
          const made = pcmOf(await engine.generate(piece, { voice, speed: speed ?? 1 }));
          const heard = soundness(made.data, hasWords(piece));
          if (heard.ok) {
            rate = made.rate ?? rate;
            chunks.push(trim(made.data, rate));
            break;
          }
          const was = ran ?? { device: 'unknown', dtype: String(dtype ?? 'fp16') };
          tried.add(keyOf(was));
          flaky.add(keyOf(was));
          onUnsound({ ...was, why: heard.why, nonFinite: heard.nonFinite, peak: heard.peak, samples: heard.samples, at: 'say' });
        }
      }
                                                                                 
      const gap = chunks.length > 1 ? new Float32Array(Math.round(rate * 0.09)) : null;
      const total = chunks.reduce((n, c) => n + c.length, 0) + (gap ? gap.length * (chunks.length - 1) : 0);
      const all = new Float32Array(total);
      let o = 0;
      for (let i = 0; i < chunks.length; i++) {
        if (gap && i > 0) o += gap.length;
        all.set(chunks[i], o);
        o += chunks[i].length;
      }
      if (dropped()) return;
      post({ type: 'audio', audio: all, sampleRate: rate }, [all.buffer]);
    }
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  } finally {
    running.delete(id);
    cancelled.delete(id);
  }
}

                                                                                                 
                                                                 
if (typeof self !== 'undefined') self.onmessage = onMessage;
