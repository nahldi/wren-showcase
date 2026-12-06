                                                           
  
                                                                                            
                                                                           
import { anthropic, anthropicEfforts, gemini, geminiEfforts, ollama, openaiCompat } from './adapters';
import { byMaker, describeModel, fastAvailable, fastOn } from './catalog';
import { claudeCli, codexCli, codexLiveModels, codexModelsProblem, lastSeenUsage, releaseCliWarm, warmCodexTiers } from './cli';
import { CURRENT_MODEL, chatgptWeb } from './chatgptweb';
import { RESPONSES_MODELS, openaiResponses, responsesEfforts } from './responses';
import { isLocalOnly } from '../brain/net';
import { confirmedBad, coolDown, isCooling, noteHealth, policy, pressure, rateLimited, resetsIn, shouldMove, SIGNED_OUT_MS, SIGNED_OUT_WHY, signedOut, usageLimit, type Pressure } from './routing';
import type { Effort, Health, ModelInfo, PlanUsage, Provider, ProviderDef, Role, StreamOpts, StreamResult } from './types';

const CLI_EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

                                                                                                   
const DEFS: ProviderDef[] = [
  {
    id: 'claude-plan',
    label: 'Claude plan (your claude CLI)',
    kind: 'claude-cli',
    auth: 'claude-cli',
    transport: 'cli',
    program: 'claude',
    install: 'npm i -g @anthropic-ai/claude-code',
    blurb: 'Runs your own installed claude command, signed in to your Claude Pro or Max plan. No key needed.',
    coords: 'pixels',
    defaultModel: 'claude-sonnet-5-5',
    fastModel: 'claude-haiku-5-5',
    efforts: CLI_EFFORTS,
    defaultEffort: 'low',
    suggested: [
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest)', vision: true },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', vision: true },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', vision: true },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', vision: true },
      { id: 'claude-fable-5-1', label: 'Claude Fable 5.1', vision: true },
    ],
  },
  {
    id: 'chatgpt-plan',
    label: 'ChatGPT plan (your codex CLI)',
    kind: 'codex-cli',
    auth: 'codex-cli',
    transport: 'cli',
    program: 'codex',
    install: 'npm i -g @openai/codex',
                                                                   

    blurb: 'Runs your own installed codex command, signed in to your ChatGPT plan. The answer arrives in one piece after a few seconds rather than word by word, and it costs about 22k tokens of your plan per question.',
    coords: 'pixels',
                                                                                                
                                                                                               
                                                                             
                                                                                          
                                                                                             
                                                      
    defaultModel: 'gpt-6.1-sol',
    fastModel: 'gpt-6.1-terra',
    oneShot: true,
    efforts: CLI_EFFORTS,
    defaultEffort: 'low',
    suggested: [
      { id: 'gpt-6.1-sol', label: 'GPT-6.1-Sol', vision: true },
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', vision: true },
      { id: 'gpt-6-astra', label: 'GPT-6-Astra', vision: true },
      { id: 'gpt-6-luna', label: 'GPT-6-Luna', vision: true },
    ],
  },
  {
                                                                                                
                                                                                               
                                                                                               
                                                     
    id: 'chatgpt-web',
    label: 'ChatGPT website (fragile)',
                                                                                             
                                                                                                  
                                                                                   
    kind: 'chatgpt-web',
    auth: 'web-session',
    transport: 'http',
    blurb:
      'The fragile one, and the only route that spends your ordinary ChatGPT chat allowance rather than your Codex allowance. Wren opens a real ChatGPT window, you sign in once by hand, and after that Wren types your question in it and reads the answer back the way you would. You can watch the window or take it over at any time. Measured here: the first words arrive in about 3 seconds, while the Codex route says nothing for about 4.5. It can break whenever OpenAI changes the website, and Wren will never pick it for you.',
    coords: 'pixels',
    defaultModel: CURRENT_MODEL,
    efforts: ['low', 'medium', 'high'],
    defaultEffort: 'low',
    suggested: [{ id: CURRENT_MODEL, label: 'Whatever ChatGPT is set to', vision: true, note: 'Open the ChatGPT window once and Wren reads the real model list out of its own menu.' }],
  },
  {
    id: 'gemini',
    label: 'Google Gemini (free key)',
    kind: 'gemini',
    auth: 'key',
    transport: 'http',
    secret: 'gemini_key',
    free: true,
    blurb: 'Free tier with an AI Studio key. Fast, and the best of the cloud routes at pointing at things on screen.',
    keyUrl: 'https://aistudio.google.com/apikey',
    coords: 'norm1000',
    defaultModel: 'gemini-2.5-flash',
    fastModel: 'gemini-2.5-flash-lite',
    efforts: ['low', 'medium', 'high'],
    defaultEffort: 'low',
    suggested: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', vision: true, free: true },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (fastest)', vision: true, free: true },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', vision: true },
    ],
  },
  {
    id: 'groq',
    label: 'Groq (free key)',
    kind: 'openai',
    auth: 'key',
    transport: 'http',
    secret: 'groq_key',
    free: true,
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    blurb: 'The quickest free cloud route, and it also powers free cloud speech recognition.',
    coords: 'pixels',
    defaultModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    suggested: [{ id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout', vision: true, free: true }],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (free models)',
    kind: 'openai',
    auth: 'key',
    transport: 'http',
    secret: 'openrouter_key',
    free: true,
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    blurb: 'One free key, dozens of free models. Wren lists the free ones first.',
    coords: 'pixels',
    defaultModel: 'meta-llama/llama-4-maverick:free',
    suggested: [],
  },
  {
    id: 'ollama',
    label: 'Ollama (on this PC)',
    kind: 'openai',
    auth: 'none',
    transport: 'http',
    local: true,
    free: true,
    baseUrl: 'http://127.0.0.1:11434',
    blurb: 'Private and offline. Pick a vision model such as qwen2.5vl or gemma3 so it can see your screen.',
    coords: 'pixels',
    defaultModel: 'qwen2.5vl:7b',
    suggested: [
      { id: 'qwen2.5vl:7b', label: 'Qwen2.5-VL 7B', vision: true },
      { id: 'gemma3:12b', label: 'Gemma 3 12B', vision: true },
    ],
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (on this PC)',
    kind: 'openai',
    auth: 'none',
    transport: 'http',
    local: true,
    free: true,
    baseUrl: 'http://127.0.0.1:1234/v1',
    blurb: 'Whatever you have loaded in LM Studio, served from this machine.',
    coords: 'pixels',
    defaultModel: '',
    suggested: [],
  },
  {
    id: 'llamacpp',
    label: 'llama.cpp (on this PC)',
    kind: 'openai',
    auth: 'none',
    transport: 'http',
    local: true,
    free: true,
    baseUrl: 'http://127.0.0.1:8080/v1',
    blurb: 'A llama-server you started yourself. Use a vision build for screen questions.',
    coords: 'pixels',
    defaultModel: '',
    suggested: [],
  },
  {
    id: 'anthropic-key',
    label: 'Anthropic API key',
    kind: 'anthropic',
    auth: 'key',
    transport: 'http',
    secret: 'anthropic_key',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    blurb: 'Pay as you go Claude. Streams fastest of the Claude routes because there is no process to start.',
    coords: 'pixels',
    defaultModel: 'claude-sonnet-5-5',
    fastModel: 'claude-haiku-5-5',
                                                                                               
                                                                                             
                                                                                          
                                                                                              
                                          
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    defaultEffort: 'low',
    suggested: [
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', vision: true },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', vision: true },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', vision: true },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', vision: true },
    ],
  },
  {
    id: 'openai-key',
    label: 'OpenAI API key',
    kind: 'openai',
    auth: 'key',
    transport: 'http',
    secret: 'openai_key',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    blurb: 'Pay as you go GPT through the documented Responses API, billed to your own key. Separate from your ChatGPT plan, and it streams word by word. Also unlocks OpenAI voices.',
    coords: 'pixels',
    defaultModel: 'gpt-6.1-sol',
    fastModel: 'gpt-6.1-terra',
    efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
    defaultEffort: 'low',
    suggested: RESPONSES_MODELS,
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    kind: 'openai',
    auth: 'key',
    transport: 'http',
    secret: 'custom_key',
    baseUrl: '',
    blurb: 'Any server that speaks the OpenAI chat API: vLLM, Together, DeepSeek, your own gateway.',
    coords: 'pixels',
    defaultModel: '',
    suggested: [],
  },
];

   
                                                                                                 
                                                                                               
                                                                                                
                                                                                            
   
