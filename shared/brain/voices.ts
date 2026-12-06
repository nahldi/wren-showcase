                                                                                                                                                                                                                                                                                          


















import { http, httpStream, isLocalOnly, type HttpReq } from './net';
import { cacheInfo, clearCache as clearModelCache, progressHub, type DownloadProgress } from './modelcache';
import * as phonon from './phonon';
import * as store from './store';
import { cachedDTypes, planDead, type DType } from './voiceplan';

export type Engine = 'system' | 'kokoro' | 'phonon' | 'eleven' | 'openai' | 'gemini';

const ENGINES: Engine[] = ['system', 'kokoro', 'phonon', 'eleven', 'openai', 'gemini'];

export type VoiceOpt = {
                                                                                            
  id: string;
  engine: Engine;
  label: string;
                                                                      
  realistic: boolean;
  local: boolean;
  lang?: string;
  note?: string;
                                                              
  needs?: string;
};

export type SpeechCfg = {
  speak: boolean;
                       
  voice: string;
                                        
  rate: number;
  volume?: number;
};

const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

                                                                                         
const KOKORO_VOICES: { id: string; label: string; lang: string }[] = [
  { id: 'af_heart', label: 'Heart (US, warm)', lang: 'en-US' },
  { id: 'af_bella', label: 'Bella (US, bright)', lang: 'en-US' },
  { id: 'af_nicole', label: 'Nicole (US, soft)', lang: 'en-US' },
  { id: 'am_michael', label: 'Michael (US, calm)', lang: 'en-US' },
  { id: 'am_fenrir', label: 'Fenrir (US, deep)', lang: 'en-US' },
  { id: 'bf_emma', label: 'Emma (UK, even)', lang: 'en-GB' },
  { id: 'bm_george', label: 'George (UK, dry)', lang: 'en-GB' },
];

                                                                                                                                                                                              










export type LocalQuality = 'best' | 'balanced' | 'small' | 'legacy';

const LOCAL_QUALITY: Record<LocalQuality, { dtype: string; mb: number; note: string }> = {
  best: { dtype: 'fp32', mb: 311, note: 'Full precision. The reference this model can sound like.' },
  balanced: { dtype: 'fp16', mb: 156, note: 'Half precision with a smaller download than full precision.' },
  small: { dtype: 'q4f16', mb: 147, note: 'Four-bit quantized weights.' },
  legacy: { dtype: 'q8', mb: 88, note: 'Eight-bit quantized weights with the smallest download in this set.' },
};

export function localQualities(): { id: LocalQuality; label: string; note: string }[] {
  return (Object.keys(LOCAL_QUALITY) as LocalQuality[]).map((id) => {
    const q = LOCAL_QUALITY[id];
    return { id, label: `${id === 'balanced' ? 'Balanced' : id === 'best' ? 'Best' : id === 'small' ? 'Small' : 'Legacy'} (${q.mb} MB)`, note: q.note };
  });
}

function localQuality(): LocalQuality {
  const q = store.read<string>('voice.localQuality', 'balanced');
  return (q in LOCAL_QUALITY ? q : 'balanced') as LocalQuality;
}

                                                                                                                                                                                                            












function localWantsGpu(): boolean {
  return store.read<boolean>('voice.localGpu', true) !== false;
}

                                                                                         
  
                                                                                              
                                                                                                 
                                                                                                
                                                                                        
  
                                                                                               
                                                                                            
                                                                                               
                                                                                              
                                                    
export async function fullscreenOwnsScreen(read: () => Promise<boolean> = async () => {
  const { ipc } = await import('../ipc');
  return ipc.fullscreenAppActive();
}): Promise<boolean> {
  try {
    return (await read()) === true;
  } catch {
    return true;
  }
}

                                                                                               
                                                                                                 
                                               
export async function gpuAllowed(read?: () => Promise<boolean>): Promise<boolean> {
  if (!localWantsGpu()) return false;
  return !(await fullscreenOwnsScreen(read));
}

export function localDownloadMb(): number {
  return LOCAL_QUALITY[localQuality()].mb;
}

const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'nova', 'sage', 'shimmer', 'verse'];
const GEMINI_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr'];

                                                                                             
                                                                                           
export const ELEVEN_SECRET = 'elevenlabs_key';

/** Model preference, best first. `eleven_v4_turbo` is documented on the Text to Dialogue
 * WebSocket and `eleven_v4` on the Text to Dialogue API, so the turbo one may be refused on
 * this route; we ask anyway, once, and remember what the account actually serves.
 * Source: https://elevenlabs.io/docs/models . */
const ELEVEN_MODELS = ['eleven_v4_turbo', 'eleven_v4', 'eleven_v3'];

                                                                                             
                                                                                          
                                                  
const ELEVEN_SEED: { id: string; label: string; lang: string }[] = [
  { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah (US, even)', lang: 'en-US' },
  { id: 'FGY2WhTYpPnrIDTdsKH5', label: 'Laura (US, bright)', lang: 'en-US' },
  { id: 'cgSgspJ2msm6clMCkdW9', label: 'Jessica (US, warm)', lang: 'en-US' },
  { id: 'CwhRBWXzGAHq8TQ4Fs17', label: 'Roger (US, easy)', lang: 'en-US' },
  { id: 'nPczCjzI2devNBz1zQrb', label: 'Brian (US, deep)', lang: 'en-US' },
  { id: 'cjVigY5qzO86Huf0OWal', label: 'Eric (US, calm)', lang: 'en-US' },
  { id: 'JBFqnCBsd6RMkjVDRZzb', label: 'George (UK, dry)', lang: 'en-GB' },
  { id: 'pFZP5JQG7iQjIQuC4Bku', label: 'Lily (UK, soft)', lang: 'en-GB' },
];

                                                                                                
function systemVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === 'undefined') return resolve([]);
    const now = speechSynthesis.getVoices();
    if (now.length) return resolve(now);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      speechSynthesis.removeEventListener('voiceschanged', finish);
      resolve(speechSynthesis.getVoices());
    };
    speechSynthesis.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 1200);
  });
}

                                                                                           
function isNaturalName(name: string): boolean {
  return /\bnatural\b|\bonline\b|neural/i.test(name);
}

let kokoroReady: boolean | null = null;

                                                                                      
async function kokoroCachedUrls(storage: CacheStorage | null): Promise<string[]> {
  const urls: string[] = [];
  if (!storage) return urls;
  for (const name of await storage.keys()) {
    if (!/transformers|onnx|kokoro/i.test(name)) continue;
    const cache = await storage.open(name);
    for (const request of await cache.keys()) urls.push(request.url);
  }
  return urls;
}

                                                                                                    
export async function kokoroPrecisionsHere(storage: CacheStorage | null = typeof caches === 'undefined' ? null : caches): Promise<DType[]> {
  try {
    return cachedDTypes(await kokoroCachedUrls(storage), KOKORO_MODEL);
  } catch {
    return [];
  }
}

                                                                                                   
                                                                                                
