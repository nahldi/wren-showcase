                                                                                               
                                                                                               
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { File as FileIcon, Image as ImageIcon, Loader2, Square, X } from 'lucide-react';
import { Dots, Markdown, Select, applyCompanion, applyTheme, modelName } from '../ui';
                                                                                            
                                          
import { arrive, useArrival } from '../overlay/arrival';
import {
  cancel,
  clearInk,
  on,
  providers,
  runTurn,
  settings,
  stopSpeaking,
  type Effort,
  type Ink,
  type State,
  type Timings,
} from '@shared/brain';
import { emit, ipc, listen } from '@shared/ipc';
import { IMAGE_MAX_BYTES, MAX_FILES, PASTE_NAME, TEXT_TOTAL_BYTES, isLongPaste, isSendableImage, isTextFile, pasteRefusal, sizeWords, type Attachment } from '@shared/brain/attachtext';
import { readFile } from './readfile';
import './quickbar.css';

type ModelChoice = { provider: string; label: string; model: string; effort?: Effort };

                                                                                                 
                                                         
type BarFile = { id: number; name: string; size: number; kind: 'text' | 'image' | 'file'; att: Attachment | null; note?: string };

                                                                                               
function fileMeta(f: BarFile): string {
  if (!f.att) return 'reading';
                                                                        
  if (f.note) return `${sizeWords(f.size)}, ${f.note}`;
  if (f.kind === 'text' && f.att.truncated) return `${sizeWords(f.size)}, first ${sizeWords(new TextEncoder().encode(f.att.text ?? '').length)} sent`;
  if (f.kind === 'file') return `${sizeWords(f.size)}, name only`;
  if (f.kind === 'image' && f.size > IMAGE_MAX_BYTES) return `${sizeWords(f.size)}, sent smaller`;
  return sizeWords(f.size);
}

                                                                                                
                                                                                             
                                                                                                  
                                                                                                 
                                                                                                  
                                                                                           
function fitInput(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  const cs = getComputedStyle(el);
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
                                                                                             
  const room = Math.floor((window.innerHeight - 16 - el.getBoundingClientRect().top - pad) / 22) * 22;
  el.style.height = `${Math.max(22, Math.min(168, room, el.scrollHeight - pad))}px`;
}