export const CATALOG: ProviderDef[] = byMaker(DEFS);

export function defById(id: string): ProviderDef | undefined {
  return CATALOG.find((d) => d.id === id);
}

let settingsRef: any = {};
let secretNamesRef: string[] = [];
                                                                                           
                                                                                     
let secretsKnownRef = true;

                                                                        
export function configure(settings: any, secretNames: string[], secretsKnown = true) {
  const before = routeKey();
  settingsRef = settings ?? {};
  secretNamesRef = secretNames ?? [];
  secretsKnownRef = secretsKnown !== false;
  if (routeKey() !== before) releaseCliWarm();
  cache.clear();
                                                                                               
                                                                                           
  const m = settingsRef?.models ?? {};
  const chat = m.chat?.provider ?? '';
  if ((['chat', 'fast', 'voice', 'draw', 'vision'] as Job[]).some((j) => (m[j]?.provider || chat) === 'chatgpt-plan' && fastWanted(j, 'chatgpt-plan'))) warmCodexTiers();
}

function routeKey() {
  const m = settingsRef?.models ?? {};
  return JSON.stringify([m.chat, m.fast, m.vision, m.agent, settingsRef?.localOnly]);
}

const built = new Map<string, Provider>();

export function makeProvider(id: string): Provider | null {
  const base = defById(id);
  if (!base) return null;
  const override = settingsRef?.providers?.[id] ?? {};
  const def: ProviderDef = { ...base, baseUrl: override.baseUrl || base.baseUrl, stream: override.stream ?? base.stream };
  const key = `${id}|${def.baseUrl ?? ''}|${def.stream ? 's' : ''}`;
  const hit = built.get(key);
  if (hit) return hit;
  const names = () => secretNamesRef;
  const keysReadable = () => secretsKnownRef;
  let p: Provider;
  switch (id) {
    case 'claude-plan':
      p = claudeCli(def);
      break;
    case 'chatgpt-plan':
      p = codexCli(def);
      break;
    case 'chatgpt-web':
                                                                                  
      p = chatgptWeb(def);
      break;
    case 'anthropic-key':
      p = anthropic(def, names, keysReadable);
      break;
    case 'openai-key':
                                                                 
      p = openaiResponses(def, names, keysReadable);
      break;
    case 'gemini':
      p = gemini(def, names, keysReadable);
      break;
    case 'ollama':
      p = ollama(def);
      break;
    default:
      p = openaiCompat(def, names, keysReadable);
  }
  built.set(key, p);
  return p;
}

                                                                        