export async function kokoroWeightsCached(storage: CacheStorage | null = typeof caches === 'undefined' ? null : caches): Promise<boolean> {
  if (!storage) return false;
  const found = new Set<string>();
  let urls: string[];
  try {
    urls = await kokoroCachedUrls(storage);
  } catch { return false; }
  for (const raw of urls) {
    const url = new URL(raw).pathname.toLowerCase();
    if (!url.includes('/onnx-community/kokoro-82m-v1.0-onnx/')) continue;
    for (const file of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin']) {
      if (url.endsWith(`/${file}`)) found.add(file);
    }
  }
  const have = cachedDTypes(urls, KOKORO_MODEL);
  const chosen = LOCAL_QUALITY[localQuality()].dtype;
  return found.size === 4 && (have.includes(chosen as DType) || have.includes('fp32'));
}

                                                                                         
export async function kokoroAvailable(given?: LocalVoiceGiven | null): Promise<boolean> {
                                                                                                
                                                                                          
  if (localDead || (await storedDead(given))) return false;
  if (kokoroReady === true) return true;
  try {
    kokoroReady = await kokoroWeightsCached();
  } catch {
    kokoroReady = false;
  }
  return kokoroReady;
}

                                                                                                  
  
                                                                                               
                                                                                                  
                                                                                             
                                                                                              
                                                                                  

   
                                                                                              
                                                              
                                                                                              
                                                                                               
                                                   
   
async function localOnlyNow(): Promise<boolean> {
  if (isLocalOnly()) return true;
  try {
    if (Object.keys(store.get() ?? {}).length > 0) return false;
    const { ipc } = await import('../ipc');
                                                                                                
    const s = (await ipc.settingsGet()) as { localOnly?: unknown; privacy?: { localOnly?: unknown } } | null;
    return s?.localOnly === true || s?.privacy?.localOnly === true;
  } catch {
    return false;
  }
}

let phononReady: boolean | null = null;
                                                                               
let phononFault = '';

                                                            
export async function phononAvailable(): Promise<boolean> {
  if (phononFault) return false;
  if (phononReady === true) return true;
  try {
    phononReady = await phonon.phononCached();
  } catch {
    phononReady = false;
  }
  return phononReady;
}

                                                        
export const PHONON_MB = phonon.PHONON_MB;

                                                                      
export function phononRuntime() {
  return phonon.phononRuntime();
}

function phononFailed(why: string): void {
  if (phononFault) return;
  phononFault = why;
                                                                             
  phonon.releasePhonon();
  void import('./errlog')
    .then((errlog) => errlog.fail({ kind: 'turn', what: `the Phonon voice was given up for this session: ${why}. The other local voice speaks instead`, reason: 'voice-unsound' }))
    .catch(() => {});
}

                                                                                                 
                                                                        
async function phononSynth(ctx: AudioContext, text: string, voice: string, signal?: AbortSignal): Promise<AudioBuffer> {
  if (phononFault) throw new Error(`This voice is not available: ${phononFault}.`);
  if (!(await phononAvailable())) throw new Error('This voice is not downloaded. Download it in Voices.');
                                                                                              
                                                                  
  if (!(await phonon.phononVoiceCached(voice)) && (await localOnlyNow())) throw new Error('This voice is not downloaded, and Wren is in local-only mode. Turn that off once, or choose Hadley.');
  let made: { pcm: Float32Array; sampleRate: number };
  try {
    made = await phonon.phononSynth(text, voice, signal);
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    const msg = String((e as Error)?.message ?? e);
                                                                                              
                                                                                   
    if (msg.startsWith(phonon.PHONON_NOT_SOUND)) phononFailed('it produced audio that is not sound');
    throw e;
  }
  throwIfCancelled(signal);
  const buf = ctx.createBuffer(1, made.pcm.length, made.sampleRate);
  buf.copyToChannel(made.pcm as Float32Array<ArrayBuffer>, 0);
  return buf;
}

                                                                                                
let elevenVoices: { id: string; label: string; lang: string }[] | null = null;
let elevenFetch: Promise<void> | null = null;

                                                                                               
                                                          
function loadElevenVoices(): Promise<void> {
  if (elevenFetch) return elevenFetch;
  elevenFetch = (async () => {
    try {
      const r = await http({ url: 'https://api.elevenlabs.io/v1/voices', method: 'GET', headers: { 'xi-api-key': `{{secret:${ELEVEN_SECRET}}}` }, timeout_ms: 8000 });
      if (r.status >= 400) throw new Error(`ElevenLabs voices ${r.status}`);
      const j = JSON.parse(r.body);
      const rows: any[] = Array.isArray(j?.voices) ? j.voices : [];
      const mapped = rows
        .filter((v) => typeof v?.voice_id === 'string')
        .map((v) => {
          const name = String(v.name ?? v.voice_id);
          const accent = String(v.labels?.accent ?? '').trim();
          const desc = String(v.labels?.description ?? '').trim();
          const bits = [accent, desc].filter(Boolean).join(', ');
          return { id: String(v.voice_id), label: bits ? `${name} (${bits})` : name, lang: String(v.labels?.language ?? 'en-US') };
        });
      if (mapped.length) elevenVoices = mapped;
    } catch {
                                                                                      
    }
  })();
  return elevenFetch;
}

function elevenList(): { id: string; label: string; lang: string }[] {
  return elevenVoices ?? ELEVEN_SEED;
}

   
                                                                                               
                                                                                               
                                                                                                 
   
export async function list(secretNames: string[] = [], given?: LocalVoiceGiven | null): Promise<VoiceOpt[]> {
  const out: VoiceOpt[] = [];
  const localOnly = isLocalOnly();
  const q = LOCAL_QUALITY[localQuality()];

                                                                             
  if (!localOnly && secretNames.includes(ELEVEN_SECRET)) {
    void loadElevenVoices();
    for (const v of elevenList()) {
      out.push({
        id: `eleven:${v.id}`,
        engine: 'eleven',
        label: `${v.label} - ElevenLabs`,
        realistic: true,
        local: false,
        lang: v.lang,
        note: 'The most natural voice there is. Needs a paid ElevenLabs account. Billed to your own key.',
      });
    }
  }

                                                                                     

  const havePhonon = await phononAvailable();
  for (const v of phonon.PHONON_VOICES) {
    out.push({
      id: `phonon:${v.id}`,
      engine: 'phonon',
      label: `${v.label} - local neural`,
      realistic: true,
      local: true,
      lang: v.lang,
      note: `Runs on this PC's processor with no network and no GPU. Downloads ${phonon.PHONON_MB} MB the first time.`,
      needs: havePhonon ? undefined : phononFault ? 'This voice gives no sound on this PC.' : 'This voice is not downloaded yet.',
    });
  }

  const haveKokoro = await kokoroAvailable(given);
                                                                                                 
                                                                                                
                                                                                
  const kokoroDead = !haveKokoro && (localDead || (await storedDead(given)));
  for (const v of KOKORO_VOICES) {
    out.push({
      id: `kokoro:${v.id}`,
      engine: 'kokoro',
      label: `${v.label} - local neural`,
      realistic: true,
      local: true,
      lang: v.lang,
      note: `Runs on this PC with no network. Downloads ${q.mb} MB the first time.`,
      needs: haveKokoro ? undefined : kokoroDead ? 'The local voice gives no sound on this PC. The Voice page has a way to try it again.' : 'The local voice model package is not installed yet.',
    });
  }

                                                                                                  
                                                                                       
                                                                                          
  for (const v of await systemVoices()) {
    const natural = isNaturalName(v.name);
    out.push({
      id: `system:${v.name}`,
      engine: 'system',
      label: natural ? `${v.name} - Windows natural` : `${v.name} - Windows basic`,
      realistic: natural,
      local: true,
      lang: v.lang,
      note: natural ? 'Installed Windows neural voice.' : 'The older Windows engine. Clear, but it sounds synthetic.',
    });
  }

                                                                                          
                                                                                              
                                                                                       
  if (!localOnly && secretNames.includes('gemini_key')) {
    for (const v of GEMINI_VOICES) {
      out.push({ id: `gemini:${v}`, engine: 'gemini', label: `${v} - Gemini`, realistic: true, local: false, lang: 'en-US', note: 'Clearly better than the local voice and free on the Gemini free tier.' });
    }
  }
  if (!localOnly && secretNames.includes('openai_key')) {
    for (const v of OPENAI_VOICES) {
      out.push({ id: `openai:${v}`, engine: 'openai', label: `${v[0].toUpperCase()}${v.slice(1)} - OpenAI`, realistic: true, local: false, lang: 'en-US', note: 'Well behind the others in blind listening tests, and OpenAI retires it on 2027-01-06.' });
    }
  }

                                                                                                  
                                                                                              
  const rank = (v: VoiceOpt) => (v.engine === 'eleven' ? 0 : v.engine === 'phonon' ? 1 : v.engine === 'kokoro' ? 1.5 : v.engine === 'gemini' ? 2 : v.engine === 'openai' ? 3 : v.realistic ? 4 : 5);
                                                                                                
                                          
  const place = (v: VoiceOpt) => (v.engine === 'phonon' ? phonon.PHONON_VOICES.findIndex((p) => `phonon:${p.id}` === v.id) : 0);
  return out.sort((a, b) => rank(a) - rank(b) || Number(!a.needs) - Number(!b.needs) || place(a) - place(b) || a.label.localeCompare(b.label));
}

   
                                                                                                                                                                                                                            
   


