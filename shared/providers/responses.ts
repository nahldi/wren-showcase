                                                                                                                                                                                                                             





import { http, httpStream } from '../brain/net';
import { SSE } from './sse';
import { UnsupportedSetting, type Effort, type Health, type ModelInfo, type Provider, type ProviderDef, type StreamOpts, type StreamResult, type StreamTiming } from './types';

                                                                                           
                                                                                           
                                                  
export const RESPONSES_MODELS: ModelInfo[] = [
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', vision: true, efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'low' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', vision: true, efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'low' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra', vision: true, efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'low' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna', vision: true, efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium' },
];

const BASE = 'https://api.openai.com/v1';
const TOTAL_DEADLINE_MS = 120_000;

export class ProviderHttpError extends Error {
                                                                                                
                                                                                               
                                                     
  blocked?: string;
  constructor(public status: number, message: string, public fix?: string, public retryAfterMs?: number) {
    super(message);
    this.name = 'ProviderHttpError';
  }
}

function headers(secret: string, stream: boolean): Record<string, string> {
  return {
    authorization: `Bearer {{secret:${secret}}}`,
    'content-type': 'application/json',
    ...(stream ? { accept: 'text/event-stream' } : {}),
                                                                  
    'user-agent': 'Wren/0.1.0',
  };
}

