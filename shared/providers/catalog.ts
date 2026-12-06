                                                                                                                                                                                                                                                                                                                                                                                                          



















import type { Effort } from './types';

                                                                                                
                                                                             
export type LiveModel = { id: string; label?: string; vision?: boolean; free?: boolean; note?: string };

                                                                               

export type Maker = 'claude' | 'openai' | 'google' | 'hosted' | 'local' | 'custom';

   
                                                                                                                                              
   





export const MAKERS: { id: Maker; label: string; sub: string; routes: string[] }[] = [
  { id: 'claude', label: 'Claude', sub: 'Anthropic', routes: ['claude-plan', 'anthropic-key'] },
  { id: 'openai', label: 'ChatGPT and GPT', sub: 'OpenAI', routes: ['chatgpt-plan', 'chatgpt-web', 'openai-key'] },
  { id: 'google', label: 'Gemini', sub: 'Google', routes: ['gemini'] },
  { id: 'hosted', label: 'Fast hosted', sub: 'Open models served by Groq and OpenRouter', routes: ['groq', 'openrouter'] },
  { id: 'local', label: 'On this PC', sub: 'Nothing leaves your machine', routes: ['ollama', 'lmstudio', 'llamacpp'] },
  { id: 'custom', label: 'Your own server', sub: 'Anything that speaks the OpenAI chat API', routes: ['custom'] },
];

                                                                                                   
export const ROUTE_ORDER: string[] = MAKERS.flatMap((m) => m.routes);

export function makerOf(routeId: string): Maker {
  return MAKERS.find((m) => m.routes.includes(routeId))?.id ?? 'custom';
}

                                                                                                
export function byMaker<T extends { id: string }>(items: T[]): T[] {
  const rank = (id: string) => {
    const i = ROUTE_ORDER.indexOf(id);
    return i < 0 ? ROUTE_ORDER.length : i;
  };
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => rank(a.it.id) - rank(b.it.id) || a.i - b.i)
    .map((x) => x.it);
}

                                                                                         

                                                                                            
export type Billing = 'plan' | 'key' | 'free' | 'local' | 'web';

export type RouteWords = {
                                                                                               
  name: string;
                                                        
  how: string;
  billing: Billing;
};

const ROUTES: Record<string, RouteWords> = {
  'claude-plan': { name: 'Claude plan', how: 'Through Claude Code, signed in to your Pro or Max plan. Uses your plan allowance.', billing: 'plan' },
  'anthropic-key': { name: 'Anthropic API key', how: 'Your own key, billed per token', billing: 'key' },
  'chatgpt-plan': { name: 'ChatGPT plan', how: 'Through Codex, signed in to your ChatGPT plan. Uses your Codex allowance and answers in one piece.', billing: 'plan' },
  'chatgpt-web': { name: 'ChatGPT website', how: 'Types into a ChatGPT window you signed in to. Uses your chat allowance. The fragile one.', billing: 'web' },
  'openai-key': { name: 'OpenAI API key', how: 'Your own key, billed per token, separate from your ChatGPT plan', billing: 'key' },
  gemini: { name: 'Gemini key', how: 'A free Google AI Studio key', billing: 'free' },
  groq: { name: 'Groq', how: 'A free Groq key. Very quick.', billing: 'free' },
  openrouter: { name: 'OpenRouter', how: 'A free OpenRouter key. Wren lists the free models.', billing: 'free' },
  ollama: { name: 'Ollama', how: 'Runs on this PC. Nothing leaves it.', billing: 'local' },
  lmstudio: { name: 'LM Studio', how: 'Whatever LM Studio has loaded, on this PC', billing: 'local' },
  llamacpp: { name: 'llama.cpp', how: 'A llama-server you started, on this PC', billing: 'local' },
  custom: { name: 'Custom server', how: 'Any OpenAI-compatible server you point Wren at', billing: 'key' },
};

                                                                                          
export function routeWords(id: string, label?: string): RouteWords {
  return ROUTES[id] ?? { name: (label ?? id).split(' (')[0], how: '', billing: 'key' };
}

                                                                               

export type Speed = 'quickest' | 'quick' | 'steady' | 'slow';

export const SPEED_WORD: Record<Speed, string> = { quickest: 'Quickest', quick: 'Quick', steady: 'Steady', slow: 'Slow' };

                                                                                                
                                                                              
export type Price = { input: number; output: number; cacheRead?: number };

