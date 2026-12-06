                                                                       
  
                                                                                          
                                                                                             
                                                                                             
                                                                                            
                                
import { ipc, listen, type Monitor, type Session, type Shot, type SmartContext } from '../ipc';
import { CALLOUT_OFF_CARD, cardCallout, DirectiveStream, isAutoMark, isPlacedMark, isSheetMark, stripDirectives, UNKNOWN_TAG, validateNext, type Directive } from './directives';
import { correctionLine, unbackedClaims } from './claims';
import { resolvePlace as resolveAny, refToPhysical, pointToPhysical, toOverlay, rectToOverlay, widthToOverlay, physicalRectToModel, insideMarked, type Resolved } from './coords';
import { answerTrailer, buildRefs, CHART_MARK, clockOf, drawingHandPrompt, earlyCardNote, systemPrompt, turnContext, type RefItem } from './prompt';
import { screenText } from './untrusted';
import { attachmentsPrompt, disarm, isSendableImage, MAX_FILES, type Attachment } from './attachtext';
import { MAX_SECONDS, Recording, releaseMic } from './recorder';
import { isJunk, ready as sttReady, startStreaming, transcribe, warm as warmStt, type SttCfg, type SttChunk, type SttFinal, type SttStream } from './stt';
import { conversationBusy, hushVolunteered, say, setTalkBusy, Speaker, stopSpeaking, type VoiceCfg } from './speech';
import { ensureLocalVoice, fullscreenOwnsScreen, warmForAnswer } from './voices';
import * as store from './store';
import * as memory from './memory';
import * as history from './history';
import { aboutBlock, type About } from './about';
import * as sessions from './sessions';
import * as tasks from './tasks';
import * as errlog from './errlog';
import { BLOCKED_LINE, EXPLAIN_CHIP, GAP_ASK_NOT_KEPT, blockedError, blockedStop, cutAsk, explainBlock, gapOf } from './gap';
import { endPlan, onPlanChange, planAtTurnEnd, planOn, planState, runAction, setAskedSource, type ActionOutcome } from './actions';
import { notchQuietFor } from './notchquiet';
import { HAND_SPARE_LATE_MS, HAND_SPARE_MS, handSpare, runHand, type HandRecord } from './hand';
import { emptyParts, fitNames } from './cardnames';
import { LocalOnlyBlocked, isLocalOnly } from './net';
import { BothSignedOut, cachedHealth, countTurn, defById, makeProvider, noteRateLimit, pick, health, readPictures, streamOnPlans, visionBackup, type Choice, type Job } from '../providers/registry';
import * as profile from './profile';
import { answerStyleBlock, learnedBlock } from './prompt';
import { choseScene, SCENE_MARK } from '../../src/scene3d/prompt';
import { validateChart } from '../../src/charts/chart';
import { readChartReply } from '../../src/charts/prompt';
import type { Effort, Msg, Part, PlanUsage, Provider, StreamOpts, StreamResult } from '../providers/types';

export type State = 'idle' | 'listening' | 'thinking' | 'speaking' | 'pointing' | 'error';

   
                                                                      
  
                                                                                                 
                                                                                                
                                                                                              
                                              
   
export type Ink =
  | { kind: 'point'; id: string; monitor: number; x: number; y: number; label: string; snapped: boolean; step?: number }
  | { kind: 'ring'; id: string; monitor: number; x: number; y: number; w: number; h: number; label: string; snapped: boolean; step?: number }
  | { kind: 'underline'; id: string; monitor: number; x: number; y: number; w: number; label: string; step?: number }
  | { kind: 'num'; id: string; monitor: number; x: number; y: number; n: number }
  | { kind: 'frame'; id: string; monitor: number; x: number; y: number; w: number; h: number; label: string; step?: number }
  | { kind: 'arrow'; id: string; monitor: number; x1: number; y1: number; x2: number; y2: number; label: string; step?: number }
  | { kind: 'note'; id: string; monitor: number; x: number; y: number; text: string }
                                                                                     
                                                                                                 
                                                                 
  | { kind: 'callout'; id: string; monitor: number; x: number; y: number; label: string; step?: number }
  | { kind: 'spotlight'; id: string; monitor: number; x: number; y: number; w: number; h: number }
  | { kind: 'check'; id: string; monitor: number; x: number; y: number; step?: number }
  | { kind: 'cross'; id: string; monitor: number; x: number; y: number; step?: number }
  | { kind: 'strike'; id: string; monitor: number; x: number; y: number; w: number }
                                                                          
  | { kind: 'miss'; id: string; what: string; label: string }
                                                                        
    
                                                                                                
                                                                                                
                                                                                              
                                                             
     
                                                                                                
                                                                                                
                                                                                             
                                                                            
     
  | { kind: 'sheet'; id: string; w: number; h: number; title?: string; layout?: 'auto'; box?: { x: number; y: number; w: number; h: number } }
     
                                                                                                 
                                                                                                  
                                                                                                 
     
  | { kind: 'sheetClose'; id: string }
  | { kind: 'shape'; id: string; shape: 'rect' | 'ellipse' | 'diamond'; x: number; y: number; w: number; h: number; label: string; step?: number }
  | { kind: 'line'; id: string; x1: number; y1: number; x2: number; y2: number; label: string; arrow: boolean }
  | { kind: 'text'; id: string; x: number; y: number; text: string }
  | { kind: 'dot'; id: string; x: number; y: number; label: string }
                                                                                     
                                                                                          
                                                                                 
                                                                                      
  | { kind: 'sheetCallout'; id: string; x: number; y: number; label: string; step?: number }
     
                                                                                               
                                                                                              
                                                                                               
                                                                         
     
  | { kind: 'graph'; id: string; style: 'bar' | 'line'; x: number; y: number; w: number; h: number; title: string; points: { label: string; value: number }[] }
  | { kind: 'timeline'; id: string; x: number; y: number; w: number; h: number; title: string; events: { when: string; text: string }[] }
     
                                                                                              
                                                                                               
                                                                                            
                                                                                                 
                                                                                          
     
  | { kind: 'node'; id: string; nodeId: string; label: string; step?: number }
  | { kind: 'edge'; id: string; from: string; to: string; label: string; arrow: boolean }
  | { kind: 'group'; id: string; groupId: string; label: string; members: string[] }
  | { kind: 'caption'; id: string; nodeId: string; text: string }
  | { kind: 'clear' };

export type Timings = {
                                                   
  spoke?: number;
  stt?: number;
  capture?: number;
  smart?: number;
  prompt?: number;
                                           
  firstToken?: number;
                                                                            
  firstWord?: number;
  stream?: number;
                                                                                               
                              
  visualStart?: number;
                                                           
  visual?: number;
                                                                   
  visualDrawn?: number;
     
                                                                                   
     
  visualFirstBox?: number;
  total?: number;
};

export type TurnResult = {
  id: string;
  answer: string;
  directives: Directive[];
  followUps: string[];
  usage?: { input?: number; output?: number };
  provider: string;
  model: string;
  timings: Timings;
  actions: ActionOutcome[];
                                                                                      
  plan?: PlanUsage;
                                                                                 
  routeNote?: string;
                                                                                               
                                                                                               
  moved?: { from: string; to: string; reason: string };
  error?: string;
                                                                                              
                                                                                            
  truncated?: boolean;
                                                                                           
                                                                                         
                                           
  timedOut?: boolean;
                                                                                                  
                                                                             
  threadId?: string;
                                                                                             
  resumed?: boolean;
                                                                                             
                                                       
  visual?: history.StoredVisual;
};

                                                                                               
                                                                                    
export type ThreadEvent = { id: string; resumed: boolean; summary: string | null };

export type InterimEvent =
  | { kind: 'text'; seq: number; confirmed: string; guess: string; grew: boolean; contradicted: boolean; audioSeconds: number }
  | { kind: 'stopped'; reason: string }
  | { kind: 'clear' };

type Events = {
  state: (s: State, detail?: string) => void;
  question: (text: string) => void;
  partial: (text: string) => void;
  ink: (ink: Ink) => void;
  caption: (line: string) => void;
  level: (v: number) => void;
  interim: (event: InterimEvent) => void;
  timings: (t: Timings) => void;
  action: (o: ActionOutcome) => void;
  done: (r: TurnResult) => void;
                                                                             
  loops: (l: Loops) => void;
                                                       
  thread: (e: ThreadEvent) => void;
                                                                                          
                                                                                            
  scene: (e: SceneEvent) => void;
                                                                                      
                                                                                              
  chart: (e: ChartEvent) => void;
};

export type ChartEvent = { kind: 'show'; id: string; spec: unknown; title: string };

export type SceneEvent = { kind: 'start'; id: string } | { kind: 'chunk'; id: string; text: string } | { kind: 'end'; id: string };

   
                                           
  
                                                                                               
                                                                                                 
                                                                                               
                                                     
   
export type Loops = {
  guide: { goal: string; step: number; of: number; next?: string } | null;
  watch: { what: string; until: number } | null;
                                                                                   
                                                                                            
  plan: { left: number; total: number } | null;
};

const listeners: { [K in keyof Events]: Set<Events[K]> } = {
  state: new Set(),
  question: new Set(),
  partial: new Set(),
  ink: new Set(),
  caption: new Set(),
  level: new Set(),
  interim: new Set(),
  timings: new Set(),
  action: new Set(),
  done: new Set(),
  loops: new Set(),
  thread: new Set(),
  scene: new Set(),
  chart: new Set(),
};

export function on<K extends keyof Events>(ev: K, fn: Events[K]): () => void {
  listeners[ev].add(fn as any);
  return () => listeners[ev].delete(fn as any);
}

function emit<K extends keyof Events>(ev: K, ...args: Parameters<Events[K]>) {
  for (const fn of listeners[ev]) {
    try {
      (fn as any)(...args);
    } catch {}
  }
}
                                                                                                 
const emitAll = emit;

                                                                             

let rec: Recording | null = null;
let listenStart = 0;

   
                                                                                 
  
                                                                                           
                                                                                             
                                                                                               
                                                                                             
                                                                        
   
type ShotsOutcome = { shots: Shot[]; failed?: string };

function takeScreens(): Promise<ShotsOutcome> {
  return ipc.captureTake().then(
    (shots) => ({ shots }),
    (e) => ({ shots: [] as Shot[], failed: String((e as Error)?.message ?? e).slice(0, 300) }),
  );
}

let prefetch: { shots?: Promise<ShotsOutcome>; smart?: Promise<SmartContext>; clip?: Promise<string | null> } = {};
let interimStream: SttStream | null = null;
let listeningSttCfg: SttCfg | null = null;
                                                                                                
let voiceWarmWaits = false;

function sttCfgNow(): SttCfg {
  return {
    stt: isLocalOnly() ? 'whisper-local' : store.read('voice.stt', 'whisper-local'),
    whisperModel: store.read('voice.whisperModel', 'onnx-community/whisper-base'),
    language: store.read('voice.language', 'auto'),
  };
}

                                                                                              
export function emitInterimChunk(chunk: SttChunk): void {
  if (chunk.kind !== 'interim') throw new Error('only an interim chunk may reach the interim bus');
  emit('interim', {
    kind: 'text', seq: chunk.seq, confirmed: chunk.confirmed, guess: chunk.guess,
    grew: chunk.grew, contradicted: chunk.contradicted, audioSeconds: chunk.audioSeconds,
  });
}

export function emitInterimStopped(reason: string): void { emit('interim', { kind: 'stopped', reason }); }
export function clearInterim(): void { emit('interim', { kind: 'clear' }); }

                                                                                     
export class MicError extends Error {
  constructor(
    message: string,
    public cause?: unknown,
  ) {
    super(message);
    this.name = 'MicError';
  }
}

   
                                                                                         
             
  
                                                                                               
                                                                                                
                                                                                                
                                                                                  
                                                                                                
                                                                                           
                                                                                     
   
export function micFailure(e: unknown): string {
  const name = (e as { name?: unknown } | null)?.name;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Windows is not letting Wren use the microphone. Allow it under Settings, Privacy and security, Microphone.';
    case 'NotReadableError':
      return 'Another app is holding the microphone, so I could not open it. Close whatever is using it and try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'I could not find a microphone to open. Check the device Windows is using under Sound settings.';
    default: {
      const m = String((e as { message?: unknown } | null)?.message ?? e ?? '').slice(0, 160);
      return `Listening did not start: ${m || 'an error with no message'}.`;
    }
  }
}

   
                                                                                               
                                                                                          
                                                                                            
                                                                                            
                                                                               
   
let recStart: Promise<boolean> | null = null;
let micOpenError: MicError | null = null;

                                                                                        
export async function beginListening() {
  if (rec) return;
                                                                                                
                                              
  supersede();
  stopSpeaking();
                                                                                                
               
  warmForQuestion('voice');
  emit('state', 'listening');
  listenStart = performance.now();
                                                                                                  
                                                                                   
    
                                                                                                
                                                                                                                 
                                                                                               
                                                                                                  
                                                                                                 
                                                     
  voiceWarmWaits = store.read('voice.speak', true) && sttCfgNow().stt === 'whisper-local';
  if (store.read('voice.speak', true) && !voiceWarmWaits) void warmForAnswer(store.read('voice.voice', ''));
                                                                                       
                                                                                                  
                                                          
  warmRoutes();
                                                                                                
  prefetch = {
    shots: takeScreens(),
    smart: ipc.smartContext().catch(() => null),
                                                                                                   
                                                                                            
    clip: store.read('smartContext.clipboard', false) ? ipc.clipboardGet().catch(() => null) : Promise.resolve(null),
  };
  const r = new Recording(store.read('voice.micDeviceId', ''));
  rec = r;
  micOpenError = null;
  listeningSttCfg = sttCfgNow();
                                                                                                                                                                                                                                                                                                                                                








  void warmStt(listeningSttCfg).then(() => {
    if (!voiceWarmWaits) return;
    voiceWarmWaits = false;
    void warmForAnswer(store.read('voice.voice', ''));
  });
                                                                                              
                                                 
  try {
                                                                                              
                                                                                       
    interimStream = r.start.length >= 3 ? startStreaming(listeningSttCfg, { onChunk: emitInterimChunk, onInterimStopped: emitInterimStopped }) : null;
  } catch (e) {
    interimStream = null;
    errlog.fail({ kind: 'turn', what: 'interim transcription did not start; the turn continues without live words', reason: String((e as Error)?.message ?? e).slice(0, 200) });
  }
  const stream = interimStream;
  const starting = (async () => {
    try {
      await (r.start as (onLevel: (level: number) => void, onCap?: () => void, onFrame?: (frame: Float32Array) => void) => Promise<void>)(
        (l) => emit('level', l),
                                                                                               
                                                                                                   
                                                                                       
        () => {
          if (rec === r) emit('state', 'listening', `I stopped recording at ${MAX_SECONDS / 60} minutes. Let go to send what you said.`);
        },
        stream ? (frame) => stream.push(frame) : undefined,
      );
      return true;
    } catch (e) {
      if (rec === r) {
        interimStream?.cancel();
        interimStream = null;
        listeningSttCfg = null;
        clearInterim();
        rec = null;
      }
      const line = micFailure(e);
      micOpenError = new MicError(line, e);
      errlog.fail({ kind: 'turn', what: 'the microphone did not open', reason: String((e as { name?: unknown } | null)?.name ?? 'error'), stderr: line });
      emit('state', 'error', line);
      return false;
    }
  })();
  recStart = starting;
  if (!(await starting)) throw micOpenError ?? new MicError('Listening did not start.');
}

                                                                                       
                                                                                      
export function warmRoutes(deps: { pick?: typeof pick; make?: typeof makeProvider } = {}): string[] {
  const seen: string[] = [];
  try {
    for (const role of ['fast', 'chat'] as const) {
      const route = (deps.pick ?? pick)(role);
      if (!route || seen.includes(route.provider)) continue;
      seen.push(route.provider);
      const p = (deps.make ?? makeProvider)(route.provider);
      if (p?.warm) void p.warm(2).catch(() => {});
    }
  } catch {
                                                                              
  }
  return seen;
}

                                                                                              
function closeWhenOpen(r: Recording, starting: Promise<boolean> | null) {
  if (starting) void starting.then((ok) => { if (ok && rec !== r) r.stop(); });
}

export function cancelListening() {
  const r = rec;
  const starting = recStart;
  recStart = null;
  r?.stop();
  rec = null;
  if (r) closeWhenOpen(r, starting);
  interimStream?.cancel();
  interimStream = null;
  listeningSttCfg = null;
  clearInterim();
  prefetch = {};
  emit('state', 'idle');
}

export function isListening() {
  return !!rec;
}

                                                                            

let active: AbortController | null = null;

   
                                                                                                
                                                                                    
                                                                                              
                                                                                    
   
let lastBlocked: { ask: string; at: number } | null = null;
const EXPLAIN_WINDOW_MS = 30 * 60_000;

   
                                                                                         
                                                                                         
                                                                               
                                            
   