export async function defaultVoice(secretNames: string[] = []): Promise<string> {
  const all = await list(secretNames);
  const usable = all.filter((v) => !v.needs);
  return (
    usable.find((v) => v.engine === 'eleven')?.id ??
    usable.find((v) => v.engine === 'phonon')?.id ??
    usable.find((v) => v.engine === 'kokoro')?.id ??
    usable.find((v) => v.engine === 'gemini')?.id ??
    usable.find((v) => v.engine === 'system' && v.realistic)?.id ??
    usable.find((v) => v.realistic)?.id ??
    usable[0]?.id ??
    'system:default'
  );
}

                                                                                               
                                                                                             
                                 
export async function localFallbackVoice(): Promise<string | null> {
                                                                                                
                                                                           
  if (await kokoroAvailable()) return `kokoro:${KOKORO_VOICES[0].id}`;
  if (await phononAvailable()) return `phonon:${phonon.PHONON_VOICES[0].id}`;
  return null;
}

                                                                                       
export async function resolveVoiceAtCall(
  id: string,
  sources: { secretNames?: () => string[]; localReady?: () => Promise<boolean>; phononReady?: () => Promise<boolean>; localOnly?: () => boolean } = {},
): Promise<string> {
  if (id !== '') return id;
  const names = (sources.secretNames ?? (() => store.secrets()))();
  if (!(sources.localOnly ?? isLocalOnly)()) {
    if (names.includes(ELEVEN_SECRET)) return `eleven:${(elevenVoices ?? ELEVEN_SEED)[0].id}`;
    if (names.includes('gemini_key')) return `gemini:${GEMINI_VOICES[0]}`;
    if (names.includes('openai_key')) return `openai:${OPENAI_VOICES[0]}`;
  }
                                                                                           
  if (await (sources.phononReady ?? phononAvailable)()) return `phonon:${phonon.PHONON_VOICES[0].id}`;
  if (await (sources.localReady ?? kokoroAvailable)()) return `kokoro:${KOKORO_VOICES[0].id}`;
  return 'system:default';
}

                                                                                             
                                                                                              
                                                                 
export function localWarm(): boolean {
  return kokoroRunningOn != null && kokoroWorker != null;
}

export function parseVoice(id: string): { engine: Engine; name: string } {
                                                                                        
  if (id === '') return { engine: 'system', name: 'default' };
  const i = id.indexOf(':');
  if (i < 0) return { engine: 'system', name: id };
  const engine = id.slice(0, i) as Engine;
  return { engine: ENGINES.includes(engine) ? engine : 'system', name: id.slice(i + 1) };
}

                                                                 
export async function voiceAdvice(secretNames: string[] = []): Promise<string | null> {
  const all = await list(secretNames);
  if (all.some((v) => v.realistic && !v.needs)) return null;
  if (isLocalOnly()) return 'No realistic voice is available yet, so Wren is using a basic Windows voice. Download the local neural voice below and it will work offline from then on.';
  return 'No realistic voice is available yet, so Wren is using a basic Windows voice. Download the local neural voice below, or paste an ElevenLabs key for the best voice we can reach.';
}

   
                                                                                                                                                                                                                                                 
   






export type NaturalVoices = {
  installed: string[];
  steps: string[];
                                                   
  settingsUri: string;
                                                                                  
  caveat: string;
};

const NATURAL_SETTINGS_URI = 'ms-settings:speech';

export async function naturalVoices(): Promise<NaturalVoices> {
  const installed = (await systemVoices()).filter((v) => isNaturalName(v.name)).map((v) => v.name);
  return {
    installed,
    steps: [
      'Open Windows Settings, then Time and language, then Speech.',
      'Under Manage voices, choose Add voices and install an English one.',
      'Come back here and choose Re-scan. No restart needed.',
    ],
    settingsUri: NATURAL_SETTINGS_URI,
    caveat: 'Windows keeps its best neural voices for Narrator and does not let other apps use them, so this may only add more of the older voices. The local neural voice below is the offline route we can actually promise.',
  };
}

                                    
export async function openNaturalVoiceSettings(): Promise<void> {
  const { ipc } = await import('../ipc');
  await ipc.open(NATURAL_SETTINGS_URI);
}

                                                                             
export async function rescan(secretNames: string[] = []): Promise<VoiceOpt[]> {
  kokoroReady = null;                                    
  phononReady = null;                                                          
  elevenVoices = null;                                       
  elevenFetch = null;
  try {
                                                                              
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();
  } catch {}
  await new Promise((r) => window.setTimeout(r, 120));
  return list(secretNames);
}

                                                                             

let kokoroWorker: Worker | null = null;
let kokoroIdle: number | undefined;
let kokoroSeq = 0;
const kokoroWaiting = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>();

const hub = progressHub();

                                                              
export function onProgress(fn: (p: DownloadProgress) => void) {
  return hub.on(fn);
}

                                                                                               
export async function download(onP?: (p: DownloadProgress) => void): Promise<void> {
  const off = onP ? hub.on(onP) : null;
  try {
    await preloadKokoro(true);
    kokoroReady = await kokoroWeightsCached();
    if (!kokoroReady) throw new Error('The local voice download is incomplete; try the download again.');
  } finally {
    off?.();
  }
}