export type ModelCard = {
  id: string;
                                                                                                
  name: string;
                                                                                           
  blurb: string;
  speed?: Speed;
                                                                
  cost?: 1 | 2 | 3 | 4;
                                                                          
  price?: Price;
                                                                               
  vision?: boolean;
  free?: boolean;
                                                                                          
  older?: boolean;
                                             
  rank: number;
};

const CLAUDE_FAMILY: Record<string, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable', mythos: 'Mythos' };

                                                                                                    
export function claudeParts(id: string): { family: string; version: string } | null {
  const s = id.toLowerCase().replace(/^anthropic\//, '');
                                                                                            
  let m = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d{1,2})(?:[-.](\d{1,2}))?(?:-(?:\d{8}|latest))?$/.exec(s);
  if (m) return { family: m[1], version: m[3] ? `${m[2]}.${m[3]}` : m[2] };
                              
  m = /^claude-(\d{1,2})(?:-(\d{1,2}))?-(opus|sonnet|haiku)(?:-(?:\d{8}|latest))?$/.exec(s);
  if (m) return { family: m[3], version: m[2] ? `${m[1]}.${m[2]}` : m[1] };
  return null;
}

type ClaudeFacts = { blurb: string; speed: Speed; cost: 1 | 2 | 3 | 4; price?: Price; rank: number; current: boolean };

   
                                                                                              
                                                                                  
   
const CLAUDE_CURRENT: Record<string, ClaudeFacts> = {
  'haiku 5.5': { blurb: 'Quickest and cheapest. Good for short questions and quick jobs.', speed: 'quickest', cost: 1, price: { input: 0.1, output: 0.5 }, rank: 3, current: true },
  'sonnet 5.5': { blurb: 'Quick and capable. The everyday choice for questions and code.', speed: 'quick', cost: 2, price: { input: 2, output: 10 }, rank: 1, current: true },
  'opus 5.5': { blurb: 'Deeper reasoning for hard problems. Slower than Sonnet.', speed: 'steady', cost: 3, price: { input: 4, output: 20, cacheRead: 0.2 }, rank: 2, current: true },
                                                                                      
                                                                                         
  'fable 5.2': { blurb: 'The most capable Claude, for the hardest work. Slowest and priciest.', speed: 'slow', cost: 4, price: { input: 8, output: 40, cacheRead: 0.2 }, rank: 4, current: true },
  'mythos 5.2': { blurb: 'Fable-class Claude for verified organizations.', speed: 'slow', cost: 4, price: { input: 8, output: 40, cacheRead: 0.2 }, rank: 5, current: true },
};

const CLAUDE_OLDER_PRICE: Record<string, Price> = {
  'fable 5.1': { input: 10, output: 50, cacheRead: 0.25 },
  'mythos 5.1': { input: 10, output: 50, cacheRead: 0.25 },
  'fable 5': { input: 10, output: 50 },
  'opus 5': { input: 5, output: 25 },
  'opus 4.8': { input: 5, output: 25 },
  'opus 4.7': { input: 5, output: 25 },
  'opus 4.6': { input: 5, output: 25 },
  'sonnet 5': { input: 2, output: 10 },
  'sonnet 4.6': { input: 3, output: 15 },
  'haiku 4.5': { input: 1, output: 5 },
};

function claudeCard(id: string, live?: LiveModel): ModelCard | null {
  const p = claudeParts(id);
  if (!p) return null;
  const fam = CLAUDE_FAMILY[p.family] ?? p.family;
  const key = `${p.family} ${p.version}`;
  const name = `Claude ${fam} ${p.version}`;
  const facts = CLAUDE_CURRENT[key];
  if (facts) return { id, name, blurb: facts.blurb, speed: facts.speed, cost: facts.cost, price: facts.price, vision: live?.vision ?? true, rank: facts.rank };
                                                                                        
  const v = Number(p.version) || 0;
  return { id, name, blurb: `An earlier ${fam}.`, price: CLAUDE_OLDER_PRICE[key], vision: live?.vision ?? true, older: true, rank: 100 - v };
}

type GptFacts = { blurb: string; speed?: Speed; cost?: 1 | 2 | 3 | 4; rank: number; older?: boolean };

                                                                                                                                                            





