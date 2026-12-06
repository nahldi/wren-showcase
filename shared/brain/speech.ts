                                                                                             
                                                                                               
                                                                                           
  
                                                                                                
                                
import { localFallbackVoice, localVoiceDead, localWarm, parseVoice, resolveVoiceAtCall, synthesize, type SpeechCfg, type Synthesized } from './voices';
import type { Directive } from './directives';
import * as store from './store';
import * as errlog from './errlog';
import { couldMove, fitVoice, languageName, mightBeOther, type Installed } from './voicelang';

export type VoiceCfg = SpeechCfg & {
  captions?: boolean;
                                                                                           
                                                                                              
                                                                                               
                                                                                              
                                                                          
  volunteered?: boolean;
                                                                             
  strictVoice?: boolean;
                                                                                           
  onResult?: (result: SpeechOutcome) => void;
};

export type SpeechOutcome =
  | { status: 'spoken' }
  | { status: 'held'; reason: 'quiet' }
  | { status: 'stopped'; reason: 'interrupted' }
  | { status: 'failed'; reason: 'speech-off' | 'no-voice' | 'synthesis-failed' };

export function previewFailureMessage(reason: string | undefined): string {
  if (reason === 'speech-off') return 'Wren did not speak because speech is off; turn it on in Voices.';
  if (reason === 'no-voice') return 'Wren did not speak because this voice is unavailable; download the local voice or choose another in Voices.';
  return 'Wren did not speak because synthesis failed; try another voice or check your output device.';
}

                                                                                            
export function raceVoiceRequests<T>(
  chosenRun: (signal: AbortSignal) => Promise<T | null>,
  localRun: (signal: AbortSignal) => Promise<T | null>,
  graceMs = 700,
): Promise<{ from: 'chosen' | 'local' | null; value: T | null; error: unknown }> {
  const chosenCtrl = new AbortController();
  const localCtrl = new AbortController();
  return new Promise((resolve) => {
    let settled = false;
    let graceOver = false;
    let chosenFailed = false;
    let localFailed = false;
    let held: T | null = null;
    let firstError: unknown = null;
    const finish = (from: 'chosen' | 'local' | null, value: T | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (from !== 'chosen') chosenCtrl.abort();
      if (from !== 'local') localCtrl.abort();
      resolve({ from, value, error: firstError });
    };
    const settleLocal = () => {
      if (held && (graceOver || chosenFailed)) finish('local', held);
      else if (localFailed && chosenFailed) finish(null, null);
    };
    const timer = setTimeout(() => { graceOver = true; settleLocal(); }, graceMs);
    Promise.resolve().then(() => chosenRun(chosenCtrl.signal)).then(
      (value) => {
        if (settled) return;
        if (value) finish('chosen', value);
        else { chosenFailed = true; firstError ??= new Error('no audio'); settleLocal(); }
      },
      (error) => { if (!settled) { chosenFailed = true; firstError ??= error; settleLocal(); } },
    );
    Promise.resolve().then(() => localRun(localCtrl.signal)).then(
      (value) => { if (!settled) { if (value) held = value; else localFailed = true; settleLocal(); } },
      (error) => { if (!settled) { localFailed = true; firstError ??= error; settleLocal(); } },
    );
  });
}

                                                                                                  
                                                                                                 
                                                                                                   
type Chunk = { text: string; dirs: Directive[]; audio?: Promise<Synthesized | null>; windows?: boolean };

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let gain: GainNode | null = null;

                                                                                         
  
                                                                                             
                                                                                           
                                                                                            
                                                                 














type SinkContext = Pick<AudioContext, 'state'> & { setSinkId?(id: string): Promise<void> };

                                                   
export type OutputDevice = { id: string; label: string };

export type OutputList = {
                                                                                             
  able: boolean;
                                                                                                 
                                                                               
  hidden: boolean;
  devices: OutputDevice[];
                                                                                              
  defaultLabel: string;
};

type DeviceRow = { kind: string; deviceId: string; label: string };
type DeviceSource = { enumerateDevices(): Promise<DeviceRow[]> };

function mediaDevices(): (DeviceSource & Partial<Pick<MediaDevices, 'addEventListener' | 'removeEventListener' | 'getUserMedia'>>) | null {
  const md = typeof navigator === 'undefined' ? undefined : (navigator as Navigator | undefined)?.mediaDevices;
  return md && typeof md.enumerateDevices === 'function' ? md : null;
}

                                                                                                                                                                     