export function cacheWhere() {
  return cacheInfo();
}

                                                                                              
async function phononBytes(): Promise<number> {
  try {
    if (typeof caches === 'undefined' || !(await caches.has(phonon.PHONON_CACHE))) return 0;
    const cache = await caches.open(phonon.PHONON_CACHE);
    let bytes = 0;
    for (const request of await cache.keys()) {
      const n = Number((await cache.match(request))?.headers.get('content-length'));
      if (Number.isFinite(n) && n > 0) bytes += n;
    }
    return bytes;
  } catch {
    return 0;
  }
}

                                                                                  
export async function cacheSize(): Promise<number> {
  return ((await cacheInfo()).bytes ?? 0) + (await phononBytes());
}

                                                                                 
export async function clearCache(): Promise<void> {
  phonon.releasePhonon();
  phononReady = null;
  await clearModelCache();
  try {
    if (typeof caches !== 'undefined') await caches.delete(phonon.PHONON_CACHE);
  } catch {}
}

   
                                                                                             
                                                                                                 
                                                                                              
                                                                                               
                                                                                             
   
let phononFetchRun: Promise<void> | null = null;
export function fetchPhonon(deps: { load?: typeof phonon.phononLoad; cached?: () => Promise<boolean>; release?: () => void; localOnly?: boolean } = {}): Promise<void> {
  if (phononFetchRun) return phononFetchRun;
  phononFetchRun = (async () => {
    const tell = (next: Omit<LocalFetchState, 'mb' | 'voice'>, force = true) => setFetch({ ...next, voice: 'phonon' }, force, phonon.PHONON_MB);
    try {
      if (deps.localOnly === true || (await localOnlyNow())) {
        tell({ state: 'failed', detail: 'Local-only mode is on, so nothing is downloaded. Turn it off once to get this voice.' });
        return;
      }
      const was = phonon.phononWarm();
      const files = new Map<string, { loaded: number; total: number }>();
      tell({ state: 'downloading', pct: 0 });
      await (deps.load ?? phonon.phononLoad)((p) => {
        if (typeof p.total === 'number' && p.total > 0) files.set(p.file, { loaded: p.loaded, total: p.total });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) { loaded += f.loaded; total += f.total; }
        if (total > 0) tell({ state: 'downloading', pct: Math.min(100, Math.round((loaded / total) * 100)) }, false);
      });
      phononReady = await (deps.cached ?? phonon.phononCached)();
      if (!phononReady) throw new Error('the files did not stay in the cache');
                                                                                                 
                                                                                          
      if (!was) (deps.release ?? phonon.releasePhonon)();
      tell({ state: 'ready' });
    } catch (e) {
      const why = String((e as Error)?.message ?? e).slice(0, 160);
      tell({ state: 'failed', detail: `The voice did not download (${why}). Press Download to try again.` });
    } finally {
      phononFetchRun = null;
    }
  })();
  return phononFetchRun;
}

function worker(): Worker {
  window.clearTimeout(kokoroIdle);
                                                                                               
  kokoroIdle = window.setTimeout(() => releaseVoiceModel(), 10 * 60_000);
  if (kokoroWorker) return kokoroWorker;
  kokoroWorker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
  kokoroWorker.onmessage = (e) => {
    if (e.data.type === 'progress') {
      hub.emit(e.data.p);
      return;
    }
    if (e.data.type === 'runtime') {
      kokoroRunningOn = { device: String(e.data.device), dtype: String(e.data.dtype), ...(typeof e.data.isolated === 'boolean' ? { isolated: e.data.isolated } : {}) };
      return;
    }
    if (e.data.type === 'unsound') {
      noteUnsound(e.data);
      return;
    }
    const w = kokoroWaiting.get(e.data.id);
    if (!w) return;
    kokoroWaiting.delete(e.data.id);
    if (e.data.type === 'error') {
                                                                                                 
                                                                                               
      if (String(e.data.message ?? '').startsWith(LOCAL_NO_SOUND)) localDead = true;
      w.reject(new Error(e.data.message));
    } else w.resolve(e.data);
  };
  return kokoroWorker;
}

                                                                                                                                                                                                                                                                                 









  
                                                                                          
                                                                                            
                                                                                                 
                                                                                               
                                                                                            
                                                                                              
                                                                                               
                                                                                           
                                               

                                                                                                 
const LOCAL_NO_SOUND = 'The local voice gives no sound on this PC';

                                                                                    
const unsoundNow = new Set<string>();
                                                                                               
const flakyNow = new Set<string>();
                                                                            
let localDead = false;

                                                                                                
                                                         