const cache = new Map<string, { at: number; h: Health }>();
const inflight = new Map<string, Promise<Health>>();
   
                                                                                              
                                                                      
  
                                                                                              
                                                                                               
                                                                                                
                                                                                             
                                                         
   
const TTL = 10 * 60_000;

   
                                                                                                
                                                                          
  
                                                                                            
                                                                                                
                                                                                              
                                     
   
export function cachedHealth(id: string): Health | null {
  const c = cache.get(id);
  if (!c) return null;
  return Date.now() - c.at < TTL ? c.h : null;
}

                                                                                            
export function healthAge(id: string): number | null {
  const c = cache.get(id);
  return c ? Date.now() - c.at : null;
}

export async function health(id: string, force = false): Promise<Health> {
  if (!force) {
    const c = cachedHealth(id);
    if (c) return c;
  }
  const running = inflight.get(id);
  if (running) return running;
  const p = (async () => {
    const prov = makeProvider(id);
    if (!prov) {
      return { id, state: 'error' as const, ok: false, detail: 'Unknown provider.', ms: 0, checkedAt: Date.now() };
    }
    if (isLocalOnly() && !prov.def.local) {
      return { id, state: 'blocked-local-only' as const, ok: false, detail: `Local-only mode is on, so ${prov.def.label} is switched off.`, fix: 'Turn off local-only in Settings', ms: 0, checkedAt: Date.now() };
    }
    try {
      return await prov.health();
    } catch (e: any) {
      return { id, state: 'error' as const, ok: false, detail: String(e?.message ?? e).slice(0, 200), ms: 0, checkedAt: Date.now() };
    }
  })();
  inflight.set(id, p);
  try {
    const h = await p;
    cache.set(id, { at: Date.now(), h });
                                                                                                
                                                                                                
    noteHealth(id, h.state, h.ok);
    return h;
  } finally {
    inflight.delete(id);
  }
}

                                                                                          
export async function healthAll(force = false): Promise<Health[]> {
  const out: Health[] = [];
  const ids = CATALOG.map((d) => d.id);
  for (let i = 0; i < ids.length; i += 3) {
    out.push(...(await Promise.all(ids.slice(i, i + 3).map((id) => health(id, force)))));
  }
  return out;
}

                                                                                          
                                                             
