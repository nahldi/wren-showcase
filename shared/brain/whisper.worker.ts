/// <reference lib="webworker" />
                                                                                              
                                                                                             
  
                                                                                         
                                                                                                
                                                                                          
                                                                                            
                                                                                              
                                                    
  
                                                                                          
                                                                                 
  
                                                                                             
                                                                                             
                                                                                              
                                                                              
const TRANSFORMERS_VERSION = '4.3.2';
const ORT_VERSION = '1.31.0-dev.20260914-8d85527a0';
const LIB_URL = `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${TRANSFORMERS_VERSION}`;

import { enoughToDetect, pickLanguage, resolveLanguage, type Detection, type Resolved } from './sttlang';

type Pipe = ((audio: Float32Array, opts?: Record<string, unknown>) => Promise<{ text?: string }>) & {
  tokenizer: any;
  model: any;
  processor: any;
};

let mod: any = null;
let asr: Pipe | null = null;
let loadedModel = '';
let device = 'webgpu';
let loading: Promise<void> | null = null;

   
                                                                                                 
                                                                                                 
                                                                  
   
const WINDOW_SECONDS = 30;

                                                                                                                                                                                             







function interimTokenBudget(seconds: number) {
  return Math.min(200, 16 + Math.ceil(seconds * 14));
}

async function lib(): Promise<any> {
  if (mod) return mod;
  mod = await import(/* @vite-ignore */ LIB_URL);
  const env = mod.env;
  env.allowLocalModels = false;
  env.backends.onnx.wasm ??= {};
  env.backends.onnx.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
                                                                                                
                                                                                                        
                                                                                       
  if ((self as any).crossOriginIsolated !== true) env.backends.onnx.wasm.numThreads = 1;
  return mod;
}

   
                                                                                              
                                                                                                
   
let lastLoad: { lib: number; adapter: number; model: number; firstPass: number } | null = null;

async function load(model: string, onProgress: (p: any) => void) {
  if (asr && loadedModel === model) {
    lastLoad = null;
    return;
  }
  if (loading) return loading;
  loading = (async () => {
    const t0 = performance.now();
    const { pipeline } = await lib();
    const t1 = performance.now();
    const gpu = (self as any).navigator?.gpu;
    const hasGpu = !!gpu && !!(await gpu.requestAdapter().catch(() => null));
    device = hasGpu ? 'webgpu' : 'wasm';
    const t2 = performance.now();
    asr = await pipeline('automatic-speech-recognition', model, {
      device,
      dtype: hasGpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback: onProgress,
    });
    loadedModel = model;
    const t3 = performance.now();
                                                                                            
                                       
    await asr!(new Float32Array(16000), { language: 'en' });
    const t4 = performance.now();
    lastLoad = { lib: Math.round(t1 - t0), adapter: Math.round(t2 - t1), model: Math.round(t3 - t2), firstPass: Math.round(t4 - t3) };
  })();
  try {
    await loading;
  } finally {
    loading = null;
  }
}

   
                                                                                       
  
                                                                                                
                                                                                                
                                                                                              
         
   
let chain: Promise<unknown> = Promise.resolve();

function queue<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
                                                                                        
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

   
                                                                                                                                                                                                                                             
   








let halt: { stop: boolean } | null = null;

async function makeHalt(pipe: Pipe) {
  const { LogitsProcessor, LogitsProcessorList } = await lib();
  const eos = pipe.model?.config?.eos_token_id;
  const state = { stop: false };
  if (typeof eos !== 'number') return { state, list: undefined as any };
  class Halt extends LogitsProcessor {
    _call(input_ids: number[][], logits: any) {
      if (!state.stop) return logits;
      const data = logits.data as Float32Array;
      const width = logits.dims.at(-1) as number;
      for (let row = 0; row < data.length / width; row++) {
        for (let i = 0; i < width; i++) data[row * width + i] = i === eos ? 0 : -Infinity;
      }
      return logits;
    }
  }
  const list = new LogitsProcessorList();
  list.push(new Halt());
  return { state, list };
}

   
                                                                                                                                                                                                                                                                                                                                                                  
   


