export function unsoundStamp(): string {
  const ua = typeof navigator === 'undefined' ? '' : String(navigator.userAgent ?? '');
  const built = typeof document === 'undefined' ? '' : String(document.documentElement?.dataset?.built ?? '');
  return `${/Edg\/([\d.]+)/.exec(ua)?.[1] ?? ''}|${built}`;
}

                                                                                  
function keptUnsound(list: unknown, stamp: unknown): string[] {
  if (String(stamp ?? '') !== unsoundStamp()) return [];
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

                                                                                         
function storedUnsound(): string[] {
  return keptUnsound(store.read<unknown>('voice.localUnsound', []), store.read<unknown>('voice.localUnsoundStamp', ''));
}

                                                                                     
export function localUnsound(): string[] {
  return [...new Set([...storedUnsound(), ...unsoundNow])];
}

                                                                                             
                                                                                              
                                               
async function storedDead(given?: LocalVoiceGiven | null): Promise<boolean> {
  const k = await keptVerdicts(given);
  if (!k.unsound.length) return false;
  return planDead(k.unsound, LOCAL_QUALITY[k.quality].dtype, k.gpu, await kokoroPrecisionsHere());
}

                                                                                     
type KeptVerdicts = { unsound: string[]; quality: LocalQuality; gpu: boolean };

   
                                                                                                 
                                                                                                 
                                                                                                
                                                                                             
                                                                                 
                                          
   
async function keptVerdicts(given?: LocalVoiceGiven | null): Promise<KeptVerdicts> {
  const g = given ?? (await coreVoiceSettings());
  if (!g) return { unsound: localUnsound(), quality: localQuality(), gpu: localWantsGpu() };
  const q = String(g.localQuality ?? '');
  return {
    unsound: [...new Set([...keptUnsound(g.localUnsound, g.localUnsoundStamp), ...unsoundNow])],
    quality: q in LOCAL_QUALITY ? (q as LocalQuality) : 'balanced',
    gpu: g.localGpu !== false,
  };
}

                                                                                                 
                                                
async function coreVoiceSettings(): Promise<LocalVoiceGiven | null> {
  try {
    if (Object.keys(store.get() ?? {}).length > 0) return null;
    const { ipc } = await import('../ipc');
    const s = (await ipc.settingsGet()) as { voice?: unknown } | null;
    return s?.voice && typeof s.voice === 'object' ? (s.voice as LocalVoiceGiven) : null;
  } catch {
    return null;
  }
}

                                                                                               
                                                                                              
                                                                                               
export function localVoiceDead(): boolean {
  return localDead;
}

                                                                                                 
                                                                                                 
                                                                                             
                                                                                            
export type LocalVoiceGiven = { localUnsound?: unknown; localUnsoundStamp?: unknown; localQuality?: unknown; localGpu?: unknown };

export type LocalVoiceState = {
                                                                              
  unsound: string[];
                                                                               
  dead: boolean;
                                                   
  fullHere: boolean;
                                                                                          
  fullUseless: boolean;
  fullFetch: FullFetch;
  fullPct: number;
};

                                                                                               
                                                                                              
                                              
export async function localVoiceState(given?: LocalVoiceGiven): Promise<LocalVoiceState> {
  const here = await kokoroPrecisionsHere();
  const { unsound, quality, gpu } = await keptVerdicts(given);
  const dead = localDead || (unsound.length > 0 && planDead(unsound, LOCAL_QUALITY[quality].dtype, gpu, here));
  return { unsound, dead, fullHere: here.includes('fp32'), fullUseless: fullUseless(unsound, gpu), fullFetch, fullPct };
}

                                                                                                 
                                                                                       
let storedBefore: string[] | null = null;
function watchStoredUnsound(): void {
  const now = storedUnsound();
  const was = storedBefore;
  storedBefore = now;
  if (!was || !was.some((k) => !now.includes(k))) return;
  unsoundNow.clear();
  flakyNow.clear();
  localDead = false;
  kokoroReady = null;
  if (kokoroWaiting.size === 0) releaseVoiceModel();
  else staleWorker = true;
}
try {
  storedBefore = storedUnsound();
  store.onChange(() => watchStoredUnsound());
} catch {
                                                                 
}

const WHERE: Record<string, string> = { webgpu: 'the GPU', wasm: 'the processor' };
const PRECISION: Record<string, string> = { fp32: 'full precision', fp16: 'half precision', q8: 'eight bit', q4: 'four bit', q4f16: 'four bit, half precision' };

                                                                   
export function unsoundWords(key: string): string {
  const [device, dtype] = key.split('/');
  return `${WHERE[device] ?? device} at ${PRECISION[dtype] ?? dtype}`;
}

function noteUnsound(m: { device?: unknown; dtype?: unknown; why?: unknown; nonFinite?: unknown; samples?: unknown; peak?: unknown; at?: unknown }) {
  const key = `${String(m.device)}/${String(m.dtype)}`;
  const atLoad = m.at === 'load';
  const known = atLoad ? localUnsound().includes(key) : flakyNow.has(key) || localUnsound().includes(key);
  if (atLoad) unsoundNow.add(key);
  else flakyNow.add(key);
                                                                                            
                                                                 
  if (kokoroRunningOn && `${kokoroRunningOn.device}/${kokoroRunningOn.dtype}` === key) kokoroRunningOn = null;
                                                                                                                                                                  



  if (String(m.dtype) !== 'fp32') void fetchFullPrecision();
  if (known) return;
  const detail = m.why === 'not finite' ? `${Number(m.nonFinite) || 0} of ${Number(m.samples) || 0} samples were not numbers` : m.why === 'out of range' ? `the clip peaked at ${Math.round(Number(m.peak) || 0)}, where speech stays under 1` : `the clip was silent (peak ${Number(m.peak) || 0})`;
  const what = atLoad
    ? `the local voice gave no sound on ${unsoundWords(key)} (${detail}), so Wren moved it to the next setting`
    : `the local voice could not say one sentence on ${unsoundWords(key)} (${detail}), so Wren made that line again on the next setting`;
  void import('./errlog')
    .then((errlog) => errlog.fail({ kind: 'turn', what, reason: 'voice-unsound' }))
    .catch(() => {});
  if (!atLoad) return;
                                                                                              
                              
  try {
    void Promise.resolve(store.set({ voice: { localUnsound: localUnsound(), localUnsoundStamp: unsoundStamp() } })).catch(() => {});
  } catch {}
}

   
                                                                                                
                                                                                           
                                                                           
   
export async function retryLocalVoice(): Promise<void> {
  unsoundNow.clear();
  flakyNow.clear();
  localDead = false;
  kokoroReady = null;
  releaseVoiceModel();
  await store.set({ voice: { localUnsound: [], localUnsoundStamp: unsoundStamp() } });
}

                                                                                              
const FULL_URL = `https://huggingface.co/${KOKORO_MODEL}/resolve/main/onnx/model.onnx`;
const MODEL_CACHE = 'transformers-cache';

                                                                                   
export type FullFetch = 'idle' | 'downloading' | 'ready' | 'failed' | 'off';
let fullFetch: FullFetch = 'idle';
let fullPct = 0;
let fullRun: Promise<void> | null = null;
const fullHub = new Set<() => void>();

export function fullPrecisionFetch(): FullFetch {
  return fullFetch;
}

                                                                       
export function fullPrecisionProgress(): { state: FullFetch; pct: number } {
  return { state: fullFetch, pct: fullPct };
}

                                                                                              
                                           
export function onFullPrecisionFetch(fn: () => void): () => void {
  fullHub.add(fn);
  return () => fullHub.delete(fn);
}

                                                                                             
                                                                                                
export const FULL_FETCH_EVENT = 'voice:full-precision';

let fullBroadcast = 0;
function setFull(state: FullFetch, pct = state === 'ready' ? 100 : state === 'downloading' ? fullPct : 0): void {
  const moved = state !== fullFetch;
  fullFetch = state;
  fullPct = pct;
  for (const fn of fullHub) {
    try { fn(); } catch {}
  }
                                                                         
  const now = Date.now();
  if (!moved && now - fullBroadcast < 500) return;
  fullBroadcast = now;
  void import('../ipc').then(({ emit }) => emit(FULL_FETCH_EVENT, { state, pct })).catch(() => {});
}

                                                                                               
                                                            
function fullUseless(bad: string[] = localUnsound(), gpu: boolean = localWantsGpu()): boolean {
  return bad.includes('wasm/fp32') && (bad.includes('webgpu/fp32') || !gpu);
}

                                                                                               
                                                                                      
function counted(response: Response, onPct: (pct: number) => void): Response {
  const total = Number(response.headers?.get?.('content-length'));
  if (!response.body || typeof TransformStream === 'undefined' || !(total > 0)) return response;
  let got = 0;
  let last = -1;
  const meter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      got += chunk.byteLength;
      const pct = Math.min(99, Math.floor((got / total) * 100));
      if (pct !== last) {
        last = pct;
        onPct(pct);
      }
      controller.enqueue(chunk);
    },
  });
  return new Response(response.body.pipeThrough(meter), { status: response.status, statusText: response.statusText, headers: response.headers });
}

                                                                                             
export const FULL_PRECISION_MB = LOCAL_QUALITY.best.mb;

                                                                                                                                                                                                                                                                                                                                                                                        

