export async function usage(id: string): Promise<PlanUsage | null> {
  const direct = lastSeenUsage(id);
  if (direct) return direct;
                                                                                  
  const d = defById(id);
  if (!d || d.transport !== 'cli') return null;
  const h = await health(id).catch(() => null);
  return h?.usage ?? lastSeenUsage(id);
}

   
                                                                            
  
                                                                                               
                                                                                              
                                        
   
export function modelsProblem(id: string): string {
  if (id === 'chatgpt-plan') return codexModelsProblem();
  return '';
}

export async function models(id: string): Promise<ModelInfo[]> {
  const prov = makeProvider(id);
  if (!prov) return [];
  try {
    const live = await prov.listModels();
    return live.length ? live : prov.def.suggested;
  } catch {
    return prov.def.suggested;
  }
}

                                                                                                   
export async function efforts(id: string, model?: string): Promise<{ list: Effort[]; def?: Effort }> {
  const d = defById(id);
  if (!d) return { list: [] };
                                                                                            
  if (id === 'openai-key' && model) return responsesEfforts(model);
                                                                                               
                                                                                               
                                                                                              
                                                              
  if (id === 'anthropic-key' && model) return { list: anthropicEfforts(model), def: anthropicEfforts(model).length ? d.defaultEffort : undefined };
  if (id === 'gemini' && model) return { list: geminiEfforts(model), def: geminiEfforts(model).length ? d.defaultEffort : undefined };
  if (model) {
    const live = (await models(id)).find((m) => m.id === model);
    if (live?.efforts?.length) return { list: live.efforts, def: live.defaultEffort ?? d.defaultEffort };
  }
  return { list: d.efforts ?? [], def: d.defaultEffort };
}

                                                                                               
export type RouteMove = { from: string; to: string; reason: string; sentence: string };

export type Choice = { provider: string; model: string; effort?: Effort; def: ProviderDef; moved?: RouteMove;                                                     speed?: 'fast' };

                                                                                              
let lastMove: RouteMove | null = null;

export function lastRouteChange(): RouteMove | null {
  return lastMove;
}

                                                                                           
export function noteRateLimit(id: string, e: any): boolean {
  const r = rateLimited(e);
  if (r.limited) coolDown(id, r.retryMs, r.daily ? 'it is out of free requests for today' : 'it is rate limited');
  return r.limited;
}

export { countTurn, todayCount } from './routing';

   
                                                                                       
   
const FALLBACK: Record<string, string[]> = {
  'claude-plan': ['chatgpt-plan', 'anthropic-key', 'openai-key'],
  'chatgpt-plan': ['claude-plan', 'anthropic-key', 'openai-key'],
  'anthropic-key': ['claude-plan', 'chatgpt-plan', 'openai-key'],
  'openai-key': ['chatgpt-plan', 'claude-plan', 'anthropic-key'],
};

                                                                                                
                                                                                             
