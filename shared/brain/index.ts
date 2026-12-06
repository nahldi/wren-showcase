                                                                                                       

import * as historyMod from './history';
import * as memoryMod from './memory';
import * as remindersMod from './reminders';
import * as sessionsMod from './sessions';
import * as tasksMod from './tasks';
import * as voicesMod from './voices';
import * as sttMod from './stt';
import type { DownloadProgress } from './modelcache';
import * as localOnlyMod from './localonly';
import * as errlogMod from './errlog';
import * as store from './store';
import { say, stopSpeaking, outputLevel, type VoiceCfg } from './speech';
import { CATALOG, choose, defById, efforts, health, healthAll, cachedHealth, lastRouteChange, list as providerList, makeProvider, models, modelsProblem, pick, resolveSpoken, todayCount, usage, visionNote, type Job } from '../providers/registry';
import { DEFAULTS as ROUTING_DEFAULTS, pressure } from '../providers/routing';
import { compareRoutes, measureRoute, scoreLine, type RouteScore } from './bench';
                                                                                     
import { loopsState as readLoops, stopLoops as endLoops } from './turn';
import type { Effort, Role } from '../providers/types';

export type { Effort, Role, Health, ModelInfo, ProviderDef, PlanUsage, PlanWindow } from '../providers/types';