export function fetchFullPrecision(deps: { fetch?: typeof fetch; storage?: CacheStorage | null; after?: () => void; asked?: boolean; localOnly?: boolean } = {}): Promise<void> {
  if (fullRun) return fullRun;
  fullRun = (async () => {
    try {
      const storage = deps.storage !== undefined ? deps.storage : typeof caches === 'undefined' ? null : caches;
                                                                                                
                                                                                                  
      const mayFetch = deps.asked === true || store.read<boolean>('voice.autoFetch', true) !== false;
      if (!storage || !mayFetch || fullUseless() || deps.localOnly === true || (await localOnlyNow())) {
        setFull('off');
        return;
      }
      const cache = await storage.open(MODEL_CACHE);
      if (!(await cache.match(FULL_URL))) {
        setFull('downloading', 0);
        const response = await (deps.fetch ?? fetch)(FULL_URL);
        if (!response.ok) throw new Error(`the download answered ${response.status}`);
        await cache.put(FULL_URL, counted(response, (pct) => setFull('downloading', pct)));
      }
      setFull('ready');
                                                                        
      localDead = false;
      kokoroReady = null;
                                                                                                
                                                                                            
      if (deps.after) deps.after();
      else if (kokoroWaiting.size === 0 && kokoroRunningOn?.dtype !== 'fp32') releaseVoiceModel();
    } catch {
                                                                    
      setFull('failed');
    } finally {
      fullRun = null;
    }
  })();
  return fullRun;
}

   
                                                                                                
                                                                                                
                                                                                            
                                                                                               
                                                                                                  
                                                                                                 
                      
   
let fullLooked = 0;
let fullAdopted = false;
async function adoptFullPrecision(): Promise<void> {
  const short = () => kokoroRunningOn !== null && kokoroRunningOn.dtype !== 'fp32' && kokoroWaiting.size === 0;
  if (fullAdopted || !short()) return;
  const now = Date.now();
  if (now - fullLooked < 60_000) return;
  fullLooked = now;
  if (fullUseless() || !(await kokoroPrecisionsHere()).includes('fp32')) return;
  if (!short()) return;
  fullAdopted = true;
  releaseVoiceModel();
}

function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
}

async function voiceTextRequest(req: HttpReq, signal?: AbortSignal): Promise<{ status: number; body: string }> {
  throwIfCancelled(signal);
  let body = '';
  const response = await httpStream(req, (chunk) => { body += chunk; }, signal);
  throwIfCancelled(signal);
  return { status: response.status, body };
}

async function kokoroCall(msg: any, signal?: AbortSignal): Promise<any> {
  throwIfCancelled(signal);
  const q = LOCAL_QUALITY[localQuality()];
  const gpu = await gpuAllowed();
  throwIfCancelled(signal);
                                                                                                 
                                                                                             
                                                                                                
                                                                                            
                                                    
    
                                                                                           
                                                                                                 
                                                                                            
                                                                                              
  if (kokoroWorker && ((kokoroAsked !== null && kokoroAsked !== q.dtype) || (!gpu && kokoroRunningOn?.device === 'webgpu'))) {
    releaseVoiceModel();
  }
                                                                                              
                                                                     
  if (staleWorker && kokoroWaiting.size === 0) releaseVoiceModel();
  await adoptFullPrecision();
  throwIfCancelled(signal);
                                                                                            
                                                                                                
  if (fullFetch === 'idle' && localUnsound().some((k) => !k.endsWith('/fp32'))) void fetchFullPrecision();
  const id = ++kokoroSeq;
  return new Promise((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
                                                                                     
                                                                                                
                                                                                           
                                                                                                 
    const onAbort = () => {
      kokoroWaiting.delete(id);
      cleanup();
      try { kokoroWorker?.postMessage({ type: 'cancel', id }); } catch {}
      reject(new DOMException('aborted', 'AbortError'));
    };
    kokoroWaiting.set(id, {
      resolve: (value) => { cleanup(); resolve(value); },
      reject: (error) => { cleanup(); reject(error); },
    });
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) { onAbort(); return; }
    try {
      worker().postMessage({ ...msg, id, model: KOKORO_MODEL, dtype: q.dtype, gpu, avoid: localUnsound() });
      kokoroAsked = q.dtype;
    }
    catch (error) { kokoroWaiting.delete(id); cleanup(); reject(error); }
  });
}

                                                                                                
                                                                                                 
                                                                                                 
                                                                                      
export function preloadKokoro(fetch = false) {
  return kokoroCall({ type: 'load', ...(fetch ? { fetch: true } : {}) });
}

                                                                                           
let kokoroRunningOn: { device: string; dtype: string; isolated?: boolean } | null = null;
                                                                             
let kokoroAsked: string | null = null;
                                                                                    
let staleWorker = false;

export function localRuntime() {
  return kokoroRunningOn;
}

export function releaseVoiceModel() {
  window.clearTimeout(kokoroIdle);
  kokoroWorker?.terminate();
  kokoroWorker = null;
  kokoroRunningOn = null;
  kokoroAsked = null;
  staleWorker = false;
                                                                                              
                                                                   
  for (const [, w] of kokoroWaiting) w.reject(new Error('The local voice was released before this finished.'));
  kokoroWaiting.clear();
}

                                                                         
async function kokoroSynth(ctx: AudioContext, text: string, voice: string, rate: number, signal?: AbortSignal): Promise<AudioBuffer> {
                                                                                                 
                                                                                          
  if (!localDead && (await storedDead())) localDead = true;
  if (localDead) throw new Error(`${LOCAL_NO_SOUND}.`);
  if (!(await kokoroAvailable())) throw new Error('The local voice is not downloaded. Download it in Voices.');
  const r = await kokoroCall({ type: 'say', text, voice, speed: 1 + rate / 100 }, signal);
  throwIfCancelled(signal);
  const pcm = new Float32Array(r.audio as ArrayLike<number>);
  if (!pcm.length) throw new Error('The local voice produced no audio');
                                                                                                  
                                                                                              
                                                                                       
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw new Error('The local voice produced audio that is not sound, so it was not played');
  const buf = ctx.createBuffer(1, pcm.length, r.sampleRate ?? 24000);
  buf.copyToChannel(pcm, 0);
  return buf;
}

                                                                                                                                                                                                                             











                                                                                              
let elevenModel: string | null = null;

function elevenB64Lines(body: string, out: string[]) {
  for (const raw of body.split('\n')) {
    const line = raw.trim().replace(/^data:\s*/, '');
    if (!line || line === '[DONE]') continue;
    try {
      const j = JSON.parse(line);
      if (typeof j?.audio_base64 === 'string' && j.audio_base64) out.push(j.audio_base64);
    } catch {
                                                                                            
    }
  }
}

type Streamed = { all: ArrayBuffer; pieces: ArrayBuffer[] };

function streamed(parts: string[]): Streamed {
  return { all: joinB64(parts), pieces: parts.map((p) => b64ToBuffer(p)) };
}

async function elevenDialogue(text: string, voice: string, model: string, signal?: AbortSignal): Promise<Streamed> {
  throwIfCancelled(signal);
  const parts: string[] = [];
  let buf = '';
  await httpStream(
    {
      url: 'https://api.elevenlabs.io/v1/text-to-dialogue/stream/with-timestamps?output_format=mp3_44100_128',
      headers: { 'xi-api-key': `{{secret:${ELEVEN_SECRET}}}`, 'content-type': 'application/json' },
      body: JSON.stringify({ inputs: [{ text, voice_id: voice }], model_id: model, apply_text_normalization: 'auto' }),
      timeout_ms: 25000,
    },
    (chunk) => {
      buf += chunk;
      const cut = buf.lastIndexOf('\n');
      if (cut < 0) return;
      elevenB64Lines(buf.slice(0, cut), parts);
      buf = buf.slice(cut + 1);
    },
    signal,
  );
  throwIfCancelled(signal);
  if (buf.trim()) elevenB64Lines(buf, parts);
  if (!parts.length) throw new Error('ElevenLabs returned no audio');
  return streamed(parts);
}

