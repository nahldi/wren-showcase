                                                                                            
                                                                                              
  
                                                                                               
import { http, httpStream, isLocalOnly, LocalOnlyBlocked } from '../brain/net';
                                                                                               
                                                                                        
import { ProviderHttpError } from './responses';
import { chunkTimer, NDJSON, SSE } from './sse';
import type { Effort, Health, ModelInfo, Provider, ProviderDef, StreamOpts, StreamResult, StreamTiming } from './types';

function hasKey(def: ProviderDef, names: string[]): boolean {
  return !def.secret || names.includes(def.secret);
}

                                                                                           
  
                                                                                                
                                                                                               
                                                                         
async function httpHealth(def: ProviderDef, secretNames: string[], probe: () => Promise<ModelInfo[]>, keysKnown = true): Promise<Health> {
  const t0 = performance.now();
  const base = { id: def.id, checkedAt: Date.now() };
  const ms = () => Math.round(performance.now() - t0);
  if (def.auth === 'key' && !keysKnown) {
    return {
      ...base,
      state: 'keys-unreadable',
      ok: false,
      ms: ms(),
      detail: `Wren could not read the file your keys are saved in, so it cannot tell whether ${def.label} has one. Your saved keys have not been changed.`,
    };
  }
  if (def.auth === 'key' && !hasKey(def, secretNames)) {
    return { ...base, state: 'needs-key', ok: false, ms: ms(), detail: `${def.label} needs a key before it can be used.`, fix: def.keyUrl };
  }
  if (!def.baseUrl && def.id === 'custom') {
    return { ...base, state: 'error', ok: false, ms: ms(), detail: 'Set the base URL for your OpenAI-compatible server first.', fix: 'Settings, Models, Custom' };
  }
  if (isLocalOnly() && !def.local) {
    return { ...base, state: 'blocked-local-only', ok: false, ms: ms(), detail: `Local-only mode is on, so ${def.label} is switched off.`, fix: 'Turn off local-only in Settings' };
  }
  try {
    const list = await probe();
    if (!list.length) {
      return def.local
        ? { ...base, state: 'no-models', ok: false, ms: ms(), detail: `${def.label} is running but has no models loaded.`, fix: def.id === 'ollama' ? 'ollama pull qwen2.5vl:7b' : 'Load a model in the app' }
        : { ...base, state: 'no-models', ok: false, ms: ms(), detail: `${def.label} answered but listed no models.` };
    }
    return { ...base, state: 'ready', ok: true, ms: ms(), detail: `Ready, ${list.length} model${list.length === 1 ? '' : 's'} available.` };
  } catch (e: any) {
    if (e instanceof LocalOnlyBlocked) return { ...base, state: 'blocked-local-only', ok: false, ms: ms(), detail: e.message, fix: 'Turn off local-only in Settings' };
    const msg = String(e?.message ?? e);
    if (def.local) {
      return { ...base, state: 'offline', ok: false, ms: ms(), detail: `${def.label} is not answering on ${def.baseUrl}.`, fix: def.id === 'ollama' ? 'ollama serve' : 'Start the local server' };
    }
    if (/\b401\b|\b403\b|sign-in problem/i.test(msg)) {
      return { ...base, state: 'needs-key', ok: false, ms: ms(), detail: `${def.label} rejected the key.`, fix: def.keyUrl };
    }
    return { ...base, state: 'error', ok: false, ms: ms(), detail: msg.slice(0, 200) };
  }
}

                                                                   

   
                                                                                                                                                                                                                                                                                                                                                               
   





















export const ANTHROPIC_MIN_TOKENS = 2048;

                                                  
  
                                                                                                 
                                                                                             
                                                                                                  
                                                                                                  
function anthropicTakesEffort(model: string): boolean {
  const m = model.toLowerCase();
  return /claude-(opus|sonnet|haiku)-(5-5|5|4-8|4-7|4-6)\b/.test(m) || /claude-(fable|mythos)-5/.test(m);
}

                                                                                             
                                                