export {
  runTurn,
  beginListening,
  cancelListening,
  cancel,
  busy,
  isListening,
  on,
  clearInk,
  warmUp,
  warmDrawingHand,
  warmForQuestion,
  redrawCard,
  endGuide,
  guideState,
  loopsState,
  stopLoops,
  TurnError,
  QuietError,
  DeadMicError,
  MIC_DEAD_MESSAGE,
  micLooksDead,
  openMicSettings,
  closeChat,
  openThread,
} from './turn';
export type { State, Ink, Timings, TurnResult, TurnInput, Loops, ThreadEvent, SceneEvent } from './turn';
export { continueQuestion } from './continue';
export type { Directive } from './directives';
export { stripDirectives } from './directives';
export { setConfirmer } from './actions';
export type { ActionOutcome, ConfirmRequest } from './actions';
export { confirmGate, ARM_MS, type GateCard } from './confirmgate';
export * as dictation from './dictation';
export * as profile from './profile';
export { netAudit, isLocalOnly } from './net';

                                                                                               
export const providers = {
  list: () => providerList(),
  catalog: () => CATALOG.slice(),
  def: (id: string) => defById(id),
  health: (id: string, force?: boolean) => health(id, force),
  healthAll: (force?: boolean) => healthAll(force),
  cachedHealth: (id: string) => cachedHealth(id),
  models: (id: string) => models(id),
                                                                                          
                                                                                  
  modelsProblem: (id: string) => modelsProblem(id),
  efforts: (id: string, model?: string) => efforts(id, model),
                                                                                                
  shown: (): string[] | null => {
    const v = store.read<unknown>('picker.shown', null);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
  },
  pick: (role: Role) => pick(role),
                                                                                                
  visionNote: (role: Job) => visionNote(role),
                                                                                               
                                                           
  test: async (id: string, model?: string): Promise<{ ok: boolean; answer?: string; ms?: number; model?: string; error?: string }> => {
    const prov = makeProvider(id);
    if (!prov) return { ok: false, error: 'Unknown provider.' };
    const use = model || prov.def.fastModel || prov.def.defaultModel || (await models(id))[0]?.id;
    if (!use) return { ok: false, error: 'No model to test with yet.' };
    const t0 = performance.now();
    try {
      let out = '';
      const r = await prov.stream(
        {
          model: use,
          effort: 'low',
          maxTokens: 24,
          system: 'Answer in four words or fewer.',
          messages: [{ role: 'user', content: [{ type: 'text', text: 'In four words or fewer, say that you are working.' }] }],
        },
        (c: string) => {
          out += c;
        },
      );
      const answer = (r.text || out).trim().slice(0, 120);
      return answer
        ? { ok: true, answer, ms: Math.round(performance.now() - t0), model: r.model ?? use }
        : { ok: false, error: 'The route answered with nothing.', ms: Math.round(performance.now() - t0) };
    } catch (e: any) {
      return { ok: false, error: String(e?.message ?? e).slice(0, 220), ms: Math.round(performance.now() - t0) };
    }
  },
                                                     
    
                                                                                           
                                                                                              
                                                                                                   
  choose: async (role: Role, provider: string, model?: string, effort?: Effort | null) => {
    choose(role, provider, model, effort);
    await store.set({ models: { [role]: { provider, model: model ?? '', effort } } });
    return pick(role);
  },
  spoken: (said: string) => resolveSpoken(said),
                                                                                            
  usage: (id: string) => usage(id),
     
                                                                            
    
                                                                                            
                                                                                              
                                                                                              
                                                                 
     
  routing: {
    defaults: () => ({ ...ROUTING_DEFAULTS }),
    pressure: async (id: string) => pressure(await usage(id)),
    lastChange: () => lastRouteChange(),
    todayCount: (id: string) => todayCount(id),
  },
     
                                                                                            
                                                                                            
                                                                                      
     
  measure: (id: string, model?: string, blind?: boolean) => measureRoute(id, model, undefined, { blind }),
                                                                                               
                                                                              
  compare: (ids: string[], blind?: boolean) => compareRoutes(ids, { blind }),
  scoreLine: (s: RouteScore) => scoreLine(s),
};

                                                                
export const voices = {
  list: () => voicesMod.list(store.secrets()),
                                                                                             
  automatic: () => voicesMod.resolveVoiceAtCall(''),
  default: () => voicesMod.defaultVoice(store.secrets()),
  advice: () => voicesMod.voiceAdvice(store.secrets()),
  parse: (id: string) => voicesMod.parseVoice(id),
  preview: async (id: string, line?: string) => {
    let outcome: { status: 'spoken' | 'failed' | 'stopped' | 'held'; reason?: string } | null = null;
    const handled = await say(line ?? 'This is how I will sound when I answer you.', {
      speak: true,
      voice: id,
      rate: store.read('voice.rate', 0),
      volume: store.read('voice.volume', 1),
      strictVoice: true,
      onResult: (result) => { outcome = result; },
    });
    const result = (outcome ?? (handled ? { status: 'spoken' } : { status: 'failed', reason: 'synthesis-failed' })) as { status: 'spoken' | 'failed' | 'stopped' | 'held'; reason?: string };
    if (result.status === 'failed') {
      const { previewFailureMessage } = await import('./speech');
      throw Object.assign(new Error(previewFailureMessage(result.reason)), { reason: result.reason });
    }
    return result;
  },
  choose: (id: string) => store.set({ voice: { voice: id } }),
  preload: () => voicesMod.preloadKokoro(),
  release: () => voicesMod.releaseVoiceModel(),
  available: () => voicesMod.kokoroAvailable(),
                                                                      
  download: (onP?: (p: DownloadProgress) => void) => voicesMod.download(onP),
  onProgress: (fn: (p: DownloadProgress) => void) => voicesMod.onProgress(fn),
  cacheSize: () => voicesMod.cacheSize(),
  cacheWhere: () => voicesMod.cacheWhere(),
  clearCache: () => voicesMod.clearCache(),
                                                                               
  rescan: () => voicesMod.rescan(store.secrets()),
                                                                                         
  natural: () => voicesMod.naturalVoices(),
  openNaturalSettings: () => voicesMod.openNaturalVoiceSettings(),
                                                                                   
  fetchState: () => voicesMod.localFetchState(),
                                                                           
  fetchNow: () => voicesMod.ensureLocalVoice({ delayMs: 0 }),
                                                                              
  onFetch: (fn: (s: voicesMod.LocalFetchState) => void): (() => void) => {
    const offLocal = voicesMod.onLocalFetch(fn);
    let offRemote: (() => void) | null = null;
    let gone = false;
    void import('../ipc')
      .then(({ listen }) => listen<voicesMod.LocalFetchState>(voicesMod.LOCAL_FETCH_EVENT, (e) => fn(e.payload)))
      .then((un) => { if (gone) un(); else offRemote = un; })
      .catch(() => {});
    return () => { gone = true; offLocal(); offRemote?.(); };
  },
};
export type { LocalFetchState } from './voices';

                                                                                  
export const speech = {
  download: (onP?: (p: DownloadProgress) => void) => sttMod.download(store.read('voice.whisperModel', 'onnx-community/whisper-base'), onP),
  onProgress: (fn: (p: DownloadProgress) => void) => sttMod.onProgress(fn),
  ready: () => sttMod.ready(),
  cacheSize: () => sttMod.cacheSize(),
  cacheWhere: () => sttMod.cacheWhere(),
  clearCache: () => sttMod.clearCache(),
                                                        
  note: 'Local speech runs on this PC with no network at all, but the model has to be downloaded once first. Do that while you are online and local-only mode will work offline afterwards.',
};

export { bytesWords } from './modelcache';
export type { DownloadProgress, CacheInfo } from './modelcache';

                                                                                              
                                            
export async function speak(text: string, cfg?: Partial<VoiceCfg>): Promise<boolean> {
  const spoken = await say(text, {
    speak: store.read('voice.speak', true),
    voice: store.read('voice.voice', 'system:default'),
    rate: store.read('voice.rate', 0),
    volume: store.read('voice.volume', 1),
    ...cfg,
  });
  if (cfg?.volunteered === true) {
    const { rememberVolunteeredResult } = await import('./turn');
    await rememberVolunteeredResult(spoken, null, text);
  }
  return spoken;
}