const superseded = new WeakSet<AbortController>();

                                                                                         
function supersede(): void {
  if (!active) return;
  superseded.add(active);
  active.abort();
  active = null;
  stopSpeaking();
  emit('ink', { kind: 'clear' });
}

                                                                            
export function settledTranscript(result: SttFinal | SttChunk): string {
  if (result.kind !== 'final') throw new Error('an interim transcription cannot become a model question');
  return result.text.trim();
}

   
                                                                                                 
                                                                                      
                                                                                              
                                                                                              
   
let chatClosedAt: number | null = null;
let threadNow: string | null = null;

                                                                                                 
export function closeChat(): void {
  chatClosedAt = Date.now();
  threadNow = null;
}

                                                                         
export function openThread(): string | null {
  return threadNow;
}

   
                                                                                               
                                                                                   
   
export function cancel(opts: { keepInk?: boolean } = {}) {
  active?.abort();
  active = null;
                                                                                            
  hushVolunteered(60_000);
  interimStream?.cancel();
  interimStream = null;
  listeningSttCfg = null;
  clearInterim();
  stopSpeaking();
                                                                                             
                                                                                      
  stopLoops();
  if (!opts.keepInk) emit('ink', { kind: 'clear' });
  emit('state', 'idle');
}

export function busy() {
  return !!active || !!rec;
}

export type TurnInput = {
  kind: 'voice' | 'typed' | 'woken';
  text?: string;
  signal?: AbortSignal;
                                                           
  wokenBy?: string;
                                                                        
  planRun?: boolean;
                                                                                                   
  role?: 'chat' | 'fast' | 'vision';
                                                                                                 
                                                                                                    
                                                                                                 
  attachments?: Attachment[];
                                                                                               
                                                                                            
                             
  marked?: { points: [number, number][]; box: { x: number; y: number; w: number; h: number }; monitor: number | null };
                                                                                          
                                                                                             
                                                                  
  suggested?: boolean;
                                                                                                 
                                                                                          
                                                                                         
                                                                                                
                                                                                                
  about?: About;
};

                                                                               
export function selectAttachments(attachments: NonNullable<TurnInput['attachments']>) {
  const files = attachments.slice(0, MAX_FILES);
                                                                                                 
                                    
  const images = files.filter((f) => isSendableImage(f.mime) && f.b64.length > 0);
  const others = files.filter((f) => !images.includes(f));
  const sentImages = images.slice(0, 4);
  const omittedImages = images.slice(4);
  const beyondLimit = attachments.slice(MAX_FILES);
  const names = (items: typeof files) => items.map((f) => JSON.stringify(f.name.replace(/[\r\n]/g, ' ').slice(0, 120))).join(', ');
  const notice = [
    omittedImages.length ? `Images not sent to the model (four-image limit): ${names(omittedImages)}.` : '',
    beyondLimit.length ? `Files not sent to the model (ten-file limit): ${names(beyondLimit)}.` : '',
  ].filter((s) => s !== '').join(' ');
  return { files, sentImages, omittedImages, beyondLimit, others, notice };
}

   
                                                                                           
                                                                                                 
   
type StrokeCommands = {
  captureWithStroke?: (points: [number, number][], monitor?: number | null) => Promise<Shot>;
  textUnder?: (points: [number, number][], budgetMs?: number) => Promise<string[]>;
};

const strokeApi = ipc as unknown as StrokeCommands;

                                                                                           
export function mergeStrokeShot(plain: ShotsOutcome, marked: Shot | null): ShotsOutcome & { inImage: boolean } {
  if (!marked?.jpeg_b64) return { ...plain, inImage: false };
  const others = plain.shots.filter((s) => !(s.kind === 'monitor' && s.monitor.id === marked.monitor.id));
  return { shots: [marked, ...others], inImage: true };
}

export function screenImageParts(shots: Shot[]): Part[] {
  return shots.slice(0, 3).map((s) => ({ type: 'image', mime: 'image/jpeg', data: s.jpeg_b64 }));
}

                                                                                              
export function selectFollowUps(dirs: Directive[]): { chips: string[]; dropped: Record<string, number> } {
  const chips: string[] = [];
  const dropped: Record<string, number> = {};
  const seen = new Set<string>();
  const reject = (reason: string) => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
  for (const d of dirs) {
    if (d.type !== 'next') continue;
    const checked = validateNext(d.text);
    if (checked.text === undefined) { reject(checked.reason ?? 'invalid'); continue; }
    const key = checked.text.toLowerCase();
    if (seen.has(key)) { reject('duplicate'); continue; }
    seen.add(key);
    if (chips.length >= 3) { reject('limit'); continue; }
    chips.push(checked.text);
  }
  return { chips, dropped };
}