async function conditioning(pipe: Pipe, prompt: string, language: string) {
  const text = prompt.trim().slice(0, 900);
  if (!text || !language || language === 'auto') return null;
  const tok = pipe.tokenizer;
  try {
    const prev = tok.convert_tokens_to_ids(['<|startofprev|>'])[0];
    const start = tok.convert_tokens_to_ids(['<|startoftranscript|>', `<|${language}|>`, '<|transcribe|>', '<|notimestamps|>']);
    if (typeof prev !== 'number' || start.some((t: unknown) => typeof t !== 'number')) return null;
    const body: number[] = tok.encode(` ${text}`, { add_special_tokens: false });
    if (!body.length) return null;
    const lead = String(tok.decode(body, { skip_special_tokens: true })).trim();
    if (!lead) return null;
    return { ids: [prev, ...body, ...start], lead };
  } catch {
                                                                                                 
                                    
    return null;
  }
}

function sliceOpts(language: string) {
  const opts: Record<string, unknown> = {};
                                                                                               
                                                                                             
                                                                                          
  if (language && language !== 'auto') opts.language = language;
  return opts;
}

                                                                                             

                                                                                        
function multilingual(pipe: Pipe): boolean {
  const gen = pipe.model?.generation_config;
  return gen?.is_multilingual === true && !!gen?.lang_to_id && typeof gen?.decoder_start_token_id === 'number';
}

   
                                                                                             
                                                                                                  
                                                                                           
                                                                                                
                                                                                               
                                                                                          
   
export async function detectLanguage(pipe: Pipe, audio: Float32Array): Promise<(Detection & { ms: number }) | null> {
  if (!multilingual(pipe)) return null;
  try {
    const t0 = performance.now();
    const gen = pipe.model.generation_config;
    const cap = WINDOW_SECONDS * 16000;
    const features = await pipe.processor(audio.length > cap ? audio.subarray(0, cap) : audio);
                                                                          
    const Tensor = features.input_features.constructor as new (type: string, data: BigInt64Array, dims: number[]) => unknown;
    const out = await pipe.model({
      input_features: features.input_features,
      decoder_input_ids: new Tensor('int64', BigInt64Array.from([BigInt(gen.decoder_start_token_id)]), [1, 1]),
    });
    const logits = out?.logits;
    const width = logits?.dims?.at(-1) as number;
    if (!logits?.data || !width) return null;
                                                                         
    const data = logits.data as Float32Array;
    const row = data.subarray(data.length - width);
    const langs = Object.entries(gen.lang_to_id as Record<string, number>).map(([token, id]) => [id, token.replace(/[<|>]/g, '')] as const);
    const highest = Math.max(...langs.map(([id]) => id));
                                                                                                   
                                                                               
    const named: unknown[] = pipe.tokenizer.convert_tokens_to_ids(['<|nospeech|>', '<|nocaptions|>']);
    const noSpeech = named.find((id) => typeof id === 'number' && id > highest) as number | undefined;
    const picked = pickLanguage(row, langs, noSpeech ?? -1);
    return picked ? { ...picked, ms: Math.round(performance.now() - t0) } : null;
  } catch {
    return null;
  }
}

   
                                                                                                  
                                                                                                
                                                                                            
                                                                                             
   