function anthropicNoXhigh(model: string): boolean {
  return /claude-(opus|sonnet)-4-6\b/.test(model.toLowerCase());
}

                                                                                                  
                                                                                                
                                                                                         
export function anthropicTakesTemperature(model: string): boolean {
  const m = model.toLowerCase();
  return /claude-(opus|sonnet)-4-6\b|claude-(opus|sonnet|haiku)-4-5\b|claude-opus-4-1\b|claude-(opus|sonnet)-4-\d{8}\b|claude-3/.test(m);
}

                                                                                              
                                                                                             
export function anthropicEfforts(model: string): Effort[] {
  if (!anthropicTakesEffort(model)) return [];
  return anthropicNoXhigh(model) ? ['low', 'medium', 'high', 'max'] : ['low', 'medium', 'high', 'xhigh', 'max'];
}

                                                                                           
                                                                                                
                                                                                            
function anthropicEffort(e: Effort | undefined, model = ''): string {
  switch (e) {
    case 'none':
    case 'low':
    case undefined:
      return 'low';
    case 'ultra':
      return 'max';
    case 'xhigh':
      return anthropicNoXhigh(model) ? 'high' : 'xhigh';
    default:
      return e;
  }
}

   
                                                                                                                                                                                                                                                                                                                                      
   













export function anthropicThinkingOff(model: string, effort: string): { type: string } | null {
  const m = model.toLowerCase();
  if (!['low', 'medium', 'high'].includes(effort)) return null;
  if (/claude-sonnet-5-5\b/.test(m)) return { type: 'between_tools' };
  if (/claude-haiku-5-5\b/.test(m)) return { type: 'disabled' };
  return null;
}

                                                                                                   
                                                                                              
function thinkingRefused(e: unknown): boolean {
  const he = e as { status?: number; body?: string; message?: string };
  return he?.status === 400 && /thinking|effort/i.test(String(he?.body ?? he?.message ?? ''));
}

function anthropicBody(o: StreamOpts, thinkingOff = o.thinking === 'off') {
  const sys: any[] = [{ type: 'text', text: o.system, cache_control: { type: 'ephemeral' } }];
  const effort = anthropicTakesEffort(o.model) ? anthropicEffort(o.effort, o.model) : null;
  const off = thinkingOff && effort ? anthropicThinkingOff(o.model, effort) : null;
  return {
    model: o.model,
    max_tokens: Math.max(o.maxTokens ?? 1400, ANTHROPIC_MIN_TOKENS),
    stream: true,
                                                                                           
                                                                                  
    ...(effort ? { output_config: { effort } } : {}),
    ...(off ? { thinking: off } : {}),
    system: sys,
    messages: o.messages.map((m, i) => ({
      role: m.role,
      content: m.content.map((p, j) => {
        const block: any = p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data } };
                                                                                                 
                                                                                            
                                                                                                  
                                                                 
        if (i === o.messages.length - 2 && j === m.content.length - 1) block.cache_control = { type: 'ephemeral' };
        return block;
      }),
    })),
                                                                                                 
                                                                                             
                                                                                                
                                                                                                  
                                                                                           
                                                                                 
    ...(o.temperature != null && anthropicTakesTemperature(o.model) ? { temperature: o.temperature } : {}),
  };
}

                                                                  
  
                                                                                    
                                                                                              
                                                                                  
                                                                                            
                                                                                                 
  
                                                                                                
                                                                                                 
                                                                                                 
function anthropicError(e: unknown): never {
                                                                                            
                                                                                              
                                                            
  if (e instanceof LocalOnlyBlocked) throw e;
  if (e instanceof DOMException && e.name === 'AbortError') throw e;
  const he = e as { status?: number; body?: string; message?: string };
  const status = typeof he?.status === 'number' ? he.status : 0;
  const raw = String(he?.body ?? he?.message ?? e);
  let msg = raw;
  let code = '';
  try {
    const j = JSON.parse(raw);
    msg = j?.error?.message ?? msg;
    code = j?.error?.type ?? '';
  } catch {}
                                                                                             
                                                                               
  msg = String(msg).replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, 'sk-ant-***').slice(0, 220);
  const billing = /credit balance|insufficient|billing|quota|too low/i.test(`${code} ${msg}`);
  if (billing) {
    throw new ProviderHttpError(
      status || 400,
      `Your Anthropic account has no API credit left: ${msg}`,
      'Add credit at console.anthropic.com/settings/billing. Your Claude subscription is billed separately, so the Claude plan route may still work.',
    );
  }
  if (status === 401) throw new ProviderHttpError(status, `Anthropic rejected that key: ${msg}`, 'Paste a new key in Settings, Models.');
  if (status === 403) throw new ProviderHttpError(status, `Your key is not allowed to use this: ${msg}`, 'Check the key permissions on your Anthropic account.');
  if (status === 404) throw new ProviderHttpError(status, `That model was not found: ${msg}`, 'Refresh the model list and pick another.');
  if (status === 429) throw new ProviderHttpError(status, `Anthropic rate limited us: ${msg}`);
  if (status >= 500) throw new ProviderHttpError(status, `Anthropic had a server problem (${status}): ${msg}`);
  throw new ProviderHttpError(status, msg || `HTTP ${status}`);
}