const GPT: Record<string, GptFacts> = {
  'gpt-6.1-sol': { blurb: 'OpenAI\'s latest workhorse, for coding and everyday work.', speed: 'steady', cost: 3, rank: 1 },
  'gpt-6.1-terra': { blurb: 'General-purpose model for interactive tasks.', speed: 'quick', cost: 2, rank: 2 },
  'gpt-6-astra': { blurb: 'OpenAI\'s frontier model, for the most demanding work.', speed: 'slow', cost: 4, rank: 3 },
  'gpt-6-luna': { blurb: 'Fast and affordable, for easier tasks.', speed: 'quickest', cost: 1, rank: 4 },
  'gpt-6-sol': { blurb: 'The previous generation workhorse.', rank: 20, older: true },
  'gpt-5.6-sol': { blurb: 'An older generation workhorse.', rank: 30, older: true },
  'gpt-5.6-terra': { blurb: 'An older balanced model for straightforward work.', rank: 31, older: true },
  'gpt-5.6-luna': { blurb: 'An older fast and efficient model.', rank: 32, older: true },
};

                                                                                                            
export function gptName(id: string): string | null {
  const m = /^gpt-(\d+(?:\.\d+)?)(?:-([a-z][a-z0-9]*))?(?:-([a-z0-9]+))?$/i.exec(id.replace(/^openai\//, ''));
  if (!m) return null;
  const cap = (w: string) => (/^(mini|nano)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return [`GPT-${m[1]}`, m[2] ? cap(m[2]) : '', m[3] && !/^latest$/i.test(m[3]) ? cap(m[3]) : ''].filter(Boolean).join(' ');
}

type GeminiFacts = { blurb: string; speed: Speed; cost: 1 | 2 | 3 | 4; rank: number };

const GEMINI: Record<string, GeminiFacts> = {
  'gemini-2.5-flash': { blurb: 'Quick, free, and the best of the cloud routes at pointing at things on screen.', speed: 'quick', cost: 1, rank: 1 },
  'gemini-2.5-flash-lite': { blurb: 'The quickest Gemini, for short replies.', speed: 'quickest', cost: 1, rank: 2 },
  'gemini-2.5-pro': { blurb: 'Google\'s most capable Gemini. Slower than Flash.', speed: 'steady', cost: 2, rank: 3 },
};

                                                                                         
function cleanLabel(label: string | undefined, id: string): string {
  if (!label || label === id) return '';
  return label
    .replace(/^models\//, '')
    .replace(/\s*\((fastest|recommended|default)\)\s*$/i, '')
    .trim();
}

                                                                                                  
export function plainName(id: string): string {
  let s = id.split('/').pop() ?? id;
  s = s.replace(/:free$/, '').replace(/:latest$/, '');
  s = s.replace(/(\d)-(\d)(?=\b|-|$)/g, '$1.$2');
  s = s.replace(/([A-Za-z]{2,})(\d)/g, '$1 $2');
  s = s.replace(/(\d)(vl)\b/i, '$1 $2');
  const ACR = new Set(['gpt', 'vl', 'ai', 'llm', 'qwq', 'moe', 'gguf']);
  const LOW = new Set(['mini', 'nano', 'instruct', 'chat', 'preview', 'it', 'thinking']);
  return s
    .split(/[-_:\s]+/)
    .filter(Boolean)
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (/[A-Z]/.test(w.slice(1))) return w;
      if (/^\d+(\.\d+)?[bmk]$/.test(lw) || /^\d+e$/.test(lw) || /^q\d/.test(lw)) return lw.toUpperCase();
      if (ACR.has(lw)) return lw.toUpperCase();
      if (i > 0 && LOW.has(lw)) return lw;
      if (/^\d/.test(lw)) return lw;
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ');
}

                                                                                            
function sentence(note: string | undefined): string {
  const n = (note ?? '').trim();
  if (n.length < 12 || !/\s/.test(n)) return '';
  return /[.!?]$/.test(n) ? n : `${n}.`;
}

   
                                                                                              
  
                                                                                             
                                                                             
   
export function describeModel(routeId: string, id: string, live?: LiveModel): ModelCard {
  const maker = makerOf(routeId);
  const routeVision = live?.vision;

  if (maker === 'claude' || /^claude-|^anthropic\/claude-/i.test(id)) {
    const c = claudeCard(id, live);
    if (c) return c;
  }

  if (routeId === 'chatgpt-web') {
    if (id === 'current') return { id, name: 'Whatever ChatGPT is set to', blurb: 'Leaves the ChatGPT window\'s own model menu alone.', vision: true, rank: 0 };
    return { id, name: cleanLabel(live?.label, id) || id, blurb: sentence(live?.note), vision: true, rank: 10 };
  }

  const gptKey = id.toLowerCase().replace(/^openai\//, '');
  if (/^gpt-/.test(gptKey)) {
    const facts = GPT[gptKey];
    const name = gptName(gptKey) ?? (cleanLabel(live?.label, id) || plainName(id));
    if (facts) return { id, name, blurb: facts.blurb, speed: facts.speed, cost: facts.cost, vision: routeVision ?? true, older: facts.older, rank: facts.rank };
    return { id, name, blurb: sentence(live?.note), vision: routeVision, older: /^gpt-[1-5](?![0-9])/.test(gptKey), rank: 50 };
  }

  const gem = GEMINI[id.toLowerCase().replace(/^models\//, '')];
  if (gem) return { id, name: cleanLabel(live?.label, id) || plainName(id), blurb: gem.blurb, speed: gem.speed, cost: gem.cost, vision: true, free: routeId === 'gemini' && /flash/.test(id), rank: gem.rank };
  if (/^gemini|^gemma/i.test(id)) {
    const older = /^gemini-(1|2\.0)/i.test(id);
    return { id, name: cleanLabel(live?.label, id) || plainName(id), blurb: sentence(live?.note), vision: routeVision ?? true, free: live?.free, older, rank: older ? 80 : 40 };
  }

  if (routeId === 'groq' && /llama-4-scout/i.test(id)) {
    return { id, name: 'Llama 4 Scout', blurb: 'An open model from Meta, served very quickly on a free key.', speed: 'quickest', cost: 1, vision: true, free: true, rank: 1 };
  }

  const local = maker === 'local';
  const named = cleanLabel(live?.label, id);
  return {
    id,
                                                                                              
    name: local || !named ? plainName(id) : named,
    blurb: sentence(live?.note) || (local ? (routeVision === false ? 'Runs on this PC. It cannot see your screen.' : routeVision ? 'Runs on this PC and can see your screen.' : 'Runs on this PC.') : ''),
    vision: routeVision,
    free: live?.free ?? (local ? true : undefined),
    rank: 60,
  };
}

                                                                                                 
                                                                                                      

   
                                                                                                
                                                                                                
                                                                                               
   
export function pickerKey(id: string): string | null {
  const c = claudeParts(id);
  if (c) return `claude ${c.family} ${c.version}`;
  const g = id.toLowerCase().replace(/^openai\//, '').replace(/-latest$/, '');
  return /^gpt-\d/.test(g) ? g : null;
}

                                                                      
export const DEFAULT_SHOWN: string[] = ['claude fable 5.2', 'claude opus 5.5', 'claude sonnet 5.5', 'gpt-6-astra', 'gpt-6.1-sol', 'gpt-6.1-terra'];

                                                                                       
export const SHOWN_CHOICES: { key: string; name: string; maker: 'claude' | 'gpt' }[] = [
  { key: 'claude fable 5.2', name: 'Claude Fable 5.2', maker: 'claude' },
  { key: 'claude opus 5.5', name: 'Claude Opus 5.5', maker: 'claude' },
  { key: 'claude sonnet 5.5', name: 'Claude Sonnet 5.5', maker: 'claude' },
  { key: 'claude haiku 5.5', name: 'Claude Haiku 5.5', maker: 'claude' },
  { key: 'claude fable 5.1', name: 'Claude Fable 5.1', maker: 'claude' },
  { key: 'gpt-6-astra', name: 'GPT-6 Astra', maker: 'gpt' },
  { key: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', maker: 'gpt' },
  { key: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', maker: 'gpt' },
  { key: 'gpt-6-luna', name: 'GPT-6 Luna', maker: 'gpt' },
];

                                                                                            
                                                                                               
export function isShown(id: string, shown: unknown): boolean {
  const k = pickerKey(id);
  if (!k) return true;
  return shownList(shown).includes(k);
}

function shownList(shown: unknown): string[] {
  return Array.isArray(shown) ? shown.filter((x): x is string => typeof x === 'string') : DEFAULT_SHOWN;
}

   
                                                          
                                                                                     
                                                                                        
                                           
   
export function isShownOn(routeId: string, id: string, shown: unknown): boolean {
  const maker = makerOf(routeId);
  if (maker !== 'claude' && maker !== 'openai') return isShown(id, shown);
  if (routeId === 'chatgpt-web' && id === 'current') return true;
  return shownList(shown).includes(pickerKey(id) ?? id.toLowerCase());
}

export function describeModels(routeId: string, list: LiveModel[]): ModelCard[] {
  const seen = new Set<string>();
  const out: ModelCard[] = [];
  for (const m of list) {
    if (!m?.id || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(describeModel(routeId, m.id, m));
  }
  return out
    .map((c, i) => ({ c, i }))
    .sort((a, b) => Number(!!a.c.older) - Number(!!b.c.older) || a.c.rank - b.c.rank || a.i - b.i)
    .map((x) => x.c);
}

                                                                                            
export function priceWords(p: Price): string {
  const f = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
  return `${f(p.input)} in, ${f(p.output)} out per million tokens`;
}

                                                                                             

export type TurnUsage = { input?: number; output?: number; cacheRead?: number; cacheWrite?: number };

                                                                                                 
                                                                                                  
const milli = (dollars: number) => Math.round(dollars * 1000);

   
                                                                                              
  
                                                                          
                                                                                                  
                                                                                                
                                                                        
   
export function costNano(p: Price, u: TurnUsage): number {
  const inM = milli(p.input);
  const writeM = (inM * 5) / 4;
  const readM = p.cacheRead != null ? milli(p.cacheRead) : inM / 10;
  const n = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
                                                                                  
  return Math.round(n(u.input) * inM + n(u.cacheWrite) * writeM + n(u.cacheRead) * readM + n(u.output) * milli(p.output));
}

export type Spend = {
                                             
  answers: number;
                                                                                             
  priced: number;
                                                                                               
                                                                                  
  full: number;
                                                 
  cents: number;
};

                                                                                                  
                                                                                                   
export function spendSince(rows: { at: number; provider: string; model: string; usage?: TurnUsage; error?: string }[], routeId: string, since: number): Spend {
  let answers = 0;
  let priced = 0;
  let full = 0;
  let nano = 0;
  for (const r of rows) {
    if (r.provider !== routeId || r.at < since || r.error) continue;
    answers++;
    const price = describeModel(routeId, r.model).price;
    if (!price || !r.usage) continue;
    priced++;
    if (typeof r.usage.cacheRead === 'number') full++;
    nano += costNano(price, r.usage);
  }
  return { answers, priced, full, cents: Math.round(nano / 10_000_000) };
}

                                         
export function centsWords(cents: number): string {
  if (cents <= 0) return 'under 1 cent';
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

                                                                               

   
                                                            
   
export const EFFORT_WORD: Record<Effort, string> = { none: 'Off', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max', ultra: 'Ultra' };

export const EFFORT_ORDER: Effort[] = ['none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

                                                      
export const EFFORT_HELP = 'How long it thinks before answering. Higher is better on hard questions, slower, and uses more.';

export function effortWord(e: string | undefined | null): string {
  return e ? (EFFORT_WORD[e as Effort] ?? e) : '';
}

                                                                              

                                                                                                                                                                                                                                                    












export const ROLE_WORDS = {
  chat: {
    title: 'Answers',
    sub: 'Everything you type, and the model every empty job below uses',
  },
  voice: {
    title: 'Spoken questions',
    sub: 'Questions you ask by holding the talk keys. A quicker model here answers sooner',
    empty: 'Same as Answers',
  },
  draw: {
    title: 'Drawing',
    sub: 'The model the answer hands each visual to: cards, charts and 3D scenes',
    empty: 'Same as Answers',
  },
  fast: {
    title: 'Quick jobs',
    sub: 'Tidying up dictation, and the screen checks behind "tell me when"',
                                                                                                    
                                                                                         
    empty: 'Same as Answers',
  },
  agent: {
    title: 'Background tasks',
    sub: 'The coding agent that runs longer jobs you start from Tasks',
  },
} as const;

                                                                                  

   
                                                                     
                                                                                    
                                                                             
                                                                                              
   



export function fastAvailable(provider: string, model: string): boolean {
  if (provider === 'chatgpt-plan') return true;
  if (provider === 'claude-plan') return (model === 'claude-opus-5-5' || model.startsWith('claude-opus-5-5['));
  return false;
}

                                                                                                  
                                                                                                
export function fastDefault(role: string, provider: string): boolean {
  return role === 'draw' && provider === 'chatgpt-plan';
}

   
                                                                                               
                                                                                                  
                                                                                    
                                                                                    
   
export function fastOn(job: { fast?: boolean; fastFor?: string } | undefined, role: string, provider: string): boolean {
  if (typeof job?.fast === 'boolean' && job.fastFor === provider) return job.fast;
  return fastDefault(role, provider);
}

                                                                                     
export function fastCost(provider: string): string {
  if (provider === 'chatgpt-plan') return 'Faster answers from the same model. Uses your ChatGPT plan faster: about 1.5x on Terra, 2x on Sol.';
  if (provider === 'claude-plan') return 'Up to 2.5x faster from the same model. Billed from your Claude usage credits, not your plan.';
  return '';
}