export function planTwin(from: string): Choice | null {
  for (const id of FALLBACK[from] ?? []) {
    const def = defById(id);
    if (!def || isLocalOnly() || isCooling(id).cooling) continue;
    if (def.secret && !secretNamesRef.includes(def.secret)) continue;
    const h = cachedHealth(id);
    if (h && !h.ok && confirmedBad(id, h.state)) continue;
                                                                                          
    const chat = settingsRef?.models?.chat;
    const model = chat?.provider === id && chat.model ? chat.model : def.defaultModel;
    if (!model) continue;
    return { provider: id, model, effort: chat?.provider === id ? chat.effort : def.defaultEffort, def };
  }
  return null;
}

   
                                                                                          
                                                                                          
                                                                                    
   


                                                                                 
export class BothSignedOut extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BothSignedOut';
  }
}

export async function streamOnPlans(
  choice: Choice,
  prov: Provider,
  opts: StreamOpts,
  onDelta: (t: string) => void,
  onMove?: (to: Choice, why: string) => void,
  make: (id: string) => Provider | null = makeProvider,
): Promise<{ res: StreamResult; choice: Choice }> {
  let streamed = false;
  const tap = (t: string) => {
    if (t) streamed = true;
    onDelta(t);
  };
  try {
    return { res: await prov.stream(opts, tap), choice };
  } catch (e) {
    const lim = usageLimit(e);
                                                                                       
                                                                                               
                                                                                                   
                                                     
    const out = !lim.limited && signedOut(e);
    if ((!lim.limited && !out) || streamed || opts.signal?.aborted || !FALLBACK[choice.provider]) throw e;
    if (out) coolDown(choice.provider, SIGNED_OUT_MS, SIGNED_OUT_WHY, SIGNED_OUT_MS);
    else {
      const resets = (lastSeenUsage(choice.provider) ?? []).filter((w) => w.usedPct >= 95 && w.resetsAt && w.resetsAt > Date.now()).map((w) => w.resetsAt!);
      const until = lim.untilMs ?? (resets.length ? Math.max(...resets) : Date.now() + 30 * 60_000);
      coolDown(choice.provider, until - Date.now(), 'its plan is used up', 7 * 24 * 3600_000);
    }
    const twin = planTwin(choice.provider);
    const other = twin ? make(twin.provider) : null;
    if (!twin || !other) throw e;
    const offered = (twin.def.suggested.find((m) => m.id === twin.model)?.efforts ?? twin.def.efforts ?? []) as Effort[];
    const effort = opts.effort && offered.includes(opts.effort) ? opts.effort : twin.effort;
    const why = `${choice.def.label} is ${out ? 'signed out' : 'used up'}: ${String((e as Error)?.message ?? e).slice(0, 120)}`;
    onMove?.(twin, why);
                                                                                                   
                                                                  
    const { speed: _notHere, ...plain } = opts;
    try {
      return { res: await other.stream({ ...plain, model: twin.model, effort }, onDelta), choice: { ...twin, effort } };
    } catch (e2) {
                                                                              
                                                                                                
                                                                                                
                                                                                 
      if (out && !opts.signal?.aborted && twin.def.transport === 'cli' && signedOut(e2)) {
        coolDown(twin.provider, SIGNED_OUT_MS, SIGNED_OUT_WHY, SIGNED_OUT_MS);
        throw new BothSignedOut(`${choice.def.label} and ${twin.def.label} are both signed out. Sign one in again on the Models page.`);
      }
      throw e2;
    }
  }
}

export function list(): ProviderDef[] {
  return isLocalOnly() ? CATALOG.filter((d) => d.local) : CATALOG.slice();
}

   
                                                                                   
  
                                                                                    
  
                                                                                                
                                                                                                 
                                                         
                                                                                            
                                                                                          
                                                                                              
   
   
                                                                                 
                                                                                              
   
export type Job = Role | 'voice' | 'draw';

                                                                                               
export function fastWanted(role: Job, provider: string): boolean {
  return fastOn(settingsRef?.models?.[role], role, provider);
}

                                                                                               
                                                                                                  
                                                                              
function withSpeed(role: Job, c: Choice | null): Choice | null {
  if (!c) return c;
                                                                                                 
                                                       
  const { speed: _answers, ...plain } = c;
  const own = settingsRef?.models?.[role]?.provider || settingsRef?.models?.chat?.provider || '';
  if (plain.provider !== own || !fastWanted(role, plain.provider) || !fastAvailable(plain.provider, plain.model)) return plain;
  return { ...plain, speed: 'fast' };
}