type ForegroundResult = Awaited<ReturnType<typeof ipc.foregroundText>>;
export type ForegroundTurnRead = { result: ForegroundResult; budgetMs: number };
let foregroundInFlight = false;

                                                                                                
export function shouldReadForeground(question: string, ocr: string[]): boolean {
  const q = question.trim().toLowerCase();
  if (/\b(where (?:is|are|can i find)|where's|which (?:button|icon)|what is this (?:button|icon)|circle|point (?:at|to)|highlight|click|tap)\b/i.test(q)) return false;
  if (/\b(?:attached|attachment|uploaded)\b/.test(q) && !/\b(?:open|foreground)\b/.test(q)) return false;
  if (!/\b(summari[sz]e|summary|read|quote|find|search|clause|paragraph|article|document|page|text|section|what does .+ (?:say|mean))\b/i.test(q)) return false;
  if (/\b(?:summari[sz]e|summary|read (?:the )?(?:whole|entire|full))\b/.test(q)) return true;
  const quoted = [...question.matchAll(/"([^"]{3,})"|'([^']{3,})'/g)].map((m) => (m[1] ?? m[2]).toLowerCase().replace(/\s+/g, ' ').trim());
  if (quoted.length && quoted.every((phrase) => ocr.some((line) => line.toLowerCase().replace(/\s+/g, ' ').includes(phrase)))) return false;
  const named = q.match(/\b(?:find|quote|search for)\s+(.+?)(?=\s+(?:in|on)\s+(?:the\s+)?(?:page|document|text|screen)\b|[?.!]|$)/)?.[1]?.trim();
  if (named && ocr.some((line) => line.toLowerCase().replace(/\s+/g, ' ').includes(named))) return false;
  return true;
}

   
                                                                    
  
                                                                                              
                                                                                            
                                                                                                
                                                                                                
                                                                                            
            
  
                                                                                                 
                                                                                     
  
                                                                                          
                                                                                            
   
export function minimiseUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  if (/^about:/i.test(s)) return s.slice(0, 120);
  if (/^file:/i.test(s)) {
    let tail = s.replace(/^file:\/*/i, '');
    try { tail = decodeURIComponent(tail); } catch {                                             }
    const name = tail.split(/[/\\]/).filter(Boolean).pop() ?? '';
    return name ? `file:///${name.slice(0, 120)}` : null;
  }
  const m = /^(https?):\/\/([^/?#]*)([^?#]*)/i.exec(s);
  if (!m) return null;
                                                                                         
                                                                           
  const host = (m[2].split('@').pop() ?? '').toLowerCase();
  if (!host) return null;
  const path = m[3] ?? '';
  return `${m[1].toLowerCase()}://${host}${path}`.slice(0, 500);
}

   
                                                                                                                                                                                                                                                                                                                                                                                                          
   














export function looksLikeAddressBarRead(r: Pick<ForegroundResult, 'url' | 'text' | 'chars'>): boolean {
  const url = (r.url ?? '').trim();
  const text = r.text.trim();
  if (!url || !text) return false;
  if (r.chars > 2_100) return false;
  const bare = (s: string) => s.replace(/^[a-z]+:\/*/i, '').replace(/\/+$/, '').toLowerCase();
  const u = bare(url);
  const t = bare(text);
  if (!u || !t) return false;
  return u === t || u.startsWith(t) || t.startsWith(u);
}

   
                                                                                                
  
                                                                                                 
                                                                                                 
                                                                                
   
function cutTail(s: string): string {
  const para = s.lastIndexOf('\n\n');
  if (para > s.length * 0.4) return s.slice(0, para);
  const stop = Math.max(s.lastIndexOf('. '), s.lastIndexOf('.\n'), s.lastIndexOf('! '), s.lastIndexOf('? '));
  if (stop > s.length * 0.4) return s.slice(0, stop + 1);
  const space = s.lastIndexOf(' ');
  return space > s.length * 0.4 ? s.slice(0, space) : s;
}

                                                                                        
function cutHead(s: string): string {
  const para = s.indexOf('\n\n');
  if (para >= 0 && para < s.length * 0.6) return s.slice(para + 2);
  const stop = Math.min(...[s.indexOf('. '), s.indexOf('.\n'), s.indexOf('! '), s.indexOf('? ')].filter((i) => i >= 0).concat([Infinity]));
  if (stop !== Infinity && stop < s.length * 0.6) return s.slice(stop + 2);
  const space = s.indexOf(' ');
  return space >= 0 && space < s.length * 0.6 ? s.slice(space + 1) : s;
}

   
                                                                                             
  
                                                                                               
                                                                                                 
                                                                                                
                                                                                               
                                                                                              
                                                                              
  
                                                                                               
                                                               
   
export function windowText(text: string, limit: number): { text: string; omitted: number } {
  const cp = Array.from(text);
  if (limit <= 0 || cp.length <= limit) return { text, omitted: 0 };
  const headWant = Math.max(1, Math.floor(limit * 0.75));
  const tailWant = Math.max(0, limit - headWant);
  const head = cutTail(cp.slice(0, headWant).join(''));
  const tail = tailWant > 0 ? cutHead(cp.slice(cp.length - tailWant).join('')) : '';
  const kept = Array.from(head).length + Array.from(tail).length;
  const omitted = Math.max(0, cp.length - kept);
  if (omitted === 0) return { text, omitted: 0 };
  const marker = `\n\n[... ${omitted.toLocaleString('en-US')} characters omitted from the middle of this document ...]\n\n`;
  return { text: tail ? head + marker + tail : head + marker, omitted };
}

   
                                                       
  
                                                                                                 
                                                                                                
                                                                                             
                                                                                                
                                                              
  
                                                                                                 
                                     
   
const FOREGROUND_SHOWN: Record<TurnInput['kind'], number> = { voice: 12_000, woken: 12_000, typed: 24_000 };

                                                                                            
export async function readForegroundForTurn(
  question: string,
  ocr: string[],
  kind: TurnInput['kind'],
  read: typeof ipc.foregroundText,
): Promise<ForegroundTurnRead | null> {
  if (!shouldReadForeground(question, ocr)) return null;
                                                                                                 
                                                                                                  
                                                                                                  
                                                                                              
  const maxChars = 60_000;
                                                                                                                                                   



  const budgetMs = Math.min(5_000, Math.max(100, kind === 'typed' ? 1_200 : 700));
  const failed = (detail: string): ForegroundResult => ({ kind: 'none', title: '', process: '', text: '', chars: 0, truncated: false, ms: budgetMs, detail });
  if (foregroundInFlight) return { result: failed('previous foreground read is still running'), budgetMs };
  foregroundInFlight = true;
  const pending = Promise.resolve().then(() => read(maxChars, budgetMs)).finally(() => { foregroundInFlight = false; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      pending,
      new Promise<ForegroundResult>((resolve) => { timer = setTimeout(() => resolve(failed('turn deadline elapsed before text reading finished')), budgetMs + 100); }),
    ]);
    return { result: shapeForegroundRead(raw, kind), budgetMs };
  } catch {
    return { result: failed('foreground text command failed'), budgetMs };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

   
                                                                     
  
                                                                                                 
                                                                                                  
                                                                                                  
                                                                                               
   
export function shapeForegroundRead(raw: ForegroundResult, kind: TurnInput['kind']): ForegroundResult {
  if (looksLikeAddressBarRead(raw)) {
    return {
      ...raw,
      kind: 'none',
      text: '',
      chars: 0,
      url: minimiseUrl(raw.url),
      truncated: false,
                                                                                                
                                                                                                 
      detail: 'the accessibility tree returned the address bar rather than the page, so this read was discarded',
    };
  }
  const total = raw.total_chars ?? (raw.text ? Array.from(raw.text).length : 0);
  const limit = raw.kind === 'field' ? 2_000 : FOREGROUND_SHOWN[kind];
  const { text, omitted } = windowText(raw.text, limit);
  return {
    ...raw,
    url: minimiseUrl(raw.url),
    text,
    chars: Array.from(text).length,
                                                                                                 
                                                                                                
                     
    total_chars: raw.truncated && !raw.total_chars ? null : total,
    truncated: raw.truncated || omitted > 0,
  };
}

type QuietSnapshot = Awaited<ReturnType<typeof ipc.quietState>>;
const QUIET_REASONS = new Set([
  'focus-assist', 'presentation', 'fullscreen-exclusive',
  'screen-locked', 'store-app-fullscreen', 'busy',
]);

                                                                                             
export function holdsVolunteeredSpeech(state: QuietSnapshot | null): boolean {
  return state?.reasons?.some((reason) => QUIET_REASONS.has(reason)) ?? false;
}

export function maySpeak(kind: 'direct' | 'volunteered', state: QuietSnapshot | null): boolean {
  return kind === 'direct' || !holdsVolunteeredSpeech(state);
}

                                                                                         
export class QuietAnnouncementQueue {
  private pending = new Map<string, string>();
  private overflow = 0;
  private reading: { state: QuietSnapshot; at: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private draining = false;

  constructor(
    private read: () => Promise<QuietSnapshot>,
    private deliver: (text: string) => Promise<void>,
    private now: () => number = Date.now,
    private notice: (count: number) => void = () => {},
                                                                                               
                                                                                   
    private conversing: () => boolean = () => false,
  ) {}

  pendingCount(): number { return this.pending.size + this.overflow; }

  async afterSpeechAttempt(spoken: boolean, id: string, text: string): Promise<void> {
    if (!spoken) await this.offer(id, text);
  }

  async offer(id: string, text: string): Promise<void> {
    if (!text.trim()) return;
    if (this.pending.has(id)) return;
    if (this.pending.size < 64) this.pending.set(id, text.slice(0, 300));
    else {
      this.overflow++;
      this.notice(this.overflow);
    }
    await this.flush(false);
  }

                                                                                                   
  async nextTurn(): Promise<void> { await this.flush(true); }

                                                                             
  async recheck(): Promise<void> { await this.flush(false); }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(ms: number): void {
    if (this.timer !== null || this.pendingCount() === 0) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.recheck();
    }, Math.max(100, Math.min(5_000, ms)));
  }

  private async snapshot(): Promise<QuietSnapshot | null> {
    const cached = this.reading;
    if (cached && this.now() - cached.at < Math.max(0, cached.state.fullscreen_staleness_ms)) return cached.state;
    try {
      const state = await this.read();
      this.reading = { state, at: this.now() };
      return state;
    } catch {
      this.reading = null;
      return null;
    }
  }

  private async flush(afterDirectTurn: boolean): Promise<void> {
    if (this.draining || this.pendingCount() === 0) return;
    this.draining = true;
    try {
      if (!afterDirectTurn) {
        if (this.conversing()) {
          this.schedule(1_800);
          return;
        }
        const state = await this.snapshot();
        if (!maySpeak('volunteered', state)) {
          this.schedule(state?.fullscreen_staleness_ms ?? 1_800);
          return;
        }
      }
      this.dispose();
      let sent = 0;
      for (const [id, text] of this.pending) {
        if (sent === 3) break;
        try { await this.deliver(text); } catch { this.schedule(1_800); return; }
        this.pending.delete(id);
        sent++;
      }
      if (this.pending.size === 0 && this.overflow > 0) {
        const count = this.overflow;
        try { await this.deliver(`${count} more background tasks finished while announcements were held. Open Tasks for their details.`); }
        catch { this.schedule(1_800); return; }
        this.overflow = 0;
      }
      if (this.pendingCount() > 0) this.schedule(100);
    } finally {
      this.draining = false;
      if (this.pendingCount() > 0 && this.timer === null) this.schedule(100);
    }
  }
}

const heldAnnouncements = new QuietAnnouncementQueue(
  () => ipc.quietState(),
  async (text) => {
    emit('caption', text);
    await say(text, {
      speak: store.read('voice.speak', true),
      voice: store.read('voice.voice', 'system:default'),
      rate: store.read('voice.rate', 0),
      volume: store.read('voice.volume', 1),
      captions: store.read('voice.captions', false),
    });
  },
  Date.now,
  (count) => emit('caption', `${count} additional task announcements are held. Open Tasks for details.`),
  () => conversationBusy(),
);

                                                                                                  
                                                                     
setTalkBusy(busy);

                                                                 
let volunteeredSeq = 0;
export function volunteerAnnouncement(id: string | null, text: string): Promise<void> {
  return heldAnnouncements.offer(id ?? `volunteered-${++volunteeredSeq}`, text);
}

                                                                                        
export function rememberVolunteeredResult(spoken: boolean, id: string | null, text: string): Promise<void> {
  return heldAnnouncements.afterSpeechAttempt(spoken, id ?? `volunteered-${++volunteeredSeq}`, text);
}

export async function runTurn(input: TurnInput): Promise<TurnResult> {
                                                                  
  supersede();
  const ctrl = new AbortController();
  active = ctrl;
                                                                                    
                                                                                     
  if (planTimer != null) { window.clearTimeout(planTimer); planTimer = null; }
  if (!input.planRun) endPlan();
                                                                                               
  hushVolunteered(0);
                                                                                            
                                                                                          
  const gone = () => superseded.has(ctrl);
  const emit = <K extends keyof Events>(ev: K, ...args: Parameters<Events[K]>): void => {
    if (!gone()) emitAll(ev, ...args);
  };
  const signal = input.signal ? anySignal([input.signal, ctrl.signal]) : ctrl.signal;
  const id = history.newId();
  const t: Timings = {};
  const tUp = performance.now();
  const dirs: Directive[] = [];
  const chipRejected: Record<string, number> = {};
  const actions: ActionOutcome[] = [];
                                                                                             
                                                                   
  inkDrawn = 0;
  inkDropped = [];
  sheetLayout = null;
  cardNodes.clear();
  heldCardCallouts = [];
  guideTarget = null;
  let answer = '';
  let attachmentNotice = '';
                                                                                               
                                                                                
                                                                                                 
  let visual = null as VisualRun | null;
                                                                                               
  let turnOver = false;
                                                                                                    
  let answerSaid: () => void = () => {};
  let providerId = '';
  let modelId = '';
  let routeNote: string | undefined;
  let routeNoteNoAnswer: string | undefined;
  let moved: TurnResult['moved'];
                                                                                                  
  let settledQuestion = '';
  let threadFor: string | null = null;

  try {
                                
    let question = (input.text ?? '').trim();
    if (input.kind === 'voice') {
      const r = rec;
      rec = null;
      const starting = recStart;
      recStart = null;
      const stream = interimStream;
      interimStream = null;
      const sttCfg = listeningSttCfg ?? sttCfgNow();
      listeningSttCfg = null;
      if (!r) { stream?.cancel(); throw new Error('Nothing was recorded.'); }
                                                                                              
                                                                                             
                                                                                                
                                                                     
      if (starting) {
        const opened = await Promise.race([starting, new Promise<null>((res) => window.setTimeout(() => res(null), 2000))]);
        if (opened === false) { stream?.cancel(); throw micOpenError ?? new MicError('Listening did not start.'); }
        if (opened === null) {
          stream?.cancel();
          closeWhenOpen(r, starting);
          emit('state', 'idle');
          throw new QuietError('The microphone was still opening when you let go. Hold the key a moment longer.');
        }
      }
      t.spoke = Math.round(performance.now() - listenStart);
      const samples = r.stop();

                                                                                           
                                                                                          
                                                                                             
                                                                                
      const longEnough = t.spoke >= 1500;
      if (r.frames === 0 && longEnough) {
        stream?.cancel();
        micDeadStreak++;
        const first = micDeadStreak === 1;
        emit('state', 'error', MIC_DEAD_MESSAGE);
        throw new DeadMicError(first ? MIC_DEAD_MESSAGE : `${MIC_DEAD_MESSAGE} This is the ${micDeadStreak === 2 ? 'second' : `${micDeadStreak}th`} time in a row.`);
      }
      if (r.frames > 0) micDeadStreak = 0;

      if (samples.length < 16000 * 0.35) {
        stream?.cancel();
        emit('state', 'idle');
        throw new QuietError('I did not catch that.');
      }
      emit('state', 'thinking', 'Reading what you said');
      let final: SttFinal;
      if (stream) final = await stream.finish(samples, stream.confirmed);
      else {
        const plain = await transcribe(samples, sttCfg);
        final = { kind: 'final', ...plain, passes: 0, confirmedWhileSpeaking: '' };
      }
      t.stt = Math.round(final.ms);
      if (voiceWarmWaits) {
        voiceWarmWaits = false;
        void warmForAnswer(store.read('voice.voice', ''));
      }
      question = settledTranscript(final);
      if (!question || isJunk(question)) {
        emit('state', 'idle');
        throw new QuietError('I did not catch that.');
      }
    }
    if (!question) throw new QuietError('Nothing to ask.');
                                                                                                 
                                                                                                  
    asked = { text: question, kind: input.kind, at: Date.now() };
    emit('question', question);
    settledQuestion = question;
                                                                                             
    await heldAnnouncements.nextTurn();
    if (signal.aborted) throw abortErr();

                                                                                                  
                                                                                
    if (isJankReport(question)) {
      const trace = (globalThis as { wrenFlightTrace?: () => string }).wrenFlightTrace?.();
      let said: string;
      try {
        await ipc.flightSave(`operator said: ${question}`, trace);
        said = 'Saved the last minute of what I showed, so it can be looked at and fixed.';
      } catch (e) {
        said = `I could not save that recording: ${String((e as Error)?.message ?? e).slice(0, 120)}`;
      }
      emit('partial', said);
      const result: TurnResult = { id, answer: said, directives: [], followUps: [], provider: 'wren', model: 'local', timings: t, actions: [], threadId: id };
      if (active === ctrl) active = null;
      emit('state', 'idle');
      emit('done', result);
      return result;
    }

                          
                                                                                        
    const role: Job = input.role ?? (input.kind === 'voice' ? 'voice' : 'chat');
    const choice = pick(role) ?? pick('chat');
    if (!choice) throw new Error(noRouteMessage());
    providerId = choice.provider;
    modelId = choice.model;
    const prov = makeProvider(choice.provider);
    if (!prov) throw new Error(`${choice.provider} is not available.`);
    const coords = prov.def.coords ?? 'pixels';

                                                                                             
                                                                                             
                                                                                             
                                                                           
    const wantedId = store.read<string>(`models.${role}.provider`, '') || store.read<string>('models.chat.provider', '');
    if (choice.moved) {
                                                                                              
                                                                                                
      routeNote = choice.moved.sentence;
      moved = { from: choice.moved.from, to: choice.moved.to, reason: choice.moved.reason };
      emit('state', 'thinking', routeNote);
    } else if (wantedId && wantedId !== choice.provider) {
      const why = cachedHealth(wantedId);
      const wantedName = defById(wantedId)?.label ?? wantedId;
      const because = why?.detail ? ` ${why.detail.replace(/\s*$/, '').replace(/([^.!?])$/, '$1.')}` : '';
      routeNote = `${wantedName} is not answering right now.${because} So this answer is from ${choice.def.label}.`;
      emit('state', 'thinking', routeNote);
    }
                                                                                                
                                                                             
    countTurn(choice.provider);

                                                                                                 
                                                                                                   
                                                              
    let narrate: ((v: VisualRun) => void) | null = null;
    const startVisual = (brief: string, early: boolean, summary: string | null, said: string): VisualRun => {
      const hand = drawingHandRoute(choice, prov);
      const handCtrl = new AbortController();
      const feed = new ScriptFeed();
      const at = performance.now();
      t.visualStart = Math.round(at - tUp);
      const so = summary ? `So far in this conversation: ${summary}\n` : '';
                                                                                            
                                                                                         
      const pick = 'First choose the form by the rules: numbers to show are a chart ([CHART] on the first line, or a 3D scene when it asks for 3D), a physical thing or process is a 3D scene ([SCENE3D] on the first line), an abstract flow is the card.';
      const text = early
        ? `Question: ${question}\n${so}${said ? `Wren's last answer: ${said}\n` : ''}Wren is answering in a sentence or two at the same time and has said nothing yet, so the drawing carries the explanation.\nDraw: ${brief}\n${pick}`
        : `Question: ${question}\n${so}Wren said: ${said}\nDraw: ${brief}\n${pick}`;
      const v: VisualRun = { brief, early, at, feed, stop: () => handCtrl.abort(), drawn: null, record: null, plan: PLAN_ROUTES.has(hand.prov.def.id) };
                                                                                      
                                                                                               
                                                                                              
                                   
      const spareMs = early ? HAND_SPARE_MS : HAND_SPARE_LATE_MS;
                                                                                                
                                                                                                  
                                                             
      let scene: boolean | null = null;
      let head = '';
                                                                                      
                                                                                             
      let chart: string | null = null;
      let chartShown = false;
                                                                                                          
      const showChart = (): boolean => {
        if (chartShown || chart === null) return chartShown;
        chartShown = true;
        const spec = chartSpec(chart);
        if (!spec) {
          errlog.fail({ kind: 'turn', what: `drawing hand wrote a chart that did not validate: ${chartWhyNot(chart)}`, reason: chart.slice(0, 300), provider: hand.prov.def.id, model: hand.model });
          return false;
        }
        v.chart = spec;
        v.source = JSON.stringify(spec);
        emit('chart', { kind: 'show', id: `chart-${id}-${Math.round(at)}`, spec, title: chartTitle(spec) });
        return true;
      };
      const sceneId = `scene-${id}-${Math.round(at)}`;
      const route = (chunk: string) => {
        v.wroteAt = performance.now();
        if (chart !== null) {
          if (chart.length < 60_000) chart += chunk;
                                                                                   
                                                                     
          if (!chartShown && readChartReply(chart).done) showChart();
          return;
        }
        if (scene === null) {
          head += chunk;
          const form = choseChart(head);
          if (form === null) return;
          if (form) {
            chart = head.slice(head.indexOf(CHART_MARK) + CHART_MARK.length);
            return;
          }
          scene = choseScene(head);
          if (scene === null) return;
          if (!scene) {
            feed.push(head);
            return;
          }
          v.scene = true;
          emit('scene', { kind: 'start', id: sceneId });
          const rest = head.slice(head.indexOf(SCENE_MARK) + SCENE_MARK.length);
          if (rest.trim()) emit('scene', { kind: 'chunk', id: sceneId, text: rest });
          v.source = rest;
          return;
        }
        if (scene) {
          emit('scene', { kind: 'chunk', id: sceneId, text: chunk });
          if ((v.source ?? '').length < 40_000) v.source = (v.source ?? '') + chunk;
        } else feed.push(chunk);
      };
      const handChoice: Choice = { provider: hand.prov.def.id, model: hand.model, effort: hand.effort, def: hand.prov.def };
      const ran = runHand(
        (effort, sig, onText, timing) =>
          streamOnPlans(
            handChoice,
            hand.prov,
            {
              model: hand.model,
              system: drawingHandPrompt(),
              messages: [{ role: 'user', content: [{ type: 'text', text }] }],
              signal: sig,
              effort,
                                                                                              
              timing,
                                                                                          
                                                                      
              maxTokens: 4000,
                                                                                     
                                                                                              
                                                                                                
              thinking: 'off',
                                                                                              
                                                                                    
                                                                                              
              ...(hand.speed ? { speed: hand.speed } : {}),
                                                                                     
                                                                                  
              fresh: true,
                                                                                              
                                                                      
              live: true,
                                                                                           
              noSearch: true,
            },
            onText,
            (to, why) => errlog.fail({ kind: 'turn', what: `drawing hand moved to ${to.provider} because a plan is used up`, reason: why, provider: hand.prov.def.id, model: hand.model }),
          ).then((r) => r.res),
        {
          effort: hand.effort,
          spare: hand.spare,
          spareMs,
          signal: anySignal([signal, handCtrl.signal]),
          model: hand.model,
          at,
          onSpare: () => errlog.fail({ kind: 'turn', what: `drawing hand wrote nothing in ${spareMs} ms, so a second one started at ${hand.spare} effort`, reason: 'hand-spare', provider: hand.prov.def.id, model: hand.model }),
        },
        (chunk) => route(chunk),
      );
      feed.settle(
        ran.then((r) => {
          v.record = r.record;
          if (chart !== null) {
                                                                                                    
                                                                                                   
                                               
            showChart();
            return '';
          }
          if (scene) {
            emit('scene', { kind: 'end', id: sceneId });
                                                                           
            return '';
          }
          v.source = r.result.text;
          return r.result.text;
        }, (e) => {
                                                                                                
                                                                                                
                             
          if (scene) emit('scene', { kind: 'end', id: sceneId });
          throw e;
        }),
      );
      if (narrate) narrate(v);
      return v;
    };

                                                                                                                                             


    const convoP: Promise<history.Conversation> = input.kind === 'woken'
      ? history.thread({ maxTurns: THREAD_MAX_TURNS, maxChars: THREAD_MAX_CHARS, idleMs: THREAD_IDLE_MS }).then((thread) => ({ thread, resumed: null }))
      : history.conversation(question, { maxTurns: THREAD_MAX_TURNS, maxChars: THREAD_MAX_CHARS, idleMs: THREAD_IDLE_MS, withinMs: THREAD_RESUME_MS, closedAt: chatClosedAt ?? undefined });
                                                                                    
    convoP.catch(() => {});
    const earlyCard = input.kind !== 'woken' && !guide && !input.about && wantsEarlyCard(question);
    if (earlyCard) {
      void convoP.then(
        (c) => {
          if (turnOver || visual || gone()) return;
          const last = c.thread.turns[c.thread.turns.length - 1];
          visual = startVisual(question, true, c.thread.summary ?? localThreadSummary(c.thread.turns), last ? last.a.slice(0, 400) : '');
        },
        () => {},
      );
    }

                                
    const about = input.about ?? null;
    emit('state', 'thinking', about ? 'Thinking' : 'Looking at your screen');
    const tCap = performance.now();
    const stroke = input.marked;
    const hasStroke = !!stroke && stroke.points.length > 1;

                                                                                            
                                            
                                                                                            
                                                                                         
                                                                                        
                                                                                      
                                                               
                                                                                              
                                                                                    
                                                                                
    const plainShots: Promise<ShotsOutcome> = about ? Promise.resolve({ shots: [] }) : prefetch.shots ?? takeScreens();
    const shotsPromise = hasStroke && typeof strokeApi.captureWithStroke === 'function'
      ? Promise.all([
          plainShots,
          Promise.race([
            strokeApi.captureWithStroke(stroke!.points, stroke!.monitor).catch(() => null),
            new Promise<null>((r) => window.setTimeout(() => r(null), 900)),
          ]),
        ]).then(([plain, marked]) => mergeStrokeShot(plain, marked))
      : plainShots.then((plain) => mergeStrokeShot(plain, null));

    const wordsPromise =
      hasStroke && typeof strokeApi.textUnder === 'function'
        ? Promise.race([
            strokeApi.textUnder(stroke!.points, 700).catch(() => [] as string[]),
            new Promise<string[]>((r) => window.setTimeout(() => r([]), 900)),
          ])
        : Promise.resolve([] as string[]);

    const smartPromise: Promise<SmartContext | null> = about ? Promise.resolve(null) : prefetch.smart ?? ipc.smartContext().catch(() => null);
    const foregroundPromise = about
      ? Promise.resolve(null)
      : smartPromise.then((context) => readForegroundForTurn(question, context?.ocr?.map((line) => line.t) ?? [], input.kind, ipc.foregroundText));
    const [shotPack, markedWords, smart, foreground, clip, mem, sess, taskList, learnedLines] = await Promise.all([
      shotsPromise.catch((e) => ({ shots: [] as Shot[], inImage: false, failed: String((e as Error)?.message ?? e).slice(0, 300) })),
      wordsPromise.catch(() => [] as string[]),
      smartPromise,
      foregroundPromise,
      prefetch.clip ?? Promise.resolve(null),
      memory.lines(),
                                                                                               
                                                                                             
                                                                                            
                                                                  
      sessionsForTurn(question).catch(() => [] as Session[]),
      Promise.resolve(tasks.list()),
                                                                                              
      profile.forTurnParts(question, input.kind === 'voice' ? 'voice' : 'typed').catch(() => ({ style: [] as string[], about: [] as string[] })),
    ]);
    const shots = shotPack.shots;
    prefetch = {};
                                                                                                
                                                                                                
                                                            
    if (shotPack.failed) {
      throw new Error(`I could not see your screen, so I have not asked anything about it: ${shotPack.failed}`);
    }
    t.capture = Math.round(performance.now() - tCap);
    t.smart = smart?.ms ? Math.round(smart.ms) : undefined;

                                                                                             
                                                                         
    const markedBox = hasStroke ? physicalRectToModel(stroke!.box, shots, coords, stroke!.monitor) : null;
    const refs = buildRefs(shots, smart, coords, {
      cursor: smart?.cursor ?? null,
                                                                                                 
                                                                                         
                                                                         
      marked: hasStroke ? { ...stroke!.box, monitor: stroke!.monitor } : null,
    });
    if (markedBox) {
      for (const r of refs) if (insideMarked(r, markedBox)) r.marked = true;
    }
    if (signal.aborted) throw abortErr();

                         
    const tP = performance.now();
                                                                              
    const voiceOn = input.kind === 'voice' ? store.read('voice.speak', true) : store.read('voice.speakTyped', false);
    const system = systemPrompt({
      userName: store.read('userName', '') || undefined,
      voice: voiceOn,
      coords,
      memory: mem,
    });
                                                                                                                                                                                                                                                                                                                     








    const convo = await convoP;
    const carried = convo.thread;
    threadNow = carried.id ?? id;
    threadFor = threadNow;
    if (convo.resumed) {
                                                                                            
                                   
      void ipc.logNote('turn', `returned to an earlier conversation: follow-up=${convo.resumed.shape}; shared=${convo.resumed.shared.join(',')}; score=${convo.resumed.score.toFixed(2)}; ${providerId} ${modelId}`).catch(() => {});
                                                                                       
                                         
      emit('thread', { id: threadNow, resumed: true, summary: noteSummary(carried.summary ?? localThreadSummary(carried.turns)) });
    }
    const threadSummary = carried.summary ?? localThreadSummary(carried.turns);
                                                                                       
                                                                                           
                                                                                              
                                                                                    
                                                                                                    
    const knowApp = store.read('smartContext.activeWindow', true);
    const ctxText = turnContext({
      now: localNow(),
      shots,
      smart,
      window: knowApp ? smart?.window : undefined,
      knowApp,
      coords,
      refs,
      sessions: sess,
      tasks: taskList.map((x) => ({ id: x.id, title: x.title, status: x.status })),
      reminders: [],
      clipboard: clip,
      guide: guideState(),
      wokenBy: input.wokenBy,
      marked: markedBox ? { box: markedBox, words: markedWords, inImage: shotPack.inImage } : null,
      foreground,
      thread: carried.turns.length ? { summary: threadSummary, turns: carried.turns.map((x) => ({ q: x.q, at: x.at, app: x.app })) } : null,
    });
    const parts: Part[] = [{ type: 'text', text: ctxText }];
                                                                                              
                                                                                                
                                                                                               
                                                                                        
    const prev = carried.turns[carried.turns.length - 1];
    if (prev?.shot && store.read('privacy.keepScreensInHistory', false) && Date.now() - prev.at < 10 * 60_000 && prev.app && prev.app === smart?.window?.process && BACK_REFERENCE.test(question)) {
      const b64 = await history.shotB64(prev);
      if (b64) {
        parts.push({ type: 'text', text: `<earlier_screen>The screen as it was at ${clockOf(prev.at)}, when they asked "${screenText(prev.q.slice(0, 120))}". The current screen follows it.</earlier_screen>` });
        parts.push({ type: 'image', mime: 'image/jpeg', data: b64 });
      }
    }
    parts.push(...screenImageParts(shots));

                                                                                               
                                                                                            
                               
    const { sentImages, others, notice } = selectAttachments(input.attachments ?? []);
    for (const f of sentImages) parts.push({ type: 'image', mime: f.mime.toLowerCase(), data: f.b64 });
    attachmentNotice = notice;
                                                                                                 
                                                                                              
                                                                                         
    if (others.length) parts.push({ type: 'text', text: attachmentsPrompt(others, screenText) });
    if (sentImages.length) {
      parts.push({ type: 'text', text: `<attached_images>${sentImages.map((f) => disarm(screenText(f.name))).join(', ')}</attached_images>` });
    }

                                                                                       
                                                                                               
    const reader = visionBackup(role);
    if (reader) {
      const imgs = parts.flatMap((p) => (p.type === 'image' ? [{ mime: p.mime, data: p.data }] : []));
      if (imgs.length) {
        let seen: string;
        try {
          seen = await readPictures(reader, imgs, question, signal);
        } catch (e) {
          if (signal.aborted) throw abortErr();
          throw new Error(`I could not read your screen: ${String((e as Error)?.message ?? e).slice(0, 300)}`);
        }
        for (let i = parts.length - 1; i >= 0; i--) if (parts[i].type === 'image') parts.splice(i, 1);
        parts.push({ type: 'text', text: `<screen_as_read>What the screen shows, read for you by another model:\n${screenText(seen)}</screen_as_read>` });
      }
    }
                                                                                        
    const learned = learnedBlock(learnedLines.about);
    if (learned) parts.push({ type: 'text', text: learned });
    if (about) parts.push({ type: 'text', text: aboutBlock(about) });
    parts.push({ type: 'text', text: question });
                                                                                          
                                                                  
    if (input.suggested && question === EXPLAIN_CHIP && lastBlocked && Date.now() - lastBlocked.at < EXPLAIN_WINDOW_MS) {
      parts.push({ type: 'text', text: explainBlock(lastBlocked.ask) });
    }
                                                                                    
    const style = answerStyleBlock(learnedLines.style);
    if (style) parts.push({ type: 'text', text: style });
                                                                                                                                                  




    if (!guideState() && !input.wokenBy) parts.push({ type: 'text', text: answerTrailer() });
    if (earlyCard) parts.push({ type: 'text', text: earlyCardNote() });
    const messages: Msg[] = [];
    for (const h of carried.turns) {
      messages.push({ role: 'user', content: [{ type: 'text', text: h.q }] });
      messages.push({ role: 'assistant', content: [{ type: 'text', text: h.a }] });
    }
    messages.push({ role: 'user', content: parts });
    t.prompt = Math.round(performance.now() - tP);

                                                      
    const voiceCfg: VoiceCfg = {
      speak: voiceOn,
      voice: store.read('voice.voice', 'system:default'),
      rate: store.read('voice.rate', 0),
      volume: store.read('voice.volume', 1),
      captions: store.read('voice.captions', false),
    };
                                                                                       
                                                                                                 
    const answerDone = new Promise<void>((r) => (answerSaid = r));
                                                                                                 
    let ownCard = false;
                                                                                                
    let ownCardDropped = 0;
    narrate = (v) => {
      v.drawn = narrateVisual(v, voiceCfg, shots, refs, coords, actions, (what, reason) => errlog.fail({ kind: 'turn', what, reason, provider: providerId, model: modelId }), {
        emit,
                                                                              
                                                                                                   
                                                                                                 
                                                                                               
        quiet: () => turnOver || gone() || signal.aborted,
        answerDone,
      });
    };
    if (visual && !visual.drawn) narrate(visual);
    let firstWordAt = 0;
                                                                                              
                                                                                   
    const dirWork: Promise<void>[] = [];
    let dirTail: Promise<void> = Promise.resolve();
    const speaker = new Speaker(
      voiceCfg,
      (d) => {
                                                                                                   
        dirTail = dirTail.then(() => (gone() ? undefined : fireDirective(d, shots, refs, coords, actions))).catch((e) => {
          errlog.fail({ kind: 'turn', what: `directive ${d.type} failed`, reason: String((e as Error)?.message ?? e).slice(0, 200) });
        });
        dirWork.push(dirTail);
      },
      (s) => {
        if (s === 'speaking' && !firstWordAt) {
          firstWordAt = performance.now();
          t.firstWord = Math.round(firstWordAt - tUp);
          emit('timings', { ...t });
        }
        emit('state', s === 'speaking' ? 'speaking' : 'idle');
      },
      (line) => emit('caption', line),
    );

    const ds = new DirectiveStream((seg) => {
      if (seg.type === 'text') {
        answer += seg.text;
        emit('partial', seg.text);
        speaker.text(seg.text);
      } else {
        const d = seg.dir;
                                                                                                 
                                                                                                  
                                                                   
        if (visual && (d.type === 'sheet' || d.type === 'sheetClose' || isSheetMark(d))) {
          ownCardDropped++;
          return;
        }
        if (d.type === 'sheet') ownCard = true;
        dirs.push(d);
        if (d.type === 'visual') {
                                                                                             
                                                                                         
                                                                                              
                                                                                                
                                                                                    
                                                                                                 
                                               
          const why = input.kind === 'woken' ? 'woken turn' : guide ? 'inside a walkthrough' : about ? 'the question is about the model on screen' : visual?.early ? 'the card was already started from the question' : visual ? 'second visual in one answer' : ownCard ? 'the answer drew its own card' : null;
          if (why) errlog.fail({ kind: 'turn', what: `visual refused: ${why}`, reason: why, provider: providerId, model: modelId });
                                                                                                                                                                                                                                                        







          else visual = startVisual(d.brief, false, threadSummary, stripDirectives(answer).slice(0, 600));
        }
        speaker.directive(d);
      }
    }, (tag, reason, raw) => {
                                                                                  
                                              
      if (reason === UNKNOWN_TAG) {
        errlog.fail({ kind: 'turn', what: 'cut an unknown tag from the words', reason: (raw ?? tag).slice(0, 80), provider: providerId, model: modelId });
        return;
      }
      errlog.fail({ kind: 'turn', what: `rejected ${tag} directive`, reason, provider: providerId, model: modelId });
      if (tag === 'next') chipRejected[reason] = (chipRejected[reason] ?? 0) + 1;
                                                                                              
                                                                                               
                                                                              
      else if (tag === 'graph' || tag === 'timeline') missed(`${tag} ${reason}`, '', reason);
      else if (tag !== 'act') missed(tag, reason);
    });

    emit('state', 'thinking', 'Thinking');
    const tStream = performance.now();
    let first = true;
    const answerOpts: StreamOpts = {
      model: choice.model,
      system,
      messages,
      signal,
      effort: choice.effort,
      maxTokens: store.read('answer.maxTokens', 1400),
                                                                                        
                                                                                                
      ...(answerThinking(input.kind, voiceOn) === 'off' ? { thinking: 'off' as const } : {}),
                                                                         
      ...(choice.speed ? { speed: choice.speed } : {}),
                                                                                                  
                                                                                                   
                                                                                      
                                                                                                   
      live: true,
                                                                                               
                                                                                             
                                                                               
      fresh: true,
    };
                                                                                                   
                                                                                      
    answerShapes.set(input.kind === 'voice' ? 'voice' : 'typed', { provider: choice.provider, opts: { ...answerOpts, messages: [], signal: undefined } });
                                                                                      
                                                                                               
                                                                                                
    const block: { why: string | null; to: Choice | null } = { why: null, to: null };
                                                                                                
                                                                            
    const ran = await streamOnPlans(
      choice,
      prov,
      answerOpts,
      (chunk) => {
                                                                                        
                                                            
        if (gone()) return;
        if (first) {
          first = false;
          t.firstToken = Math.round(performance.now() - tUp);
          emit('timings', { ...t });
        }
        ds.push(chunk);
      },
      (to, why) => {
        const out = / is signed out: /.test(why);
        errlog.fail({ kind: 'turn', what: `answer moved to ${to.provider} because a plan is ${out ? 'signed out' : 'used up'}`, reason: why, provider: providerId, model: modelId });
                                                                                             
                                                               
        if (out) {
          const from = defById(providerId)?.label ?? providerId;
                                                                                              
                                                                                             
                                                                         
          const fix = providerId === 'claude-plan' ? ' Sign it in again on Models, under Claude plan.' : providerId === 'chatgpt-plan' ? ' Sign it in again on Models, under ChatGPT plan.' : '';
          routeNote = `${from} is signed out, so this answer is from ${to.def.label}.${fix}`;
                                                                                          
                                                                           
          routeNoteNoAnswer = `${from} is signed out, and ${to.def.label} did not answer.${fix}`;
          moved = { from: providerId, to: to.provider, reason: 'signed out' };
          emit('state', 'thinking', routeNote);
        }
        providerId = to.provider;
        block.to = to;
      },
    ).catch((e) => {
                                                                            
      const why = signal.aborted ? null : blockedError(e);
      if (!why) throw e;
      block.why = why;
                                                                                          
      return { res: { text: '' } as StreamResult, choice: block.to ?? choice };
    });
    const res = ran.res;
    block.why ??= blockedStop(res.stop);
    ds.end();
    speaker.end();
    t.stream = Math.round(performance.now() - tStream);
    modelId = res.model ?? ran.choice.model;
    await speaker.done;
                                                                                  
                                                                                               
                                                                                            
    if (signal.aborted) throw abortErr();
                                                                                                
                                                                                                 
                  
    dirTail = dirTail
      .then(() => (gone() ? undefined : releaseCardCallouts()))
      .catch((e) => errlog.fail({ kind: 'turn', what: 'card callouts failed', reason: String((e as Error)?.message ?? e).slice(0, 200) }));
    dirWork.push(dirTail);
    if (speaker.fallbackReason) emit('state', 'speaking', `Voice fell back to the Windows voice: ${speaker.fallbackReason}`);

    answerSaid();
    if (ownCardDropped) errlog.fail({ kind: 'turn', what: 'the answer drew its own card beside the drawing hand', reason: `${ownCardDropped} sheet marks dropped`, provider: providerId, model: modelId });

    const card = visual;
    if (card) {
                                                                                            
                                                                                           
                                                                                         
      if (!card.drawn) narrate(card);
      const drawn = await card.drawn!;
      t.visual = drawn.scriptMs;
      t.visualDrawn = drawn.firstMarkMs;
      if (drawn.firstBoxMs != null) t.visualFirstBox = Math.round(card.at - tUp + drawn.firstBoxMs);
      emit('timings', { ...t });
      if (drawn.words) {
        answer += `\n\n${drawn.words}`;
        dirs.push(...drawn.dirs);
      }
    }

    let clean = stripDirectives(answer);
                                                                                             
                                                 
    const prose = clean;
                                                                                              
                                                                                               
                                                                                           
    if (dirWork.length) {
      await Promise.race([Promise.allSettled(dirWork), new Promise((r) => window.setTimeout(r, clean.trim() ? 1200 : 4000))]);
    }
                                                                                          
    if (signal.aborted) throw abortErr();
    const spoken = (a: ActionOutcome) => !!a.say && !!a.say.trim();
    if (!clean.trim()) {
                                                                                         
                                                                                            
                                                                                               
                                                                                           
      const said = actions.filter(spoken).map((a) => a.say).join(' ');
      if (said) {
        clean = said;
        emit('partial', said);
        await speakNow(said, voiceCfg, signal);
      }
    } else {
                                                                                       
        
                                                                                             
                                                                                              
                                                                                                 
                                                                                                
                                                                                                
                                                                                     
      const confirmable = (a: ActionOutcome) => CONFIRMED_ALOUD.has(a.name);
      const lines = actions.filter((a) => spoken(a) && (!a.ok || confirmable(a))).map((a) => a.say);
      const news = lines.filter((s) => !clean.includes(s)).join(' ');
      if (news) {
        clean = `${clean.replace(/\s*$/, '')}\n\n${news}`;
        emit('partial', `\n\n${news}`);
        await speakNow(news, voiceCfg, signal);
      }
    }

                                                                                                                                                                                                                                                                                   







    const claims = unbackedClaims(clean, dirs, { outcomes: actions.map((a) => ({ name: a.name, ok: a.ok })), drew: inkDrawn });
    if (claims.length) {
      const line = correctionLine(claims);
      clean = `${clean.replace(/\s*$/, '')}\n\n${line}`;
      emit('partial', `\n\n${line}`);
      emit('action', {
        name: 'correction',
        ok: false,
        say: line,
        detail: claims.map((c) => `claimed "${c.matched}" with no ${c.kind} directive`).join('; '),
      });
                                                                                    
      await speakNow(line, voiceCfg, signal);
                                                                                       
      errlog.fail({
        kind: 'turn',
        what: `the answer claimed an action it never took: ${claims.map((c) => c.kind).join(', ')}${inkDropped.length ? ` (points dropped: ${inkDropped.join(', ')})` : ''}`,
        reason: 'unbacked-claim',
        provider: providerId,
        model: modelId,
        stderr: claims.map((c) => `${c.kind}: "${c.matched}"`).join('\n'),
      });
    }

    if (attachmentNotice) {
      clean = `${clean.replace(/\s*$/, '')}\n\n${attachmentNotice}`;
      emit('partial', `\n\n${attachmentNotice}`);
      await speakNow(attachmentNotice, voiceCfg, signal);
    }

                                                                                          
                                                         
    if (block.why) {
      const lead = clean.trim() ? '\n\n' : '';
      clean = `${clean.replace(/\s*$/, '')}${lead}${BLOCKED_LINE}`;
      emit('partial', `${lead}${BLOCKED_LINE}`);
      await speakNow(BLOCKED_LINE, voiceCfg, signal);
    }

    t.total = Math.round(performance.now() - tUp);
    emit('timings', { ...t });

    const follow = selectFollowUps(dirs);
    const dropReasons = { ...chipRejected };
    for (const [reason, count] of Object.entries(follow.dropped)) dropReasons[reason] = (dropReasons[reason] ?? 0) + count;
    const dropped = Object.values(dropReasons).reduce((sum, count) => sum + count, 0);
    if (dropped) errlog.fail({ kind: 'turn', what: 'follow-up chip counts', reason: `accepted=${follow.chips.length}; dropped=${dropped}; ${Object.entries(dropReasons).map(([reason, count]) => `${reason}=${count}`).join(', ')}`, provider: providerId, model: modelId });
                                                                                                  
                                                        
    const keptVisual = history.keepVisual(
      card?.chart
        ? { kind: 'chart', v: 1, spec: card.chart }
        : card?.source
        ? card.scene
          ? { kind: 'scene3d', v: 1, lines: card.source.trimStart(), title: sceneTitle(card.source) || question.slice(0, 80) }
          : { kind: 'card', v: 1, script: card.source }
        : ownCard && ownCardScript(res.text)
          ? { kind: 'card', v: 1, script: ownCardScript(res.text) }
          : null,
    );
    const result: TurnResult = { id, answer: clean, directives: dirs, followUps: block.why ? [EXPLAIN_CHIP] : follow.chips, usage: res.usage, provider: providerId, model: modelId, timings: t, actions, plan: res.plan, routeNote, moved, ...(res.truncated ? { truncated: true, ...(res.stop === 'timeout' || res.stop === 'exit' ? { timedOut: true } : {}) } : {}), threadId: carried.id ?? id, ...(convo.resumed ? { resumed: true } : {}), ...(keptVisual.visual ? { visual: keptVisual.visual } : {}) };
    void history.append(
      {
        id,
        at: Date.now(),
        kind: input.kind,
        question,
        answer: clean,
        provider: providerId,
        model: modelId,
        timings: t as Record<string, number>,
        usage: res.usage,
        plan: res.plan,
                                                                                  
        ...(res.truncated ? { truncated: true, ...(res.stop === 'timeout' || res.stop === 'exit' ? { timedOut: true } : {}) } : {}),
        app: smart?.window?.process,
                                                                                            
                                                                             
        thread: [...dirs].reverse().find((d): d is Extract<Directive, { type: 'thread' }> => d.type === 'thread')?.text,
        threadId: carried.id ?? id,
                                                                                      
        ...(card?.record ? { hand: card.record } : {}),
                                                                   
                                                                                                 
                                                                                              
                                                                     
                                                                                                  
                                                                                                              
        ...keptVisual,
      },
      store.read('privacy.keepScreensInHistory', false) ? shots[0]?.jpeg_b64 : undefined,
    );
                                                                          
                                                                                              
                                                                                             
                                                                                             
                                                                                               
                                                                                            
    const gap = input.kind === 'woken' ? null : gapOf({ answer: prose, acted: actions.length > 0 || dirs.some((d) => d.type === 'act'), blocked: block.why });
    const keepWords = store.read<boolean>('privacy.history', true) !== false;
    if (gap) {
      errlog.gap({
        ask: keepWords ? cutAsk(question) : GAP_ASK_NOT_KEPT,
        said: keepWords || gap.reason === 'blocked' ? gap.said : '',
        reason: gap.reason,
        why: gap.why,
        provider: providerId,
        model: modelId,
      });
    }
                                                                                              
                                                     
    if (!block.why) lastBlocked = null;
    else if (!(input.suggested && question === EXPLAIN_CHIP && lastBlocked)) lastBlocked = { ask: cutAsk(question), at: Date.now() };
    else lastBlocked = { ask: lastBlocked.ask, at: Date.now() };
                                                                                            
                                                                             
    if (learnable(input, question)) void profile.learnFrom(question).catch(() => {});
    if (active === ctrl) active = null;
    emit('state', dirs.some((d) => d.type === 'point' || d.type === 'box') ? 'pointing' : 'idle');
    emit('done', result);
    if (!gone()) planGoesOn(!!input.planRun);
    return result;
  } catch (e: any) {
    if (active === ctrl) active = null;
                                                                                         
    turnOver = true;
    visual?.stop();
    answerSaid();
    if (gone()) {
                                                                                                 
                                                                                                   
        
                                                                                                
                                                                                                
                                                                                 
      const heard = stripDirectives(answer).trim();
      if (settledQuestion && heard) {
        void history.append({ id, at: Date.now(), kind: input.kind, question: settledQuestion, answer: heard, provider: providerId, model: modelId, interrupted: true, threadId: threadFor ?? id });
      }
      errlog.fail({ kind: 'turn', what: `${input.kind} turn replaced by a newer one before it finished`, reason: 'superseded', provider: providerId, model: modelId });
      throw new TurnError('Stopped.', { id, answer: '', directives: dirs, followUps: [], provider: providerId, model: modelId, timings: t, actions, error: 'Stopped.' }, e);
    }
    stopSpeaking();
                                                                              
    endPlan();
                                                                                             
                                                                                                   
    if (e?.name === 'AbortError' && signal.aborted && settledQuestion) {
      const heard = stripDirectives(answer).trim();
      if (heard) void history.append({ id, at: Date.now(), kind: input.kind, question: settledQuestion, answer: heard, provider: providerId, model: modelId, interrupted: true, threadId: threadFor ?? id });
    }
    const quiet = e instanceof QuietError || e?.name === 'AbortError';
                                                                                              
                                                                                               
                                                                                             
    if (!quiet && providerId) noteRateLimit(providerId, e);
    const msg = friendly(e);
                                                                                                 
    if (moved?.reason === 'signed out' && routeNoteNoAnswer) routeNote = e instanceof BothSignedOut ? msg : routeNoteNoAnswer;
    if (!quiet) emit('state', 'error', msg);
                                                                              
    else emit('state', 'idle', e?.name === 'AbortError' ? undefined : msg);
    const result: TurnResult = { id, answer: '', directives: dirs, followUps: [], provider: providerId, model: modelId, timings: t, actions, error: msg, routeNote, moved };
    if (!quiet) {
      void history.append({ id, at: Date.now(), kind: input.kind, question: input.text ?? '', answer: '', provider: providerId, model: modelId, error: msg });
                                                                                           
                                                          
      errlog.fail({
        kind: 'turn',
        what: `${input.kind} turn: ${(input.text ?? '').slice(0, 80) || '(voice)'}`,
        stderr: String((e as any)?.stack ?? e).slice(0, 1200),
        reason: (e as any)?.name ?? 'error',
        provider: providerId,
        model: modelId,
      });
    }
    if (quiet) {
                                                                                                                                                           

      errlog.fail({ kind: 'turn', what: `${input.kind} turn ended without an answer: ${e?.name === 'AbortError' ? 'stopped (a new question, Escape or a press)' : msg}`, reason: (e as any)?.name ?? 'quiet', provider: providerId, model: modelId });
    }
                                                                          
    emit('done', result);
                                                                                              
                                                                                                
    throw new TurnError(msg, result, e);
  } finally {
    if (!rec) releaseSoon();
  }
}

                                                                                         

                                                                                          
export const PLAN_STEP_WAIT_MS = 900;
let planTimer: number | null = null;

   
                                                                                                  
                                                                                        
                                                                                               
                                                                                      
   
function planGoesOn(wasPlanTurn: boolean): void {
  const run = planAtTurnEnd();
  if (!run) return;
  if (wasPlanTurn && run.moved === 0) {
    endPlan();
    emit('state', 'idle', `I stopped the list with ${run.left} of its ${run.total} steps left.`);
    return;
  }
  if (planTimer != null) window.clearTimeout(planTimer);
  planTimer = window.setTimeout(() => {
    planTimer = null;
                                                                                                 
                                                             
    if (!planOn() || busy()) return;
    const done = run.total - run.left;
    void runTurn({
      kind: 'woken',
      planRun: true,
      text: 'Continue the approved list of steps.',
      wokenBy: `The operator approved a list of ${run.total} steps and ${done} are done. Steps left, in order: ${run.next}. Do the next one now from this screenshot with a click directive, and its typing with a type directive when the step after it is typing. One step this turn, one short sentence. If its control is not on the screen, say so and write no directive.`,
    }).catch(() => {});
  }, PLAN_STEP_WAIT_MS);
}

                                                                                                
   
                                                                                                                                                                                                                                
   







const VISUAL_FIRST_MS = 30_000;
const VISUAL_QUIET_MS = 10_000;
const VISUAL_MAX_MS = 75_000;
   
                                                                                                                                                                                                                                           
   



const PLAN_FIRST_MS = 90_000;
const PLAN_MAX_MS = 150_000;
const PLAN_ROUTES = new Set(['claude-plan', 'chatgpt-plan']);

   
                                                                                      
                                                                                                 
                                                                                                   
   
export async function redrawCard(script: string): Promise<void> {
  if (!script.trim()) return;
  supersede();
  stopSpeaking();
  emit('ink', { kind: 'clear' });
  const feed = new ScriptFeed();
  feed.push(script);
  feed.settle(Promise.resolve(script));
  const v: VisualRun = { brief: 'redraw', early: false, at: performance.now(), feed, stop: () => {}, drawn: null, record: null, source: script };
  const cfg: VoiceCfg = { speak: false, voice: store.read('voice.voice', 'system:default'), rate: store.read('voice.rate', 0), volume: store.read('voice.volume', 1) };
                                                                                                
                                                    
  const marksOnly = ((ev: string, ...args: unknown[]) => (ev === 'partial' || ev === 'caption' || ev === 'state' ? undefined : (emit as (e: string, ...a: unknown[]) => void)(ev, ...args))) as typeof emit;
  await narrateVisual(v, cfg, [], [], 'pixels', [], (what, reason) => errlog.fail({ kind: 'turn', what: `redraw: ${what}`, reason }), {
    emit: marksOnly,
    quiet: () => false,
    answerDone: Promise.resolve(),
  });
}

   
                                                                                                  
                                                                                                
                                                 
   
export function ownCardScript(raw: string): string {
  const start = raw.search(/\[SHEET:/i);
  if (start < 0) return '';
  const rest = raw.slice(start);
  const close = rest.search(/\[SHEET:\s*close\s*\]/i);
  if (close < 0) return rest.trim();
  const end = close + rest.slice(close).indexOf(']') + 1;
  return rest.slice(0, end).trim();
}

                                                                            
   
                                                                                                 
                                                                                 
                                                                                            
                                                                                          
   
export function isJankReport(q: string): boolean {
  const raw = q.trim();
  if (!raw || raw.endsWith('?')) return false;
  const t = raw.toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 10) return false;
  if (/^(why|how|what|is|are|does|do|can|could|should|will|would|when|where|who)\b/.test(t)) return false;
  const bad = '(janky|jank|laggy|lagging|choppy|stuttery|stuttering|glitchy|jittery|jerky|buggy|broken)';
  const who = "(that|this|you|wren|it was|that's|this is|you're)";
  return new RegExp(`\\b${who}( was| is| were| are| looked| looks| felt| feels| got)?( so| really| kinda| kind of| super| very| pretty| still| all)* ${bad}\\b`).test(t)
    || new RegExp(`^(so |really |super |kinda |still )*${bad}( again| af| as hell)?$`).test(t)
    || /\b(save|record|capture|grab) (that|this|the last minute)\b/.test(t);
}

                                                                                                 
                                                                                          
export function choseChart(text: string): boolean | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    const last = i === lines.length - 1 && !text.endsWith('\n');
    if (last) return t === CHART_MARK ? true : CHART_MARK.startsWith(t) ? null : false;
    return t === CHART_MARK;
  }
  return null;
}

                                                                                                 
                                                                                                
                                                  
export function chartSpec(text: string): unknown | null {
  const body = firstObject(text);
  if (!body) return null;
  let spec: unknown;
  try {
    spec = JSON.parse(body);
  } catch {
    return null;
  }
  const c = validateChart(spec);
  if (c.ok) return spec;
                                                                                                                   
                                                                                                
                                                                                    
  const optional = new Set(['chart.unit', 'chart.caption']);
  if (spec && typeof spec === 'object' && c.reasons.every((r) => optional.has(r.path))) {
    const trimmed = { ...(spec as Record<string, unknown>) };
    for (const r of c.reasons) delete trimmed[r.path.slice('chart.'.length)];
    if (validateChart(trimmed).ok) return trimmed;
  }
  return null;
}

                                                                                               
export function chartWhyNot(text: string): string {
  const body = firstObject(text);
  if (!body) return 'no whole JSON object';
  try {
    const c = validateChart(JSON.parse(body));
    return c.ok ? 'it validates' : c.reasons.slice(0, 4).map((r) => `${r.path} ${r.message}`).join('; ');
  } catch (e) {
    return `not JSON: ${String((e as Error)?.message ?? e).slice(0, 80)}`;
  }
}

   
                                                                                                  
                                                                                                
                                                   
   
export function firstObject(text: string): string {
  const start = text.indexOf('{');
  if (start < 0) return '';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return '';
}

                                                                 
export function chartTitle(spec: unknown): string {
  const t = (spec as { title?: unknown } | null)?.title;
  return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}