async function elevenOneShot(text: string, voice: string, signal?: AbortSignal): Promise<Streamed> {
  const r = await voiceTextRequest({
    url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`,
    headers: { 'xi-api-key': `{{secret:${ELEVEN_SECRET}}}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_v3', apply_text_normalization: 'auto' }),
    timeout_ms: 25000,
  }, signal);
  if (r.status >= 400) throw new Error(`ElevenLabs voice ${r.status}`);
  const j = JSON.parse(r.body);
  if (typeof j?.audio_base64 !== 'string' || !j.audio_base64) throw new Error('ElevenLabs returned no audio');
  return streamed([j.audio_base64]);
}

                                                                                                 
                                                                                           
                                                                                              
                              
function modelRefused(e: unknown): boolean {
  const m = String((e as any)?.message ?? e);
  return /\b(400|404|422)\b/.test(m);
}

export async function elevenSynth(
  ctx: AudioContext,
  text: string,
  voice: string,
  signal?: AbortSignal,
  requests: { dialogue: typeof elevenDialogue; oneShot: typeof elevenOneShot } = { dialogue: elevenDialogue, oneShot: elevenOneShot },
): Promise<AudioBuffer> {
                                                                                                
                                                                                                 
                                                             
  const order = elevenModel ? [elevenModel, ...ELEVEN_MODELS.filter((m) => m !== elevenModel)] : ELEVEN_MODELS.slice();
  let last: unknown = null;
  for (const model of order) {
    throwIfCancelled(signal);
    try {
      const s = await requests.dialogue(text, voice, model, signal);
      elevenModel = model;
      return await decodeOrJoin(ctx, s.all, s.pieces, signal);
    } catch (e) {
      throwIfCancelled(signal);
      last = e;
      if (elevenModel === model) elevenModel = null;
      if (!modelRefused(e)) throw e;
    }
  }
                                                                                            
                                              
  try {
    const s = await requests.oneShot(text, voice, signal);
    return await decodeOrJoin(ctx, s.all, s.pieces, signal);
  } catch (e) {
    throw new Error(String((last as any)?.message ?? (e as any)?.message ?? e));
  }
}

                                                                            
  
                                                                                               
                                                                                             
                                                                                       
                                                                           
async function openaiSynth(ctx: AudioContext, text: string, voice: string, rate: number, signal?: AbortSignal): Promise<AudioBuffer> {
  throwIfCancelled(signal);
  const parts: string[] = [];
  let buf = '';
  const take = (s: string) => {
    for (const raw of s.split('\n')) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const j = JSON.parse(payload);
        if (j?.type === 'speech.audio.delta' && typeof j.audio === 'string') parts.push(j.audio);
      } catch {}
    }
  };
  await httpStream(
    {
      url: 'https://api.openai.com/v1/audio/speech',
      headers: { authorization: 'Bearer {{secret:openai_key}}', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: text, response_format: 'mp3', stream_format: 'sse', speed: clamp(1 + rate / 100, 0.25, 4) }),
      timeout_ms: 25000,
    },
    (chunk) => {
      buf += chunk;
      const cut = buf.lastIndexOf('\n');
      if (cut < 0) return;
      take(buf.slice(0, cut));
      buf = buf.slice(cut + 1);
    },
    signal,
  );
  throwIfCancelled(signal);
  if (buf.trim()) take(buf);
  if (!parts.length) throw new Error('OpenAI voice returned no audio');
  const s = streamed(parts);
  return decodeOrJoin(ctx, s.all, s.pieces, signal);
}

                                                                            
  
                                                                                               
                                                                                            
                                             
// https://ai.google.dev/gemini-api/docs/speech-generation .
const GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
let geminiModel: string | null = null;

async function geminiOnce(text: string, voice: string, model: string, signal?: AbortSignal): Promise<string> {
  const r = await voiceTextRequest({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': '{{secret:gemini_key}}' },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice }] },
    }),
    timeout_ms: 20000,
  }, signal);
  if (r.status >= 400) throw new Error(`Gemini voice ${r.status}`);
  const found = findAudio(JSON.parse(r.body));
  if (!found) throw new Error('Gemini voice returned no audio');
  return found;
}