export { stopSpeaking, outputLevel };

export const tasks = {
  start: (spec: tasksMod.StartSpec) => tasksMod.start(spec),
  list: () => tasksMod.list(),
  get: (id: string) => tasksMod.get(id),
  running: () => tasksMod.running(),
  stop: (id: string) => tasksMod.stop(id),
  reply: (id: string, text: string) => tasksMod.reply(id, text),
  forget: (id: string) => tasksMod.forget(id),
  onUpdate: (fn: (t: tasksMod.Task) => void) => tasksMod.onUpdate(fn),
  stopAll: () => tasksMod.stopAll(),
};
export type { Task, TaskStatus } from './tasks';

export const sessions = {
  list: (limit?: number) => sessionsMod.list(limit),
                                                                                           
                                                                            
  problem: () => sessionsMod.problem(),
                                                                                            
  live: () => sessionsMod.liveOnly(),
  find: (said: string) => sessionsMod.find(said),
  send: (nameOrId: string, message: string, opts?: { allowCopy?: boolean }) => sessionsMod.send(nameOrId, message, opts),
  create: (spec: sessionsMod.CreateSpec) => sessionsMod.create(spec),
  finishedLine: (kind: string, title: string) => sessionsMod.finishedLine(kind, title),
  invalidate: () => sessionsMod.invalidate(),
};
export type { CreateSpec, Session, LiveSession, SendResult } from './sessions';

                                                                       
export const errors = {
  list: (limit?: number) => errlogMod.list(limit),
  recent: () => errlogMod.recentFailures(),
  clear: () => errlogMod.clear(),
  path: errlogMod.LOG_PATH,
};
export type { FailEntry } from './errlog';

export const memory = {
  list: () => memoryMod.list(),
  add: (fact: string) => memoryMod.add(fact, 'you'),
  forget: (match: string) => memoryMod.forget(match),
  edit: (id: string, text: string) => memoryMod.edit(id, text),
  clear: () => memoryMod.clear(),
  lines: (limit?: number) => memoryMod.lines(limit),
                                                                                               
                                                                      
  withActive: () => memoryMod.withActive(),
  budget: memoryMod.PROMPT_BUDGET,
                                                                                           
                                                                                              
  problem: () => memoryMod.problem(),
  invalidate: () => memoryMod.invalidate(),
};
export type { Fact } from './memory';

export const history = {
  list: (limit?: number) => historyMod.list(limit),
                                                                                            
  problem: () => historyMod.problem(),
  get: (id: string) => historyMod.get(id),
  remove: (id: string) => historyMod.remove(id),
  clear: () => historyMod.clear(),
};
export type { Turn } from './history';

                                                                      
export const reminders = {
  list: (includeDone?: boolean) => remindersMod.list(includeDone),
  add: (text: string, when: remindersMod.When) => remindersMod.add(text, when),
  remove: (id: number) => remindersMod.remove(id),
  snooze: (id: number, minutes?: number) => remindersMod.snooze(id, minutes),
  upcoming: (n?: number) => remindersMod.upcoming(n),
                                                                                    
  onDue: (fn: (r: { id: number; text: string; kind: string }) => void) => remindersMod.onDue(fn),
                                                                                  
  onChanged: (fn: () => void) => remindersMod.onChanged(fn),
  whenWords: (at: number) => remindersMod.whenWords(at),
                                                                                               
  remindsAloud: (kind: string | undefined) => remindersMod.remindsAloud(kind),
};
export type { Reminder } from './reminders';

export const watch = {
  start: async (what: string, minutes: number) => (await import('./watch')).startWatch(what, minutes),
  cancel: async () => (await import('./watch')).cancelWatch(),
  current: async () => (await import('./watch')).current(),
  onAlert: async (fn: (line: string) => void) => (await import('./watch')).onAlert(fn),
};

   
                                                                          
  
                                                                                                 
                                                                                               
                                                                       
   
export const loops = {
  state: () => readLoops(),
  stop: () => endLoops(),
};

                                                    
export const localOnly = {
  get: () => store.localOnly(),
  set: (on: boolean) => store.setLocalOnlyMode(on),
  proof: () => localOnlyMod.proof(),
  willChange: () => localOnlyMod.willChange(),
  clearAudit: () => localOnlyMod.clearNetAudit(),
};

export const settings = {
  get: () => store.get(),
  read: store.read,
  set: (patch: any) => store.set(patch),
  onChange: (fn: (s: any) => void) => store.onChange(fn),
  secrets: () => store.secrets(),
  has: (secret: string) => store.has(secret),
  start: () => store.start(),
};