export function sceneTitle(lines: string): string {
  for (const l of lines.split('\n').slice(0, 6)) {
    const t = l.trim();
    if (!t.startsWith('{')) continue;
    try {
      const j = JSON.parse(t);
      if (typeof j?.title === 'string' && j.title.trim()) return j.title.trim().slice(0, 80);
    } catch {}
  }
  return '';
}

                                                                                               
                            
export function handOverdue(sinceMs: number, quietMs: number | null, plan = false): string | null {
  const first = plan ? PLAN_FIRST_MS : VISUAL_FIRST_MS;
  const max = plan ? PLAN_MAX_MS : VISUAL_MAX_MS;
  if (quietMs === null) return sinceMs >= first ? `no script within ${first} ms` : null;
  if (quietMs >= VISUAL_QUIET_MS) return `the script stopped for ${VISUAL_QUIET_MS} ms`;
  if (sinceMs >= max) return `the script was not finished within ${max} ms`;
  return null;
}

                                                                                          
export function handStillDrawing(sinceMs: number, quietMs: number | null, plan: boolean): boolean {
  return plan && quietMs === null && sinceMs >= VISUAL_FIRST_MS;
}

                                                                                                   
const HAND_EFFORT_CAP: Effort = 'medium';
const EFFORT_ORDER: Effort[] = ['none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

   
                                                                                               
                                                                                                 
                                                                                              
                                                                  
   
   
                                                                                    
                                                                                          
                                                                                               
                                                                                             
                                                                                             
                                              
   
export function ownWords(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 280) return false;
  if (/[\r\n]|```|["“”‘’]/.test(t)) return false;
  if (/:\s*\S/.test(t)) return false;
  if (/\b(says|said|told me|according to|wrote|writes)\b/i.test(t)) return false;
  if (/\b(translate|summari[sz]e|fix|rewrite|proofread|reply to|paraphrase|edit|correct)\b/i.test(t)) return false;
  return true;
}

   
                                                                                                 
                                                                                                 
                                                                           
                                          
   
export function learnable(input: Pick<TurnInput, 'kind' | 'suggested'>, question: string): boolean {
  if (input.suggested) return false;
  return (input.kind === 'voice' || input.kind === 'typed') && ownWords(question);
}

   
                                                                                                  
                                                                                                  
                                                                                                   
                                           
   
export function warmDrawingHand() {
  const choice = pick('chat', { quiet: true });
  if (!choice) return;
  const prov = makeProvider(choice.provider);
  if (!prov?.prepare) return;
  const hand = drawingHandRoute(choice, prov);
                                                                                             
                                                      
  hand.prov.prepare?.({ model: hand.model, system: drawingHandPrompt(), messages: [], effort: hand.effort, maxTokens: 4000, thinking: 'off', fresh: true, ...(hand.speed ? { speed: hand.speed } : {}) });
}

                                                                           
const answerShapes = new Map<'voice' | 'typed', { provider: string; opts: StreamOpts }>();

                                                                                                                                                                                                                






export function warmAnswer(kind: 'voice' | 'typed') {
  const shape = answerShapes.get(kind);
  if (!shape) return;
  const choice = pick(kind === 'voice' ? 'voice' : 'chat', { quiet: true });
  if (!choice || choice.provider !== shape.provider || choice.model !== shape.opts.model) return;
  makeProvider(shape.provider)?.prepare?.(shape.opts);
}

                                                                                          
                                                                            
export function warmForQuestion(kind: 'voice' | 'typed') {
  try {
    warmAnswer(kind);
  } catch {}
  try {
    warmDrawingHand();
  } catch {}
}

export function drawingHandRoute(turnChoice: Choice, turnProv: Provider): { prov: Provider; model: string; effort: Effort | undefined; spare: Effort | null; speed?: 'fast' } {
                                                                     
  const answers = pick('draw');
  let use = turnChoice;
  let prov = turnProv;
  if (answers && answers.provider === turnChoice.provider) use = answers;
  else if (answers) {
    const other = makeProvider(answers.provider);
    if (other) { use = answers; prov = other; }
  }
  const offered = (use.def.suggested.find((m) => m.id === use.model)?.efforts ?? use.def.efforts ?? []) as Effort[];
                                                                                      
                                                              
  const keyed = use.provider === 'anthropic-key' && !use.effort && offered.includes('low') ? ('low' as Effort) : undefined;
  const want = use.effort ?? keyed ?? (offered.includes(HAND_EFFORT_CAP) ? HAND_EFFORT_CAP : undefined);
  const capped = want && EFFORT_ORDER.indexOf(want) > EFFORT_ORDER.indexOf(HAND_EFFORT_CAP) ? HAND_EFFORT_CAP : want;
  const effort = offered.length && capped && !offered.includes(capped) ? undefined : capped;
                                                                          
                                                                                               
                                                                                                  
                                                                                     
  const speed = use === answers ? answers.speed : undefined;
                                                                    
  return { prov, model: use.model, effort, spare: handSpare(prov, offered, effort), ...(speed ? { speed } : {}) };
}

   
                                                                                                                                                                              
   



const THREAD_MAX_TURNS = 6;
const THREAD_MAX_CHARS = 6_000;
const THREAD_IDLE_MS = 30 * 60_000;
                                                                                  
const THREAD_RESUME_MS = 4 * 60 * 60_000;

   
                                                                                                                                                                                                                                                                   
   







export const ABOUT_SESSIONS =
  /\b(?:sessions?|claude|codex|chatgpt|agents?|terminals?|the one (?:working|running|doing|building)|tell (?:it|them|the \w+(?: one)?) to|send (?:it|that|this|them|a message|a note) to)\b/i;

                                                                                                
let sessionsSeen: Session[] = [];

   
                                                                                               
                                                                                              
                                                                 
   
export function sessionsForTurn(question: string): Promise<Session[]> {
  if (!ABOUT_SESSIONS.test(question)) return Promise.resolve(sessionsSeen);
  const fresh = sessions.list(40).then(
    (list) => (sessionsSeen = list),
    () => sessionsSeen,
  );
  return Promise.race([fresh, new Promise<Session[]>((r) => window.setTimeout(() => r(sessionsSeen), 600))]);
}

                                                                                             
export const BACK_REFERENCE =
  /\b(that (?:error|dialog|window|message|screen|button|thing|one|page|popup|warning)|what did it say|the (?:error|dialog|message|window|popup) (?:you|i) (?:saw|showed|mentioned)|you showed me|i showed you|showed you|earlier|before|again|the previous (?:screen|one|window)|last time)\b/i;

   
                                                                                             
                                                                                          
                                                                                  
   
export function localThreadSummary(turns: { q: string }[]): string | null {
  if (!turns.length) return null;
                                                                                            
                               
  const clip = (q: string) => (q.length <= 60 ? q : `${q.slice(0, 60).replace(/\s+\S*$/, '').replace(/[\s,;:]+$/, '')}…`);
  const asked = turns.map((t) => clip(t.q.replace(/\s+/g, ' ').trim())).filter(Boolean);
  return asked.length ? `You asked about: ${asked.join('; ')}.` : null;
}

                                                                                                            








export const NOTE_CHARS = 86;

                                                                                                
const NOTE_TAIL = /\s+(?:and|or|but|with|into|of|the|a|an|to|for|in|on|at|as|by|from|then|than|that|which|is|are|was|were|their|its)$/i;

   
                                                                                        
                                                                                                
                                                                                                  
                                                                                              
                                               
   
export function noteSummary(summary: string | null | undefined, max = NOTE_CHARS): string | null {
  const s = (summary ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
                                                                                                   
                                                                   
  const end = /[.!?](?=\s+[A-Z(]|$)|;(?=\s)/.exec(s);
  let first = (end ? s.slice(0, end.index + 1) : s).replace(/[.;!]$/, '').trim();
  if (first.length <= max) return first;
  first = first.slice(0, max - 1);
  const space = first.lastIndexOf(' ');
  if (space > max * 0.6) first = first.slice(0, space);
  let cut = first.replace(/[\s,;:(]+$/, '');
  for (let i = 0; i < 3 && NOTE_TAIL.test(cut); i++) cut = cut.replace(NOTE_TAIL, '').replace(/[\s,;:(]+$/, '');
  return `${cut}…`;
}

   
                                                                                             
                                                                                               
                                                                                    
                                                                                              
                                                                                              
                                                              
   
export const ASKS_FOR_CARD =
  /\b(?:draw|sketch)\s+(?:me\s+|us\s+)?(?:(?:a|an|the|one)\s+)?(?:[\w-]+\s+){0,2}?(?:cards?|diagrams?|flow\s?charts?|visuals?|pictures?|sketch(?:es)?)\b|\b(?:make|give)\s+(?:me\s+|us\s+)?(?:a|an)\s+(?:[\w-]+\s+){0,2}?(?:card|diagram|flow\s?chart|visual|picture|sketch)\b|\bshow\s+(?:me|us)\s+(?:(?:in|with)\s+)?(?:a|an)\s+(?:[\w-]+\s+){0,2}?(?:card|diagram|flow\s?chart|visual|picture|sketch)\b|\b(?:in|with|as)\s+(?:a|an)\s+(?:[\w-]+\s+)?(?:visual|diagram|card|picture|sketch)\b|\b(?:draw|sketch)\s+(?:me\s+|us\s+)?(?:out\s+)?(?:how|what|why|where|the\s+(?:steps|way|path|flow|process|stages))\b/i;

                                                                                               
const ABOUT_SCREEN_CONTENT =
  /\b(?:on|from|in)\s+(?:my|the|this)\s+screen\b|\bthis\s+(?:code|page|chart|graph|table|file|function|error|data|text|article|post|thread|diagram|document)\b|\bthese\s+(?:numbers|values|figures|lines)\b|\bwhat\s+(?:i(?:'m|\s+am)\s+looking\s+at|is\s+on\s+(?:my|the)\s+screen)\b/i;

   
                                                                                                
                                                                                                  
                                                                                              
   
export function wantsEarlyCard(question: string): boolean {
  return (ASKS_FOR_CARD.test(question) || ASKS_HOW_A_THING_WORKS.test(question)) && !ABOUT_SCREEN_CONTENT.test(question) && history.topicWords(question).size >= 2;
}

   
                                                                                                                                                                                                                                            
   




const ASKS_HOW_A_THING_WORKS =
  /\bhow\s+(?:does|do|did|is|are)\s+(?:a|an|the|my|your|their)?\s*[\w'-]+(?:\s+[\w'-]+){0,4}?\s+(?:work|works|working|run|operate|move|turn|spin|fly|float|cool|heat|warm|pump|charge|burn|grow|form|made|built)\b|\bwhat\s+happens\s+inside\s+(?:a|an|the|my)?\s*\w+/i;

   
                                                 
                                                                                        
                                                                                         
                                                                                   
   





export function answerThinking(kind: TurnInput['kind'], spoken: boolean): 'off' | 'model' {
  return kind === 'voice' || spoken ? 'off' : 'model';
}

   
                                                                                    
                                                                                                   
                                                                                            
                                                                                                 
                                                                                                   
                                                                        
   
export function restatesTitle(line: string, title: string): boolean {
  const a = history.topicWords(line);
  const b = history.topicWords(title);
  if (a.size < 3 || b.size < 2) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / a.size >= 0.6 && shared / b.size >= 0.6;
}

   
                                                                                       
                                                                                                   
                                                                                                 
                                   
   
export class ScriptFeed {
  private parts: string[] = [];
  private readers = new Set<(piece: string) => void>();
  private settled = false;
  readonly done: Promise<string>;
  private resolve!: (text: string) => void;
  private reject!: (e: unknown) => void;

  constructor() {
    this.done = new Promise<string>((res, rej) => {
      this.resolve = res;
      this.reject = rej;
    });
                                                                                              
    this.done.catch(() => {});
  }

  push(piece: string): void {
    if (this.settled || !piece) return;
    this.parts.push(piece);
    for (const r of this.readers) r(piece);
  }

  settle(whole: Promise<string>): void {
    whole.then(
      (text) => {
        const got = this.parts.join('');
        if (text && text.length > got.length && text.startsWith(got)) this.push(text.slice(got.length));
        this.settled = true;
        this.resolve(this.parts.join(''));
      },
      (e) => {
        this.settled = true;
        this.reject(e);
      },
    );
  }

  follow(reader: (piece: string) => void): () => void {
    for (const p of this.parts) reader(p);
    this.readers.add(reader);
    return () => {
      this.readers.delete(reader);
    };
  }
}

                                                                                
type VisualRun = { brief: string; early: boolean; at: number; feed: ScriptFeed; stop: () => void; drawn: Promise<Drawn> | null; record: HandRecord | null;                                                                                           wroteAt?: number;                                                                          plan?: boolean;                                                        scene?: boolean;                                                                                  chart?: unknown;                                                                                                  source?: string };
type Drawn = { words: string; dirs: Directive[]; scriptMs: number; firstMarkMs?: number; firstBoxMs?: number };

                                                                                            
const PRECARD_WORDS = 20;

   
                                                                                     
  
                                                                                                
                                                                                                 
                                                                                       
                                                                                      
                                                                                             
                                                         
                                                                                                 
                                                                         
   
async function narrateVisual(
  visual: VisualRun,
  cfg: VoiceCfg,
  shots: Shot[],
  refs: RefItem[],
  coords: 'pixels' | 'norm1000',
  actions: ActionOutcome[],
  log: (what: string, reason: string) => void,
  ctx: { emit: typeof emit; quiet: () => boolean; answerDone: Promise<void> },
): Promise<Drawn> {
  const out = ctx.emit;
  const sinceStart = () => Math.round(performance.now() - visual.at);
  const spoken = cfg.speak;
                                                                                       
                                                                           
                                                                                 





  if (ctx.quiet()) return { words: '', dirs: [], scriptMs: sinceStart() };

  const dirs: Directive[] = [];
  let firstMarkMs: number | undefined;
  let firstBoxMs: number | undefined;
  const drawnBefore = inkDrawn;
  const afterFire = (d: Directive) => {
    if (firstMarkMs === undefined && inkDrawn > drawnBefore) firstMarkMs = sinceStart();
    if (firstBoxMs === undefined && (d.type === 'node' || d.type === 'shape') && inkDrawn > drawnBefore) firstBoxMs = sinceStart();
  };
  const fire = (d: Directive) => fireDirective(d, shots, refs, coords, actions, 'hand').then(() => afterFire(d));

                                                                                                 
                                                                                             
                                                                                                   
                                                                                                
  let wordsOpen = false;
  let held = '';
  let heldSaid = '';
  let sp: Speaker | null = null;
  const show = (s: string) => {
    if (ctx.quiet() || !s) return;
    if (wordsOpen) out('partial', s);
    else held += s;
  };
  const speak = (s: string) => {
    if (!spoken || ctx.quiet() || !s) return;
    if (sp) sp.text(s);
    else heldSaid += s;
  };
  const opened = ctx.answerDone.then(() => {
    wordsOpen = true;
    if (ctx.quiet()) return;
    if (spoken) {
      sp = new Speaker(
        cfg,
                                                                       
        () => {},
        (s) => {
          if (!ctx.quiet()) out('state', s === 'speaking' ? 'speaking' : 'idle');
        },
        (line) => {
          if (!ctx.quiet()) out('caption', line);
        },
      );
    }
    if (held) out('partial', held);
    held = '';
    const words = heldSaid;
    heldSaid = '';
    if (words) (sp as Speaker | null)?.text(words);
  });

                                                               
  let tail: Promise<void> = Promise.resolve();
  const mark = (d: Directive) => {
    dirs.push(d);
    tail = tail.then(() => (ctx.quiet() ? undefined : fire(d))).catch((e) => log(`directive ${d.type} failed in a drawing`, String((e as Error)?.message ?? e).slice(0, 200)));
  };

                                                                                                   
                                                                                           
  let words = '';
  let lineEnded = true;
  const say = (raw: string) => {
    let s = '';
    for (const ch of raw) {
      if (ch === '\n') {
        if (lineEnded) continue;
        lineEnded = true;
      } else if (!/\s/.test(ch)) lineEnded = false;
      s += ch;
    }
    if (!s) return;
    words += s;
    show(s);
    speak(s);
  };
  show('\n\n');

                                                                                                 
                                                                                              
                                                                                    
                                                                                                
                                                                                                   
                                                                    
                                                                                                     
  let card = 'none' as 'none' | 'open' | 'closed';
  let title = '';
  let preCard = '';
  let droppedAfterClose = 0;
  let restated = 0;
                                                                                      
                                                                                               
                                                                                                            
                                                                                                  
                                                                                           
                                                                                               
                                                                                     
  let placed = false;
  let pending: Directive[] = [];
  let lineRefused = false;
  let parts = emptyParts();
  const named = { moved: [] as string[], dropped: [] as string[], cleared: [] as string[], doubled: [] as string[] };
                                                                                        
                                                                                                   
                                                                                            
                                                                                             
                                                                                                     
                                                                   
  let callouts: Directive[] = [];
  const flushLine = () => {
    const held = pending;
    const refused = lineRefused;
    pending = [];
    lineRefused = false;
    if (!held.length) return;
    const fix = fitNames(held, parts, refused);
    named.moved.push(...fix.moved);
    named.dropped.push(...fix.dropped);
    named.cleared.push(...fix.cleared);
    named.doubled.push(...fix.doubled);
    for (const d of fix.marks) {
      if (d.type === 'sheetCallout') {
        parts.callouts.push(d);
        callouts.push(d);
        continue;
      }
      if (d.type === 'shape') parts.shapes.push(d);
      else if (d.type === 'line') parts.lines.push(d);
      mark(d);
    }
  };
  const flushCallouts = () => {
    const held = callouts;
    callouts = [];
    for (const d of held) mark(d);
  };
                                                                                                 
                                                                                              
                                                                                                 
                                                                                              
                               
  let line = '';
  let lineMarked = false;
  let working = 0;
  const endLine = (piece: string) => {
    if (!lineMarked && history.cardWorking(piece)) {
      working++;
      flushLine();
    } else {
                                                                                                 
                     
      const nl = piece.endsWith('\n');
      say(nl ? piece.slice(0, -1) : piece);
      flushLine();
      if (nl) say('\n');
    }
    lineMarked = false;
  };
  const lineText = (s: string) => {
    line += s;
    let nl = line.indexOf('\n');
    while (nl >= 0) {
      endLine(line.slice(0, nl + 1));
      line = line.slice(nl + 1);
      nl = line.indexOf('\n');
    }
  };
  const lineMark = () => {
    if (line) say(line);
    line = '';
    lineMarked = true;
  };
  const ds = new DirectiveStream(
    (seg) => {
      if (ctx.quiet()) return;
      if (seg.type === 'text') {
                                                                                                
                                                                                              
                           
        if (card === 'none') preCard += seg.text;
        else lineText(seg.text);
        return;
      }
      const d = seg.dir;
      if (card === 'none' && (d.type === 'sheet' || isSheetMark(d))) {
        const n = preCard.trim().split(/\s+/).filter(Boolean).length;
        if (n > PRECARD_WORDS) log('visual wrote its reasoning before its card', `${n} words dropped`);
        else if (history.cardWorking(preCard)) log('visual wrote its reasoning before its card', `${n} words of card working dropped`);
        else say(preCard);
        preCard = '';
      } else lineMark();
      if (d.type === 'sheet') {
        flushLine();
        flushCallouts();
        card = 'open';
        title = d.title;
        placed = d.layout !== 'auto';
        parts = emptyParts();
      } else if (d.type === 'sheetClose') {
        if (card !== 'open') return;
        flushLine();
        flushCallouts();
        card = 'closed';
      } else if (isSheetMark(d)) {
        if (card === 'closed') {
          droppedAfterClose++;
          return;
        }
        if (card === 'none') {
          const opener: Directive = isAutoMark(d)
            ? { type: 'sheet', w: 100, h: 60, title: visual.brief.slice(0, 60), layout: 'auto' }
            : { type: 'sheet', w: 100, h: 60, title: visual.brief.slice(0, 60) };
          card = 'open';
          title = opener.type === 'sheet' ? opener.title : '';
          placed = !isAutoMark(d);
          parts = emptyParts();
          mark(opener);
          log('visual opened its own card', `the script's first mark was ${d.type} with no [SHEET] before it`);
        }
        if ((d.type === 'text' || d.type === 'caption') && restatesTitle(d.text, title)) {
          restated++;
          return;
        }
      }
      if (placed && card === 'open' && d.type !== 'sheet') {
        pending.push(d);
        return;
      }
      mark(d);
    },
    (tag, reason, raw) => {
                                                                                                  
                                                                                                
      if (reason === UNKNOWN_TAG) {
        log('visual cut an unknown tag from its words', (raw ?? tag).slice(0, 80));
        return;
      }
                                                                                                                  
                                                                                                
      log(`rejected ${tag} directive in a drawing`, raw ? `${reason}: ${raw.slice(0, 80)}` : reason);
      if (tag === 'shape' && card === 'open') lineRefused = true;
      if (tag !== 'act' && tag !== 'next' && tag !== 'visual') missed(`${tag} ${reason}`, '', reason);
    },
    { mode: 'drawing' },
  );

  const unfollow = visual.feed.follow((piece) => ds.push(piece));
  let failure: string | null = null;
  try {
    let timer = 0;
    let saidStill = false;
    await Promise.race([
      visual.feed.done,
      new Promise<never>((_, reject) => {
        const tick = () => {
          const quietMs = visual.wroteAt === undefined ? null : Math.round(performance.now() - visual.wroteAt);
          const why = handOverdue(sinceStart(), quietMs, !!visual.plan);
          if (why) return reject(new Error(why));
                                                                                              
          if (!saidStill && !ctx.quiet() && handStillDrawing(sinceStart(), quietMs, !!visual.plan)) {
            saidStill = true;
            out('state', 'thinking', 'Still drawing');
          }
          if (saidStill && quietMs !== null) {
            saidStill = false;
            if (!ctx.quiet()) out('state', 'idle');
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      }),
    ]).finally(() => {
      window.clearTimeout(timer);
      if (saidStill && !ctx.quiet()) out('state', 'idle');
    });
  } catch (e) {
    failure = String((e as Error)?.message ?? e).slice(0, 200);
    visual.stop();
  } finally {
    unfollow();
  }
  const scriptMs = sinceStart();
  if (ctx.quiet()) {
    (sp as Speaker | null)?.stop();
    return { words: '', dirs: [], scriptMs };
  }
  ds.end();
  if (line) endLine(line);
  line = '';
  flushLine();
                                                                                     
  flushCallouts();
  if (droppedAfterClose) log('visual marks after its card closed', `${droppedAfterClose} dropped`);
  if (restated) log('visual line restated its title', `${restated} dropped under "${title.slice(0, 60)}"`);
  if (working) log('visual wrote its reasoning inside its card', `${working} lines dropped`);
  if (named.moved.length || named.dropped.length || named.doubled.length) {
    const said = [
      ...named.moved.map((t) => `"${t}" into its part`),
      ...named.dropped.map((t) => `"${t}" dropped`),
      ...named.cleared.map((t) => `arrow "${t}" said it again`),
      ...named.doubled.map((t) => `"${t}" named twice, kept once`),
    ];
    log('visual named a part away from it', said.join(', ').slice(0, 240));
  }

  let ending: string | null = null;
  if (failure) {
    log('visual failed', failure);
    ending = card === 'none' ? 'I could not draw that.' : 'I could not finish that drawing.';
                                                                                         
    if (card === 'open') mark({ type: 'sheetClose' });
  } else if (card === 'open') {
                                                                                
                                                                                                  
                                                                                              
                                                                                          
    mark({ type: 'sheetClose' });
    card = 'closed';
  }
  if (!failure && !visual.scene && !visual.chart && !dirs.some((d) => d.type === 'sheet')) {
    log('visual drew no card', `script of ${(await visual.feed.done.catch(() => '')).length} chars had no [SHEET]`);
    ending = 'I could not draw that.';
  }
  if (ending) {
                                                                                              
    if (card === 'none') {
      words = '';
      lineEnded = true;
    }
    say(`${words && !lineEnded ? ' ' : ''}${ending}`);
  }
  await tail;
                                                                                             
  await opened;
  const voice = sp as Speaker | null;
  voice?.end();
  if (voice) await voice.done;
  const drew = dirs.some((d) => d.type === 'sheet');
  return { words: ending && !drew ? ending : words.trim(), dirs: drew ? dirs : [], scriptMs, firstMarkMs, firstBoxMs };
}

                                                                                            
  
                                                                                                                
                                                                                                  
                                                                                        
                                                                                                   
                                                                                                  
                                                                     
async function speakNow(text: string, cfg: VoiceCfg, signal?: AbortSignal): Promise<void> {
  if (!cfg.speak || signal?.aborted) return;
  let sp: Speaker | null = null;
  const stop = () => sp?.stop();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    await say(text, cfg, (c) => {
      sp = new Speaker(c, () => {}, (s) => emit('state', s === 'speaking' ? 'speaking' : 'idle'));
      return sp;
    });
  } catch {
                                                        
  } finally {
    signal?.removeEventListener('abort', stop);
  }
  if (!signal?.aborted) emit('state', 'idle');
}

                                                                                         
export class QuietError extends Error {
  readonly quiet = true;
}

