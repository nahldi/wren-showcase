                                                        
                                                                                 
                                                                                            
                                                                                                
                                                                                          
                                                         
























                                                                                              
export const PHONON_MB = 65;

const MODEL_REV = '92741c5b07d085ff840e26fea8ce43110b87852f';
const VOICES_REV = '0ee17205f254b5abc43b266c8a0f215565c352f7';
const MODEL_BASE = `https://huggingface.co/gradium/phonon-31m-en/resolve/${MODEL_REV}/`;
const VOICES_BASE = `https://huggingface.co/gradium/phonon-voices/resolve/${VOICES_REV}/voices/`;

                                                                                               
export const PHONON_CACHE = 'phonon-tts-v1';

export type PhononVoice = { id: string; label: string; lang: string; file: string };

/**
 * The voices offered: eight of the 25 English catalogue voices in `gradium/phonon-voices`
 * (Apache 2.0), chosen from their descriptions for an assistant that is listened to all day:
 * even, unhurried, both accents, both registers. The 12 character voices (a pirate, a dragon) are
 * left out. Each is a 256 KB file fetched the first time it speaks. The first one leads: it is
 * the voice fetched with the model and the one Automatic uses.
 */
export const PHONON_VOICES: PhononVoice[] = [
  { id: 'hadley', label: 'Hadley (US, even)', lang: 'en-US', file: 'bXwrkHhURL1VFJdG' },
  { id: 'harper', label: 'Harper (US, bright)', lang: 'en-US', file: '4SZHfMpw-p46Ywgs' },
  { id: 'delia', label: 'Delia (US, low)', lang: 'en-US', file: 'nGzMHMPAWGaJFHOo' },
  { id: 'preston', label: 'Preston (US, steady)', lang: 'en-US', file: 'qIxlZ7Ei8KvWlyQH' },
  { id: 'trevor', label: 'Trevor (US, warm)', lang: 'en-US', file: '0zLApsZfVLLNaEGl' },
  { id: 'maeve', label: 'Maeve (UK, quick)', lang: 'en-GB', file: '6PWnV0Nq4wu7RVBT' },
  { id: 'bryony', label: 'Bryony (UK, rich)', lang: 'en-GB', file: 'gfP44RlHwr2kEwk7' },
  { id: 'hugh', label: 'Hugh (UK, soft)', lang: 'en-GB', file: 'YyKcxPG7iIgS3jsK' },
];

const voiceUrl = (v: PhononVoice) => `${VOICES_BASE}${v.file}.safetensors`;
const WEIGHTS = `${MODEL_BASE}model.q8.gguf`;
const TOKENIZER = `${MODEL_BASE}tokenizer.json`;
const CONFIG = `${MODEL_BASE}config.json`;

                                                                            
export const PHONON_CORE: string[] = [WEIGHTS, TOKENIZER, CONFIG, voiceUrl(PHONON_VOICES[0])];

                                                                                               
                                      
export function phononSpec() {
  return {
    weights: { q8: WEIGHTS },
    tokenizer: TOKENIZER,
    config: CONFIG,
    voices: Object.fromEntries(PHONON_VOICES.map((v) => [v.id, voiceUrl(v)])),
    defaultVoice: PHONON_VOICES[0].id,
  };
}

type Storage = Pick<CacheStorage, 'open' | 'has'> | null;
const pageCaches = (): Storage => (typeof caches === 'undefined' ? null : caches);

async function inCache(urls: string[], storage: Storage): Promise<boolean> {
  if (!storage) return false;
  try {
                                                                                         
    if (!(await storage.has(PHONON_CACHE))) return false;
    const cache = await storage.open(PHONON_CACHE);
    for (const url of urls) if (!(await cache.match(url))) return false;
    return true;
  } catch {
    return false;
  }
}

                                                                                                  
export function phononCached(storage: Storage = pageCaches()): Promise<boolean> {
  return inCache(PHONON_CORE, storage);
}

                                                                                          
export function phononVoiceCached(id: string, storage: Storage = pageCaches()): Promise<boolean> {
  const v = PHONON_VOICES.find((x) => x.id === id);
  return v ? inCache([voiceUrl(v)], storage) : Promise.resolve(false);
}

                                                                                        

                                                                                     
const SILENT_PEAK = 0.003;
const LOUD_PEAK = 4;

                                                                                             
                                                                       
export function clipFault(pcm: ArrayLike<number>, words = true): '' | 'not finite' | 'out of range' | 'silent' {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    if (!Number.isFinite(v)) return 'not finite';
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  if (peak > LOUD_PEAK) return 'out of range';
  return pcm.length === 0 || (words && peak < SILENT_PEAK) ? 'silent' : '';
}

