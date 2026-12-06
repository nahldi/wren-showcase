                                                                                
                                                                                               
                                                                   
import { ipc } from '../ipc';
import { http, isLocalOnly } from './net';
import { cacheInfo, clearCache, progressHub, type DownloadProgress } from './modelcache';
import { bytesToB64, MAX_SECONDS, toWav } from './recorder';
import { askWith, beginUtterance, HOLD_FLOOR, learn, newMemory, settleOnShown, type LangAnswer } from './sttlang';

                                                                                         
                                                                                               
                                                               
const lang = newMemory();

   
                                                                                                  
                                                                                               
                                                                                  
   
function settleShown(): void {
  const u = lang.utterance;
  if (u) void ipc.logNote('speech', `language ${u.language} (shown: the model heard ${u.language} at ${u.p} during the hold)`).catch(() => {});
  settleOnShown(lang);
}

                                                                                                
const langAsk = (cfg: SttCfg, kind: 'interim' | 'final') => (cfg.language === 'auto' ? askWith(lang, kind) : {});

let worker: Worker | null = null;
let idleTimer: number | undefined;
let reqId = 0;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void; onProgress?: (p: any) => void }>();

const hub = progressHub();

                                                                     
export function onProgress(fn: (p: DownloadProgress) => void) {
  return hub.on(fn);
}

                                                                                              
                                                                                           
export async function download(model: string, onP?: (p: DownloadProgress) => void): Promise<{ device: string }> {
  const off = onP ? hub.on(onP) : null;
  try {
    const r = await preloadWhisper(model);
    return { device: String(r?.device ?? 'unknown') };
  } finally {
    off?.();
  }
}

export function cacheWhere() {
  return cacheInfo();
}

                                                                                  
export async function cacheSize(): Promise<number> {
  return (await cacheInfo()).bytes ?? 0;
}

                                                                                          
export async function ready(): Promise<boolean> {
  return (await cacheInfo()).present;
}

export { clearCache };

   
                                                                                            
                                                                                               
                                  
   
export function release() {
  window.clearTimeout(idleTimer);
                                                                                         
  for (const s of [...open]) s.cancel('the speech worker was released');
  worker?.terminate();
  worker = null;
  for (const [, w] of waiting) w.reject(new Error('the speech worker was released'));
  waiting.clear();
}

                                                                                                                                                                                                      












const IDLE_MS = 3 * 60_000;

   
                                                                            
  
                                                                                             
                                                                                                 
                                                                                           
                                           
   
function armIdle() {
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (waiting.size || open.size) {
      armIdle();
      return;
    }
    worker?.terminate();
    worker = null;
  }, IDLE_MS);
}

function getWorker(): Worker {
  armIdle();
  if (worker) return worker;
  worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const { id, type } = e.data;
    if (type === 'progress') hub.emit(e.data.p);
    const w = waiting.get(id);
    if (!w) return;
    if (type === 'progress') w.onProgress?.(e.data.p);
    else if (type === 'ready' || type === 'result') {
      waiting.delete(id);
      w.resolve(e.data);
    } else if (type === 'error') {
      waiting.delete(id);
      w.reject(new Error(e.data.message));
    }
  };
  return worker;
}

                                                                                                                                                                           







const SILENT_MS = 60_000;

function call(msg: any, onProgress?: (p: any) => void, transfer: Transferable[] = []): Promise<any> {
  const id = ++reqId;
  return new Promise((resolve, reject) => {
    let timer = 0;
    const done = () => {
      window.clearTimeout(timer);
      waiting.delete(id);
    };
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!waiting.has(id)) return;
        done();
                                                                                                
                                                                       
        worker?.terminate();
        worker = null;
        reject(new Error('The speech recogniser stopped responding, so nothing was transcribed.'));
      }, SILENT_MS);
    };
    waiting.set(id, {
      resolve: (v: any) => {
        done();
        resolve(v);
      },
      reject: (e: any) => {
        done();
        reject(e);
      },
      onProgress: (p: any) => {
        arm();
        onProgress?.(p);
      },
    });
    arm();
    getWorker().postMessage({ ...msg, id }, transfer);
  });
}