export const MIC_DEAD_MESSAGE = 'I could not hear anything at all, so your microphone may be off, muted or set to the wrong device.';

                                                                                                
export class DeadMicError extends Error {
  readonly deadMic = true;
  constructor(message: string) {
    super(message);
    this.name = 'DeadMicError';
  }
}

let micDeadStreak = 0;

                                                                                         
export async function openMicSettings(): Promise<void> {
  await ipc.open('ms-settings:sound').catch(() => {});
}

                                                                             
export function micLooksDead(): boolean {
  return micDeadStreak > 0;
}

                                                                                            
                                                                            
export class TurnError extends Error {
  constructor(
    message: string,
    public result: TurnResult,
    public cause?: unknown,
  ) {
    super(message);
    this.name = 'TurnError';
  }

                                                                                          
  get quiet(): boolean {
    return this.cause instanceof QuietError || (this.cause as any)?.name === 'AbortError';
  }
}

function abortErr() {
  return new DOMException('aborted', 'AbortError');
}

function anySignal(list: AbortSignal[]): AbortSignal {
  const c = new AbortController();
  for (const s of list) {
    if (s.aborted) {
      c.abort();
      break;
    }
    s.addEventListener('abort', () => c.abort(), { once: true });
  }
  return c.signal;
}

let releaseTimer: number | undefined;

   
                                                                                                
                    
  
                                                                                            
                                                                                               
                                                                                              
                          
   
function releaseSoon() {
  window.clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => releaseMic(), 45_000);
}

