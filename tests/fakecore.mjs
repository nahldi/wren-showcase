                                                                                                 
                                                                                      
  
                                                                                             
                                                                          
  
                                
                                                                                

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) {
    if (v === null) delete out[k];
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = merge(out[k], v);
    else out[k] = v;
  }
  return out;
};

const frame = (f) => `event: ${f.type}\ndata: ${JSON.stringify(f)}\n\n`;
const start = frame({ type: 'message_start', message: { usage: { input_tokens: 80 } } });
const stop = frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } });
const words = (text) => frame({ type: 'content_block_delta', delta: { type: 'text_delta', text } });

                                                       
export function answering(text) {
  return [[0, start], [5, words(text)], [10, stop]];
}

                                                                                     
export function timed(deltas) {
  const last = Math.max(0, ...deltas.map(([ms]) => ms));
  return [[0, start], ...deltas.map(([ms, text]) => [ms, words(text)]), [last + 1, stop]];
}

export function installCore() {
  const callbacks = new Map();
  let nextCb = 1;
  const core = {
    files: new Map(),
    settings: {},
                                                        
    bodies: [],
                                                                        
    spawns: [],
                                                                                               
                                                                                                  
    script: answering('Fine.'),
                                                                             
    stdout: {},
                                                              
    indexed: [],
                                                                                      
    ocr: [],
  };

  const monitor = { id: 0, x: 0, y: 0, w: 1280, h: 720, scale: 1, hz: 60, primary: true, name: 'test' };
  const shot = { jpeg_b64: 'AAAA', width: 1280, height: 720, monitor, src_x: 0, src_y: 0, src_w: 1280, src_h: 720 };
  const win = { title: 'Console', process: 'msedge.exe', exe: 'C:\\Apps\\msedge.exe', hwnd: 7 };
  const deliverAll = (id, messages) => {
    const deliver = callbacks.get(id);
    messages.forEach(([ms, message], index) => setTimeout(() => deliver({ index, message }), ms));
    const last = Math.max(0, ...messages.map(([ms]) => ms));
    setTimeout(() => deliver({ index: messages.length, end: true }), last + 5);
  };

                                                                                               
                                                                                                
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => {
    const t = realSetTimeout(fn, ms, ...rest);
    if (ms >= 10_000) t.unref?.();
    return t;
  };
  globalThis.window = globalThis;
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  globalThis.__TAURI_INTERNALS__ = {
    transformCallback(cb) {
      const id = nextCb++;
      callbacks.set(id, cb);
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    async invoke(cmd, args) {
      switch (cmd) {
        case 'settings_get':
          return core.settings;
        case 'settings_set':
          core.settings = merge(core.settings, args.patch);
          return core.settings;
        case 'secret_names':
          return ['anthropic_key'];
        case 'fs_read':
          if (!core.files.has(args.rel)) throw new Error('The system cannot find the file specified. (os error 2)');
          return core.files.get(args.rel);
        case 'fs_append':
                                                                                         
          core.files.set(args.rel, (core.files.get(args.rel) ?? '') + args.text);
          return;
        case 'fs_write':
          core.files.set(args.rel, args.text);
          return null;
        case 'fs_list':
          return [...core.files.keys()].filter((k) => k.startsWith(`${args.rel}/`)).map((k) => k.slice(args.rel.length + 1)).filter((k) => !k.includes('/'));
        case 'capture_take':
        case 'capture_now':
          return [shot];
        case 'monitors':
          return [monitor];
        case 'active_window':
          return win;
        case 'smart_context_take':
          return { window: win, monitor, cursor: { x: 10, y: 10 }, ocr: core.ocr ?? [], elements: [], cached: false, ms: 3 };
        case 'sessions_list':
          return core.indexed;
        case 'sessions_tail':
                                                                                                  
          return core.transcripts?.[args.id] ?? [];
        case 'proc_which':
          return `C:\\Tools\\${args.program}.exe`;
        case 'proc_spawn': {
          const { program, args: argv } = args.req;
          core.spawns.push({ program, args: argv, cwd: args.req.cwd });
          const lines = core.stdout[program] ?? [];
          deliverAll(args.onEvent.id, [[0, { t: 'started', pid: 1000 + core.spawns.length }], ...lines.map((line) => [1, { t: 'out', line }]), [2, { t: 'exit', code: 0 }]]);
          return null;
        }
        case 'http_stream': {
          const body = JSON.parse(args.req.body ?? '{}');
          core.bodies.push(body);
          const script = typeof core.script === 'function' ? core.script(body) : core.script;
                                                                                                    
                                                                                     
          if (!Array.isArray(script)) {
            deliverAll(args.onEvent.id, [[0, { t: 'status', status: script.status, headers: [] }], [5, { t: 'chunk', data: script.body ?? '' }], [6, { t: 'done' }]]);
            return null;
          }
          deliverAll(args.onEvent.id, [[0, { t: 'status', status: 200, headers: [] }], ...script.map(([ms, data]) => [ms, { t: 'chunk', data }]), [Math.max(0, ...script.map(([ms]) => ms)) + 1, { t: 'done' }]]);
          return null;
        }
        default:
          return null;
      }
    },
  };
  return core;
}

                                                                                        
export function dayFile(at) {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `history/${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.jsonl`;
}

                                                                                                  
export function seedHistory(core, turns) {
  for (const t of [...turns].sort((a, b) => a.at - b.at)) {
    const f = dayFile(t.at);
    core.files.set(f, (core.files.get(f) ?? '') + JSON.stringify(t) + '\n');
  }
}