function body(o: StreamOpts, model: string): string {
  const input: any[] = [];
  for (const m of o.messages) {
    if (m.role === 'assistant') {
      const img = m.content.find((p) => p.type === 'image');
      if (img) {
                                                                                         
        throw new UnsupportedSetting('assistant image', 'An earlier answer contained an image, which this route has no documented way to send back. Clear the history for this turn or use a different route.');
      }
      input.push({ role: 'assistant', content: m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n') });
      continue;
    }
    const content: any[] = [];
    for (const p of m.content) {
      if (p.type === 'text') content.push({ type: 'input_text', text: p.text });
      else {
        if (/^data:/i.test(p.data)) {
          throw new UnsupportedSetting('image', 'That image was already a data URL; this route expects raw base64 so it is not prefixed twice.');
        }
        content.push({ type: 'input_image', image_url: `data:${p.mime};base64,${p.data}`, detail: 'auto' });
      }
    }
    input.push({ role: 'user', content });
  }

  const b: any = {
    model,
    instructions: o.system,
    input,
    reasoning: { effort: o.effort ?? 'low' },
    stream: true,
    store: false,
  };
  if (o.maxTokens != null) {
    if (!(o.maxTokens > 0)) throw new UnsupportedSetting('maxTokens', 'The answer length limit must be above zero.');
                                                                               
    b.max_output_tokens = o.maxTokens;
  }
  if (o.temperature != null) {
    throw new UnsupportedSetting('temperature', 'These reasoning models do not document a temperature setting, so Wren does not send one.');
  }
  return JSON.stringify(b);
}

function classify(status: number, text: string): ProviderHttpError {
  let msg = text;
  let code = '';
  try {
    const j = JSON.parse(text);
    msg = j?.error?.message ?? msg;
    code = j?.error?.code ?? j?.error?.type ?? '';
  } catch {}
  msg = String(msg).replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***').slice(0, 220);
  if (status === 401) return new ProviderHttpError(status, `OpenAI rejected that key: ${msg}`, 'Paste a new key in Settings, Models.');
  if (status === 403) return new ProviderHttpError(status, `Your key is not allowed to use this: ${msg}`, 'Check the project and model permissions on your OpenAI account.');
  if (status === 404) return new ProviderHttpError(status, `That model was not found: ${msg}`, 'Refresh the model list and pick another.');
  if (status === 429) {
    const billing = /quota|billing|credit|spend|insufficient/i.test(`${code} ${msg}`);
    return new ProviderHttpError(status, billing ? `No API credit available: ${msg}` : `Rate limited: ${msg}`, billing ? 'Add credit to your OpenAI account, or use a different route.' : undefined);
  }
  if (status >= 500) return new ProviderHttpError(status, `OpenAI had a server problem (${status}): ${msg}`);
  return new ProviderHttpError(status, msg || `HTTP ${status}`);
}

function retryAfterMs(headerPairs: [string, string][]): number | undefined {
  const h = headerPairs.find(([k]) => k.toLowerCase() === 'retry-after');
  if (!h) return undefined;
  const secs = Number(h[1]);
  if (Number.isFinite(secs)) return Math.min(20_000, secs * 1000);
  const when = Date.parse(h[1]);
  return Number.isFinite(when) ? Math.min(20_000, Math.max(0, when - Date.now())) : undefined;
}

export function openaiResponses(def: ProviderDef, secretNames: () => string[], keysReadable?: () => boolean): Provider {
  const secret = def.secret ?? 'openai_key';

  return {
    def,

    async stream(o, onDelta) {
      const model = o.model || def.defaultModel;
      const payload = body(o, model);
      const started = Date.now();
      let attempt = 0;

      for (;;) {
        attempt++;
        let text = '';
        let usage: StreamResult['usage'] | undefined;
        let reported: string | undefined;
        let terminal: 'completed' | 'failed' | 'incomplete' | null = null;
        let failure: string | null = null;
                                                                     
        let incompleteWhy = '';
                                                                                                 
        let refused = false;
        let emitted = false;
                                                                        
        const t0 = performance.now();
        const at = () => Math.round(performance.now() - t0);
        const timing: StreamTiming = {};
        const used = (u: any): StreamResult['usage'] => ({
          input: u?.input_tokens ?? undefined,
          output: u?.output_tokens ?? undefined,
          cachedInput: u?.input_tokens_details?.cached_tokens ?? undefined,
          ...(typeof u?.output_tokens_details?.reasoning_tokens === 'number' ? { thinking: u.output_tokens_details.reasoning_tokens } : {}),
        });

        const sse = new SSE((_ev, data) => {
          if (data === '[DONE]') return;                                         
          timing.firstByte ??= at();
          let j: any;
          try {
            j = JSON.parse(data);
          } catch {
            return;
          }
          if (j.type === 'response.output_item.added' && j.item?.type === 'reasoning') timing.thinking ??= at();
          switch (j.type) {
            case 'response.output_text.delta':
              if (typeof j.delta === 'string' && j.delta) {
                timing.firstText ??= at();
                text += j.delta;
                emitted = true;
                onDelta(j.delta);
              }
              return;
            case 'response.output_text.done':
              return;                                                                         
            case 'response.refusal.delta':
              refused = true;
              if (typeof j.delta === 'string') failure = (failure ?? 'The model refused: ') + j.delta;
              return;
            case 'response.completed':
              terminal = 'completed';
              reported = j.response?.model ?? undefined;
              usage = used(j.response?.usage);
              return;
            case 'response.incomplete':
              terminal = 'incomplete';
              incompleteWhy = String(j.response?.incomplete_details?.reason ?? '');
              reported = j.response?.model ?? reported;
              usage = used(j.response?.usage);
              failure = failure ?? `The answer stopped early (${incompleteWhy || 'reason not given'}).`;
              return;
            case 'response.failed':
              terminal = 'failed';
              failure = failure ?? String(j.response?.error?.message ?? 'the response failed');
              return;
            case 'error':
              terminal = 'failed';
              failure = failure ?? String(j.error?.message ?? j.message ?? 'stream error');
              return;
            default:
              return;
          }
        });

        try {
          await httpStream({ url: `${BASE}/responses`, headers: headers(secret, true), body: payload, timeout_ms: TOTAL_DEADLINE_MS }, (c) => sse.push(c), o.signal);
          sse.end();
          sse.check();
        } catch (e: any) {
          if (o.signal?.aborted) throw new DOMException('aborted', 'AbortError');
          const status = typeof e?.status === 'number' ? e.status : 0;
          const err = status ? classify(status, String(e?.body ?? e?.message ?? '')) : new ProviderHttpError(0, String(e?.message ?? e).slice(0, 200));
                                                                                                
                                                                   
          const retriable = (status === 429 && !/quota|billing|credit|insufficient/i.test(err.message)) || (status >= 500 && status < 600);
          const within = Date.now() - started < TOTAL_DEADLINE_MS - 5_000;
          if (retriable && !emitted && attempt <= 2 && within) {
            const wait = err.retryAfterMs ?? Math.min(8_000, 600 * attempt + Math.random() * 400);
            await sleep(wait, o.signal);
            continue;
          }
          throw err;
        }

                                                                                                  
                                                                                             
        if (terminal === 'completed') return { text, usage, model: reported ?? model, timing, ...(refused ? { stop: 'refusal' } : {}) };
                                                                                               
                                                                                                  
                                                                                                   
                                                                    
        if (terminal === 'incomplete' && incompleteWhy === 'max_output_tokens' && text.trim() && !/^The model refused/.test(failure ?? '')) {
          return { text, usage, model: reported ?? model, timing, truncated: true };
        }
                                                                                             
                                                                                              
        const partial = text ? ` Partial answer kept: "${text.slice(0, 120)}"` : '';
        const err = new ProviderHttpError(200, (failure ?? 'The answer stream ended without finishing.') + partial);
                                                                                          
        if (refused) err.blocked = 'refusal';
        else if (terminal === 'incomplete' && incompleteWhy === 'content_filter') err.blocked = 'content_filter';
        throw err;
      }
    },

    async listModels() {
      try {
        const r = await http({ url: `${BASE}/models`, method: 'GET', headers: headers(secret, false), timeout_ms: 8000 });
        if (r.status >= 400) throw classify(r.status, r.body);
        const ids = new Set<string>(((JSON.parse(r.body).data ?? []) as any[]).map((m) => String(m.id)));
                                                                                         
        const usable = RESPONSES_MODELS.filter((m) => ids.has(m.id));
        return usable.length ? usable : RESPONSES_MODELS;
      } catch {
        return RESPONSES_MODELS;
      }
    },

    async health(): Promise<Health> {
      const t0 = performance.now();
      const base = { id: def.id, checkedAt: Date.now() };
      const ms = () => Math.round(performance.now() - t0);
                                                                                               
                                                                                         
      if (keysReadable?.() === false) {
        return {
          ...base,
          state: 'keys-unreadable',
          ok: false,
          ms: ms(),
          detail: 'Wren could not read the file your keys are saved in, so it cannot tell whether this route has one. Your saved keys have not been changed.',
        };
      }
      if (!secretNames().includes(secret)) {
        return { ...base, state: 'needs-key', ok: false, ms: ms(), detail: 'Paste an OpenAI API key to use this route.', fix: def.keyUrl };
      }
      try {
                                                                                    
        const r = await http({ url: `${BASE}/models`, method: 'GET', headers: headers(secret, false), timeout_ms: 8000 });
        if (r.status >= 400) {
          const err = classify(r.status, r.body);
          const state = r.status === 401 ? 'needs-key' : 'error';
          return { ...base, state, ok: false, ms: ms(), detail: err.message, fix: err.fix ?? def.keyUrl };
        }
        const ids = new Set<string>(((JSON.parse(r.body).data ?? []) as any[]).map((m) => String(m.id)));
        const usable = RESPONSES_MODELS.filter((m) => ids.has(m.id));
        if (!usable.length) {
          return { ...base, state: 'no-models', ok: false, ms: ms(), detail: 'That key works, but none of the models Wren can use are available to it.' };
        }
        return { ...base, state: 'ready', ok: true, ms: ms(), detail: `Ready, ${usable.length} model${usable.length === 1 ? '' : 's'} your key can use.` };
      } catch (e: any) {
        if (e?.name === 'LocalOnlyBlocked') {
          return { ...base, state: 'blocked-local-only', ok: false, ms: ms(), detail: e.message, fix: 'Turn off local-only in Settings' };
        }
        return { ...base, state: 'offline', ok: false, ms: ms(), detail: `Could not reach api.openai.com: ${String(e?.message ?? e).slice(0, 120)}` };
      }
    },
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(t);
        reject(new DOMException('aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

                                                                 
export function responsesEfforts(model: string): { list: Effort[]; def?: Effort } {
  const m = RESPONSES_MODELS.find((x) => x.id === model);
  return { list: m?.efforts ?? ['low', 'medium', 'high'], def: m?.defaultEffort };
}