function localNow(): string {
                                                                
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}, ${d.toLocaleDateString(undefined, { weekday: 'long' })}`;
}

function friendly(e: any): string {
  if (e instanceof LocalOnlyBlocked) return e.message;
                                                                                             
                                                          
  if (e instanceof MicError) return e.message;
  if (e?.name === 'AbortError') return 'Stopped.';
  const m = String(e?.message ?? e);
  if (/not signed in|not logged in/i.test(m)) return m;
  if (/not installed/i.test(m)) return m;
  if (/microphone/i.test(m)) return 'I could not open your microphone. Check which device Windows is using.';
  return m.slice(0, 300);
}

function noRouteMessage(): string {
  return isLocalOnly()
    ? 'Local-only mode is on and no local model is running. Start Ollama or LM Studio, or turn local-only off.'
    : 'No AI is set up yet. Open Settings, Models and pick one: your Claude plan, your ChatGPT plan, a free Gemini key, or a local model.';
}

                                                                                                

let inkSeq = 0;
let currentStep = 0;
   
                                                                                                  
                                                                                              
                                                                                             
                                                                                              
   
let sheetLayout: 'placed' | 'auto' | null = null;
                                                                                                  
                                                                                        
let sheetAspect = 1;
const cardNodes = new Set<string>();
const CARD_MAX_NODES = 8;
                                                                                                  
                                                                                      
                                                                                          
let sheetBy: 'answer' | 'hand' = 'answer';
   
                                                                                 
  
                                                                                                    
                                                                                                    
                                                                                              
                                                                                                
                                                                                               
                                                                                                  
                                                                               
   
let heldCardCallouts: { x: number; y: number; label: string; step?: number }[] = [];

                                                                            
function releaseCardCallouts() {
  const held = heldCardCallouts;
  heldCardCallouts = [];
  for (const c of held) draw({ kind: 'sheetCallout', id: `m${inkSeq++}`, x: c.x, y: c.y, label: c.label, step: c.step });
}
                                                                                            
                                                                                   
let inkDrawn = 0;
                                                                                           
                                                                                           
let inkDropped: string[] = [];

   
                                                                                                 
                                                                                                  
                                                                                                   
                                                     
   
export function clickArgs(a: Record<string, any>, shots: Shot[], refs: RefItem[], coords: 'pixels' | 'norm1000'): Record<string, any> {
  const out: Record<string, any> = { ...a };
  delete out.sx;
  delete out.sy;
  const ref = a.ref != null ? String(a.ref) : '';
  if (ref) {
    const r = refToPhysical(ref, refs, shots, coords);
    if (r) {
      const item = refs.find((x) => x.id === ref || x.id === ref.replace(/^#/, ''));
      return { ...out, sx: r.x + r.w / 2, sy: r.y + r.h / 2, what: a.what ?? a.label ?? item?.label ?? '' };
    }
    return { ...out, why: `no screen item ${ref}` };
  }
  const x = Number(a.x);
  const y = Number(a.y);
  if (Number.isFinite(x) && Number.isFinite(y) && shots.length) {
    const n = Math.max(1, Math.round(Number(a.screen) || 1));
    const shot = shots[Math.min(shots.length, n) - 1] ?? shots[0];
    const p = pointToPhysical(x, y, shot, coords);
    if (p) return { ...out, sx: p.x, sy: p.y, what: a.what ?? a.label ?? '' };
    return { ...out, why: 'the point was off the screenshot' };
  }
  return { ...out, why: 'no target given' };
}

export async function fireDirective(d: Directive, shots: Shot[], refs: RefItem[], coords: 'pixels' | 'norm1000', actions: ActionOutcome[], by: 'answer' | 'hand' = 'answer') {
                                                                                             
                                                                                        
  if (d.type === 'next' || d.type === 'visual' || d.type === 'thread') return;
  if (d.type === 'step') {
    currentStep = d.n;
    return;
  }
  if (d.type === 'act') {
                                                                                              
                                                                    
                                                                                                 
                                                              
    const args = d.name === 'click' ? clickArgs(d.args, shots, refs, coords) : d.args;
    const outcome = await runAction(d.name, args, d.raw);
    actions.push(outcome);
    emit('action', outcome);
    return;
  }
  if (d.type === 'clear') {
    clearInk();
    return;
  }

                                                                      
    
                                                                                             
                                                                                               
                                                                                             
                                               
  if (d.type === 'sheet') {
                                                                         
    releaseCardCallouts();
    if (sheetLayout) emit('ink', { kind: 'sheetClose', id: `m${inkSeq++}` });
    sheetLayout = d.layout === 'auto' ? 'auto' : 'placed';
    sheetBy = by;
    sheetAspect = Math.max(20, d.h) / Math.max(20, d.w);
    cardNodes.clear();
    draw(d.layout === 'auto' ? { kind: 'sheet', id: `m${inkSeq++}`, w: d.w, h: d.h, title: d.title, layout: 'auto' } : { kind: 'sheet', id: `m${inkSeq++}`, w: d.w, h: d.h, title: d.title });
    return;
  }
  if (d.type === 'sheetClose') {
    if (!sheetLayout) return;
    releaseCardCallouts();
    sheetLayout = null;
    cardNodes.clear();
    emit('ink', { kind: 'sheetClose', id: `m${inkSeq++}` });
    return;
  }
                                                                                            
                                                                                         
                                                                                                 
  if (d.type === 'callout' && sheetLayout && sheetBy === 'answer' && by === 'answer' && d.target.kind === 'xy' && d.target.screen == null) {
    const c = cardCallout(d);
    if (!c || c.type !== 'sheetCallout') return missed(`callout ${CALLOUT_OFF_CARD}`, d.label, CALLOUT_OFF_CARD);
                                                                                           
    if (sheetLayout === 'auto') return missed(`${c.type} on a card that lays itself out`, c.label);
    heldCardCallouts.push({ x: c.x, y: c.y, label: c.label, step: currentStep || undefined });
    return;
  }
  if (isAutoMark(d)) {
                                                                                             
                                                                                            
    if (sheetLayout !== 'auto') return missed(`${d.type} ${sheetLayout ? 'on a placed card' : 'with no card to draw it on'}`, 'label' in d ? d.label : 'text' in d ? d.text : '');
    const id = `m${inkSeq++}`;
    if (d.type === 'node') {
      if (cardNodes.has(d.nodeId)) return missed(`node ${d.nodeId} declared twice`, d.label);
      if (cardNodes.size >= CARD_MAX_NODES) return missed(`${CARD_MAX_NODES + 1}th node`, d.label);
      cardNodes.add(d.nodeId);
      return draw({ kind: 'node', id, nodeId: d.nodeId, label: d.label, step: currentStep || undefined });
    }
    if (d.type === 'edge') {
      const unknown = [d.from, d.to].find((n) => !cardNodes.has(n));
      if (unknown) return missed(`edge to a node that was never declared: ${unknown}`, d.label);
      return draw({ kind: 'edge', id, from: d.from, to: d.to, label: d.label, arrow: d.arrow });
    }
    if (d.type === 'caption') {
      if (!cardNodes.has(d.nodeId)) return missed(`caption on a node that was never declared: ${d.nodeId}`, d.text);
      return draw({ kind: 'caption', id, nodeId: d.nodeId, text: d.text });
    }
    const members = d.members.filter((m) => cardNodes.has(m));
    if (!members.length) return missed('group with no declared member', d.label);
    return draw({ kind: 'group', id, groupId: d.groupId, label: d.label, members });
  }
  if (isPlacedMark(d) && sheetLayout === 'auto') {
    return missed(`${d.type} on a card that lays itself out`, 'label' in d ? d.label : 'title' in d ? d.title : '');
  }
  if (isSheetMark(d)) {
    if (!sheetLayout) return missed(d.type, 'label' in d ? d.label : 'title' in d ? d.title : '');
    const id = `m${inkSeq++}`;
    if (d.type === 'shape') {
                                                                                                
                                                                                                  
      const h = d.round ? Math.round((d.w / sheetAspect) * 10) / 10 : d.h;
      return draw({ kind: 'shape', id, shape: d.shape, x: d.x, y: d.y, w: d.w, h, label: d.label, step: currentStep || undefined });
    }
    if (d.type === 'line') return draw({ kind: 'line', id, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, label: d.label, arrow: d.arrow });
    if (d.type === 'text') return draw({ kind: 'text', id, x: d.x, y: d.y, text: d.text });
    if (d.type === 'dot') return draw({ kind: 'dot', id, x: d.x, y: d.y, label: d.label });
    if (d.type === 'sheetCallout') return draw({ kind: 'sheetCallout', id, x: d.x, y: d.y, label: d.label, step: currentStep || undefined });
                                                                                         
                                                                                               
    if (d.type === 'graph') return draw({ kind: 'graph', id, style: d.style, x: d.x, y: d.y, w: d.w, h: d.h, title: d.title, points: d.points });
    if (d.type === 'timeline') return draw({ kind: 'timeline', id, x: d.x, y: d.y, w: d.w, h: d.h, title: d.title, events: d.events });
    return;
  }

  const snap = store.read('pointing.snap', true);
  const label = 'label' in d ? d.label : '';
                                                                                              
                                                                                              
                                                                                             
                                            
                                                                                                   
                                                                                             
  const exact = d.type === 'frame' || d.type === 'spotlight' || d.type === 'underline' || d.type === 'strike' || d.type === 'callout';

  if (d.type === 'arrow') {
    const [a, b] = await Promise.all([place(d.from, shots, refs, coords, snap), place(d.to, shots, refs, coords, snap)]);
    if (!a || !b) return missed('arrow', d.label, unresolvedTarget(!a ? d.from : d.to, shots));
                                                                                                 
                                                                  
    if (a.point.monitor.id !== b.point.monitor.id) return missed('arrow', d.label);
    const p = toOverlay(a.point.x, a.point.y, a.point.monitor);
    const q = toOverlay(b.point.x, b.point.y, b.point.monitor);
    draw({ kind: 'arrow', id: `m${inkSeq++}`, monitor: a.point.monitor.id, x1: p.x, y1: p.y, x2: q.x, y2: q.y, label: d.label, step: currentStep || undefined });
    return;
  }

  const r = await place(d.target, shots, refs, coords, exact ? false : snap, label);
  if (!r) return missed(d.type, label, unresolvedTarget(d.target, shots));
  if (d.type === 'point' || (d.type === 'box' && r.rect)) guideTarget = r;

  const mon: Monitor = r.point.monitor;
  const id = `m${inkSeq++}`;
  const p = toOverlay(r.point.x, r.point.y, mon);
  const step = currentStep || undefined;

  switch (d.type) {
    case 'point':
      return draw({ kind: 'point', id, monitor: mon.id, x: p.x, y: p.y, label: r.label, snapped: r.snapped, step });
    case 'num':
      return draw({ kind: 'num', id, monitor: mon.id, x: p.x, y: p.y, n: d.n });
    case 'note':
      return draw({ kind: 'note', id, monitor: mon.id, x: p.x, y: p.y, text: d.text });
    case 'callout':
      return draw({ kind: 'callout', id, monitor: mon.id, x: p.x, y: p.y, label: d.label, step });
    case 'check':
      return draw({ kind: 'check', id, monitor: mon.id, x: p.x, y: p.y, step });
    case 'cross':
      return draw({ kind: 'cross', id, monitor: mon.id, x: p.x, y: p.y, step });
    case 'underline':
    case 'strike': {
                                                                                               
                                                                       
      const o = d.target.kind === 'ref' && r.rect ? rectToOverlay(r.rect, mon) : null;
      const w = o ? o.w : extent(d.w, mon, shots, coords);
      if (!w || w <= 1) return missed(d.type, label);
      const x = o ? o.x : p.x;
                                                                                             
      const y = o ? (d.type === 'underline' ? o.y + o.h : o.y + o.h / 2) : p.y;
      if (d.type === 'strike') return draw({ kind: 'strike', id, monitor: mon.id, x, y, w });
      return draw({ kind: 'underline', id, monitor: mon.id, x, y, w, label: d.label, step });
    }
    case 'frame':
    case 'spotlight': {
      if (!r.rect) return missed(d.type, label);
      const o = rectToOverlay(r.rect, mon);
      if (d.type === 'spotlight') return draw({ kind: 'spotlight', id, monitor: mon.id, x: o.x, y: o.y, w: o.w, h: o.h });
      return draw({ kind: 'frame', id, monitor: mon.id, x: o.x, y: o.y, w: o.w, h: o.h, label: d.label, step });
    }
    case 'box': {
      if (!r.rect) return missed('box', label);
      const o = rectToOverlay(r.rect, mon);
                                                                                 
      if (o.h <= 26 && o.w > o.h * 3 && r.element?.kind === 'text') {
        return draw({ kind: 'underline', id, monitor: mon.id, x: o.x, y: o.y + o.h, w: o.w, label: r.label, step });
      }
      return draw({ kind: 'ring', id, monitor: mon.id, x: o.x, y: o.y, w: o.w, h: o.h, label: r.label, snapped: r.snapped, step });
    }
  }
}

                                                                                       
function draw(m: Ink) {
  emit('ink', m);
  inkDrawn++;
}

   
                                   
  
                                                                                          
                                                                                               
   
function unresolvedTarget(target: Parameters<typeof resolveAny>[0], shots: Shot[]): string {
  if ('screen' in target && target.screen !== undefined && (!Number.isInteger(target.screen) || target.screen < 1 || target.screen > shots.length)) {
    return `screen${target.screen} is unavailable`;
  }
  if (target.kind === 'ref') return `reference #${target.ref} is unavailable`;
  return 'coordinate could not be placed';
}