export function preloadWhisper(model: string, onProgress?: (p: any) => void) {
  return call({ type: 'load', model }, onProgress);
}

export type SttCfg = {
  stt: string;
  whisperModel: string;
  language: string;
     
                                                                                        
    
                                                                                               
                                                                                                
                                                                            
     
  initialPrompt?: string;
};

function multipart(fields: Record<string, string>, file: Uint8Array, filename: string, mime: string) {
  const boundary = `----dth${Math.random().toString(16).slice(2)}`;
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  for (const [k, v] of Object.entries(fields)) parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`));
  parts.push(file);
  parts.push(enc.encode(`\r\n--${boundary}--\r\n`));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const body = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    body.set(p, o);
    o += p.length;
  }
  return { body, type: `multipart/form-data; boundary=${boundary}` };
}

async function openaiLike(url: string, secret: string, model: string, samples: Float32Array, language: string, initialPrompt?: string) {
  const fields: Record<string, string> = { model, response_format: 'json' };
  if (language && language !== 'auto') fields.language = language;
                                                                    
  if (initialPrompt) fields.prompt = initialPrompt.slice(0, 900);
  const mp = multipart(fields, toWav(samples), 'speech.wav', 'audio/wav');
  const r = await http({ url, headers: { authorization: `Bearer {{secret:${secret}}}`, 'content-type': mp.type }, body_b64: bytesToB64(mp.body), timeout_ms: 30000 });
  if (r.status >= 400) throw new Error(`speech service ${r.status}: ${r.body.slice(0, 200)}`);
  return String(JSON.parse(r.body).text ?? '').trim();
}

async function geminiStt(samples: Float32Array) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: 'Transcribe this audio exactly. Reply with only the words spoken.' }, { inline_data: { mime_type: 'audio/wav', data: bytesToB64(toWav(samples)) } }] }],
    generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
  };
  const r = await http({
    url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': '{{secret:gemini_key}}' },
    body: JSON.stringify(body),
    timeout_ms: 30000,
  });
  if (r.status >= 400) throw new Error(`Gemini speech ${r.status}`);
  const j = JSON.parse(r.body);
  return String(j.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ?? '').trim();
}

                                                                                        
function engineOf(cfg: SttCfg) {
  return isLocalOnly() ? 'whisper-local' : cfg.stt;
}

                                                                                      
export function canStream(cfg: SttCfg) {
  return engineOf(cfg) === 'whisper-local';
}

export async function transcribe(samples: Float32Array, cfg: SttCfg, confirmedPrefix?: string): Promise<{ text: string; ms: number; engine: string; language?: string }> {
  const t0 = performance.now();
                                                                                  
  const engine = engineOf(cfg);
  switch (engine) {
    case 'groq':
      return { text: await openaiLike('https://api.groq.com/openai/v1/audio/transcriptions', 'groq_key', 'whisper-large-v3-turbo', samples, cfg.language, cfg.initialPrompt), ms: performance.now() - t0, engine: 'Groq Whisper' };
    case 'openai':
      return { text: await openaiLike('https://api.openai.com/v1/audio/transcriptions', 'openai_key', 'gpt-4o-mini-transcribe', samples, cfg.language, cfg.initialPrompt), ms: performance.now() - t0, engine: 'OpenAI' };
    case 'gemini':
      return { text: await geminiStt(samples), ms: performance.now() - t0, engine: 'Gemini' };
    default: {
      const copy = samples.slice(0);
      const r = await call({ type: 'transcribe', model: cfg.whisperModel, audio: copy, language: cfg.language, initialPrompt: cfg.initialPrompt, confirmedPrefix, ...langAsk(cfg, 'final') }, undefined, [copy.buffer]);
      if (cfg.language === 'auto') {
                                                                                 
        const hold = lang.utterance;
        learn(lang, 'final', r as LangAnswer);
                                                                                                  
                                                                                                
                                                                                                
                                                                     
        const d = (r as LangAnswer).detection;
        const heard = d
          ? `: the model heard ${d.language} at ${d.p}, then ${d.second} at ${d.p2}, no speech ${d.noSpeech}, asked in ${(d as { ms?: number }).ms ?? '?'} ms`
          : r.languageFrom === 'held' && hold
            ? `: the model heard ${hold.language} at ${hold.p} during the hold`
            : '';
        if (heard || (r.language && r.language !== 'en' && r.language !== 'auto')) {
          void ipc.logNote('speech', `language ${r.language} (${r.languageFrom}${heard})`).catch(() => {});
        }
      }
      return { text: r.text, ms: r.ms, engine: `Whisper (${r.device})`, ...(typeof r.language === 'string' && r.language !== 'auto' ? { language: r.language } : {}) };
    }
  }
}

                                                                                                                                                                                        









export async function warm(cfg: SttCfg, why = 'the talk key'): Promise<{ device: string } | null> {
  if (!canStream(cfg)) return null;
  try {
    const t0 = performance.now();
    const r = await preloadWhisper(cfg.whisperModel);
                                                                                               
    const s = r?.timings;
    if (s) {
      void ipc
        .logNote('speech', `recogniser loaded for ${why} on ${r?.device ?? 'unknown'} in ${Math.round(performance.now() - t0)} ms: library ${s.lib} ms, GPU adapter ${s.adapter} ms, model ${s.model} ms, first pass ${s.firstPass} ms`)
        .catch(() => {});
    }
    return { device: String(r?.device ?? 'unknown') };
  } catch {
                                                                                             
                                                            
    return null;
  }
}

                                             
export function isJunk(text: string) {
  const t = text.trim().toLowerCase().replace(/[.!?,]/g, '');
  return !t || ['you', 'thank you', 'thanks for watching', 'bye', 'thank you for watching', 'okay'].includes(t) || /^\[.*\]$/.test(t) || /^\(.*\)$/.test(t);
}

// Whisper reads fixed audio windows rather than emitting native streaming results. Repeated decoding of a growing buffer provides provisional text. Split each result into a confirmed prefix shared by consecutive passes and an unsettled tail; confirmed text must not be retracted or treated as provisional. This follows LocalAgreement-2 from the cited Whisper streaming research. A key release may wait for an active decode to unwind before the final transcript is settled. Research attribution: Macháček, Dohnal and Bojar, "Turning Whisper into Real-Time Transcription System" (arXiv:2307.14743, 2023).































                                                                             
export type SttChunk = {
                                                                                            
  kind: 'interim';
                                                    
  seq: number;
                                                                                      
  confirmed: string;
                                                                                  
  guess: string;
                                                                                        
  text: string;
                                                  
  grew: boolean;
     
                                                                                                
                                                                                               
                                                                                               
     
  contradicted: boolean;
                                                                                     
  audioSeconds: number;
  atMs: number;
                                                                                 
  passMs: number;
};

                                                                                                  
export type SttFinal = {
  kind: 'final';
  text: string;
  ms: number;
  engine: string;
                                                                                            
  passes: number;
  confirmedWhileSpeaking: string;
};

                                                                                          
export function confirmedForFinal(confirmed: string, requested?: string): string | undefined {
  const stable = confirmed.trim();
  if (!stable) return undefined;
  if (requested === undefined) return stable;
  const wanted = requested.trim();
  return wanted && stable.startsWith(wanted) ? wanted : stable;
}

                                                                    
  
                                                                                       
                                                                                               
                                                                                                 
                                                                                               
                
export async function finalFromConfirmed(
  audio: Float32Array,
  cfg: SttCfg,
  confirmed: string,
  decode: typeof transcribe = transcribe,
  _requested?: string,
): Promise<SttFinal> {
  const got = await decode(audio, cfg, undefined);
  return { kind: 'final', text: got.text, ms: got.ms, engine: got.engine, passes: 0, confirmedWhileSpeaking: confirmed };
}

                                                                                                   
                   
  
                                                                                          
                                                                                              
                                                                                            
                                                                 
export function lastVoiced(audio: Float32Array, rate = 16000): number {
  const frame = Math.max(1, Math.round(rate * 0.02));
  const n = Math.floor(audio.length / frame);
  if (n < 5) return audio.length;
  const rms = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) s += audio[i] * audio[i];
    rms[f] = Math.sqrt(s / frame);
  }
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const floor = sorted[Math.floor(n * 0.2)];
  const peak = sorted[n - 1];
  const threshold = Math.max(floor * 4, peak / 12, 0.003);
  if (peak < threshold * 1.5) return audio.length;
  for (let f = n - 1; f >= 0; f--) if (rms[f] >= threshold) return Math.min(audio.length, (f + 1) * frame);
  return audio.length;
}

                                                                                        
                                                                  
export const PASS_COVER_SAMPLES = Math.round(16000 * 0.3);

                                                                                              
                                                                                  
                                                                                               
                                                                                            
                               
export function passCovers(passSamples: number, speechEnd: number, total: number): boolean {
  if (speechEnd >= total) return false;
  return passSamples >= Math.min(total, speechEnd + PASS_COVER_SAMPLES);
}

export type StreamOpts = {
  onChunk?: (c: SttChunk) => void;
     
                                                                                                                                               
     

  minSeconds?: number;
                                                                                                    
  everyMs?: number;
                                                                            
  maxPasses?: number;
     
                                                                                        
    
                                                                                                
                                                                                                  
                                                                                                
                                                                                            
                                                                                 
     
  slowPassMs?: number;
                                                                                                   
  onInterimStopped?: (reason: string) => void;
  signal?: AbortSignal;
                                                                                    
  finalDecode?: typeof transcribe;
};

export type SttStream = {
                                                                                                
  push(samples: Float32Array): void;
     
                                                                                     
    
                                                                                                  
                                                                                           
                                                                         
     
  finish(samples?: Float32Array, confirmedPrefix?: string): Promise<SttFinal>;
                                                                                    
  cancel(reason?: string): void;
                                                                                                 
  readonly interimAvailable: boolean;
  readonly confirmed: string;
  readonly seconds: number;
  readonly passes: number;
};

const open = new Set<SttStream>();

type Word = { norm: string; end: number };

                                                                                                    
function wordsOf(raw: string): Word[] {
  const out: Word[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const norm = m[0].toLowerCase().replace(/[^a-z0-9]/g, '');
                                                                                    
    if (norm) out.push({ norm, end: m.index + m[0].length });
  }
  return out;
}

function commonPrefix(a: Word[], b: Word[]) {
  let i = 0;
  while (i < a.length && i < b.length && a[i].norm === b[i].norm) i++;
  return i;
}

   
                                                
  
                                                                                                  
                                                                                                 
                                                                                                 
                                                   
   
export function agreement() {
  let prev: Word[] | null = null;
  let confirmedWords: Word[] = [];
  let confirmed = '';
  return (raw: string) => {
    const cur = wordsOf(raw);
                                                                                              
    const keeps = commonPrefix(confirmedWords, cur) >= confirmedWords.length;
    let grew = false;
    if (keeps && prev) {
      const agreed = commonPrefix(prev, cur);
      if (agreed > confirmedWords.length) {
        confirmedWords = cur.slice(0, agreed);
        confirmed = raw.slice(0, cur[agreed - 1].end).trim();
        grew = true;
      }
    }
    prev = keeps ? cur : prev;
    const guessFrom = keeps && confirmedWords.length ? cur[confirmedWords.length - 1].end : 0;
    const guess = keeps ? raw.slice(guessFrom).trim() : '';
    return { confirmed, guess, grew, contradicted: !keeps };
  };
}

   
                                              
  
                                                                                            
                                                                                                
                                  
   
export function startStreaming(cfg: SttCfg, opts: StreamOpts = {}): SttStream {
  const minSeconds = opts.minSeconds ?? 0.6;
  const everyMs = Math.max(0, opts.everyMs ?? 0);
  const maxPasses = Math.max(1, opts.maxPasses ?? 60);
  const slowPassMs = opts.slowPassMs ?? 900;
  const interimAvailable = canStream(cfg);

  const cap = MAX_SECONDS * 16000;
                                                                                                 
                                                                                                 
                                                                                             
                                                                 
  const interimCap = 30 * 16000;

  const chunks: Float32Array[] = [];
  let count = 0;
  let closed = false;
  let stoppedTold = false;
  let seq = 0;
  let passes = 0;
  let slowRun = 0;
  let confirmedText = '';
  let ended = false;
  let waitTimer: number | undefined;
  let waitResolve: (() => void) | null = null;
  const startedAt = performance.now();
  let step = agreement();
                                                                                    
  if (cfg.language === 'auto') beginUtterance(lang);
                                                                                               
                                                                                      
                                                                                              
                                                                                    
                                                                          
  let lastPass: { text: string; samples: number; sure: boolean } | null = null;
  let runningPass: { samples: number; result: Promise<{ text: string; cut: boolean; sure: boolean; answer: LangAnswer } | null> } | null = null;
     
                                                                                             
                                                                                              
                                                                                                                                  
                                                                                                
                                                                                               
                                                                                              
                                                                                      
                                                                                      
                                                
     
  const sureOf = (x: any): boolean => {
    const from = x?.languageFrom;
    if (from === 'kept') return !x?.detection;
    if (from === 'detected') return Number(x?.detection?.p ?? 0) >= HOLD_FLOOR;
    if (from === 'held') return !!lang.utterance && lang.utterance.language === x?.language && lang.utterance.p >= HOLD_FLOOR;
    return true;
  };

  const snapshot = () => {
    const out = new Float32Array(count);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  };

  const tellStopped = (reason: string) => {
    if (stoppedTold) return;
    stoppedTold = true;
    try {
      opts.onInterimStopped?.(reason);
    } catch {}
  };

                                                                                                    
                                                                                                
                                                                                                
                                                                       
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      window.clearTimeout(waitTimer);
      waitResolve = resolve;
      waitTimer = window.setTimeout(() => {
        waitResolve = null;
        resolve();
      }, ms);
    });

  const cut = () => {
                                                                                        
    try {
      worker?.postMessage({ type: 'cut' });
    } catch {}
  };

  const close = () => {
    closed = true;
    ended = true;
    window.clearTimeout(waitTimer);
    waitTimer = undefined;
    const pending = waitResolve;
    waitResolve = null;
    pending?.();
    chunks.length = 0;
    count = 0;
    open.delete(stream);
  };

  const loop = async () => {
    while (!closed) {
      if (count < minSeconds * 16000) {
        await wait(60);
        continue;
      }
      if (passes >= maxPasses) return tellStopped('the interim pass ceiling for one turn was reached');
      if (count > interimCap) return tellStopped('what was said is longer than the window the model reads');
      const audio = snapshot();
      const seconds = audio.length / 16000;
      passes++;
      let r: any;
      const read = audio.length;
      const pending = call({ type: 'interim', model: cfg.whisperModel, audio, language: cfg.language, initialPrompt: cfg.initialPrompt, seconds, ...langAsk(cfg, 'interim') }, undefined, [audio.buffer]);
      const mine = { samples: read, result: pending.then((x: any) => ({ text: String(x?.text ?? '').trim(), cut: !!x?.cut, sure: sureOf(x), answer: (x ?? {}) as LangAnswer }), () => null) };
      runningPass = mine;
      try {
        r = await pending;
      } catch (err: any) {
                                                                                                 
                                                              
        if (runningPass === mine) runningPass = null;
        return tellStopped(`the recogniser could not produce interim text: ${String(err?.message ?? err)}`);
      }
      if (runningPass === mine) runningPass = null;
                                                                                                 
                                                                                                
                                                                                               
      if (cfg.language === 'auto' && !ended && learn(lang, 'interim', r as LangAnswer)) {
        step = agreement();
        confirmedText = '';
        lastPass = null;
      }
      if (!r.cut && !isJunk(String(r.text ?? ''))) lastPass = { text: String(r.text ?? '').trim(), samples: read, sure: sureOf(r) };
      if (closed) return;
                                                                                             
      if (!r.cut && !isJunk(String(r.text ?? ''))) {
        const a = step(String(r.text ?? '').trim());
        confirmedText = a.confirmed;
        const chunk: SttChunk = {
          kind: 'interim',
          seq: ++seq,
          confirmed: a.confirmed,
          guess: a.guess,
          text: [a.confirmed, a.guess].filter(Boolean).join(' '),
          grew: a.grew,
          contradicted: a.contradicted,
          audioSeconds: Math.round(seconds * 100) / 100,
          atMs: Math.round(performance.now() - startedAt),
          passMs: Number(r.ms) || 0,
        };
        try {
          opts.onChunk?.(chunk);
        } catch {
                                                                                        
        }
      }
      if ((Number(r.ms) || 0) > slowPassMs) {
        if (++slowRun >= 2) return tellStopped('interim passes are too slow on this machine to keep up');
      } else slowRun = 0;
      if (everyMs) await wait(everyMs);
    }
  };

  const stream: SttStream = {
    push(samples: Float32Array) {
      if (closed || !samples.length) return;
                                                                                                
      const room = cap - count;
      if (room <= 0) return;
      const take = samples.length <= room ? samples : samples.subarray(0, room);
      chunks.push(take.slice(0));
      count += take.length;
    },
    async finish(samples?: Float32Array, confirmedPrefix?: string): Promise<SttFinal> {
      const t0 = performance.now();
      const audio = samples ?? snapshot();
      const confirmedWhileSpeaking = confirmedText;
      const ran = passes;
      const live = !ended;
                                                                                              
                                         
      const aligned = Math.abs(count - audio.length) <= 1600;
      const speechEnd = lastVoiced(audio);
      const done = lastPass;
      const inFlight = runningPass;
                                                                                               
      closed = true;
                                                                                        
                                                                                         
      if (interimAvailable && aligned && done && done.sure && passCovers(done.samples, speechEnd, audio.length)) {
        close();
        if (cfg.language === 'auto') settleShown();
        return { kind: 'final', text: done.text, ms: performance.now() - t0, engine: 'Whisper (pass read past the speech)', passes: ran, confirmedWhileSpeaking };
      }
      if (interimAvailable && live && aligned && inFlight && passCovers(inFlight.samples, speechEnd, audio.length)) {
        close();
        const r = await inFlight.result;
        if (r && !r.cut && r.sure && !isJunk(r.text)) {
          if (cfg.language === 'auto') {
                                                                                                 
                                                                                              
                                        
            learn(lang, 'interim', r.answer);
            settleShown();
          }
          return { kind: 'final', text: r.text, ms: performance.now() - t0, engine: 'Whisper (pass read past the speech)', passes: ran, confirmedWhileSpeaking };
        }
        const got = await finalFromConfirmed(audio, cfg, confirmedWhileSpeaking, opts.finalDecode ?? transcribe, confirmedPrefix);
        return { ...got, ms: performance.now() - t0, passes: ran };
      }
      if (interimAvailable && live) cut();
      close();
      const got = await finalFromConfirmed(audio, cfg, confirmedWhileSpeaking, opts.finalDecode ?? transcribe, confirmedPrefix);
      return { ...got, passes: ran };
    },
    cancel(reason?: string) {
      if (ended) return;
      closed = true;
      if (interimAvailable) cut();
      close();
      if (reason) tellStopped(reason);
    },
    get interimAvailable() {
      return interimAvailable;
    },
    get confirmed() {
      return confirmedText;
    },
    get seconds() {
      return count / 16000;
    },
    get passes() {
      return passes;
    },
  };

  open.add(stream);
  if (opts.signal) {
    if (opts.signal.aborted) stream.cancel();
    else opts.signal.addEventListener('abort', () => stream.cancel('the turn was cancelled'), { once: true });
  }
  if (interimAvailable) {
                                                                                                 
                                                                                               
    loop().catch((err) => tellStopped(String(err?.message ?? err)));
  } else {
    tellStopped('the chosen recogniser only answers once the recording is finished');
  }
  return stream;
}

                                                                                                      



export type AudioTap = { onAudio?: (frame: Float32Array) => void };

   
                                                     
  
                                                                                               
                                                                                               
                                                                                                  
                                  
   
export function attach(stream: SttStream, rec: AudioTap): boolean {
  if (!rec || typeof rec !== 'object' || !('onAudio' in rec)) return false;
  rec.onAudio = (frame: Float32Array) => stream.push(frame);
  return true;
}