export function App() {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [state, setState] = useState<State>('idle');
  const [detail, setDetail] = useState('');
  const [error, setError] = useState('');
  const [timings, setTimings] = useState<Timings>({});
  const [streaming, setStreaming] = useState(false);
  const [choice, setChoice] = useState<ModelChoice | null>(null);
  const [picking, setPicking] = useState(false);
  const [modelList, setModelList] = useState<{ value: string; label: string }[]>([]);
  const [effortList, setEffortList] = useState<Effort[]>([]);
  const [health, setHealth] = useState<'ok' | 'warn' | 'err' | 'off'>('off');
  const input = useRef<HTMLTextAreaElement | null>(null);

                                                                                               
                                                                                              
  const [files, setFiles] = useState<BarFile[]>([]);
  const [fileNote, setFileNote] = useState('');
  const [dropping, setDropping] = useState(false);
  const barFiles = useRef<BarFile[]>([]);
  const fileSeq = useRef(0);
                                                                                                  
  const readQueue = useRef<Promise<void>>(Promise.resolve());
  const publish = () => setFiles([...barFiles.current]);
  const clearFiles = useCallback(() => {
    barFiles.current = [];
    setFiles([]);
    setFileNote('');
  }, []);
  const removeFile = useCallback((id: number) => {
    barFiles.current = barFiles.current.filter((f) => f.id !== id);
    setFiles([...barFiles.current]);
    setFileNote('');
    input.current?.focus();
  }, []);
  const addFiles = useCallback((list: File[]) => {
    if (!list.length) return;
    const room = Math.max(0, MAX_FILES - barFiles.current.length);
    const take = list.slice(0, room);
    setFileNote(list.length > take.length ? `${MAX_FILES} files at most on one ask; ${list.length - take.length} left off` : '');
    for (const file of take) {
      const entry: BarFile = { id: ++fileSeq.current, name: file.name || 'pasted file', size: file.size, kind: isSendableImage(file.type) ? 'image' : isTextFile(file.name, file.type) ? 'text' : 'file', att: null };
      barFiles.current = [...barFiles.current, entry];
      readQueue.current = readQueue.current.then(async () => {
        if (!barFiles.current.some((f) => f.id === entry.id)) return;
        const used = barFiles.current.reduce((n, f) => n + (f.att?.text ? new TextEncoder().encode(f.att.text).length : 0), 0);
        let got: { kind: BarFile['kind']; att: Attachment; note?: string };
        try {
          got = await readFile(file, TEXT_TOTAL_BYTES - used);
        } catch {
                                                                                              
          got = { kind: 'file', att: { name: entry.name, mime: file.type || '', b64: '', size: file.size } };
        }
        barFiles.current = barFiles.current.map((f) => (f.id === entry.id ? { ...f, kind: got.kind, att: got.att, note: got.note } : f));
        publish();
      });
    }
    publish();
  }, []);
                                                    
  const textUsed = () => barFiles.current.reduce((n, f) => n + (f.att?.text ? new TextEncoder().encode(f.att.text).length : 0), 0);
                                                                                                
                                                 
  const keepInBox = useCallback((pasted: string, why: string) => {
    setText((t) => (t ? `${t}${/\s$/.test(t) ? '' : '\n'}${pasted}` : pasted));
    setFileNote(why);
  }, []);
                                                                                                  
                                                                               
  useLayoutEffect(() => {
    if (input.current) fitInput(input.current);
  }, [text, files.length, fileNote]);
     
                                                                                               
                                                                                               
                                                                                               
                                                                                             
                                                                                             
                                                 
     
  const addPaste = useCallback(
    (pasted: string): boolean => {
      const pending = barFiles.current.some((f) => !f.att);
      const now = pasteRefusal(barFiles.current.length, pending ? TEXT_TOTAL_BYTES : TEXT_TOTAL_BYTES - textUsed());
      if (now) {
        setFileNote(now);
        return false;
      }
      const file = new File([pasted], PASTE_NAME, { type: 'text/plain' });
      const entry: BarFile = { id: ++fileSeq.current, name: PASTE_NAME, size: file.size, kind: 'text', att: null };
      barFiles.current = [...barFiles.current, entry];
      setFileNote('');
      readQueue.current = readQueue.current.then(async () => {
        if (!barFiles.current.some((f) => f.id === entry.id)) return;
        const why = pasteRefusal(barFiles.current.length - 1, TEXT_TOTAL_BYTES - textUsed());
        if (why) {
          barFiles.current = barFiles.current.filter((f) => f.id !== entry.id);
          publish();
          keepInBox(pasted, why);
          return;
        }
        let got: { kind: BarFile['kind']; att: Attachment };
        try {
          got = await readFile(file, TEXT_TOTAL_BYTES - textUsed());
        } catch {
          got = { kind: 'file', att: { name: PASTE_NAME, mime: 'text/plain', b64: '', size: file.size } };
        }
        barFiles.current = barFiles.current.map((f) => (f.id === entry.id ? { ...f, kind: got.kind, att: got.att } : f));
        publish();
      });
      publish();
      return true;
    },
    [keepInBox],
  );
  const filesReady = files.every((f) => f.att);

                                                                                                  
                                                                                           
                                                                              
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const enter = (e: DragEvent) => {
      e.preventDefault();
      if (!hasFiles(e)) return;
      depth += 1;
      setDropping(true);
    };
    const over = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = hasFiles(e) ? 'copy' : 'none';
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDropping(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDropping(false);
      const list = e.dataTransfer ? Array.from(e.dataTransfer.files) : [];
      if (list.length) {
        addFiles(list);
        input.current?.focus();
      }
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [addFiles]);

              
  useEffect(() => {
    void (async () => {
      await settings.start();
      const apply = (s: any) => {
        applyTheme(s?.theme ?? 'system');
        applyCompanion(s?.companion?.color ?? '#7c9cff');
      };
      apply(settings.get());
      settings.onChange(apply);
      refreshChoice();
    })();
  }, []);

                                                                                           
                                                                                          
  const shown = useRef(false);

                                                                                                                                                                                  




  const bar = useArrival('bar');

  const refreshChoice = useCallback(() => {
    const picked = providers.pick('chat');
    if (!picked) {
      setChoice(null);
      setHealth('off');
      return;
    }
    setChoice({ provider: picked.provider, label: picked.def.label, model: picked.model, effort: picked.effort });
                                                                                            
                                                                                                
    const cached = providers.cachedHealth(picked.provider);
    if (cached) {
      setHealth(cached.ok ? 'ok' : 'err');
      return;
    }
    setHealth('off');
    if (shown.current) void providers.health(picked.provider).then((h) => setHealth(h.ok ? 'ok' : 'err'));
  }, []);

                            
  useEffect(() => {
    const offs = [
      on('state', (s, d) => {
        setState(s);
        setDetail(d ?? '');
        if (s === 'error' && d) setError(d);
      }),
      on('partial', (t) => setAnswer((a) => a + t)),
      on('timings', setTimings),
      on('ink', (mark: Ink) => {
                                                                 
        void emit('dth:ink', mark).catch(() => {});
      }),
      on('done', (r) => {
        setStreaming(false);
        setError(r.error ?? '');
      }),
    ];
    return () => offs.forEach((f) => f());
  }, []);

                                                      
  useEffect(() => {
    const focus = () => window.setTimeout(() => input.current?.focus(), 10);
    focus();
    window.addEventListener('focus', focus);
    const stops: Array<() => void> = [];
    void (async () => {
      stops.push(
        await listen('quickbar:open', () => {
          shown.current = true;
                                                                                                
                                                                                                 
                                                                      
          bar.shown();
          focus();
                                                                                                
          refreshChoice();
        }),
      );
      stops.push(
        await listen('esc', () => {
          close();
        }),
      );
    })();
    return () => {
      window.removeEventListener('focus', focus);
      stops.forEach((s) => s());
    };
  }, []);

  const close = useCallback(() => {
    shown.current = false;
                                                                                               
                                                                                              
                                                       
    bar.hidden();
    cancel();
    stopSpeaking();
    clearInk();
    void emit('dth:ink', { kind: 'clear' } as Ink).catch(() => {});
    setText('');
    setAnswer('');
    setError('');
    setState('idle');
    clearFiles();
    void ipc.quickbarHide().catch(() => {});
  }, [bar.hidden, clearFiles]);

     
                                                                                                                                                                                                                                                                                                         
   

















  const openPage = useCallback(
    (page: string) => {
      void emit('taskbar:activate', page).catch(() => {});
      close();
    },
    [close],
  );

  const send = useCallback(
    (q: string) => {
                                                                                          
      if (!q.trim() || streaming || barFiles.current.some((f) => !f.att)) return;
      const attachments = barFiles.current.map((f) => f.att as Attachment);
      setAnswer('');
      setError('');
      setTimings({});
      setStreaming(true);
      void emit('dth:ink', { kind: 'clear' } as Ink).catch(() => {});
      void runTurn({ kind: 'typed', text: q.trim(), ...(attachments.length ? { attachments } : {}) }).catch(() => {});
      setText('');
      clearFiles();
    },
    [streaming, clearFiles],
  );

                           
  const openPicker = useCallback(async () => {
    setPicking((v) => !v);
    if (!choice) return;
    const ms = await providers.models(choice.provider);
    const eff = await providers.efforts(choice.provider, choice.model);
    setModelList(ms.map((m) => ({ value: m.id, label: `${m.label ?? m.id}${m.vision ? '' : ' (no vision)'}` })));
    setEffortList(eff.list);
  }, [choice]);

  const routes = useMemo(
    () =>
      providers.list().map((d) => ({
        value: d.id,
        label: d.label + (d.local ? ' - on this PC' : d.free ? ' - free' : ''),
      })),
    [picking],
  );

  const busy = state === 'thinking' || streaming;
                                                                                             
                                                                                                 
                                                                                   
  const healthWord = health === 'ok' ? 'ready' : health === 'err' ? 'not ready' : 'not checked yet';

  return (
    <motion.div className="quick" role="search" data-drop={dropping ? 'true' : undefined} initial={arrive.bar.from} animate={bar.controls}>
      {                                                                                          
                                                                                        }
      {(files.length > 0 || fileNote) && (
        <div className="quick-files">
          {files.length > 0 && (
            <ul className="quick-file-list" aria-label="Attached files">
              {files.map((f) => (
                <li key={f.id} className="quick-file" data-reading={f.att ? undefined : 'true'}>
                  {f.kind === 'image' ? <ImageIcon size={16} strokeWidth={1.5} aria-hidden /> : <FileIcon size={16} strokeWidth={1.5} aria-hidden />}
                  <span className="quick-file-name" title={f.name}>
                    {f.name}
                  </span>
                  <span className="quick-file-size">{fileMeta(f)}</span>
                  <button type="button" className="quick-file-x" aria-label={`Remove ${f.name}`} onClick={() => removeFile(f.id)}>
                    <X size={16} strokeWidth={1.5} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {fileNote && (
            <p className="quick-file-note" role="status">
              {fileNote}
            </p>
          )}
        </div>
      )}
      <div className="quick-row">
        {                                                                                    
                                                                                           }
        <svg className="quick-wedge" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <title>Your screen is included with the question</title>
          <path d="M2 2l10 4.5-4.2 1.3L6.5 12z" />
        </svg>
        {                                                            }
        <span id="quick-screen-note" className="sr-only">
          Your screen is included with the question.
        </span>
        <textarea
          ref={input}
          className="quick-input"
          rows={1}
          aria-label="Ask about your screen"
          aria-describedby="quick-screen-note"
          placeholder="Ask about your screen"
          value={text}
          onChange={(e) => {
            setText(e.currentTarget.value);
            fitInput(e.currentTarget);
          }}
                                                                                                      
                                                                                                   
                                                                                                    
                                                                                                    
                                                                                                  
          onPaste={(e) => {
            const pasted = e.clipboardData?.getData('text/plain') ?? '';
            if (pasted && isLongPaste(pasted)) {
              if (addPaste(pasted)) e.preventDefault();
              return;
            }
            const list = Array.from(e.clipboardData?.files ?? []);
            if (!list.length || pasted) return;
            e.preventDefault();
            addFiles(list);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(text);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        />
        {                                                                            }
        {choice ? (
          <button
            type="button"
            className="quick-route"
            data-health={health}
            aria-expanded={picking}
            aria-label={`${choice.label}, ${modelName(choice.model)}, ${healthWord}. Change the model`}
            title={`${choice.label}: ${choice.model}, ${healthWord}`}
            onClick={openPicker}
          >
            {                                                                                    
                                                           }
            <span className="quick-route-name">{choice.label}</span>
            <span className="quick-route-model">{modelName(choice.model)}</span>
          </button>
        ) : (
          <button type="button" className="quick-route" data-warn="true" onClick={() => openPage('models')}>
            Pick a model
          </button>
        )}
        {                                                                                        
                                                              }
        {busy ? (
          <button type="button" className="quick-send quick-stop" onClick={() => cancel()} aria-label="Stop">
            <Square size={12} strokeWidth={1.5} />
          </button>
        ) : (
          <button type="button" className="quick-send" disabled={!text.trim() || !filesReady} onClick={() => send(text)} aria-label="Ask">
            <kbd className="quick-kbd">Enter</kbd>
          </button>
        )}
        {                                                    }
        <span className="quick-esc" title="Esc closes the bar">
          <kbd className="quick-kbd quick-kbd-quiet">Esc</kbd>
        </span>
      </div>

      {picking && choice && (
        <div className="quick-picker">
          <Select
            size="sm"
            label="Route"
            value={choice.provider}
            options={routes}
            onChange={async (id) => {
              await providers.choose('chat', id);
              refreshChoice();
              setPicking(false);
            }}
          />
          {modelList.length > 0 && (
            <Select
              size="sm"
              label="Model"
              value={choice.model}
              options={modelList}
              onChange={async (m) => {
                await providers.choose('chat', choice.provider, m);
                refreshChoice();
              }}
            />
          )}
          {effortList.length > 0 && (
            <Select
              size="sm"
              label="Effort"
              value={choice.effort ?? effortList[0]}
              options={effortList.map((e) => ({ value: e, label: e }))}
              onChange={async (e) => {
                await providers.choose('chat', choice.provider, choice.model, e as Effort);
                refreshChoice();
              }}
            />
          )}
          <button className="quick-link" onClick={() => openPage('models')}>
            All settings
          </button>
        </div>
      )}

      {(answer || error || busy) && (
        <div className="quick-answer">
          {error ? (
            <p className="quick-error">{error}</p>
          ) : answer ? (
            <Markdown text={answer} />
          ) : (
            <p className="quick-waiting">
              {state === 'thinking' ? <Loader2 size={13} className="spin" /> : <Dots />} {detail || 'Thinking'}
            </p>
          )}
          {                                                                                      }
          {timings.total != null && !busy && <p className="quick-time">{(timings.total / 1000).toFixed(1)} s</p>}
        </div>
      )}
    </motion.div>
  );
}