function missed(what: string, label: string, reason = 'unresolved-mark') {
  inkDropped.push(label ? `${what}: ${label}` : what);
  errlog.fail({ kind: 'turn', what: `unplaced ${what} mark${label ? `: ${label}` : ''}`, reason });
  emit('ink', { kind: 'miss', id: `m${inkSeq++}`, what, label });
}

   
                                                                                                                                                                                                                                                                   
   











export function snapToTextLine(
  target: { kind: 'xy'; x: number; y: number; screen?: number },
  r: Resolved,
  refs: RefItem[],
  shots: Shot[],
  coords: 'pixels' | 'norm1000',
): Resolved {
  if (r.snapped) return r;
  const screen = target.screen ?? 1;
  let best: { ref: RefItem; dy: number } | null = null;
  for (const ref of refs) {
    if (ref.kind !== 'text' || ref.screen !== screen) continue;
    if (target.x < ref.x || target.x > ref.x + ref.w) continue;
    const dy = Math.abs(target.y - (ref.y + ref.h / 2));
    if (dy > ref.h || (best && dy >= best.dy)) continue;
    best = { ref, dy };
  }
  if (!best) return r;
  const rect = refToPhysical(best.ref.id, refs, shots, coords);
  if (!rect) return r;
  return { ...r, point: { ...r.point, y: Math.round(rect.y + rect.h / 2) }, rect, snapped: true };
}

                                                                          
async function place(
  target: Parameters<typeof resolveAny>[0],
  shots: Shot[],
  refs: RefItem[],
  coords: 'pixels' | 'norm1000',
  snap: boolean,
  label = '',
): Promise<Resolved | null> {
  try {
    const r = await resolveAny(target, shots, refs, coords, snap, label);
                                                                                              
                                                                              
    return r && snap && target.kind === 'xy' ? snapToTextLine(target, r, refs, shots, coords) : r;
  } catch {
    return null;
  }
}

                                                                        
function extent(w: number, mon: Monitor, shots: Shot[], coords: 'pixels' | 'norm1000'): number | null {
  if (w <= 0) return null;
  const shot = shots.find((s) => s.monitor.id === mon.id) ?? shots[0];
  return shot ? widthToOverlay(w, shot, coords) : null;
}

