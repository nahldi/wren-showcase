                                                                                      
import type { State, Timings } from '@shared/brain';
import type { ActionOutcome, ConfirmRequest } from '@shared/brain';
import type { Mark } from './marks';
import { noInterim, type InterimView } from './interim';
import type { LessonMeta } from '@shared/ipc';
import type { StoredVisual } from '@shared/brain/history';

                                                                                                 
                                                                                                
export type Confirm = ConfirmRequest & { id: number; shownAt: number };

                                                                                            
export type Exchange = { question: string; answer: string; error: string; model: string; provider: string; truncated: boolean; visual?: StoredVisual };

                                                                                               
const THREAD_KEEP = 20;

export type Overlay = {
  state: State;
  detail: string;
                                                                     
  level: number;
  question: string;
                                                                                              
                                                                                           
                                                    
  interim: InterimView;
  answer: string;
  streaming: boolean;
  marks: Mark[];
                                                                                                  
                                                             
  upcoming: Mark[];
  caption: string;
  timings: Timings;
  provider: string;
  model: string;
  error: string;
  actions: ActionOutcome[];
  confirm: Confirm | null;
  cursor: { x: number; y: number };
                                                                                                   
  anchor: { x: number; y: number } | null;
  dictating: 'idle' | 'listening' | 'working';
  tasksRunning: number;
                                                                                        
  taskTick: number;
  note: string;
                                                                                    
  turnFrom: 'cursor' | 'notch';
                                                                              
  docked: boolean;
                                                                                           
  home: boolean;
                                                                                    
  pointMiss: string;
                                                                             
  pointMissStrip: boolean;
                                                                                           
                                                                            
  quietLine: string;
                                                                                            
  followUps: string[];
                                                                                                 
  truncated: boolean;
                                                                                            
                                                                                               
  heldLine: string;
     
                                                                                                                                                                                  
   




  notice: string;
                                                                                              
  lessonSaved: LessonMeta | null;
                                                                        
  replaying: string;
                                                                                            
                                                                                
  lessonNote: string;
                                                                       
  lessonNoteId: string;
                                                                                                                   






  thread: Exchange[];
                                                                                                  
                      
  threadId: string;
                                                                                                    
  threadNote: string;
                                                                                                   
                                                                                  
  visual: StoredVisual | null;
};

export const initial: Overlay = {
  state: 'idle',
  detail: '',
  level: 0,
  question: '',
  interim: noInterim,
  answer: '',
  streaming: false,
  marks: [],
  upcoming: [],
  caption: '',
  timings: {},
  provider: '',
  model: '',
  error: '',
  actions: [],
  confirm: null,
  cursor: { x: 200, y: 200 },
  anchor: null,
  dictating: 'idle',
  tasksRunning: 0,
  taskTick: 0,
  note: '',
  turnFrom: 'cursor',
  docked: false,
  home: false,
  pointMiss: '',
  pointMissStrip: false,
  quietLine: '',
  followUps: [],
  truncated: false,
  heldLine: '',
  notice: '',
  lessonSaved: null,
  replaying: '',
  lessonNote: '',
  lessonNoteId: '',
  thread: [],
  threadId: '',
  threadNote: '',
  visual: null,
};

type Listener = (o: Overlay) => void;

let state: Overlay = initial;
const subs = new Set<Listener>();

                                                                                                                                                                                                                                                








const STREAM_MS = 33;
let pending = '';
let wantStream = false;
let dirty = false;
let streamTimer: ReturnType<typeof setTimeout> | null = null;

                                                                                           
function fold() {
  if (!pending && !wantStream) return;
  state = { ...state, answer: state.answer + pending, streaming: true };
  pending = '';
  wantStream = false;
  dirty = true;
}

function publish() {
  fold();
  if (!dirty) return;
  dirty = false;
  for (const s of subs) s(state);
}

function windowEnd() {
  streamTimer = null;
  if (pending || wantStream) {
    publish();
    streamTimer = setTimeout(windowEnd, STREAM_MS);
  } else publish();
}

                                                                                             
                                                              
export function appendAnswer(t: string) {
  pending += t;
  wantStream = true;
  if (streamTimer) return;
  publish();
  streamTimer = setTimeout(windowEnd, STREAM_MS);
}

export function get(): Overlay {
  fold();
  return state;
}

export function set(patch: Partial<Overlay>) {
  fold();
  dirty = false;
  state = { ...state, ...patch };
  for (const s of subs) s(state);
}

export function subscribe(fn: Listener): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

                                                                                           
                                                                                              
                                                               
  
                                                                                                 
                                                                                                 
                                                                                                 
                                                                             
                                              
  
                                                                                     
                                     
export function resetTurn(opts: { stay?: boolean; keepMarks?: boolean } = {}) {
  fold();
  const s = state.state === 'error' || state.state === 'pointing' ? 'idle' : state.state;
                                                                                                    
                                                                                                   
                                                                                      
  const done = state.question.trim() && (state.answer.trim() || state.error);
  const thread = done
    ? [...state.thread, { question: state.question, answer: state.answer, error: state.error, model: state.model, provider: state.provider, truncated: state.truncated, ...(state.visual ? { visual: state.visual } : {}) }].slice(-THREAD_KEEP)
    : state.thread;
  const anchor = thread.length ? state.anchor : null;
  const turnFrom = opts.stay && thread.length ? state.turnFrom : 'cursor';
  set({ state: s, question: '', interim: noInterim, answer: '', streaming: false, marks: opts.keepMarks ? state.marks : [], caption: '', error: '', actions: [], anchor, detail: '', turnFrom, pointMiss: '', pointMissStrip: false, followUps: [], truncated: false, heldLine: '', notice: '', lessonSaved: null, lessonNote: '', lessonNoteId: '', thread, visual: null });
}

                                                                                                 
                                                                                     
export function closeThread() {
  fold();
  set({ thread: [], threadId: '', threadNote: '', anchor: state.question || state.answer ? state.anchor : null });
}