export function pick(role: Job, opts: { quiet?: boolean } = {}): Choice | null {
                                                                              
                                                                  



  if (role !== 'chat' && !settingsRef?.models?.[role]?.provider) return withSpeed(role, pick('chat', opts));
  const chosen = settingsRef?.models?.[role] ?? {};
  const order: string[] = [];
  if (chosen.provider) order.push(chosen.provider);
  if (role !== 'chat') {
    const chat = settingsRef?.models?.chat?.provider;
    if (chat) order.push(chat);
  }
                                                                                               
  const rest = isLocalOnly()
    ? CATALOG.filter((d) => d.local).map((d) => d.id)
    : ['claude-plan', 'chatgpt-plan', 'gemini', 'groq', 'ollama', 'lmstudio', 'llamacpp', 'openrouter', 'anthropic-key', 'openai-key', 'custom'];
  for (const id of rest) if (!order.includes(id)) order.push(id);

  const p = policy(settingsRef);
  const preferred = order[0];
  type Cand = { id: string; def: ProviderDef; model: string; effort?: Effort; hold?: string; at?: Pressure };
  const cands: Cand[] = [];

  for (const id of order) {
    const def = defById(id);
    if (!def) continue;
    if (isLocalOnly() && !def.local) continue;
    const h = cachedHealth(id);
    if (h && !h.ok && confirmedBad(id, h.state)) continue;
                                                                                               
                                                                                        
                                                                                                
                                                                                              
    const wanted = role === 'fast' ? def.fastModel || def.defaultModel : def.defaultModel;
    const live = def.kind === 'codex-cli' ? codexLiveModels() : null;
    const resolved = live ? (wanted && live.ids.has(wanted) ? wanted : live.defaultId || wanted) : wanted;
    const model = (chosen.provider === id && chosen.model) || resolved || settingsRef?.providers?.[id]?.model || '';
    if (!model && !def.suggested.length) continue;                                   
    const effort: Effort | undefined = (chosen.provider === id && chosen.effort) || def.defaultEffort;
    const base: Cand = { id, def, model: model || def.suggested[0]?.id || '', effort };

    const cool = isCooling(id);
    if (cool.cooling) {
      cands.push({ ...base, hold: cool.why });
      continue;
    }
                                                                                                 
                                                    
    if (id === preferred) {
                                                                                             
      const m = shouldMove(role === 'voice' ? 'fast' : role === 'draw' ? 'chat' : role, lastSeenUsage(id), p, lastMove?.from === id);
      if (m.move) {
        cands.push({ ...base, hold: m.why, at: m.at });
        continue;
      }
    }
    cands.push(base);
  }

  const open = cands.filter((c) => !c.hold);
  let take: Cand | undefined;
  if (!open.length) {
                                                                                            
    take = cands[0];
  } else if (open[0].id === preferred) {
    take = open[0];                                               
  } else {
                                                                                               
                                                                                              
                                                                                           
                                                                                               
                                               
    take = open.slice().sort((a, b) => pressure(lastSeenUsage(a.id), p).score - pressure(lastSeenUsage(b.id), p).score)[0];
  }
  const free = open.length ? take : undefined;
  if (!take) return null;

  const held = cands.find((c) => c.id === preferred && c.hold);
                                                                                            
                                           
  if (opts.quiet) return withSpeed(role, { provider: take.id, model: take.model, effort: take.effort, def: take.def });
  if (free && held && free.id !== preferred) {
    const from = defById(preferred)?.label ?? preferred;
    const reset = held.at ? ` ${resetsIn(held.at)}` : '';
    lastMove = {
      from: preferred,
      to: take.id,
      reason: held.hold ?? '',
      sentence: `${from} is nearly used up: ${held.hold}. So this answer is from ${take.def.label}.${reset}`.replace(/\s+$/, ''),
    };
  } else if (lastMove && take.id === lastMove.from) {
    lastMove = null;                                                                    
  }
  return withSpeed(role, { provider: take.id, model: take.model, effort: take.effort, def: take.def, moved: take.id === lastMove?.to ? lastMove : undefined });
}

                                                                                         
  
                                                                                             
                                                                                                
                                                                                              
                                                                                                   