export function clearInk() {
  currentStep = 0;
  sheetLayout = null;
  cardNodes.clear();
  heldCardCallouts = [];                                                    
  emit('ink', { kind: 'clear' });
}

                                                                              

type Guide = { goal: string; step: number; next?: string; startedAt: number };
let guide: Guide | null = null;
let guideStop: (() => Promise<void>) | null = null;
let guideTarget: Resolved | null = null;
let guideGeneration = 0;
let guideMissBusy = false;
type ArmedStep = Awaited<ReturnType<typeof ipc.stepArm>>;
export type StepTargetEvent = {
  id: string;
  outcome: 'hit' | 'miss' | 'dwell' | 'expired';
  clicked?: { name: string; kind: string; x?: number; y?: number; w?: number; h?: number; sameWindow: boolean };
  ms: number;
};

                                                                                
export class StepTargetController {
  private armed: ArmedStep | null = null;
  private off: (() => void) | null = null;
  private dwellEnabled = false;

  constructor(
    private api: {
      arm: typeof ipc.stepArm;
      disarm: typeof ipc.stepDisarm;
      subscribe: (fn: (event: StepTargetEvent) => void) => Promise<() => void>;
    },
    private events: {
      hit: (event: StepTargetEvent) => void | Promise<void>;
      miss: (event: StepTargetEvent) => void | Promise<void>;
      dwell: (event: StepTargetEvent) => void | Promise<void>;
      expired: (event: StepTargetEvent) => void | Promise<void>;
    },
  ) {}

  get current(): ArmedStep | null { return this.armed; }

  async arm(point: { x: number; y: number; monitor: Monitor }, timeoutMs: number, dwellMs?: number): Promise<ArmedStep> {
    await this.disarm();
    this.dwellEnabled = dwellMs !== undefined;
    this.off = await this.api.subscribe((event) => {
      void this.handle(event).catch((e) => errlog.fail({ kind: 'turn', what: 'step target event failed', reason: String(e) }));
    });
    try {
      const result = await this.api.arm(point.x, point.y, 12, Math.min(300_000, Math.max(1_000, timeoutMs)), dwellMs);
      this.armed = result;
      const cx = result.x + result.w / 2;
      const cy = result.y + result.h / 2;
      const m = point.monitor;
      if (cx < m.x || cx >= m.x + m.w || cy < m.y || cy >= m.y + m.h) {
        throw new Error('armed control resolved on a different monitor');
      }
      return result;
    } catch (e) {
      await this.disarm();
      throw e;
    }
  }

  async handle(event: StepTargetEvent): Promise<void> {
    if (!this.armed || event.id !== this.armed.id) return;
    if (event.outcome === 'miss') { await this.events.miss(event); return; }
    if (event.outcome === 'dwell') {
      if (this.dwellEnabled) await this.events.dwell(event);
      return;
    }
    if (event.outcome === 'hit') {
      try { await this.events.hit(event); } finally { await this.disarm(); }
      return;
    }
    if (event.outcome === 'expired') {
      await this.disarm();
      await this.events.expired(event);
    }
  }

  async disarm(): Promise<void> {
    const had = this.armed !== null;
    this.dwellEnabled = false;
    this.off?.();
    this.off = null;
    if (had) await this.api.disarm();
    this.armed = null;
  }
}

const guideSteps = new StepTargetController(
  {
    arm: ipc.stepArm,
    disarm: ipc.stepDisarm,
    subscribe: (fn) => listen<StepTargetEvent>('step:target', (event) => fn(event.payload)),
  },
  {
    hit: () => {
      if (!guide) return;
      guideStop = null;
      void runTurn({ kind: 'woken', text: 'Continue the walkthrough.', wokenBy: `The operator clicked the armed target for step ${guide.step}.` }).catch(() => {});
    },
    miss: (event) => {
      if (!guide) return;
      const clicked = event.clicked;
      const what = clicked?.name ? `${clicked.kind || 'control'} "${clicked.name.slice(0, 80)}"` : 'another place';
      emit('state', 'pointing', `That was ${what}. The intended target is still marked.`);
      if (guideMissBusy) return;
      guideMissBusy = true;
      void runTurn({ kind: 'woken', text: 'Please point at the intended target again.', wokenBy: `The operator clicked ${what}${clicked?.sameWindow ? ' in the same window' : ' in another window'} rather than the armed target. Explain patiently and point again.` })
        .catch(() => {})
        .finally(() => { guideMissBusy = false; });
    },
    dwell: () => { emit('state', 'pointing', 'You are hovering over the target.'); },
    expired: () => {
      const line = 'The step target expired before a matching click. I stopped the walkthrough; ask me to point at it again.';
      endGuide();
      emit('partial', line);
      void speakNow(line, { speak: store.read('voice.speak', true), voice: store.read('voice.voice', 'system:default'), rate: store.read('voice.rate', 0), volume: store.read('voice.volume', 1) });
    },
  },
);

export function guideState() {
  return guide ? { goal: guide.goal, step: guide.step } : null;
}

                                                                                                 
export function loopsState(): Loops {
  return {
    guide: guide ? { goal: guide.goal, step: guide.step, of: GUIDE_MAX_STEPS, next: guide.next } : null,
    watch: watchState(),
    plan: planState(),
  };
}

   
                                                                                     
                                                                            
                                                                                
   






let asked: { text: string; kind: TurnInput['kind']; at: number } | null = null;
                                                                              
setAskedSource(() => (asked ? { text: asked.text, kind: asked.kind } : null));

const ASKED_TO_WATCH =
  /\b(tell me when|let me know when|notify me|ping me when|say when|watch (?:for|the|my|this|that|it)|keep an eye|when (?:it|that|this|the \w+) (?:is )?(?:finish|done|complete|ready|appears|changes|stops))/i;
                                                                                             
                                                                                            
                                                                                             
                                                                                 
const ASKED_FOR_STEPS =
  /(?:^\s*how to\b|\b(?:how (?:do|can) i|walk me through|show me how|show me(?:,? ?\w+,?)? where|where (?:do|should|would|can) i (?:click|press|tap|go|find)|step by step|guide me|take me through|talk me through|what do i (?:do|click|press)|help me (?:do|set ?up|install|configure)))/i;

                                                                          
export function askedFor(kind: 'watch' | 'guide', text: string, opts?: { woken?: boolean; guiding?: boolean }): boolean {
                                                                        
  if (kind === 'guide' && opts?.guiding && opts?.woken) return true;
  if (!text) return false;
  return kind === 'watch' ? ASKED_TO_WATCH.test(text) : ASKED_FOR_STEPS.test(text) || ASKED_TO_WATCH.test(text);
}

export function userAsked(kind: 'watch' | 'guide'): boolean {
  return askedFor(kind, asked?.text ?? '', { woken: asked?.kind === 'woken', guiding: !!guide });
}

                                                                                         
let watchState: () => Loops['watch'] = () => null;
let watchStop: () => void = () => {};

export function registerWatch(state: () => Loops['watch'], stop: () => void) {
  watchState = state;
  watchStop = stop;
}

function loopsChanged() {
  emit('loops', loopsState());
}
                                                                    
onPlanChange(loopsChanged);

                                                                             
export function loopsPing() {
  loopsChanged();
}

   
                                                               
  
                                                                                                
                                                                                                
                                                                             
   
export function stopLoops() {
  const had = !!guide || !!watchState();
                                                                                 
  if (planTimer != null) { window.clearTimeout(planTimer); planTimer = null; }
  endPlan();
  guideGeneration++;
  guide = null;
  if (guideStop) void guideStop().catch((e) => errlog.fail({ kind: 'turn', what: 'disarm step target on stop', reason: String(e) }));
  guideStop = null;
  watchStop();
  if (had) loopsChanged();
  return had;
}

export function endGuide() {
  const had = !!guide;
  guideGeneration++;
  guide = null;
  if (guideStop) void guideStop().catch((e) => errlog.fail({ kind: 'turn', what: 'disarm step target on exit', reason: String(e) }));
  guideStop = null;
  clearInk();
  if (had) loopsChanged();
}

                                                                                               
   
                                                                                                                                                                                                                   
   






const GUIDE_MAX_STEPS = 6;
const GUIDE_MAX_MS = 5 * 60_000;

export function guideLimit(step: number, startedAt: number, now: number): 'steps' | 'time' | null {
  if (step >= GUIDE_MAX_STEPS) return 'steps';
  if (now - startedAt >= GUIDE_MAX_MS) return 'time';
  return null;
}

export async function awaitChange(next: string, goal?: string, opts?: { dwellMs?: number }, port: StepTargetController = guideSteps): Promise<boolean> {
  guide = guide ?? { goal: goal ?? next, step: 0, startedAt: Date.now() };
  const limit = guideLimit(guide.step, guide.startedAt, Date.now());
  if (limit) {
    const why = limit === 'steps' ? `after ${GUIDE_MAX_STEPS} steps` : 'after five minutes';
    endGuide();
    emit('state', 'idle', `I stopped the walkthrough ${why}. Ask me to carry on if you still need it.`);
    return false;
  }
  const target = guideTarget;
  if (!target) {
    endGuide();
    const line = 'I could not arm this step because I did not place a target. I stopped the walkthrough.';
    emit('state', 'error', line);
    emit('partial', line);
    return false;
  }
  guide.step++;
  guide.next = next;
  loopsChanged();
  if (guideStop) await guideStop();
  const generation = ++guideGeneration;
  guideStop = () => port.disarm();
  try {
    const remaining = GUIDE_MAX_MS - (Date.now() - guide.startedAt);
    const armed = await port.arm(target.point, Math.min(60_000, remaining), opts?.dwellMs);
    if (!guide || generation !== guideGeneration) {
      await port.disarm();
      return false;
    }
    const m = target.point.monitor;
    const p = toOverlay(armed.x, armed.y, m);
    draw({ kind: 'ring', id: `m${inkSeq++}`, monitor: m.id, x: p.x, y: p.y, w: armed.w / (m.scale || 1), h: armed.h / (m.scale || 1), label: armed.name || target.label, snapped: true, step: guide.step });
    return true;
  } catch (e) {
    endGuide();
    const line = `I could not arm the step target, so I stopped the walkthrough: ${friendly(e)}`;
    emit('state', 'error', line);
    emit('partial', line);
    return false;
  }
}

   
                                                                     
  
                                                                                                
                                                                                            
                                                              
   
export function watchScreenOnce(onChange: () => void, onGiveUp: (reason?: string) => void, opts?: { minutes?: number; everyMs?: number }) {
  const everyMs = Math.max(350, opts?.everyMs ?? 600);
  const until = Date.now() + Math.min(30, Math.max(1, opts?.minutes ?? 3)) * 60_000;
  const began = Date.now();
  let baseline: string | null = null;
  let stopped = false;
  let timer: number | undefined;
  let blind = 0;
  const BLIND_LIMIT = 3;

     
                                                                                                                                                                                                                      
     






  let backoff = 0;
  const waitFor = () => {
                                                                                            
                                                                                            
                                                                                                
                                                                                                
    if (Date.now() - began < 15_000) return everyMs;
    backoff = backoff ? Math.min(30_000, Math.round(backoff * 1.6)) : 5_000;
    return Math.max(everyMs, backoff);
  };

  const tick = async () => {
    if (stopped) return;
    if (Date.now() > until) {
      stopped = true;
      onGiveUp();
      return;
    }
    try {
                                                                                     
      const shots = await ipc.captureNow(false, 160);
      blind = 0;
      const sig = shots[0]?.jpeg_b64 ? cheapHash(shots[0].jpeg_b64) : null;
      if (sig) {
        if (baseline == null) baseline = sig;
        else if (sig !== baseline) {
          stopped = true;
          onChange();
          return;
        }
      }
    } catch (e) {
      blind++;
      if (blind >= BLIND_LIMIT) {
        stopped = true;
        onGiveUp(String((e as Error)?.message ?? e).slice(0, 200));
        return;
      }
    }
    timer = window.setTimeout(tick, waitFor());
  };
  timer = window.setTimeout(tick, everyMs);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}

function cheapHash(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i += 3) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
    h2 = (h2 + Math.imul(s.charCodeAt(i), 2654435761)) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
}

   
                                                                     
  
                                                                                              
                                                                                            
                                                                                             
                                                   
   
const CONFIRMED_ALOUD = new Set(['remember', 'forget', 'remind', 'task', 'routine', 'session_send', 'session_new']);

                                                                                                  
                                                                                                                                                                             









export async function warmUp() {
                                                                           
    
                                                                                            
                                                                                            
                                                                                               
                                                                                              
                                                                 
    
                                                                                            
                                                                                         
                                                                                          
                                                                      
    
                                                                                            
                                     
    
                                                                                                 
                                                                                   
                                                                                                 
                                                                                          
  void ensureLocalVoice();
                                                                                                                                                                                                                                         






  window.setTimeout(() => void bootWarmStt(), BOOT_STT_DELAY_MS);
}

                                                                                                     
const BOOT_STT_DELAY_MS = 20_000;

                                                                                       
const BOOT_STT_QUIET_MS = 4_000;
                                                                                             
const BOOT_STT_GIVE_UP_MS = 180_000;

async function bootWarmStt() {
  const cfg = sttCfgNow();
  if (cfg.stt !== 'whisper-local') return;
  if (!(await sttReady().catch(() => false))) return;
                                                                                     
                                                                                                
  const until = Date.now() + BOOT_STT_GIVE_UP_MS;
  while (!notchQuietFor(BOOT_STT_QUIET_MS)) {
    if (Date.now() > until) return;
    await new Promise((r) => window.setTimeout(r, 1_000));
  }
  if (await fullscreenOwnsScreen().catch(() => true)) return;
  await warmStt(cfg, 'launch');
                                                                                                  
                                                                                                                   
                                                                                                 
                        
  if (store.read('voice.speak', true)) await warmForAnswer(store.read('voice.voice', ''));
}