export async function utteranceLanguage(pipe: Pipe, audio: Float32Array, setting: string, held?: string, keep?: string): Promise<Resolved & { detection: (Detection & { ms: number }) | null }> {
  if (setting && setting !== 'auto') return { language: setting, from: 'set', detection: null };
                                                                                                    
  if (!multilingual(pipe)) return { language: 'auto', from: 'set', detection: null };
  const detection = !held && enoughToDetect(audio.length) ? await detectLanguage(pipe, audio) : null;
  return { ...resolveLanguage('auto', held, keep, detection), detection };
}

                                                                                             
async function decodeWindow(pipe: Pipe, audio: Float32Array, language: string, prompt: string | undefined, extra: Record<string, unknown>) {
  const base = { ...sliceOpts(language), ...extra };
  const cond = prompt ? await conditioning(pipe, prompt, language) : null;
  if (cond) {
    const out = await pipe(audio, { ...base, decoder_input_ids: cond.ids });
    const text = String(out?.text ?? '').trim();
    if (text.startsWith(cond.lead)) return { text: text.slice(cond.lead.length).trim(), conditioned: true };
                                                                                                
                                                       
  }
  const out = await pipe(audio, base);
  return { text: String(out?.text ?? '').trim(), conditioned: false };
}

                                                                                            
export async function decodeFinalWithPrefill(
  pipe: Pipe,
  audio: Float32Array,
  language: string,
  initialPrompt: string | undefined,
  confirmedPrefix: string | undefined,
  extra: Record<string, unknown> = {},
) {
  const control = () => decodeWindow(pipe, audio, language, initialPrompt, extra);
  const confirmed = confirmedPrefix?.trim().replace(/[.,!?;:]+$/, '').trim() ?? '';
  if (!confirmed || audio.length > WINDOW_SECONDS * 16000) return { ...await control(), prefillMatched: false };
  const tok = pipe.tokenizer;
  let candidate: string | null = null;
  try {
    const chosenLanguage = language && language !== 'auto' ? language : 'en';
    const start: number[] = tok.convert_tokens_to_ids(['<|startoftranscript|>', `<|${chosenLanguage}|>`, '<|transcribe|>', '<|notimestamps|>']);
    const body: number[] = tok.encode(` ${confirmed}`, { add_special_tokens: false });
    const lead = String(tok.decode(body, { skip_special_tokens: true })).trim();
    if (body.length && lead && start.every((id) => typeof id === 'number')) {
      const prefixed = await pipe(audio, { ...sliceOpts(language), ...extra, decoder_input_ids: [...start, ...body] });
      const text = String(prefixed?.text ?? '').trim();
      const boundary = text.length === lead.length || /[\s.,!?;:]/.test(text[lead.length] ?? '');
      if (text.startsWith(lead) && boundary) candidate = text;
    }
  } catch {}
  const ordinary = await control();
  if (candidate === null) return { ...ordinary, prefillMatched: false };
  const left = new TextEncoder().encode(candidate);
  const right = new TextEncoder().encode(ordinary.text);
  const matched = left.length === right.length && left.every((byte, i) => byte === right[i]);
  return { ...ordinary, prefillMatched: matched };
}

self.onmessage = async (e: MessageEvent) => {
  const { id, type, model, audio, language, initialPrompt, confirmedPrefix, seconds, held, keep } = e.data;
  const post = (m: any) => (self as any).postMessage({ id, ...m });

                                                                                   
  if (type === 'cut') {
    if (halt) halt.stop = true;
    return;
  }

  try {
    if (type === 'load') {
      await queue(() => load(model, (p) => post({ type: 'progress', p })));
      post({ type: 'ready', device, timings: lastLoad });
      return;
    }

    if (type === 'transcribe') {
      const text = await queue(async () => {
        await load(model, (p) => post({ type: 'progress', p }));
        const t0 = performance.now();
                                                                                                                                                                             




        const long = audio.length > WINDOW_SECONDS * 16000;
        const lang = await utteranceLanguage(asr!, audio, language, held, keep);
                                                                                              
                                                                                                
                                                                                                  
                                                                                            
        const r = await decodeFinalWithPrefill(asr!, audio, lang.language, long ? undefined : initialPrompt, long ? undefined : confirmedPrefix, long ? { chunk_length_s: 30, stride_length_s: 5 } : {});
        return { ...r, ms: Math.round(performance.now() - t0), chunked: long, language: lang.language, languageFrom: lang.from, detection: lang.detection };
      });
      post({ type: 'result', ...text, device });
      return;
    }

                                                                                                 
    if (type === 'detect') {
      const detection = await queue(async () => {
        await load(model, (p) => post({ type: 'progress', p }));
        return detectLanguage(asr!, audio);
      });
      post({ type: 'result', detection, device });
      return;
    }

    if (type === 'interim') {
      const out = await queue(async () => {
        await load(model, (p) => post({ type: 'progress', p }));
                                                                                                  
                                                                           
        const cap = WINDOW_SECONDS * 16000;
        const window = audio.length > cap ? audio.subarray(audio.length - cap) : audio;
        const { state, list } = await makeHalt(asr!);
        halt = state;
        const t0 = performance.now();
        try {
          const lang = await utteranceLanguage(asr!, window, language, held, keep);
          const r = await decodeWindow(asr!, window, lang.language, initialPrompt, {
            max_new_tokens: interimTokenBudget(seconds ?? window.length / 16000),
            ...(list ? { logits_processor: list } : {}),
          });
          return { ...r, ms: Math.round(performance.now() - t0), cut: state.stop, windowSeconds: window.length / 16000, language: lang.language, languageFrom: lang.from, detection: lang.detection };
        } finally {
                                                                                                  
          if (halt === state) halt = null;
        }
      });
      post({ type: 'result', interim: true, ...out, device });
      return;
    }

    post({ type: 'error', message: `the speech worker does not handle "${String(type)}"` });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};

                                                                                              
export {};