export function choose(role: Job, provider: string, model?: string, effort?: Effort | null) {
  settingsRef.models ??= {};
  const prev = settingsRef.models[role] ?? {};
  settingsRef.models[role] = { provider, model: model ?? (prev.provider === provider ? prev.model : ''), effort: effort === null ? undefined : (effort ?? (prev.provider === provider ? prev.effort : undefined)) };
  releaseCliWarm();
  return settingsRef.models[role];
}

                                                                               

   
                                                                                                
                                                                                               
                                            
   
export function sees(provider: string, model: string): boolean {
  if (!provider || !model) return false;
  try {
    return describeModel(provider, model).vision === true;
  } catch {
    return false;
  }
}

   
                                                                                                                                                                                                                                
   



export function visionBackup(job: Job): Choice | null {
  const own = pick(job, { quiet: true });
  if (!own || sees(own.provider, own.model)) return null;
  const answers = pick('chat', { quiet: true });
  if (answers && !(answers.provider === own.provider && answers.model === own.model) && sees(answers.provider, answers.model)) return answers;
  for (const def of CATALOG) {
    if (isLocalOnly() && !def.local) continue;
    const h = cachedHealth(def.id);
    if (!h || !h.ok) continue;
    const model = settingsRef?.providers?.[def.id]?.model || def.defaultModel || def.suggested[0]?.id || '';
    if (!sees(def.id, model)) continue;
    return { provider: def.id, model, effort: def.defaultEffort, def };
  }
  return null;
}

                                                                                                
export function visionNote(job: Job): string {
  const own = pick(job, { quiet: true });
  if (!own || sees(own.provider, own.model)) return '';
  const backup = visionBackup(job);
  const ownName = describeModel(own.provider, own.model).name;
  if (!backup) return `${ownName} cannot see pictures, and no connected model can read the screen for it`;
  return `${ownName} cannot see pictures, so ${describeModel(backup.provider, backup.model).name} reads the screen for it`;
}

const READER_SYSTEM = [
  'You read screenshots for another model that cannot see them.',
  'Write what the pictures show that bears on the question: the app or page, the text that matters copied exactly, numbers, errors, what is selected or highlighted, and where things are (top left, middle, bottom right).',
  'Plain sentences, no preamble, no answer to the question itself. Under 250 words.',
].join(' ');

   
                                                                                             
                                                                                               
                                                                 
   
export async function readPictures(reader: Choice, images: { mime: string; data: string }[], question: string, signal?: AbortSignal): Promise<string> {
  const p = makeProvider(reader.provider);
  if (!p) throw new Error(`${reader.def.label} is not available to read the screen.`);
  const r = await p.stream(
    {
      model: reader.model,
      effort: reader.effort,
      system: READER_SYSTEM,
      maxTokens: 700,
      signal,
      thinking: 'off',
      messages: [{ role: 'user', content: [...images.map((i) => ({ type: 'image' as const, mime: i.mime, data: i.data })), { type: 'text' as const, text: `The question: ${question}` }] }],
    },
    () => {},
  );
  return r.text.trim();
}

                                                                                     
export function resolveSpoken(said: string): ProviderDef | null {
  const s = said.toLowerCase();
  const tests: [RegExp, string][] = [
    [/\bclaude\b|\banthropic\b/, 'claude-plan'],
    [/\bchat ?gpt\b|\bgpt\b|\bcodex\b|\bopen ?ai\b/, 'chatgpt-plan'],
    [/\bgemini\b|\bgoogle\b/, 'gemini'],
    [/\bgroq\b/, 'groq'],
    [/\bopen ?router\b/, 'openrouter'],
    [/\bollama\b|\blocal\b|\boffline\b|\bmy (pc|machine|computer)\b/, 'ollama'],
    [/\blm ?studio\b/, 'lmstudio'],
    [/\bllama ?\.?cpp\b/, 'llamacpp'],
  ];
  for (const [re, id] of tests) {
    if (re.test(s)) {
      const d = defById(id);
      if (d && (!isLocalOnly() || d.local)) return d;
                                                                                  
      if (isLocalOnly()) return CATALOG.find((x) => x.local) ?? null;
    }
  }
  return null;
}

export { releaseCliWarm };