async function geminiSynth(ctx: AudioContext, text: string, voice: string, signal?: AbortSignal): Promise<AudioBuffer> {
  const order = geminiModel ? [geminiModel, ...GEMINI_TTS_MODELS.filter((m) => m !== geminiModel)] : GEMINI_TTS_MODELS.slice();
  let last: unknown = null;
  for (const model of order) {
    throwIfCancelled(signal);
    try {
      const b64 = await geminiOnce(text, voice, model, signal);
      geminiModel = model;
      const buffer = await ctx.decodeAudioData(b64ToBuffer(b64));
      throwIfCancelled(signal);
      return buffer;
    } catch (e) {
      throwIfCancelled(signal);
      last = e;
      if (geminiModel === model) geminiModel = null;
                                                                                                
                                                                                              
      if (!modelRefused(e) && !/\b429\b/.test(String((e as any)?.message ?? e))) break;
    }
  }
  throw new Error(String((last as any)?.message ?? last));
}

                                                                                                   
function findAudio(j: any, depth = 0): string | null {
  if (!j || depth > 6) return null;
  if (typeof j === 'string') return null;
                                                                                               
                                                                            
  if (typeof j.data === 'string' && j.data.length > 64 && (j.mime_type ?? j.mimeType ?? '').startsWith?.('audio')) return j.data;
  if (j.output_audio?.data) return j.output_audio.data;
  if (j.inlineData?.data && String(j.inlineData.mimeType ?? '').startsWith('audio')) return j.inlineData.data;
  for (const v of Array.isArray(j) ? j : Object.values(j)) {
    const hit = findAudio(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}

function b64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

                                                                                                 
                                                      
function joinB64(parts: string[]): ArrayBuffer {
  const bins = parts.map((p) => atob(p));
  const total = bins.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const b of bins) {
    for (let i = 0; i < b.length; i++) out[o + i] = b.charCodeAt(i);
    o += b.length;
  }
  return out.buffer;
}

                                                                                             
                                                                                               
                                                 
async function decodeOrJoin(ctx: AudioContext, bytes: ArrayBuffer, pieces?: ArrayBuffer[], signal?: AbortSignal): Promise<AudioBuffer> {
  throwIfCancelled(signal);
  try {
    const buffer = await ctx.decodeAudioData(bytes);
    throwIfCancelled(signal);
    return buffer;
  } catch (e) {
    throwIfCancelled(signal);
    if (!pieces?.length) throw e;
    const bufs: AudioBuffer[] = [];
    for (const p of pieces) {
      throwIfCancelled(signal);
      try {
        bufs.push(await ctx.decodeAudioData(p));
      } catch {}
    }
    throwIfCancelled(signal);
    if (!bufs.length) throw e;
    const rate = bufs[0].sampleRate;
    const total = bufs.reduce((n, b) => n + b.length, 0);
    const out = ctx.createBuffer(1, total, rate);
    const ch = out.getChannelData(0);
    let o = 0;
    for (const b of bufs) {
      throwIfCancelled(signal);
      ch.set(b.getChannelData(0), o);
      o += b.length;
    }
    throwIfCancelled(signal);
    return out;
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

                                                                                               
                                                                                              
                                                     
export type Synthesized = { buffer: AudioBuffer; rateBaked: boolean };

                                                                                 
export async function synthesize(ctx: AudioContext, text: string, cfg: SpeechCfg, signal?: AbortSignal): Promise<Synthesized | null> {
  throwIfCancelled(signal);
  const { engine, name } = parseVoice(cfg.voice);
  switch (engine) {
    case 'kokoro':
      return { buffer: await kokoroSynth(ctx, text, name, cfg.rate, signal), rateBaked: true };
    case 'phonon':
      return { buffer: await phononSynth(ctx, text, name, signal), rateBaked: false };
    case 'eleven':
      return { buffer: await elevenSynth(ctx, text, name, signal), rateBaked: false };
    case 'openai':
      return { buffer: await openaiSynth(ctx, text, name, cfg.rate, signal), rateBaked: true };
    case 'gemini':
      return { buffer: await geminiSynth(ctx, text, name, signal), rateBaked: false };
    default:
      return null;
  }
}

   
                                                                                                   
                                                                                                    
                                                                                                
                                                                                                
                                                                      
   
export async function warmForAnswer(id: string, deps: { resolve?: (id: string) => Promise<string>; ready?: () => Promise<boolean>; warm?: () => boolean; load?: () => Promise<unknown> } = {}): Promise<boolean> {
  try {
    const v = await (deps.resolve ?? ((x: string) => resolveVoiceAtCall(x)))(id);
    if (parseVoice(v).engine === 'phonon') {
                                                                                               
      if (phonon.phononWarm() || phononFetchRun || !(await phononAvailable())) return false;
      await phonon.phononLoad();
      return true;
    }
    if (parseVoice(v).engine !== 'kokoro') return false;
    if ((deps.warm ?? localWarm)()) return false;
    if (!(await (deps.ready ?? kokoroAvailable)())) return false;
    if (fetchRun) return false;
    await (deps.load ?? preloadKokoro)();
    return true;
  } catch {
    return false;
  }
}

                                                                                                     

   
                                                                                       
                                                                                           
                                                                                                 
                                                                          
                                                                                       
                               
   










export type LocalFetchState = {
  state: 'idle' | 'waiting' | 'downloading' | 'ready' | 'failed' | 'off';
                                                     
  pct?: number;
                                                                   
  detail?: string;
                                                                            
  mb: number;
                                                                                               
  voice?: 'phonon';
};

export const LOCAL_FETCH_EVENT = 'voice:local-fetch';

let fetchState: LocalFetchState = { state: 'idle', mb: 0 };
let fetchRun: Promise<void> | null = null;
const fetchHub = new Set<(s: LocalFetchState) => void>();

export function localFetchState(): LocalFetchState {
  return { ...fetchState, mb: fetchState.mb || localDownloadMb() };
}

                                                                                                
export function onLocalFetch(fn: (s: LocalFetchState) => void): () => void {
  fetchHub.add(fn);
  return () => fetchHub.delete(fn);
}

let lastBroadcast = 0;
function setFetch(next: Omit<LocalFetchState, 'mb'>, force = true, mb = localDownloadMb()): void {
  fetchState = { ...next, mb };
  for (const fn of fetchHub) {
    try { fn(fetchState); } catch {}
  }
  const now = Date.now();
  if (!force && now - lastBroadcast < 500) return;
  lastBroadcast = now;
  void import('../ipc').then(({ emit }) => emit(LOCAL_FETCH_EVENT, fetchState)).catch(() => {});
}

                                                                      
export function autoFetchWanted(read: <T>(k: string, d: T) => T = store.read, localOnly: () => boolean = isLocalOnly): boolean {
  if (read<boolean>('voice.autoFetch', true) === false) return false;
  if (localOnly()) return false;
  const v = String(read<string>('voice.voice', '') ?? '');
  return v === '' || v.startsWith('kokoro:');
}

                                                                              
export type FetchDeps = {
  cached: () => Promise<boolean>;
  wanted: () => boolean;
  busyScreen: () => Promise<boolean>;
  fetch: (onP: (p: DownloadProgress) => void) => Promise<void>;
  release: () => void;
  sleep: (ms: number) => Promise<void>;
};

const defaultDeps = (): FetchDeps => ({
  cached: () => kokoroWeightsCached(),
  wanted: () => autoFetchWanted(),
  busyScreen: () => fullscreenOwnsScreen(),
  fetch: (onP) => download(onP),
                                                                                                 
                                                                                    
  release: () => { if (kokoroWaiting.size === 0) releaseVoiceModel(); },
  sleep: (ms) => new Promise((r) => window.setTimeout(r, ms)),
});

const FETCH_DELAY_MS = 20_000;
const FETCH_RETRY_MS = 5 * 60_000;
const FETCH_TRIES = 3;

   
                                                                                                
                                                                                                  
                                  
   
export function ensureLocalVoice(opts: { delayMs?: number; deps?: Partial<FetchDeps> } = {}): Promise<void> {
  if (fetchRun) return fetchRun;
  const d = { ...defaultDeps(), ...opts.deps };
  fetchRun = (async () => {
    try {
      if (await d.cached()) {
        kokoroReady = true;
        setFetch({ state: 'ready' });
        return;
      }
      if (!d.wanted()) {
        setFetch({ state: 'off', detail: 'Wren is not fetching the local voice: another voice is chosen, local only is on, or fetching is off.' });
        return;
      }
      if (opts.delayMs ?? FETCH_DELAY_MS) await d.sleep(opts.delayMs ?? FETCH_DELAY_MS);
      let failures = 0;
      while (failures < FETCH_TRIES) {
        if (!d.wanted()) {
          setFetch({ state: 'off' });
          return;
        }
        if (await d.busyScreen()) {
          setFetch({ state: 'waiting', detail: 'Waiting until no full-screen app is running.' });
          await d.sleep(FETCH_RETRY_MS);
          continue;
        }
        const files = new Map<string, { loaded: number; total: number }>();
        setFetch({ state: 'downloading', pct: 0 });
        try {
          await d.fetch((p) => {
            if (p.file && typeof p.total === 'number' && p.total > 0) files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
            let loaded = 0;
            let total = 0;
            for (const f of files.values()) { loaded += f.loaded; total += f.total; }
            if (total > 0) setFetch({ state: 'downloading', pct: Math.min(100, Math.round((loaded / total) * 100)) }, false);
          });
          kokoroReady = true;
          d.release();
          setFetch({ state: 'ready' });
          return;
        } catch (e) {
          failures++;
          const why = String((e as Error)?.message ?? e).slice(0, 160);
          setFetch({ state: 'failed', detail: failures < FETCH_TRIES ? `The download stopped (${why}). Trying again in five minutes.` : `The download stopped (${why}). Use Download on the Voice page to try again.` });
          if (failures < FETCH_TRIES) await d.sleep(FETCH_RETRY_MS * failures);
        }
      }
    } catch (e) {
      setFetch({ state: 'failed', detail: String((e as Error)?.message ?? e).slice(0, 160) });
    } finally {
      fetchRun = null;
    }
  })();
  return fetchRun;
}