export function anthropic(def: ProviderDef, secretNames: () => string[], keysReadable?: () => boolean): Provider {
  const base = (def.baseUrl ?? 'https://api.anthropic.com').replace(/\/$/, '');
  const headers = (stream: boolean): Record<string, string> => ({
    'content-type': 'application/json',
                                                                                
                                                                                              
                                                                                               
                                                                                              
                                      
    'anthropic-version': '2023-06-01',
    ...(stream ? { accept: 'text/event-stream' } : {}),
    'x-api-key': `{{secret:${def.secret}}}`,
  });
  return {
    def,
    async stream(o, onDelta) {
      let text = '';
      let stop = '';
      let refusal = '';
      const usage: StreamResult['usage'] = {};
                                                                                      
                                                                                          
      const t0 = performance.now();
      const at = () => Math.round(performance.now() - t0);
      const timing: StreamTiming = o.timing ?? {};
      const sse = new SSE((ev, data) => {
        if (data === '[DONE]') return;
        timing.firstByte ??= at();
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          return;
        }
        if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') {
          timing.firstText ??= at();
          text += j.delta.text;
          onDelta(j.delta.text);
        } else if (j.type === 'content_block_start' && /thinking/.test(String(j.content_block?.type ?? ''))) {
          timing.thinking ??= at();
        } else if (j.type === 'content_block_delta' && j.delta?.type === 'thinking_delta') {
          timing.thinking ??= at();
        } else if (j.type === 'message_start') {
          usage.input = j.message?.usage?.input_tokens;
                                                                                             
                                                                             
          const read = j.message?.usage?.cache_read_input_tokens;
          const wrote = j.message?.usage?.cache_creation_input_tokens;
          if (typeof read === 'number') usage.cacheRead = read;
          if (typeof wrote === 'number') usage.cacheWrite = wrote;
                                                                                               
          stop = j.message?.stop_reason ?? stop;
        } else if (j.type === 'message_delta') {
          usage.output = j.usage?.output_tokens;
                                                                                         
          const thought = j.usage?.output_tokens_details?.thinking_tokens;
          if (typeof thought === 'number') usage.thinking = thought;
          stop = j.delta?.stop_reason ?? stop;
          refusal = j.delta?.stop_details?.category ?? j.message?.stop_details?.category ?? refusal;
        } else if (j.type === 'error' || ev === 'error') throw new Error(j.error?.message ?? 'Claude stream error');
      });
      const send = (thinkingOff: boolean) =>
        httpStream({ url: `${base}/v1/messages`, headers: headers(true), body: JSON.stringify(anthropicBody(o, thinkingOff)) }, chunkTimer(timing, at, (c) => sse.push(c)), o.signal);
                                                                                    
                                                                                                  
                                                                   
      const off = o.thinking === 'off' && 'thinking' in anthropicBody(o);
      if (off) timing.thinkingOff = true;
      try {
        try {
          await send(off);
        } catch (e) {
          if (!off || !thinkingRefused(e)) throw e;
          timing.thinkingOff = false;
          await send(false);
        }
      } catch (e) {
        anthropicError(e);
      }
      sse.end();
      sse.check();
                                                                                               
                                                                                
      if (stop === 'refusal') {
        const err = new ProviderHttpError(
          200,
          `Claude declined to answer that${refusal ? ` (${refusal})` : ''}.`,
          'Rephrase it, or send this one through a different route.',
        );
                                                                                          
        err.blocked = refusal ? `refusal: ${refusal}` : 'refusal';
        throw err;
      }
      if (!text.trim()) {
        if (stop === 'max_tokens') {
          throw new ProviderHttpError(
            200,
            'Claude spent its whole answer budget thinking and had none left to reply with.',
            'Raise the answer length in Settings, Models, or pick a lighter Claude model.',
          );
        }
        throw new ProviderHttpError(200, `Claude returned an empty answer${stop ? ` (${stop})` : ''}.`);
      }
                                                                                             
                                                                                              
                                                                       
      return { text, usage, model: o.model, timing, ...(stop ? { stop } : {}), ...(stop === 'max_tokens' ? { truncated: true } : {}) };
    },
    listModels: () => anthropicModels(base, headers(false), def),
    health: () => httpHealth(def, secretNames(), () => anthropicModels(base, headers(false), def), keysReadable?.() !== false),
                                                                                             
                                                                                          
                                                                             
    warm: async (connections = 2) => {
      const one = () => http({ url: `${base}/v1/models?limit=1`, method: 'GET', headers: { 'anthropic-version': '2023-06-01' }, timeout_ms: 4000 }).then(() => undefined, () => undefined);
      await Promise.all(Array.from({ length: Math.max(1, Math.min(3, connections)) }, one));
    },
  };
}