const hasWords = (text: string) => (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3;

   
                                                                                                                                                                                                                           
   




export function trimQuiet(pcm: Float32Array, rate: number, keep: { leadMs?: number; tailMs?: number } = {}): Float32Array {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  if (!(peak > 0)) return pcm;
  const floor = peak * 0.02;
  let first = 0;
  while (first < pcm.length && Math.abs(pcm[first]) < floor) first++;
  let last = pcm.length - 1;
  while (last > first && Math.abs(pcm[last]) < floor) last--;
  const from = Math.max(0, first - Math.round(((keep.leadMs ?? 30) / 1000) * rate));
  const to = Math.min(pcm.length, last + 1 + Math.round(((keep.tailMs ?? 140) / 1000) * rate));
  return from === 0 && to === pcm.length ? pcm : pcm.slice(from, to);
}

                                                                             

export type PhononProgress = { file: string; loaded: number; total: number | null; cached: boolean };

                                                                                           
export type PhononEngine = {
  readonly sampleRate: number;
  readonly device: string;
  readonly threads: number;
  readonly threadsReason?: string;
  synth(text: string, options?: { voice?: string; signal?: AbortSignal }): Promise<Float32Array>;
  dispose(): void;
};

type LoadOptions = { lang: 'en'; quant: 'q8'; device: 'cpu'; threads: 'auto'; model: ReturnType<typeof phononSpec>; cache: true; onProgress?: (p: PhononProgress) => void };

                                                          
let opener: (options: LoadOptions) => Promise<PhononEngine> = async (options) => {
  const pkg = await import('phonon-tts');
  return pkg.PhononTTS.load(options) as Promise<PhononEngine>;
};
export function setPhononOpener(fn: typeof opener): void {
  opener = fn;
}

const IDLE_MS = 10 * 60_000;
let engine: PhononEngine | null = null;
let loading: Promise<PhononEngine> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let inFlight = 0;
const watchers = new Set<(p: PhononProgress) => void>();

function touch(): void {
  clearTimeout(idle);
                                                                                             
                                                                              
  idle = setTimeout(() => {
    if (inFlight > 0) touch();
    else releasePhonon();
  }, IDLE_MS);
                                                                                                 
  (idle as { unref?: () => void }).unref?.();
}

   
                                                                                               
                                                                                     
                                                                                           
                                                                    
   
export function phononLoad(onProgress?: (p: PhononProgress) => void): Promise<PhononEngine> {
  if (onProgress) watchers.add(onProgress);
  const done = () => { if (onProgress) watchers.delete(onProgress); };
  if (engine) {
    touch();
    done();
    return Promise.resolve(engine);
  }
  loading ??= opener({
    lang: 'en',
    quant: 'q8',
    device: 'cpu',
    threads: 'auto',
    model: phononSpec(),
    cache: true,
    onProgress: (p) => { for (const fn of watchers) { try { fn(p); } catch {} } },
  }).then(
    (made) => {
      engine = made;
      loading = null;
      touch();
      return made;
    },
    (e) => {
      loading = null;
      throw e;
    },
  );
  return loading.finally(done);
}

                                                                        
export function phononWarm(): boolean {
  return engine !== null;
}

                                                                            
export function phononRuntime(): { device: string; threads: number; threadsReason?: string } | null {
  return engine ? { device: engine.device, threads: engine.threads, ...(engine.threadsReason ? { threadsReason: engine.threadsReason } : {}) } : null;
}

                                                                                             
                                                                           
export function releasePhonon(): void {
  clearTimeout(idle);
  const was = engine;
  engine = null;
  try { was?.dispose(); } catch {}
}

export const PHONON_NOT_SOUND = 'The voice produced audio that is not sound, so it was not played';

   
                                                                                            
                                                                                                
                                                                             
   
export async function phononSynth(text: string, voice: string, signal?: AbortSignal): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const v = PHONON_VOICES.find((x) => x.id === voice) ?? PHONON_VOICES[0];
  const aborted = () => new DOMException('aborted', 'AbortError');
  if (signal?.aborted) throw aborted();
  const tts = await phononLoad();
  if (signal?.aborted) throw aborted();
  inFlight++;
  try {
    let pcm: Float32Array;
    try {
      pcm = await tts.synth(text, { voice: v.id, signal });
    } catch (e) {
      if (signal?.aborted) throw aborted();
      throw e;
    }
    if (signal?.aborted) throw aborted();
    const fault = clipFault(pcm, hasWords(text));
    if (fault) throw new Error(`${PHONON_NOT_SOUND} (${fault})`);
    return { pcm: trimQuiet(pcm, tts.sampleRate), sampleRate: tts.sampleRate };
  } finally {
    inFlight--;
    if (engine) touch();
  }
}