export function canChooseOutput(): boolean {
  return typeof AudioContext !== 'undefined' && typeof (AudioContext.prototype as { setSinkId?: unknown }).setSinkId === 'function' && mediaDevices() !== null;
}

   
                                                                                                  
                                                                                               
                                                                                                 
                                                                 
   
export async function listOutputs(source: DeviceSource | null = mediaDevices(), able: boolean = canChooseOutput()): Promise<OutputList> {
  if (!source) return { able: false, hidden: false, devices: [], defaultLabel: '' };
  const outs = (await source.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
  const devices = outs
    .filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Output ${i + 1}` }));
  const hidden = outs.length > 0 && outs.every((d) => !d.label);
                                                                                              
                                                                                                    
  const alias = outs.find((d) => d.deviceId === 'default')?.label ?? '';
  const named = alias ? devices.filter((d) => alias.endsWith(d.label)).sort((a, b) => b.label.length - a.label.length)[0] : undefined;
  return { able, hidden, devices, defaultLabel: named?.label ?? alias.replace(/^[^-]{1,24}-\s+/, '') };
}

   
                                                                                                 
                                                                                                 
                                                    
   
export async function revealOutputs(): Promise<void> {
  const md = mediaDevices();
  if (!md?.getUserMedia) throw new Error('This window cannot ask Windows for its devices.');
  const stream = await md.getUserMedia({ audio: true });
  stream.getTracks().forEach((t) => t.stop());
}

                                                                                           
export type Presence = 'present' | 'absent' | 'unknown';

export async function outputPresence(id: string, source: DeviceSource | null = mediaDevices()): Promise<Presence> {
  if (!id) return 'present';
  if (!source) return 'unknown';
  try {
    const outs = (await source.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
    const real = outs.filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
    if (!real.length) return 'unknown';
    return real.some((d) => d.deviceId === id) ? 'present' : 'absent';
  } catch {
    return 'unknown';
  }
}

                                                                                                
                                                                                                    
let pinnedOutput: string | null = null;

export function pinOutputDevice(id: string | null): void {
  if (pinnedOutput === id) return;
  pinnedOutput = id;
  if (ctx && ctx.state !== 'closed' && chosenOutputDevice() !== appliedSink) void moveSink();
}

   
                                                                                                
                                                                                                
                                                                                             
                                                                                            
   
export function chosenOutputDevice(): string {
  const stored = store.read<unknown>('voice.outputDeviceId', null);
  if (typeof stored === 'string') return stored;
  return pinnedOutput ?? '';
}

                                                                                                 
                                           
let reportedMissing: string | null = null;

   
                                                                                        
  
                                                                                      
                                                                                                 
                                                                                               
                                                                                            
                                                                                           
                                                                        
  
                                                                                                  
                                                                                              
   
export async function applyOutputDevice(
  target: SinkContext,
  id: string,
  present: (id: string) => Promise<Presence> = async () => 'unknown',
): Promise<'unsupported' | 'default' | 'applied' | 'fell-back'> {
  if (typeof target.setSinkId !== 'function') return 'unsupported';
  let why = '';
  let here: Presence = 'unknown';
  if (id) {
    try { here = await present(id); } catch { here = 'unknown'; }
  }
  if (here === 'absent') {
    why = 'NotFoundError';
  } else {
    try {
      await target.setSinkId(id);
                                                                                                   
      reportedMissing = null;
      return id ? 'applied' : 'default';
    } catch (e) {
      why = String((e as { name?: unknown } | null)?.name ?? e ?? 'error').slice(0, 80);
    }
  }
  try {
    await target.setSinkId('');
  } catch {}
  if (reportedMissing !== id) {
    reportedMissing = id;
    errlog.fail({ kind: 'turn', what: 'the chosen speaker is not available, so Wren is using the Windows default', reason: why });
  }
  return 'fell-back';
}

                                                                                            
                               
export type OutputState = { chosen: string; status: 'idle' | 'unsupported' | 'default' | 'applied' | 'fell-back' };

let outState: OutputState = { chosen: '', status: 'idle' };
const outWatchers = new Set<(s: OutputState) => void>();

export function outputState(): OutputState {
  return { ...outState };
}

export function onOutputState(fn: (s: OutputState) => void): () => void {
  outWatchers.add(fn);
  return () => outWatchers.delete(fn);
}

function setOutState(next: OutputState) {
  if (next.chosen === outState.chosen && next.status === outState.status) return;
  outState = next;
  for (const fn of outWatchers) {
    try { fn({ ...outState }); } catch {}
  }
}

let sinkWatch: (() => void) | null = null;
let appliedSink: string | null = null;
                                                                                                 
let sinkJob: Promise<void> = Promise.resolve();

function moveSink(): Promise<void> {
  const c = ctx;
  if (!c || c.state === 'closed') return sinkJob;
  sinkJob = sinkJob.then(async () => {
    if (c !== ctx || c.state === 'closed') return;
    const id = chosenOutputDevice();
    appliedSink = id;
    const status = await applyOutputDevice(c as SinkContext, id, outputPresence);
    setOutState({ chosen: id, status });
  }).catch(() => {});
  return sinkJob;
}

                                                                                               
                                                         
function sinkSettled(capMs = 600): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, capMs);
    void sinkJob.then(() => { clearTimeout(timer); resolve(); });
  });
}

                                                                                               
                                                                                              
                                                                                                 
                       
function watchOutputDevice() {
  if (sinkWatch) return;
  const offStore = store.onChange(() => {
    if (chosenOutputDevice() !== appliedSink) void moveSink();
  });
  const md = mediaDevices();
  const onDevices = () => { void moveSink(); };
  try { md?.addEventListener?.('devicechange', onDevices); } catch {}
  sinkWatch = () => {
    offStore();
    try { md?.removeEventListener?.('devicechange', onDevices); } catch {}
  };
}

export function audioCtx() {
  if (!ctx || ctx.state === 'closed') {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    gain = ctx.createGain();
    analyser.connect(gain);
    gain.connect(ctx.destination);
                                                                                               
    void moveSink();
    watchOutputDevice();
  }
  return ctx;
}

   
                                                                                            
                                                                                         
                                                            
   
export async function testOutput(deviceId: string): Promise<void> {
  if (typeof AudioContext === 'undefined') throw new Error('This window cannot play sound.');
  if (deviceId && (await outputPresence(deviceId)) === 'absent') throw new Error('That device is not plugged in right now. Pick another one.');
  const c = new AudioContext();
  try {
    if (deviceId) {
      const sink = (c as unknown as SinkContext).setSinkId;
      if (typeof sink !== 'function') throw new Error('This build of the Windows web runtime cannot send sound to a chosen device.');
      try {
        await sink.call(c, deviceId);
      } catch (e) {
        throw new Error((e as { name?: string } | null)?.name === 'NotFoundError' ? 'That device is not plugged in right now. Pick another one.' : String((e as Error)?.message ?? e));
      }
    }
    if (c.state === 'suspended') await c.resume().catch(() => {});
    const t0 = c.currentTime + 0.02;
    let last: OscillatorNode | null = null;
    for (const [hz, at] of [[587, 0], [880, 0.16]] as const) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.value = hz;
                                                                                              
                              
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.3);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.32);
      last = osc;
    }
    await new Promise<void>((done) => {
      const timer = setTimeout(done, 1200);
      if (last) last.onended = () => { clearTimeout(timer); done(); };
    });
  } finally {
    await c.close().catch(() => {});
  }
}

   
                                                                                                
                                                                                               
                                                                                
   
export async function voiceFollowsOutput(voiceId: string, resolve: (id: string) => Promise<string> = resolveVoiceAtCall): Promise<boolean> {
  try {
    return parseVoice(await resolve(voiceId)).engine !== 'system';
  } catch {
    return parseVoice(voiceId).engine !== 'system';
  }
}

const levelBuf = new Uint8Array(128);
                                                                                        
export function outputLevel(): number {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(levelBuf);
  let sum = 0;
  for (const v of levelBuf) sum += (v - 128) * (v - 128);
  return Math.min(1, Math.sqrt(sum / levelBuf.length) / 40);
}

                                                                                      
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, 'the link')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/[*_#>|]+/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

                                                                                            
let current: Speaker | null = null;

export function stopSpeaking() {
  current?.stop();
  current = null;
}

   
                                                                                                                                                                                                                                                                             
   







let talkBusy: () => boolean = () => false;
export function setTalkBusy(check: () => boolean): void { talkBusy = check; }

                                                                                     
                                                                                               
                                                               
let hushedUntil = 0;
export function hushVolunteered(ms: number): void { hushedUntil = ms > 0 ? Date.now() + ms : 0; }

                                                                                               
                                   
export function conversationBusy(): boolean {
  if (Date.now() < hushedUntil) return true;
  try { return talkBusy() || current !== null; } catch { return current !== null; }
}

                                                                          
  
                                                                                              
                                                                                                 
                                                                                                 
                            
  
                                                                                              
                                                                                                
                                                                                                                  
                                                                                                
                                                                                                
                                                                                              
                                                                                              
                                                                                            
  
                                                                                                
                                                                                            
                                                                                                
                                 
export const QUIET_MS = 400;

   
                                                                                                   
                                                                                                   
                                                                                                    
                                                                               
   
export const QUIET_END = /(?:(?:[A-Za-z)\]"'’”]{2}|[A-Za-z]\d|(?<![\d.,])\d{4})\.|\S[!?]|\.\.\.|…)["'’”)]?\s*$/;

export function chunkCut(p: string, index: number, viaEngine: boolean, prevLen = 0): number {
  const grown = Math.min(180, Math.max(60, Math.round(prevLen * 1.6)));
  const max = viaEngine ? Infinity : index === 0 ? 64 : index === 1 ? 100 : grown;
  const min = index === 0 ? 12 : viaEngine ? 60 : index === 1 ? 24 : Math.min(60, Math.round(max / 2));
  const softMin = viaEngine ? Infinity : index <= 1 ? min : Math.round(max / 2);
  for (let i = 0; i < p.length - 1; i++) {
    const c = p[i];
    if (!/\s/.test(p[i + 1]) && c !== '\n') continue;
    const hard = c === '\n' || '.!?;:'.includes(c);
    const soft = ',-–—'.includes(c);
    if ((hard && i + 1 >= min) || (soft && i + 1 >= softMin)) return i + 1;
  }
  if (p.length > max) {
                                                                                      
    const at = p.lastIndexOf(' ', max);
    if (at >= min) return at + 1;
  }
  return -1;
}

                                                                                               
                                                                              
export const LANG_MORE_CHARS = 40;
export const LANG_WAIT_MS = 300;

                                                                                          
function windowsVoices(): Installed[] {
  try {
    return typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().map((v) => ({ name: v.name, lang: v.lang }));
  } catch {
    return [];
  }
}

                                                                                               
                                                       
const languageNoted = new Set<string>();
function noteLanguage(lang: string, why: string): void {
  const key = `${lang}|${why}`;
  if (!lang || languageNoted.has(key)) return;
  languageNoted.add(key);
  errlog.fail({ kind: 'turn', what: `an answer in ${languageName(lang)} was read by a voice that does not speak it: ${why}`, reason: 'voice-language' });
}

export class Speaker {
  private queue: Chunk[] = [];
  private pending = '';
  private pendingDirs: Directive[] = [];
  private playing = false;
  private stopped = false;
  private audioProduced = false;
  private audioFailure: 'no-voice' | 'synthesis-failed' | null = null;
  private spokeParagraph = false;
  private source: AudioBufferSourceNode | null = null;
  private pendingFinishes = new Set<() => void>();
  private finished!: () => void;
  readonly done: Promise<void>;
  private ended = false;
  private chunkCount = 0;
                                                                                    
  private lastChunkLen = 0;
                                                                  
  private outstanding = 0;
                                                                                             
  private readonly viaEngine: boolean;
                                                                                       
  fallbackReason: string | null = null;
                                                                                                 
                                                                                   
  private voiceLock: string | null = null;
                                                                                                                                                                                                                     








  private decided: Promise<void> | null = null;
  private settleDecision: (() => void) | null = null;
     
                                                                                                                                                                                                                                   
     


  private readonly cut = new AbortController();
                                                                                                    
  private heldFallback = false;
                                                                                              
                                                                                        
                                                                                             
                                            
  private langVoice: string | null | undefined;
                                                              
  private answerLang = '';

  constructor(
    private cfg: VoiceCfg,
    private onDirective: (d: Directive) => void,
    private onState: (s: 'speaking' | 'idle') => void,
    private onCaption?: (line: string) => void,
  ) {
    this.done = new Promise((r) => (this.finished = r));
    this.viaEngine = cfg.voice !== '' && parseVoice(cfg.voice).engine === 'system';
    stopSpeaking();
    current = this;
    if (gain) gain.gain.value = this.cfg.volume ?? 1;
  }

  get result(): SpeechOutcome {
    if (this.stopped) return { status: 'stopped', reason: 'interrupted' };
    if (!this.cfg.speak) return { status: 'failed', reason: 'speech-off' };
    if (this.audioFailure) return { status: 'failed', reason: this.audioFailure };
    if (this.audioProduced) return { status: 'spoken' };
    return { status: 'failed', reason: this.audioFailure ?? 'synthesis-failed' };
  }

                                                                                                    
  text(t: string) {
    this.clearQuiet();
    if (this.stopped || this.spokeParagraph) return;
    this.pending += t;
    const para = this.pending.indexOf('\n\n');
    if (para >= 0) {
      this.pending = this.pending.slice(0, para);
      this.spokeParagraph = true;
      this.flush(true);
      return;
    }
    this.flush(false);
    this.armQuiet();
  }

  private quiet: ReturnType<typeof setTimeout> | undefined;

  private clearQuiet() {
    if (this.quiet !== undefined) clearTimeout(this.quiet);
    this.quiet = undefined;
  }

     
                                                                                                    
                                                                                                  
                                                                                                                        
                                                                                                     
                                                                                     
                                                                 
     
  private armQuiet() {
    const p = this.pending;
    if (p.trim().length < 12 || !QUIET_END.test(p)) return;
    this.quiet = setTimeout(() => {
      this.quiet = undefined;
      if (this.stopped || this.spokeParagraph || this.ended || !this.pending.trim()) return;
      this.lastChunkLen = this.pending.trim().length;
      this.enqueue(this.pending);
      this.pending = '';
    }, QUIET_MS);
  }

  directive(d: Directive) {
    if (this.stopped) return;
    if (!this.cfg.speak || this.spokeParagraph) {
      this.onDirective(d);                                                                   
      return;
    }
    this.pendingDirs.push(d);
  }

  end() {
    this.clearQuiet();
    this.flush(true);
    this.ended = true;
    if (this.pendingDirs.length) {
      const left = this.pendingDirs;
      this.pendingDirs = [];
      if (this.viaEngine) for (const d of left) this.onDirective(d);
      else this.queue.push({ text: '', dirs: left });
    }
    if (this.viaEngine) this.settleIfDone();
    else void this.pump();
  }

  stop() {
    this.clearQuiet();
    if (this.stopped) return;
    this.stopped = true;
    this.cut.abort();
    this.queue = [];
    this.outstanding = 0;
    for (const finish of this.pendingFinishes) finish();
    this.pendingFinishes.clear();
    try {
      this.source?.stop();
    } catch {}
    this.source = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    if (current === this) current = null;
    this.onState('idle');
    this.finished();
  }

  private flush(force: boolean) {
                                                                                     
                                                                                      
    for (;;) {
      const p = this.pending;
      const cut = chunkCut(p, this.chunkCount, this.viaEngine, this.lastChunkLen);
      if (cut < 0) break;
      this.lastChunkLen = p.slice(0, cut).trim().length;
      this.enqueue(p.slice(0, cut));
      this.pending = p.slice(cut);
    }
    if (force && (this.pending.trim() || this.pendingDirs.length)) {
      this.enqueue(this.pending);
      this.pending = '';
    }
  }

  private enqueue(raw: string) {
    const text = speakable(raw);
    const chunk: Chunk = { text, dirs: this.pendingDirs };
    this.pendingDirs = [];
    this.chunkCount++;

                                                                                                                                                                           




    if (this.viaEngine) {
      if (this.cfg.speak && text) this.speakViaEngine(chunk);
      else for (const d of chunk.dirs) this.onDirective(d);
      return;
    }

                                                                                              
                                                                                         
    if (text && this.cfg.speak) chunk.audio = this.synth(text, this.chunkCount === 1, chunk);
    this.queue.push(chunk);
    void this.pump();
  }

                                                                                           
  private speakViaEngine(chunk: Chunk) {
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
      this.audioFailure = 'no-voice';
      for (const d of chunk.dirs) this.onDirective(d);
      return;
    }
    const u = new SpeechSynthesisUtterance(chunk.text);
                                                                                               
                                                                                     
                                                                                                
                                                                                                 
    const moved = this.languageVoice(chunk.text, this.cfg.voice);
    const want = parseVoice(moved ?? this.cfg.voice);
    const voices = speechSynthesis.getVoices();
    if (!voices.length) {
      this.audioFailure = 'no-voice';
      for (const d of chunk.dirs) this.onDirective(d);
      return;
    }
    const v =
      voices.find((x) => x.name === want.name) ??
      voices.find((x) => /natural|online/i.test(x.name) && x.lang.startsWith('en')) ??
      voices.find((x) => x.lang.startsWith('en')) ??
      voices[0];
    if (v) u.voice = v;
    u.rate = Math.max(0.5, Math.min(2, 1 + this.cfg.rate / 100));
    u.volume = this.cfg.volume ?? 1;

    this.outstanding++;
    let settled = false;
    let backstop = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(backstop);
      this.pendingFinishes.delete(finish);
      this.outstanding = Math.max(0, this.outstanding - 1);
      this.settleIfDone();
    };
    this.pendingFinishes.add(finish);
    u.onstart = () => {
      if (this.stopped) return;
      this.audioProduced = true;
      this.onState('speaking');
      this.onCaption?.(chunk.text);
      for (const d of chunk.dirs) this.onDirective(d);
    };
    u.onend = finish;
    u.onerror = () => {
      if (!this.stopped) this.audioFailure = 'synthesis-failed';
                                                                     
      if (!settled && !this.stopped) for (const d of chunk.dirs) this.onDirective(d);
      finish();
    };
    try { speechSynthesis.speak(u); }
    catch { this.audioFailure = 'synthesis-failed'; finish(); }
                                                                       
    if (!settled) backstop = window.setTimeout(finish, 4000 + chunk.text.length * 110);
  }

  private settleIfDone() {
    if (this.stopped || !this.ended || this.outstanding > 0) return;
    if (current === this) current = null;
    this.onState('idle');
    this.finished();
  }

                                                                                                                                                                                                                                                              













  private async synth(text: string, first: boolean, chunk: Chunk): Promise<Synthesized | null> {
    if (this.stopped) return null;
    if (first) this.decided = new Promise<void>((r) => (this.settleDecision = r));
    else if (this.decided) await this.decided;
                                                                     
    if (!first && this.stopped) return null;
    try {
      return await this.synthOnce(text, first, chunk);
    } finally {
      if (first) {
        this.settleDecision?.();
        this.settleDecision = null;
      }
    }
  }

     
                                                                                        
                                                                                                 
                                                             
     
  private languageVoice(text: string, voice: string): string | null {
    if (this.langVoice !== undefined) return this.langVoice;
    this.langVoice = null;
    if (this.cfg.strictVoice) return null;
    const fit = fitVoice(text, voice, windowsVoices());
    this.answerLang = fit.language;
    if (fit.why === 'none') noteLanguage(fit.language, 'Windows has no voice of that language installed');
    this.langVoice = fit.move;
    return fit.move;
  }

     
                                                                                            
                                                                                                
                                                                                                  
                                                                                                 
                                                                            
     
  private async moreToRead(first: string, chunk: Chunk): Promise<string> {
    const rest = () => `${this.queue.filter((c) => c !== chunk).map((c) => c.text).join(' ')} ${this.pending}`.replace(/\s+/g, ' ').trim();
    const until = Date.now() + LANG_WAIT_MS;
    while (!this.stopped && !this.ended && rest().length < LANG_MORE_CHARS && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
    return `${first} ${rest()}`.trim();
  }

  private async synthOnce(text: string, first: boolean, chunk: Chunk): Promise<Synthesized | null> {
    let voice = this.voiceLock ?? await resolveVoiceAtCall(this.cfg.voice);
                                                                                               
                                                                                 
                                                                                                 
                                                                                              
                                                                         
    if (first && !this.voiceLock) {
                                                                                               
                                                                                                 
                                                                                                
                                                                                                  
                                                                                             
      const sample = !this.cfg.strictVoice && mightBeOther(text) && couldMove(voice, windowsVoices()) ? await this.moreToRead(text, chunk) : text;
      if (this.stopped) return null;
      const other = this.languageVoice(sample, voice);
      if (other) {
                                                                                                 
                                                                             
        audioCtx();
        await sinkSettled();
        if (this.stopped) return null;
        if (outState.status === 'applied') {
          this.langVoice = null;
          noteLanguage(this.answerLang, 'the Windows voice of that language cannot play on the chosen speaker');
        } else {
          voice = this.voiceLock = other;
        }
      }
    }
    const cfg = { ...this.cfg, voice };
    const hosted = parseVoice(cfg.voice).engine;
    chunk.windows = hosted === 'system';
    const cut = this.cut.signal;
    if (this.stopped) return null;
    if (this.cfg.strictVoice) {
      try { return await synthesize(audioCtx(), text, cfg, cut); }
      catch (e) {
        this.audioFailure = /not installed|not downloaded|no voice|model.*missing/i.test(String((e as Error)?.message ?? e)) ? 'no-voice' : 'synthesis-failed';
        return null;
      }
    }
                                                                                                
                                            
    if (first && !this.voiceLock && hosted !== 'kokoro' && hosted !== 'phonon' && hosted !== 'system' && localWarm()) {
      const local = await localFallbackVoice();
      if (local) {
        const raced = await this.race(text, cfg, local);
        if (raced) return raced;
      }
    }
    if (this.stopped) return null;
    try {
      return await synthesize(audioCtx(), text, cfg, cut);
    } catch (e: any) {
      if (this.stopped) return null;
      this.fallbackReason ??= String(e?.message ?? e).slice(0, 160);
    }
    if (hosted === 'kokoro') {
                                                                                       
                                                                                                  
                                                                                             
      if (localVoiceDead()) chunk.windows = true;
      return null;
    }
    try {
      const local = this.voiceLock ?? (await localFallbackVoice());
      if (!local || this.stopped) return null;
      this.voiceLock = local;
      return await synthesize(audioCtx(), text, { ...this.cfg, voice: local }, cut);
    } catch {
      return null;                                              
    }
  }

     
                                                                                                                                                                                                                                                                                                   
    
                                                                                                                                                                           
     














  private async race(text: string, cfg: VoiceCfg, localVoice: string): Promise<Synthesized | null> {
    const result = await raceVoiceRequests(
      (signal) => synthesize(audioCtx(), text, cfg, signal),
      (signal) => synthesize(audioCtx(), text, { ...cfg, voice: localVoice }, signal),
    );
    const voice = result.from === 'chosen' ? cfg.voice : result.from === 'local' ? localVoice : null;
    if (voice) {
      this.voiceLock = voice;
      if (voice !== cfg.voice) this.fallbackReason ??= 'The cloud voice did not answer quickly enough, so this answer uses the local voice.';
    } else {
      this.fallbackReason ??= String((result.error as any)?.message ?? result.error).slice(0, 160);
    }
    return result.value;
  }

  private async pump() {
    if (this.playing || this.stopped) return;
    const next = this.queue.shift();
    if (!next) {
      if (this.ended) {
        if (current === this) current = null;
        this.onState('idle');
        this.finished();
      }
      return;
    }
    this.playing = true;
    for (const d of next.dirs) this.onDirective(d);
    if (next.text && this.cfg.speak) {
      this.onState('speaking');
      this.onCaption?.(next.text);
      let made: Synthesized | null = null;
      try { made = next.audio ? await next.audio : null; }
      catch { made = null; }
      if (this.stopped) return;
      try {
        if (made) {
          try { await this.playBuffer(made); }
          catch {
            if (this.cfg.strictVoice) this.audioFailure = 'synthesis-failed';
            else if (!await this.fallbackSay(next)) this.audioFailure ??= 'synthesis-failed';
          }
        } else if (this.cfg.strictVoice) {
          this.audioFailure ??= 'synthesis-failed';
        } else if (!await this.fallbackSay(next)) {
          this.audioFailure ??= 'synthesis-failed';
        }
      } catch { this.audioFailure ??= 'synthesis-failed'; }
    }
    this.playing = false;
    void this.pump();
  }

     
                                                                           
    
                                                                                                  
                                                                                                 
                                                                                                   
                                                                                                 
                                                                                                  
                                                                                                 
     
  private async fallbackSay(chunk: Chunk): Promise<boolean> {
                                                                                                
                                                                                        
    if (!chunk.windows) await sinkSettled();
    if (this.stopped) return true;                                                            
    if (!chunk.windows && outState.status === 'applied') {
      if (!this.heldFallback) {
        this.heldFallback = true;
        errlog.fail({ kind: 'turn', what: 'a line was not spoken: its voice failed, and the Windows voice that would have said it cannot play on the chosen speaker', reason: 'output-device' });
      }
      return false;
    }
    return this.systemSay(chunk.text);
  }

  private async playBuffer(made: Synthesized) {
    const c = audioCtx();
                                                                                                   
                                                                                    
    await sinkSettled();
    if (this.stopped) return;
    return new Promise<void>((resolve) => {
      if (c.state === 'suspended') void c.resume();
      const src = c.createBufferSource();
      src.buffer = made.buffer;
                                                                                             
                                                                                             
                                                                  
      const speed = made.rateBaked ? 1 : Math.max(0.5, Math.min(2, 1 + this.cfg.rate / 100));
      src.playbackRate.value = speed;
      src.connect(analyser!);
      let settled = false;
      let backstop = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(backstop);
        this.pendingFinishes.delete(finish);
        resolve();
      };
      this.pendingFinishes.add(finish);
      src.onended = finish;
      this.source = src;
      src.start();
      this.audioProduced = true;
                                                                                             
                                                            
      backstop = window.setTimeout(finish, (made.buffer.duration / speed + 1) * 1000);
    });
  }

                                                                                                 
  private systemSay(text: string) {
    return new Promise<boolean>((resolve) => {
      if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
        this.audioFailure = 'no-voice';
        return resolve(false);
      }
      let u: SpeechSynthesisUtterance;
      try { u = new SpeechSynthesisUtterance(text); }
      catch { this.audioFailure = 'synthesis-failed'; return resolve(false); }
      const voices = speechSynthesis.getVoices();
      if (!voices.length) { this.audioFailure = 'no-voice'; return resolve(false); }
                                                                                    
                                                   
      const locked = this.voiceLock ? parseVoice(this.voiceLock) : null;
      const v =
        (locked?.engine === 'system' ? voices.find((x) => x.name === locked.name) : undefined) ??
        voices.find((x) => /natural|online/i.test(x.name) && x.lang.startsWith('en')) ??
        voices.find((x) => x.lang.startsWith('en')) ??
        voices[0];
      if (v) u.voice = v;
      u.rate = Math.max(0.5, Math.min(2, 1 + this.cfg.rate / 100));
      u.volume = this.cfg.volume ?? 1;
      let settled = false;
      let started = false;
      let backstop = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(backstop);
        this.pendingFinishes.delete(finish);
        resolve(started);
      };
      this.pendingFinishes.add(finish);
      u.onstart = () => { started = true; this.audioProduced = true; };
      u.onend = finish;
      u.onerror = () => { this.audioFailure = 'synthesis-failed'; finish(); };
      try { speechSynthesis.speak(u); }
      catch { this.audioFailure = 'synthesis-failed'; finish(); }
                                                                         
      if (!settled) backstop = window.setTimeout(finish, 1500 + text.length * 90);
    });
  }
}

                                                                            
  
                                                                                              
                                                                                             
                                                                                           
                                                                                              
               
                                                                                               
const HOLD_REASONS = new Set(['focus-assist', 'presentation', 'fullscreen-exclusive', 'screen-locked', 'store-app-fullscreen', 'busy']);

export function volunteeredHoldReason(reasons: string[]): string | null {
  const hit = reasons.filter((reason) => HOLD_REASONS.has(reason));
  return hit.length ? hit.join(', ') : null;
}

async function heldBack(): Promise<string | null> {
  try {
    const { ipc } = await import('../ipc');
    const q = await ipc.quietState();
    return volunteeredHoldReason(q.reasons ?? []);
  } catch {
                                                       
    return null;
  }
}

                                                                               
                                                                                       
export async function say(
  text: string,
  cfg: VoiceCfg,
  makeSpeaker: (config: VoiceCfg) => Pick<Speaker, 'text' | 'end' | 'done' | 'result' | 'stop'> = (config) => new Speaker(config, () => {}, () => {}),
  quietCheck: () => Promise<string | null> = heldBack,
): Promise<boolean> {
  const report = (result: SpeechOutcome): boolean => {
    try { cfg.onResult?.(result); } catch {}
    return result.status === 'spoken' || result.status === 'stopped';
  };
  if (cfg.volunteered) {
                                                                                               
                                                          
    if (conversationBusy()) return report({ status: 'held', reason: 'quiet' });
    const why = await quietCheck();
                                                                                           
    if (why || conversationBusy()) return report({ status: 'held', reason: 'quiet' });
  }
  if (!cfg.speak) return report({ status: 'failed', reason: 'speech-off' });
  let speaker: ReturnType<typeof makeSpeaker> | null = null;
  try {
    speaker = makeSpeaker(cfg);
    speaker.text(speakable(text));
    speaker.end();
    await speaker.done;
    return report(speaker.result);
  } catch {
    speaker?.stop();
    return report({ status: 'failed', reason: 'synthesis-failed' });
  }
}