async function anthropicModels(base: string, headers: Record<string, string>, def: ProviderDef): Promise<ModelInfo[]> {
  const r = await http({ url: `${base}/v1/models?limit=100`, method: 'GET', headers, timeout_ms: 8000 });
                                                                                                 
                                                                                              
                                                                             
  if (r.status >= 400) {
    let detail = '';
    try {
      detail = JSON.parse(r.body)?.error?.message ?? '';
    } catch {}
    throw new Error(`HTTP ${r.status}${detail ? `: ${String(detail).slice(0, 180)}` : ''}`);
  }
  const j = JSON.parse(r.body);
  const list: ModelInfo[] = (j.data ?? []).map((m: any) => ({ id: m.id, label: m.display_name ?? m.id, vision: true }));
  return list.length ? list : def.suggested;
}

                                                                                    
                                                                                             

function oaMessages(o: StreamOpts) {
  const out: any[] = [{ role: 'system', content: o.system }];
  for (const m of o.messages) {
    const hasImage = m.content.some((p) => p.type === 'image');
    if (!hasImage) {
      out.push({ role: m.role, content: m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n') });
    } else {
      out.push({
        role: m.role,
        content: m.content.map((p) =>
          p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.data}` } },
        ),
      });
    }
  }
  return out;
}

function oaEffort(e: Effort | undefined): string | undefined {
  if (!e) return undefined;
  return e === 'xhigh' ? 'high' : e;
}

export function openaiCompat(def: ProviderDef, secretNames: () => string[], keysReadable?: () => boolean): Provider {
  const base = (def.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  const headers = (): Record<string, string> => {
    const h: Record<string, string> = { 'content-type': 'application/json' };
    if (def.auth === 'key' && def.secret) h.authorization = `Bearer {{secret:${def.secret}}}`;
    if (def.id === 'openrouter') {
                                                                                            
      h['HTTP-Referer'] = 'https://github.com/wren';
      h['X-Title'] = 'Wren';
    }
    return h;
  };
  return {
    def,
    async stream(o, onDelta) {
      let text = '';
      let finish = '';
                                                                                 
      let refused = false;
      const usage: StreamResult['usage'] = {};
      const isOpenAI = base.includes('api.openai.com');
      const body: any = { model: o.model, messages: oaMessages(o), stream: true, stream_options: { include_usage: true } };
      if (isOpenAI) body.max_completion_tokens = o.maxTokens ?? 1400;
      else body.max_tokens = o.maxTokens ?? 1400;
      if (o.temperature != null && !isOpenAI) body.temperature = o.temperature;
      if (def.efforts?.length && o.effort) {
        const eff = oaEffort(o.effort);
        if (eff) body.reasoning_effort = eff;
      }
      const t0 = performance.now();
      const at = () => Math.round(performance.now() - t0);
      const timing: StreamTiming = o.timing ?? {};
      const sse = new SSE((_ev, data) => {
        timing.firstByte ??= at();
        if (data === '[DONE]') return;
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          return;
        }
        if (j.error) throw new Error(j.error.message ?? String(j.error));
        const d = j.choices?.[0]?.delta?.content;
        if (typeof d === 'string' && d) {
          timing.firstText ??= at();
          text += d;
          onDelta(d);
        }
                                                                                          
        const r = j.choices?.[0]?.delta?.reasoning_content ?? j.choices?.[0]?.delta?.reasoning;
        if (typeof r === 'string' && r) timing.thinking ??= at();
                                                                                                
                                                                                             
        if (typeof j.choices?.[0]?.delta?.refusal === 'string' && j.choices[0].delta.refusal) refused = true;
                                                                             
        const fr = j.choices?.[0]?.finish_reason;
        if (typeof fr === 'string' && fr) finish = fr;
        if (j.usage) {
          usage.input = j.usage.prompt_tokens;
          usage.output = j.usage.completion_tokens;
          const thought = j.usage.completion_tokens_details?.reasoning_tokens;
          if (typeof thought === 'number') usage.thinking = thought;
        }
      });
      await httpStream({ url: `${base}/chat/completions`, headers: headers(), body: JSON.stringify(body) }, chunkTimer(timing, at, (c) => sse.push(c)), o.signal);
      sse.end();
      sse.check();
                                                                                              
                                                           
      const stop = refused && !text.trim() && (!finish || finish === 'stop') ? 'refusal' : finish;
      return { text, usage, model: o.model, timing, ...(stop ? { stop } : {}), ...(finish === 'length' && text.trim() ? { truncated: true } : {}) };
    },
    listModels: () => oaModels(base, headers(), def),
    health: () => httpHealth(def, secretNames(), () => oaModels(base, headers(), def), keysReadable?.() !== false),
  };
}

async function oaModels(base: string, headers: Record<string, string>, def: ProviderDef): Promise<ModelInfo[]> {
  const r = await http({ url: `${base}/models`, method: 'GET', headers, timeout_ms: def.local ? 2500 : 8000 });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}: ${r.body.slice(0, 120)}`);
  const j = JSON.parse(r.body);
  let list: ModelInfo[] = (j.data ?? j.models ?? []).map((m: any) => ({
    id: m.id ?? m.name,
    label: m.name ?? m.id,
    vision: m.architecture?.input_modalities?.includes?.('image') ?? visionByName(String(m.id ?? m.name ?? '')),
    free: def.id === 'openrouter' ? String(m.id).endsWith(':free') : undefined,
  }));
  if (def.id === 'openrouter') {
    const free = list.filter((m) => m.free);
    list = (free.length ? free : list).sort((a, b) => Number(!!b.vision) - Number(!!a.vision));
  }
  return list.length ? list : def.suggested;
}

function visionByName(id: string): boolean | undefined {
  if (/vl|vision|llava|gemma3|minicpm-v|moondream|gpt-4o|gpt-5|gpt-6|scout|maverick|pixtral|mistral-small3/i.test(id)) return true;
  return undefined;
}

                                                                                       

export function ollama(def: ProviderDef): Provider {
  const base = (def.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/$/, '');
  return {
    def,
    async stream(o, onDelta) {
      let text = '';
      let doneReason = '';
      const msgs: any[] = [{ role: 'system', content: o.system }];
      for (const m of o.messages) {
        msgs.push({
          role: m.role,
          content: m.content.filter((p) => p.type === 'text').map((p: any) => p.text).join('\n'),
          images: m.content.filter((p) => p.type === 'image').map((p: any) => p.data),
        });
      }
      const nd = new NDJSON((j) => {
        if (j.error) throw new Error(j.error);
        const d = j.message?.content;
        if (d) {
          text += d;
          onDelta(d);
        }
                                                                                   
        if (j.done && typeof j.done_reason === 'string') doneReason = j.done_reason;
      });
      await httpStream(
        {
          url: `${base}/api/chat`,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: o.model, messages: msgs, stream: true, keep_alive: '10m', options: { num_predict: o.maxTokens ?? 1400 } }),
        },
        (c) => nd.push(c),
        o.signal,
      );
      nd.check();
      return { text, model: o.model, ...(doneReason === 'length' && text.trim() ? { truncated: true } : {}) };
    },
    listModels: () => ollamaModels(base),
    health: () => httpHealth(def, [], () => ollamaModels(base)),
  };
}

async function ollamaModels(base: string): Promise<ModelInfo[]> {
  const r = await http({ url: `${base}/api/tags`, method: 'GET', timeout_ms: 2500 });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
  const j = JSON.parse(r.body);
  return (j.models ?? []).map((m: any) => ({ id: m.name, label: m.name, vision: visionByName(String(m.name)) }));
}

                                                                               

                                                                                               
                                                                                            
export function geminiEfforts(model: string): Effort[] {
  return /flash|lite/.test(model) ? ['low', 'medium', 'high'] : [];
}

export function gemini(def: ProviderDef, secretNames: () => string[], keysReadable?: () => boolean): Provider {
  const base = (def.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  const headers = { 'content-type': 'application/json', 'x-goog-api-key': `{{secret:${def.secret ?? 'gemini_key'}}}` };
  return {
    def,
    async stream(o, onDelta) {
      let text = '';
      let finish = '';
      const usage: StreamResult['usage'] = {};
      const body: any = {
        systemInstruction: { parts: [{ text: o.system }] },
        contents: o.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: m.content.map((p) => (p.type === 'text' ? { text: p.text } : { inline_data: { mime_type: p.mime, data: p.data } })),
        })),
        generationConfig: { maxOutputTokens: o.maxTokens ?? 1400, ...(o.temperature != null ? { temperature: o.temperature } : {}) },
      };
                                                                                              
      if (/flash|lite/.test(o.model)) {
        const budget = o.effort === 'high' || o.effort === 'xhigh' ? 4096 : o.effort === 'medium' ? 1024 : 0;
        body.generationConfig.thinkingConfig = { thinkingBudget: budget };
      }
      const t0 = performance.now();
      const at = () => Math.round(performance.now() - t0);
      const timing: StreamTiming = o.timing ?? {};
      const sse = new SSE((_ev, data) => {
        timing.firstByte ??= at();
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          return;
        }
        if (j.error) throw new Error(j.error.message);
        for (const part of j.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) timing.thinking ??= at();
          else if (part.text) {
            timing.firstText ??= at();
            text += part.text;
            onDelta(part.text);
          }
        }
        const fr = j.candidates?.[0]?.finishReason;
        if (typeof fr === 'string' && fr) finish = fr;
                                                                                               
                                                                                              
                                                                                             
        const br = j.promptFeedback?.blockReason;
        if (typeof br === 'string' && br && br !== 'BLOCK_REASON_UNSPECIFIED' && !finish) finish = `BLOCKED_${br}`;
        if (j.usageMetadata) {
          usage.input = j.usageMetadata.promptTokenCount;
          usage.output = j.usageMetadata.candidatesTokenCount;
          if (typeof j.usageMetadata.thoughtsTokenCount === 'number') usage.thinking = j.usageMetadata.thoughtsTokenCount;
        }
      });
      await httpStream({ url: `${base}/models/${o.model}:streamGenerateContent?alt=sse`, headers, body: JSON.stringify(body) }, chunkTimer(timing, at, (c) => sse.push(c)), o.signal);
      sse.end();
      sse.check();
      return { text, usage, model: o.model, timing, ...(finish ? { stop: finish } : {}), ...(finish === 'MAX_TOKENS' && text.trim() ? { truncated: true } : {}) };
    },
    listModels: () => geminiModels(base, headers, def),
    health: () => httpHealth(def, secretNames(), () => geminiModels(base, headers, def), keysReadable?.() !== false),
  };
}

async function geminiModels(base: string, headers: Record<string, string>, def: ProviderDef): Promise<ModelInfo[]> {
  const r = await http({ url: `${base}/models?pageSize=200`, method: 'GET', headers, timeout_ms: 8000 });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}: ${r.body.slice(0, 120)}`);
  const j = JSON.parse(r.body);
  const list: ModelInfo[] = (j.models ?? [])
    .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /gemini|gemma/.test(m.name) && !/tts|embedding|image/.test(m.name))
    .map((m: any) => ({ id: String(m.name).replace(/^models\//, ''), label: m.displayName, vision: true, free: /flash/.test(m.name) }));
  return list.length ? list : def.suggested;
}
