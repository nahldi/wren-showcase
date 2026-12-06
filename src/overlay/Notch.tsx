                                                                                             
                                                                                               
                                                                                              
                                                                                         
  
                                                                                          
                                                                                          
                                                                                              
                                                                                             
                                                                                            
                                                   
import { lazy, Suspense, memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Anchor, ArrowLeft, ArrowUp, Box as BoxIcon, ChartColumn, Check, ChevronDown, ChevronRight, Copy, CornerDownRight, Maximize2, MessageSquare, Mic, Minimize2, MousePointer2, PenLine, RotateCcw, Settings2, ShieldCheck, Square, Trash2, Volume2, X } from 'lucide-react';
import type { LessonMeta } from '@shared/ipc';
import type { StoredVisual } from '@shared/brain/history';
import { SpeakerRow } from '../ui/voicepicker';
import { whenLabel } from './lessons';
import { LiveWords } from './LiveWords';
import { hasInterim, type InterimView } from './interim';
import { Button, Dots, IconButton, Listbox, Markdown, ModelPicker, QuickModelMenu, SpeechPicker, Tabs, Toggle, VoicePicker, cx, dur, spring, notchScale, notchRadius, peekHeight, type ModelPick, useFloating } from '../ui';
import { SurfaceAction, Turn, Ask, Answer, Suggestions, QuietRow, Composer } from '../ui/surface';
import { listMics, revealMics } from '../ui/mics';
import { flightTrace } from './flighttrace';
import { noteNotch } from '@shared/brain/notchquiet';
import { arrivalSpring } from './arrival';
import { folderName, replyHint } from './text';
import { placeNotch } from './place';
import { keyboardHold } from './kbhold';
import { notchClick } from './notchclick';
import { arrowStep } from './rove';
import { MIC_DEAD_MESSAGE, continueQuestion, history, localOnly, openMicSettings, providers, settings as brainSettings, tasks as taskApi, voices, type Effort, type LiveSession, type State, type Task, type Timings } from '@shared/brain';
                                                                                               
                                                                                                
                                                                                               
import { get as sessionById, route as sessionRoute, send as sendIntoSession, tail as sessionTail, type SendResult, type SessionMsg } from '@shared/brain/sessions';
import { ipc } from '@shared/ipc';
import { chatVisual, groupChats, markSeen, seenAt, sessionMood, sessionPreview, type ChatRead, type Mood, type PastChat } from './apps';
import './notch.css';

                                                                                         
                                                                                                
                                                                                                 
                                                                                                 
                                                                                              
                                                                      
export const SLIVER = notchScale.sliver;
                                                                                           
                                                                                                   
export const HOME = SLIVER;
                                                                                     
                                                                                           
export const HOME_DOCK_DX = HOME.w / 2 - 17;
                                                                                       
export const STRIP = notchScale.strip;
                                                                                    
                                                                                     
const FOLD_OUT_MS = 240;

                                                                                           
                                                                                               
                                                                                     
const STRIP_PAD = 14;
const STRIP_MAX = 288;
                                                                                               
                                                                                                    
                                                                                                 
                                                   
export const TAB_OPEN_MAX = 200;
const MARK_W = { mark: 9 + 6, meter: 7 * 2 + 6 * 2 + 8, none: 0 } as const;
const SLIVER_TYPE = '500 11px';
const SLIVER_TRACK = 0.11;
let stripCtx: CanvasRenderingContext2D | null | undefined;
let stripFamily = '';
const stripMemo = new Map<string, number>();

                                                                                               
                                                                                                 
                                                                                                 
                                                                                   
export const sliverFont: Promise<unknown> = (
  typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function'
    ? document.fonts.load(`${SLIVER_TYPE} "Atkinson Hyperlegible Next"`).catch(() => undefined)
    : Promise.resolve()
).then(() => stripMemo.clear());

                                                                                                  
                                                                                                            
                                                                                                   
                                                                                             
                                                                                                  
                                                                            
const PEEK_FACES = ['400 14px "Atkinson Hyperlegible Next"', '500 14px "Atkinson Hyperlegible Next"', '600 14px "Atkinson Hyperlegible Next"', '400 11px "Atkinson Hyperlegible Mono"', '500 11px "Atkinson Hyperlegible Mono"'];
if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
  const warm = () => {
    for (const f of PEEK_FACES) void document.fonts.load(f).catch(() => undefined);
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof idle === 'function') idle.call(window, warm, { timeout: 3000 });
  else window.setTimeout(warm, 1500);
}

                                                                                                 
                                                                                                  
const WARM_MS = 700;
const WARM_OPACITY = 1 / 255;

                                                                                                                                                                    







export function stripWidth(text: string, lead: keyof typeof MARK_W = 'none'): number {
                                                                                                    
                                                                                                  
  const key = `${lead}|${text}`;
  const known = stripMemo.get(key);
  if (known !== undefined) return known;
  if (stripCtx === undefined) {
    try {
      stripCtx = document.createElement('canvas').getContext('2d');
      stripFamily = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'Segoe UI, sans-serif';
    } catch {
      stripCtx = null;
    }
  }
  let words = text.length * 6.4;
  if (stripCtx) {
    stripCtx.font = `${SLIVER_TYPE} ${stripFamily}`;
    words = stripCtx.measureText(text).width + text.length * SLIVER_TRACK;
  }
  const w = Math.ceil(STRIP_PAD * 2 + MARK_W[lead] + words);
  const width = Math.max(STRIP.w, Math.min(STRIP_MAX, w + (w % 2)));
  if (stripMemo.size >= 64) stripMemo.clear();
  stripMemo.set(key, width);
  return width;
}

                                                                                                    
                                 
export type FieldMark = 'waiting' | 'working' | 'failed' | 'calm';

                                                                                    
export type NotchLine =
  | { lead: 'mark'; mark: FieldMark; text: string; label: string }
  | { lead: 'meter'; who: 'person' | 'wren'; text: string; label: string }
  | { lead: 'thinking'; text: string; label: string }
  | { lead: 'none'; text: string; label: string };

                                                                                                   
                                                                                              
const METER = { person: [4, 9, 13, 7, 11, 5, 8], wren: [6, 12, 8, 14, 10, 6, 9] } as const;

                                                                  
function SliverLine({ line, live = true }: { line: NotchLine; live?: boolean }) {
  return (
    <span className="notch-strip" data-lead={line.lead} role={live ? 'status' : undefined} aria-live={live ? 'polite' : undefined}>
      {                                                                                            
                                                    }
      <span className="sr-only">{line.label}</span>
      {line.lead === 'mark' && <span className="notch-mark" data-mark={line.mark} aria-hidden />}
      {line.lead === 'meter' && (
        <span className="notch-meter" data-who={line.who} aria-hidden>
          {METER[line.who].map((h, i) => (
            <i key={i} style={{ ['--b' as string]: (h / 14).toFixed(3) }} />
          ))}
        </span>
      )}
      {line.text && (
        <span className="notch-strip-label" aria-hidden>
          {line.text}
        </span>
      )}
      {line.lead === 'thinking' && (
        <span className="notch-think" aria-hidden>
          <i />
        </span>
      )}
    </span>
  );
}

                                                                                                 
                                                                                                                  
                                                                          
export function notchLine(o: { tone: Tone; stage: string; stageNews: boolean; sessions: LiveSession[]; tasks: Task[]; local?: boolean }): NotchLine | null {
  const { tone, stage, stageNews, sessions, tasks, local = false } = o;
  const moods = sessions.map((s) => sessionMood(s, chatCache.get(s.id), seenAt.get(s.id)));
  const waiting = moods.filter((m) => m === 'asking').length;
  const failed = moods.filter((m) => m === 'failed').length;
                                                                                                 
                                                                                         
  const sessionsLine: NotchLine | null =
    waiting > 0
      ? { lead: 'mark', mark: 'waiting', text: `${waiting} waiting`, label: `Wren. ${waiting === 1 ? '1 session is' : `${waiting} sessions are`} waiting for you` }
      : failed > 0
        ? { lead: 'mark', mark: 'failed', text: `${failed} stopped`, label: `Wren. ${failed === 1 ? '1 session' : `${failed} sessions`} stopped on an error` }
        : sessions.length > 1
          ? { lead: 'mark', mark: 'working', text: `${sessions.length} running`, label: `Wren. ${sessions.length} sessions running` }
          : null;
  const stageLine = (): NotchLine | null => {
    if (!stage) return null;
    const label = `Wren. ${stage}`;
    if (tone === 'listening' || tone === 'dictating') return { lead: 'meter', who: 'person', text: stage, label };
    if (tone === 'speaking') return { lead: 'meter', who: 'wren', text: stage, label };
    if (tone === 'thinking') return { lead: 'thinking', text: stage, label };
    if (tone === 'error') return { lead: 'mark', mark: 'failed', text: stage, label };
    if (tone === 'working') return { lead: 'mark', mark: 'working', text: stage, label };
    if (tone === 'attention' || stageNews) return { lead: 'mark', mark: 'waiting', text: stage, label };
    return { lead: 'none', text: stage, label };
  };
  if (stageNews && stage) return stageLine();
                                                                       
                                                                                        
                                                                   
  if (stage && (tone === 'listening' || tone === 'dictating' || tone === 'speaking' || tone === 'thinking')) return stageLine();
  if (sessionsLine) return sessionsLine;
  const s = stageLine();
  if (s) return s;
  if (tasks.length > 0) {
    const needs = tasks.filter((t) => t.status === 'needs-you').length;
    const n = tasks.length === 1 ? '1 task' : `${tasks.length} tasks`;
    return { lead: 'mark', mark: needs > 0 ? 'waiting' : 'working', text: n, label: `Wren. ${n}${needs > 0 ? `, ${needs === 1 ? 'one is' : `${needs} are`} waiting for you` : ''}` };
  }
                                                                                                   
                                                              
  if (local) return { lead: 'none', text: 'Local only', label: 'Wren. Local only is on' };
  return null;
}

                                                                                                    
function useLocalOnly(): boolean {
  const [on, setOn] = useState(() => {
    try {
      return localOnly.get();
    } catch {
      return false;
    }
  });
  useEffect(
    () =>
      brainSettings.onChange(() => {
        try {
          setOn(localOnly.get());
        } catch {
                                                         
        }
      }),
    [],
  );
  return on;
}
export const PEEK_W = notchScale.peek.w;

   
                                                                                                                                                                                                                                                   
   










export const EXPANDED = { w: notchScale.panel.w, h: 560 };
export function expandedSize(vw: number, vh: number) {
  return { w: Math.min(EXPANDED.w, Math.round(vw * 0.8)), h: Math.min(EXPANDED.h, Math.round(vh * 0.8)) };
}

  
                                                                                                                                                                                                                                        
   










export type Tone = 'idle' | 'listening' | 'thinking' | 'speaking' | 'dictating' | 'working' | 'error' | 'attention';

export type NotchTurn = {
  question: string;
                                                                                              
  interim: InterimView;
  answer: string;
  streaming: boolean;
  error: string;
  detail: string;
  model: string;
  provider: string;
  from: 'cursor' | 'notch';
                                                                                         
                                                                               
  timings: Timings;
                                                                                             
  followUps: string[];
                                                                             
  truncated?: boolean;
                                                                                                  
  lesson?: LessonMeta | null;
                                                                                               
                                                 
  thread?: { question: string; answer: string; error: string; visual?: StoredVisual }[];
                                                                         
  threadNote?: string;
                                                                                              
  visual?: StoredVisual | null;
};

export type ShakePrefs = { enabled: boolean; sensitivity: number };

                                        
  
                                                                                           
                                                                                                 
                                                                                                 
                                                                                     
export type NoticeAbout = { kind: 'claude' | 'codex'; id: string; title: string; cwd: string };

export type NotchProps = {
  tone: Tone;
                                                                                                
  stage: string;
                                                                                                
                                                                                                
                                                                        
  stageNews: boolean;
                                                                                        
                                                                                         
    
                                                                                          
                                                                                                
                                                                                 
  notice?: string;
                                                                                                  
                                                            
  noticeAbout?: NoticeAbout | null;
                                                                                  
  onDismissNotice: () => void;
                                                                                              
                                                                                                 
  wanted?: boolean;
                                                                               
  wantedPage?: string | null;
     
                                                                                                                     
     


  sessions?: LiveSession[];
  state: State;
                                                               
  level: number;
  tasks: Task[];
  docked: boolean;
  home: boolean;
  open: boolean;
                                                                              
  latched: boolean;
  turn: NotchTurn;
  shake: ShakePrefs;
                                                                   
  onOpen: (open: boolean, latch?: boolean) => void;
                                                                                                    
  onHold: (held: boolean) => void;
                                                                                                   
  onAsk: (text: string, suggested?: boolean) => void;
  onStop: () => void;
                                                                                              
                                                                                 
  onEndChat?: () => void;
                                                                                                 
                                                                                               
                                                                                                   
  onEscape?: () => void;
  onDock: (docked: boolean) => void;
  onShake: (patch: Partial<ShakePrefs>) => void;
                                                                                
  onElement: (el: HTMLDivElement | null) => void;
                                                                   
  onResize: () => void;
                                                                                 
  onKeyboard: (held: boolean) => void;
                                                                                      
  onAskText: (hasText: boolean) => void;
                                                                                                
  onFocusLost: () => void;
                                                                          
  lessons: LessonMeta[];
                                                                                         
  lessonsError: string;
                                                                                         
                                                                     
  lessonsUnreadable: number;
                                                                                      
  lessonsOn: boolean;
                                                                                     
  lessonNote: string;
                                                                                        
  lessonNoteId: string;
                                                                  
  replaying: string;
  onReplay: (id: string, anyway?: boolean) => void;
                                                                                      
  onShowVisual?: (v: StoredVisual) => void;
  onDeleteLesson: (id: string) => void;
                                      
  onLessons: () => void;
                                                                                                 
                                                                                       
  centreX?: number | null;
                                                                                                
                                                                    
  armed?: boolean;
                                                                                              
                                                                                
  onDragState?: (dragging: boolean) => void;
                                                                                             
                                                             
  onPlace?: (centreX: number | null) => void;
};

                                                                              
const DRAG_SLOP = 4;

   
                                                                                              
                                                                                           
                                                                                            
                                                                                       
                                                                                              
                                                                                          
                                                 
   
                                                                                            
                                                                                    
const keyboard = keyboardHold({
  focus: (on) => ipc.overlayFocus(on),
  fallbackTake: async () => {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    await w.setFocusable(true).catch(() => {});
    await w.setFocus();
  },
  fallbackRelease: async () => {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setFocusable(false);
  },
  trace: (line) => trace(line),
});

                                                                                                    
export function overlayHoldsKeyboard(): boolean {
  return keyboard.held;
}

                                                                                        
                                                                                         
const traceLines: string[] = [];
let traceOn: boolean | null = null;
                                                                                           
                                           
function traceStamp(d = new Date()): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)} ${sign}${p(Math.floor(a / 60))}:${p(a % 60)}`;
}
function trace(line: string) {
  if (traceOn === null) traceOn = !!(window as any).__notchTrace;
  if (!traceOn) return;
  traceLines.push(`${traceStamp()} ${line}`);
  if (traceLines.length > 200) traceLines.shift();
  void ipc.fsWrite('notch-trace.txt', traceLines.join('\n')).catch(() => {});
}
export function setNotchTrace(on: boolean) {
  (window as any).__notchTrace = on;
  traceOn = on;
}
export const notchTraceLine = trace;

   
                                                                                 
  
                                                                                              
                                                                                                  
                                                                                              
                                                                                            
                                                                                               
                                                                                              
                                                                                                  
                         
  
                                                                                                  
                                                                                          
   
function showPage(page: string) {
  if (page && page !== location.hash.replace(/^#\/?/, '')) {
    trace(`page asked for: ${page}`);
    location.hash = page;
  }
}

export const Notch = memo(function Notch(props: NotchProps) {
  const { tone, stage, level, tasks, docked, home, open, latched, onOpen, onDock, onElement, onResize } = props;
  const still = useReducedMotion();
  const el = useRef<HTMLDivElement | null>(null);

                                                                                                                                                             







  const drag = useRef<{ id: number; startX: number; startCentre: number; moved: boolean } | null>(null);
  const [dragX, setDragX] = useState<number | null>(null);
                                                                                          
  const swallowClick = useRef(false);
  const startDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const r = el.current?.getBoundingClientRect();
      drag.current = { id: e.pointerId, startX: e.clientX, startCentre: r ? r.left + r.width / 2 : window.innerWidth / 2, moved: false };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    },
    [],
  );
  const moveDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.startX;
      if (!d.moved) {
        if (Math.abs(dx) < DRAG_SLOP) return;
        d.moved = true;
        trace('notch drag started');
        flightTrace()?.note('drag-start');
                                                                                              
                                                                                
        if (open && !latched) onOpen(true, true);
        props.onDragState?.(true);
      }
      setDragX(d.startCentre + dx);
    },
    [open, latched, onOpen, props.onDragState],
  );
                                                                                           
  const now = useRef({ open, latched, docked });
  now.current = { open, latched, docked };
  const endDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      if (!d.moved) {
                                                                                          
                                                                                             
                                                                        
                                                                                                
                                                                                            
                                                                                            
        const s = now.current;
        const what = notchClick({ open: s.open, latched: s.latched, dragged: false, docked: s.docked, inBody: false });
        if (what !== 'none') {
          trace(what === 'undock' ? 'sliver click: undock' : what === 'latch' ? 'click on the open notch: latched' : 'sliver click: open latched');
          if (what === 'undock') onDock(false);
          else onOpen(true, true);
        }
        swallowClick.current = true;
        window.setTimeout(() => (swallowClick.current = false), 0);
        return;
      }
      swallowClick.current = true;
      window.setTimeout(() => (swallowClick.current = false), 0);
      const r = el.current?.getBoundingClientRect();
      const placed = r ? r.left + r.width / 2 : d.startCentre + (e.clientX - d.startX);
      trace(`notch drag ended at ${Math.round(placed)}`);
      flightTrace()?.note('drag-end', String(Math.round(placed)));
      setDragX(null);
      props.onPlace?.(placed);
      props.onDragState?.(false);
    },
    [props.onPlace, props.onDragState, onOpen, onDock],
  );
  const recentre = useCallback(
    (e: ReactMouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      trace('notch put back in the middle');
      setDragX(null);
      props.onPlace?.(null);
    },
    [props.onPlace],
  );

                                                                                                                                                                                                                                                






  useEffect(() => {
    onElement(el.current);
    let timer = 0;
                                                
      
                                                                                                
                                                                                             
                                                                            
      
                                                                                             
                                                                                               
                                                                                                
                                                                                                
                                                                                           
                                                                                              
                                                                                               
                              
      
                                                                                                
                                                                             
    let lastW = -1;
    let lastH = -1;
    const ro = new ResizeObserver((entries) => {
      const r = entries[entries.length - 1]?.contentRect;
      if (r) {
        const w2 = Math.round(r.width);
        const h2 = Math.round(r.height);
        if (w2 === lastW && h2 === lastH) return;
        lastW = w2;
        lastH = h2;
      }
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        onResize();
      }, 48);
    });
    if (el.current) ro.observe(el.current);
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      onElement(null);
    };
  }, [onElement, onResize]);

                                                                                             
                                                                                               
                                                                                             
                                                                                     
  useEffect(() => {
    trace(`open=${open} latched=${latched}`);
    if (!open) {
      void keyboard.release().then(() => props.onKeyboard(false));
      return;
    }
    let stop: (() => void) | null = null;
    let gone = false;
    void (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const un = await getCurrentWindow().onFocusChanged(({ payload: focused }) => {
          trace(`window focus ${focused}`);
          if (focused) {
            keyboard.held = true;
            return;
          }
          if (keyboard.held) props.onFocusLost();
        });
        if (gone) un();
        else stop = un;
      } catch (e) {
        trace(`focus event unavailable ${String(e)}`);
      }
    })();
    return () => {
      gone = true;
      stop?.();
    };
  }, [open, latched, onOpen]);

                                                                                                
                                                                                               
                                                                                     
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const escapeRef = useRef(props.onEscape);
  escapeRef.current = props.onEscape;

                                                                                        
    
                                                                                             
                                                                                             
                                                                                              
                                                                                                
                                                                                              
                                                                                              
                                                   
    
                                                                                            
                                                                                             
                                                                                                
                                                                                      
                                                                                                 
                                                                                       
    
                                                                                               
                                                                          
  useEffect(() => {
    if (!props.wanted) return;
    if (!open) onOpen(true, true);
    if (props.wantedPage) showPage(props.wantedPage);
    setExpanded(true);
  }, [props.wanted, props.wantedPage, open, onOpen]);

                                                                                               
                                                                                                
                                                                                             
                                                                                         
                                              
                                                                                                 
                                                                                             
  useEffect(() => {
    if (!open) setExpanded(false);
  }, [open]);

                                                                                               
                                                                                                  
                                                                                                   
                                                                                                                 
                                                                             
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (el.current && el.current.contains(document.activeElement)) return;
      e.preventDefault();
      if (expandedRef.current) setExpanded(false);
      else if (escapeRef.current) escapeRef.current();
      else onOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpen]);


                                                                                                                                                                                                                                                                                                                                                                                          
















  const [leaving, setLeaving] = useState(false);
  const [foldFromBig, setFoldFromBig] = useState(false);
  const [seenOpen, setSeenOpen] = useState(open);
                                                                     
                                                                                                
                                                                                                  
                                                                                            
  const [landed, setLanded] = useState(open);
                                                                                                                                                                                                                            






  if (seenOpen !== open) {
    setSeenOpen(open);
    setLanded(!open || !!still);
                                                                       
    const fold = !open && !still;
    setLeaving(fold);
    setFoldFromBig(fold && expanded);
  }
  const folding = leaving && !open && !still;
                                                                                      
  const traced = useRef(open);
  useEffect(() => {
    if (traced.current === open) return;
    traced.current = open;
    flightTrace()?.openChanged(open);
                                                                   
    noteNotch(open);
  }, [open]);
  const lastBody = useRef<ReactNode>(null);
                                                                                                                                                                                                                    





  const [warm, setWarm] = useState(false);
  const warmed = useRef(false);
  useEffect(() => {
    if (warmed.current) return;
    const idle = (cb: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(cb, { timeout: 3000 }) : window.setTimeout(cb, 1500));
    let timer = 0;
    const run = () => {
      if (warmed.current) return;
      warmed.current = true;
      if (openRef.current) return;
      setWarm(true);
                                                                                                
                                                                   
      timer = window.setTimeout(() => setWarm(false), WARM_MS);
    };
                                                                                   
                                                                                                
                        
    const onShown = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onShown);
      run();
    };
    const id = idle(() => {
      if (warmed.current) return;
      if (document.visibilityState === 'visible') run();
      else document.addEventListener('visibilitychange', onShown);
    });
    return () => {
      if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id);
      else window.clearTimeout(id);
      document.removeEventListener('visibilitychange', onShown);
      window.clearTimeout(timer);
    };
  }, []);
                                                        
  const openRef = useRef(open);
  openRef.current = open;
                                                                                                  
                                                                                           
  if (open && warm) setWarm(false);
  if (open) warmed.current = true;
                                                                                                    
                                                           
  useEffect(() => {
    if (!open || landed) return;
    const t = window.setTimeout(() => setLanded(true), 400);
    return () => window.clearTimeout(t);
  }, [open, landed]);
  useEffect(() => {
    if (!folding) return;
    const t = window.setTimeout(() => setLeaving(false), FOLD_OUT_MS);
    return () => window.clearTimeout(t);
  }, [folding]);
  const bigSurface = expanded || (folding && foldFromBig);
  useEffect(() => {
    const root = document.documentElement;
    if (bigSurface) root.dataset.surface = 'notch';
    else delete root.dataset.surface;
    return () => {
      delete root.dataset.surface;
    };
  }, [bigSurface]);

  const liveSessions = props.sessions ?? [];
                                                                                             
                                                    
  const [, setFontTick] = useState(0);
  useEffect(() => {
    let on = true;
    void sliverFont.then(() => on && setFontTick((t) => t + 1));
    return () => {
      on = false;
    };
  }, []);
                                                                                                                                                                                                                                                                                                                                                                      























  const local = useLocalOnly();
  const lineIn = { tone, stage, stageNews: !!props.stageNews, sessions: liveSessions, tasks: home ? [] : tasks, local: local && !home };
  const line = notchLine(lineIn);
                                                                                                 
  const tabLine = home ? notchLine({ ...lineIn, tasks, local }) : line;
  const tabW = tabLine ? stripWidth(tabLine.text, tabLine.lead === 'thinking' ? 'none' : tabLine.lead) : STRIP.w;
                                                                                                 
                                                                                                 
                                                                
  const lineNow = useRef({ lineIn, label: line?.label ?? '' });
  lineNow.current = { lineIn, label: line?.label ?? '' };
  useEffect(
    () =>
      onTails(() => {
        const next = notchLine(lineNow.current.lineIn)?.label ?? '';
        if (next !== lineNow.current.label) setFontTick((t) => t + 1);
      }),
    [],
  );
  const strip = !open && !!line;
                                                                                               


  const lineW = line ? stripWidth(line.text, line.lead === 'thinking' ? 'none' : line.lead) : STRIP.w;
  const stripW = strip ? lineW : STRIP.w;
  const big = expandedSize(window.innerWidth, window.innerHeight);
                                                                                           
                                                                                         
  const peekH = peekHeight(window.innerHeight);
  const size = open
    ? expanded
      ? { width: big.w, height: big.h }
      : { width: PEEK_W, height: peekH }
    : strip
      ? { width: stripW, height: STRIP.h }
      : home
        ? { width: HOME.w, height: HOME.h }
        : { width: SLIVER.w, height: SLIVER.h };
  const w = open ? (expanded ? big.w : PEEK_W) : strip ? stripW : home ? HOME.w : SLIVER.w;
                                                                                           
                                                                                          
  const centre = placeNotch(dragX ?? props.centreX, w, window.innerWidth);
                                                                                              
                                                                                     
  useEffect(() => {
    if (dragX == null) onResize();
  }, [centre, dragX, onResize]);

  return (
    <div className="notch-wrap" style={{ left: centre }}>
      <motion.div
        ref={el}
                                                                                            
                                                                                         
                                                                                           
                                                                                      
        className={cx('notch', (open || folding) && 'sheet sheet-hang')}
        data-open={open ? 'true' : 'false'}
        data-leaving={folding ? 'true' : undefined}
        data-state={tone}
        data-strip={strip ? 'true' : undefined}
        data-expanded={bigSurface ? 'true' : undefined}
        data-home={home ? 'true' : undefined}
        data-armed={props.armed && !open ? 'true' : undefined}
        data-dragging={dragX != null ? 'true' : undefined}
        onPointerDown={open ? undefined : startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={open ? undefined : recentre}
        role={open ? 'dialog' : 'button'}
        aria-label={open ? 'Wren' : docked ? 'Wren. Click to bring the companion to your cursor, hover to open.' : 'Wren. Hover or click to open.'}
        aria-expanded={open}
        tabIndex={-1}
        initial={false}
        animate={size}
        onUpdate={(l) => {
          if (open && !landed && typeof l.width === 'number' && l.width >= w - 8) setLanded(true);
        }}
                                                                                                                                                                                                                        




        onAnimationStart={() => flightTrace()?.animating('notch', true)}
        onAnimationComplete={() => {
          flightTrace()?.animating('notch', false);
          onResize();
                                                                  
          if (open && !landed) setLanded(true);
        }}
                                                                                              
                                                                                                 
                                                                           
        transition={still ? { duration: dur.fast } : open ? arrivalSpring : spring.settle}
                                                                                                  
                                                                                              
                                                                                              
        style={{
          ['--lvl' as string]: level.toFixed(2),
          ['--notch-r' as string]: `${notchRadius(typeof size.height === 'number' ? size.height : 40)}px`,
                                                                                              
                                                                      
          ['--peek-h' as string]: `${peekH}px`,
        }}
        onClick={(e) => {
                                                                                               
                                                                                                  
                                                                                             
                                                                                                 
                                                                                              
                                 
          const what = notchClick({
            open,
            latched,
            dragged: swallowClick.current,
            docked,
            inBody: e.target instanceof Element && !!e.target.closest('.sheet-body'),
          });
          if (what === 'none') return;
          trace(what === 'undock' ? 'sliver click: undock' : what === 'latch' ? 'click on the open notch: latched' : 'sliver click: open latched');
          if (what === 'undock') onDock(false);
          else onOpen(true, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
                                                                                              
                                                                                              
                                                                                            
                     
            if (expanded) setExpanded(false);
            else if (props.onEscape) props.onEscape();
            else onOpen(false);
          }
        }}
      >
        {  
                                                                                                                                                                                                                                                                                                                                                                     
   















}
        {(open || folding) && (
                                                                                                  
                                                                                            
                                                                                                  
                                       
          <span className="notch-tab" style={{ width: Math.min(tabW, TAB_OPEN_MAX) }}>
            {tabLine && <SliverLine line={tabLine} live={open} />}
          </span>
        )}
        {open && (
                                                                                               
                                                                                                                                                                       
                                                                                                
                                                                                                  
                                                                             
          <span
            className="notch-grip"
            role="separator"
            aria-label="Move Wren along the top of the screen. Double-click to put it back in the middle."
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={recentre}
          />
        )}
        {open || folding ? (
            <motion.div
              key="peek"
                                                                                                    
                                                                                               
                                                                            
              className={cx('sheet-body', folding && 'notch-leaving')}
              aria-hidden={folding ? true : undefined}
              inert={folding ? true : undefined}
                                                                                                                                                                                               









              initial={{ opacity: 0, scale: 0.98 }}
              style={{ transformOrigin: '50% 0%' }}
              animate={folding ? { opacity: 0, scale: 0.97, transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] } } : landed ? { opacity: 1, scale: 1, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } } : { opacity: 0, scale: 0.98, transition: { duration: 0 } }}
              onPointerDown={
                folding
                  ? undefined
                  : () => {
                                                                                              
                                                                                  
                      trace('click inside');
                      if (!latched) onOpen(true, true);
                      void keyboard.take().then(() => props.onKeyboard(keyboard.held));
                    }
              }
            >
              {                                                                              
                                                                  }
              {open ? (lastBody.current = <Peek {...props} expanded={expanded} onExpand={setExpanded} />) : lastBody.current}
            </motion.div>
          ) : (
            <div key="sliver">
              {                                                                                    
                                                                             }
              {strip && line ? (
                <SliverLine line={line} />
              ) : (
                <>
                  {                                                                              
                                                                                
                                                                         }
                  {home && tasks.length > 0 && <span className="notch-mark notch-home-task" data-mark={tasks.some((t) => t.status === 'needs-you') ? 'waiting' : 'working'} aria-hidden />}
                  {                                                                                 
                                                                                                  }
                  {home && (
                    <svg className="notch-home" width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                      <path d="M2 2l10 4.5-4.2 1.3L6.5 12z" />
                    </svg>
                  )}
                </>
              )}
            </div>
          )}
      </motion.div>
      {                                                                                                           
                                                                                                
                                                                                                  
                                                                                             
                                                                                                  
                                                                                                 
                                                                                                  
                              }
      {                                                                         
                                         }
      {warm &&
        !open &&
        createPortal(
                                                                                                                                               



          <div className="notch-wrap notch-warm" aria-hidden inert style={{ position: 'fixed', left: PEEK_W / 2, opacity: WARM_OPACITY, pointerEvents: 'none' }}>
            <motion.div
              className="notch sheet sheet-hang"
              data-open="true"
              data-state={tone}
              initial={{ width: SLIVER.w, height: SLIVER.h }}
              animate={{ width: PEEK_W, height: peekH }}
              transition={arrivalSpring}
              style={{ ['--notch-r' as string]: `${notchRadius(peekH)}px`, ['--peek-h' as string]: `${peekH}px` }}
            >
              <span className="notch-tab" style={{ width: Math.min(tabW, TAB_OPEN_MAX) }}>
                {tabLine && <SliverLine line={tabLine} live={false} />}
              </span>
              <motion.div className="sheet-body" initial={{ opacity: 0, scale: 0.98 }} style={{ transformOrigin: '50% 0%' }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.14, delay: 0.12, ease: [0.23, 1, 0.32, 1] } }}>
                <Peek {...props} expanded={false} onExpand={noop} onHold={noop} onAskText={noop} onOpen={noop} onDock={noop} onLessons={noop} />
              </motion.div>
            </motion.div>
          </div>,
          document.body,
        )}
    </div>
  );
});

function noop() {}

function Peek({ tone, stage, stageNews, notice, noticeAbout, onDismissNotice, sessions: liveSessionsProp, expanded, onExpand, tasks, docked, turn, shake, onOpen, onHold, onAsk, onStop, onEndChat, onDock, onShake, onAskText, lessons, lessonsError, lessonsUnreadable, lessonsOn, lessonNote, lessonNoteId, replaying, onReplay, onShowVisual, onDeleteLesson, onLessons }: NotchProps & { expanded: boolean; onExpand: (v: boolean) => void }) {
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const [last, setLastState] = useState<{ question: string; answer: string; model: string; provider: string; truncated?: boolean; visual?: StoredVisual } | null>(lastSeen);
  const setLast = useCallback((v: NonNullable<typeof lastSeen>) => {
    lastSeen = v;
                                                                                 
    setLastState((had) => (had && had.question === v.question && had.answer === v.answer && had.visual === v.visual ? had : v));
  }, []);
  const [typing, setTyping] = useState(false);
  const [choosing, setChoosing] = useState(false);
                                                                                                                             



  const [quick, setQuick] = useState(false);
                                                                                            
  const [quickFocus, setQuickFocus] = useState<QuickFocus>(null);
  const local = useLocalOnly();
                                                                                                   
                                                 
  const [localErr, setLocalErr] = useState('');
  const input = useRef<HTMLInputElement | null>(null);

                                                                                               
                                                                                             
                                                                                         
    
                                                                                                
                                                                                             
                                         
  const saying = hasInterim(turn.interim) && turn.from === 'notch';
  const live = !!(turn.question || turn.answer || turn.error || turn.streaming || saying);
  const busy = turn.streaming || tone === 'thinking' || tone === 'listening';

                                                                                   
  useEffect(() => {
    onAskText(text.trim().length > 0);
    return () => onAskText(false);
  }, [text, onAskText]);

                                                                                                
                                                                                              
                                              
  useEffect(() => {
    if (live || notice) return;
    let on = true;
    void history
      .list(LAST_READ)
      .then((rows) => {
        const t = rows.find((r) => r.answer && !r.error);
        if (on && t) setLast({ question: t.question, answer: t.answer, model: t.model, provider: t.provider, truncated: t.truncated === true, visual: chatVisual(rows, t) });
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [live, notice]);

                                                                                                                                                                                                                  
// eslint-disable-next-line react-hooks/exhaustive-deps












  useEffect(() => {
    if (expanded) onLessons();
  }, [expanded]);

                                                                                                                                                               






  useEffect(() => {
    const read = () => {
      const a = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
      const texty = !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && ['text', 'search', 'email', 'url', ''].includes((a as HTMLInputElement).type)));
      setTyping(texty && String(a?.value ?? '').trim().length > 0);
    };
                                                                                                
                                                                                      
    const soon = () => window.setTimeout(read, 0);
    read();
    document.addEventListener('focusin', read);
    document.addEventListener('focusout', read);
    document.addEventListener('input', read, true);
    document.addEventListener('keyup', soon, true);
    document.addEventListener('click', soon, true);
    return () => {
      document.removeEventListener('focusin', read);
      document.removeEventListener('focusout', read);
      document.removeEventListener('input', read, true);
      document.removeEventListener('keyup', soon, true);
      document.removeEventListener('click', soon, true);
    };
  }, [text]);
  useEffect(() => {
    onHold(typing || choosing);
    return () => onHold(false);
  }, [typing, choosing, onHold]);

  const liveSessions = liveSessionsProp ?? [];

                                                                                               
                                                                                                
                                                                                                
  const [unfolded, setUnfolded] = useState(foldPref);
  useEffect(() => {
    foldPref = unfolded;
  }, [unfolded]);

                                                                                                                                                                                                                                                                                                  













  const past = turn.thread ?? [];
  const shown = live ? { question: turn.question, answer: turn.answer, model: turn.model, provider: turn.provider, truncated: turn.truncated === true, visual: turn.visual ?? undefined } : notice || past.length ? null : last;

                                                                                       
    
                                                                                             
                                                                                                
                                                                                                 
                                                        
  const [chatAbout, setChatAbout] = useState<NoticeAbout | null>(null);
  const [chatOf, setChatOf] = useState<LiveSession | null>(null);
  const [chatMsgs, setChatMsgs] = useState<{ msgs: SessionMsg[]; unreadable: boolean; error: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ line: string; bad: boolean } | null>(null);
                                                                                           
                                                           
  const token = useRef(0);

  const closeChat = useCallback(() => {
    token.current++;
    setChatAbout(null);
    setChatOf(null);
    setChatMsgs(null);
    setSent(null);
                                                                                           
                                                                             
    setText('');
  }, []);

  const readBack = useCallback(async (kind: string, id: string, mine: number, deep: boolean) => {
    const c = await sessionTail(kind, id, deep ? 12 : 6).catch(() => ({ msgs: [], unreadable: true, error: '' }));
    if (!c.error && !c.unreadable) chatCache.set(id, c);
    if (token.current !== mine) return;
                                                          
    markSeen(id, c);
                                                                                               
                                                                                  
    setChatMsgs((prev) => (prev && sameChat(prev, c) ? prev : c));
    setChatChecked(Date.now());
  }, []);

                                                                                                                                                         








  const [chatChecked, setChatChecked] = useState(0);
  useEffect(() => {
    if (!chatAbout) return;
    const mine = token.current;
    void ipc.overlayWatching().catch(() => {});
    const t = window.setInterval(() => {
      if (token.current !== mine) return;
      if (!document.hidden) void ipc.overlayWatching().catch(() => {});
      void readBack(chatAbout.kind, chatAbout.id, mine, expanded);
    }, 2000);
    return () => window.clearInterval(t);
  }, [chatAbout, expanded, readBack]);

  const openChat = useCallback(
    async (about: NoticeAbout) => {
      const mine = ++token.current;
      setQuick(false);
      setChatAbout(about);
      setChatOf(null);
                                                                                    
                                                                               
      setChatMsgs(chatCache.get(about.id) ?? null);
      setSent(null);
                                                                                               
                                                                                              
                                                                                                 
                                                                         
      setText('');
      trace(`opening the chat of ${about.kind} ${about.id.slice(0, 8)}`);
                                                                                             
                                                                    
      const reading = readBack(about.kind, about.id, mine, expanded);
      const found = await sessionById(about.id).catch(() => null);
      if (token.current !== mine) return;
                                                                                                  
                                                                                           
                                        
      setChatOf(found ?? { kind: about.kind, id: about.id, title: about.title, cwd: about.cwd, updated_ms: Date.now(), last_prompt: '', path: '', live: false });
      await reading;
    },
    [expanded, readBack],
  );

                                                                                      
    
                                                                                                
                                                                                               
                                                                                  
  const appsMax = expanded ? 8 : APPS_PEEK;
  const appsShown = liveSessions.slice(0, appsMax);
  const appsKey = appsShown.map((x) => `${x.kind}:${x.id}:${x.status ?? ''}:${x.updated_ms}`).join('|');
                                                                                                 
                                                                                           
  const [tails, setTails] = useState<Record<string, ChatRead>>(() => {
    const now: Record<string, ChatRead> = {};
    for (const x of appsShown) {
      const had = chatCache.get(x.id);
      if (had) now[x.id] = had;
    }
    return now;
  });
  useEffect(() => {
    if (chatAbout || quick || expanded) return;
    let on = true;
    const now: Record<string, ChatRead> = {};
    for (const x of appsShown) {
      const had = chatCache.get(x.id);
      if (had) now[x.id] = had;
    }
    if (Object.keys(now).length) setTails((t) => ({ ...t, ...now }));
    for (const x of appsShown) {
      void sessionTail(x.kind, x.id, 6)
        .then((c) => {
          if (!c.error && !c.unreadable) chatCache.set(x.id, c);
          if (on) setTails((t) => (t[x.id] && sameChat(t[x.id], c) ? t : { ...t, [x.id]: c }));
        })
        .catch(() => {});
    }
    return () => {
      on = false;
    };
                                                                                      
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appsKey, chatAbout, quick, expanded]);
  const moods = new Map(liveSessions.map((x) => [x.id, sessionMood(x, tails[x.id], seenAt.get(x.id))] as const));

                                                                 
    
                                                                                                  
                                                         
  const [prevOpen, setPrevOpen] = useState(false);
  const [prevList, setPrevList] = useState<PastChat[] | null>(null);
  const [prevPick, setPrevPick] = useState<PastChat | null>(null);
  useEffect(() => {
    if (!prevOpen) return;
    let on = true;
    void history
      .list(200)
      .then((rows) => {
        if (on) setPrevList(groupChats(rows.filter((r) => r.answer || r.error)));
      })
      .catch(() => {
        if (on) setPrevList([]);
      });
    return () => {
      on = false;
    };
  }, [prevOpen]);
                                                                                         
                                                                                                
  const earlierChats = (prevList ?? []).filter((c) => !(last?.answer && c.turns.some((t) => t.answer === last.answer)));
  const closePrev = useCallback(() => {
    setPrevOpen(false);
    setPrevPick(null);
  }, []);
                                                                
  useEffect(() => {
    if (live) closePrev();
  }, [live, closePrev]);

  const sendRoute = chatOf ? sessionRoute(chatOf) : null;

                                                                                                                                                                                               





  const [pane, setPane] = useState<{ panes: number; draft: boolean; detail: string } | null>(null);
  const paneTitle = chatOf && chatOf.kind === 'claude' && sendRoute?.into === 'none' ? chatOf.title : '';
  useEffect(() => {
    setPane(null);
    if (!paneTitle) return;
    let alive = true;
    const ask = () => void ipc.claudePane(paneTitle).then((p) => alive && setPane(p), () => alive && setPane({ panes: 0, draft: false, detail: '' }));
    ask();
    const t = window.setInterval(ask, 4000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [paneTitle]);
  const inApp = !!paneTitle && pane?.panes === 1;

  const sendToApp = useCallback(async () => {
    const s = chatOf;
    const q = text.trim();
    if (!s || !q || sending || !paneTitle) return;
    const mine = token.current;
    setSending(true);
    setSent({ line: `Typing it into ${s.title || 'that session'} in the Claude app…`, bad: false });
    const res = await ipc.claudeSend(paneTitle, q, s.status === 'busy').catch((e) => ({ ok: false, sent: false, queued: false, detail: String((e as Error)?.message ?? e) }));
    if (token.current !== mine) return;
    setSending(false);
    setSent({ line: res.detail || (res.ok ? 'It went in.' : 'That did not go.'), bad: !res.ok });
    if (res.ok) setText('');
    await readBack(s.kind, s.id, mine, expanded);
  }, [chatOf, text, sending, paneTitle, expanded, readBack]);

  const sendToSession = useCallback(async () => {
    const s = chatOf;
    const q = text.trim();
    if (!s || !q || sending) return;
                                                                                                  
                                                                                                 
    if (sessionRoute(s).into === 'none') return;
    const mine = token.current;
    setSending(true);
    setSent({ line: `Sending to ${s.title || 'that session'}…`, bad: false });
                                                                                                
                                                                                                   
                                                                          
    const res: SendResult = await sendIntoSession(s.id, q).catch((e) => ({ ok: false, error: String((e as Error)?.message ?? e) }));
    if (token.current !== mine) return;
    setSending(false);
    if (!res.ok) {
      setSent({ line: res.error || 'That did not go.', bad: true });
      return;
    }
    setText('');
                                                                                                  
                                                                                                 
                                                      
    setSent({ line: res.copied ? res.detail || 'That started a copy, so your own session is untouched.' : res.detail || 'It went in.', bad: !!res.copied });
    await readBack(s.kind, s.id, mine, expanded);
  }, [chatOf, text, sending, expanded, readBack]);

                                                                                                                                  








  const openPage = useCallback(
    (page: string) => {
      showPage(page);
      setQuick(false);
      onExpand(true);
    },
    [onExpand],
  );

                                                                                               
                                            
  const copyForWindow = useCallback(async () => {
    const q = text.trim();
    if (!q) return;
    try {
      await navigator.clipboard.writeText(q);
    } catch {
      await ipc.clipboardSet(q).catch(() => {});
    }
    const where = chatOf?.cwd ? ` (${folderName(chatOf.cwd)})` : '';
    setSent({ line: `Copied. Paste it into that session's own window${where} and press Enter.`, bad: false });
    setText('');
  }, [text, chatOf]);

  const copy = async () => {
    if (!shown?.answer) return;
    try {
      await navigator.clipboard.writeText(shown.answer);
    } catch {
      await ipc.clipboardSet(shown.answer).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const ask = () => {
    const q = text.trim();
    if (!q || busy) return;
    setText('');
    onAsk(q);
  };

                                                                                                 
                                                                                                  
                                                                                         
                                                                           
  const title = quick && !expanded ? 'Quick settings' : chatAbout ? chatAbout.title || (chatAbout.kind === 'claude' ? 'Claude Code' : 'Codex') : '';
                                                                                                  
  const hearing = tone === 'listening' || tone === 'dictating';
  const openQuick = (what: 'mic' | 'speakers') => {
    setQuick(true);
    setQuickFocus({ what, n: Date.now() });
  };
  const toggleQuick = () => {
    setQuickFocus(null);
    setQuick((v) => !v);
  };
  const [peekSettings] = useSettings();
  const talkKeys: string[] = readPath(peekSettings, 'hotkeys.talk', ['ctrl', 'alt']);
  const compose = !expanded && !chatAbout && !quick;

                                                                                 
                                                                                                 
                                                                                               
                                                                                                  
                                                                                   
  const chatsScroll = useRef<HTMLDivElement | null>(null);
  const newestAsk = prevOpen ? `prev:${prevPick?.id ?? ''}` : `chat:${past.length}:${shown?.question ?? ''}:${notice ? 1 : 0}`;
  useLayoutEffect(() => {
    const place = () => {
      const box = chatsScroll.current;
      if (!box) return;
      const turns = box.querySelectorAll<HTMLElement>('.sheet-turn');
      const newest = !prevOpen && turns.length ? turns[turns.length - 1] : null;
      box.scrollTop = newest ? newest.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop : 0;
    };
    place();
                                                                                                
                                                                                        
    const again = requestAnimationFrame(place);
    return () => cancelAnimationFrame(again);
  }, [newestAsk, prevOpen]);

  return (
    <>
      {                                                                                        
                                                                                                 
                                                                                                
                                                                                              
                                                                       }
      <div className="sheet-head notch-bar">
        <span className="notch-bar-side">
          {                                                                                    
                                                                                                
                                                                     }
          {chatAbout && !quick && (
            <SurfaceAction label="Back to Wren" onClick={closeChat}>
              <ArrowLeft size={16} strokeWidth={1.5} />
            </SurfaceAction>
          )}
          {                                                                                    
                                                                                      
                                                          }
          {                                                                                   
                                                                                                  }
          {expanded && (
            <SurfaceAction
              label="Make it small again"
              onClick={() => {
                setQuick(false);
                onExpand(false);
              }}
            >
              <Minimize2 size={16} strokeWidth={1.5} />
            </SurfaceAction>
          )}
          {!expanded && (
            <>
              <SurfaceAction label={hearing ? 'Microphone, in use' : 'Microphone'} active={hearing} onClick={() => openQuick('mic')}>
                <Mic size={16} strokeWidth={1.5} />
              </SurfaceAction>
              <SurfaceAction label={tone === 'speaking' ? 'Speakers, in use' : 'Speakers'} active={tone === 'speaking'} onClick={() => openQuick('speakers')}>
                <Volume2 size={16} strokeWidth={1.5} />
              </SurfaceAction>
            </>
          )}
        </span>
        <span className="sheet-actions">
          {                                                                               }



          {!expanded && (
            <SurfaceAction label={quick ? 'Close quick settings' : 'Quick settings'} active={quick} onClick={() => toggleQuick()}>
              <Settings2 size={16} strokeWidth={1.5} />
            </SurfaceAction>
          )}
          {                                                                           }




          {!expanded && (
            <SurfaceAction
              label="Expand to the full view"
              onClick={() => {
                setQuick(false);
                onExpand(true);
              }}
            >
              <Maximize2 size={16} strokeWidth={1.5} />
            </SurfaceAction>
          )}
          {                                                                                                                                                                
                                                                                     
                                           }
          <SurfaceAction
            label="Close"
            onClick={() => {
              if (!chatAbout && !quick) onEndChat?.();
              onOpen(false);
            }}
          >
            <X size={16} strokeWidth={1.5} />
          </SurfaceAction>
        </span>
      </div>
      {!expanded && (quick || chatAbout) && (
        <p className="notch-view-title" title={title}>
          {title}
        </p>
      )}
      {                                                                                             }
      {!expanded && !quick && !chatAbout && stageNews && stage && stripWidth(stage, 'mark') > TAB_OPEN_MAX && (
        <p className="notch-news" role="note">
          {stage}
        </p>
      )}
      {                                                                                      
                                                                                                 }
      {!expanded && !quick && !chatAbout && local && (
        <div className="notch-local" role="note">
          <ShieldCheck size={16} strokeWidth={1.5} className="notch-local-icon" aria-hidden />
          <div className="notch-local-words">
            <p className="notch-local-t">Local only is on</p>
            <p className="notch-local-s" role={localErr ? 'alert' : undefined}>{localErr || 'No request leaves this PC until you turn it off'}</p>
          </div>
          <Toggle
            aria-label="Local only"
            checked={local}
            onChange={(v) => {
              setLocalErr('');
              void localOnly.set(v).catch(() => setLocalErr('Could not change it. Try again, or use Models in the full window'));
            }}
          />
        </div>
      )}

      {lessonNote && (
        <p className="notch-note" role="status">
          <span>{lessonNote}</span>
          {lessonNoteId && (
            <button type="button" className="chip" onClick={() => onReplay(lessonNoteId, true)}>
              Replay anyway
            </button>
          )}
        </p>
      )}
      {replaying && <p className="notch-hint">Showing it again: {replaying}. Esc stops it.</p>}

      {expanded ? (
                                                                                                
                                                                                               
                                                                                                 
                                                                          
        <div className="notch-panel">
          <Suspense fallback={<p className="notch-empty">Opening Wren…</p>}>
            <PanelInNotch />
          </Suspense>
        </div>
      ) : quick ? (
        <QuickSettings onPage={openPage} onChoosing={setChoosing} focus={quickFocus} />
      ) : chatAbout ? (
                                                                                                



        <>
          <SessionChatView about={chatAbout} of={chatOf} chat={chatMsgs} checked={chatChecked} />
          {sent && (
            <p className={cx('notch-sent', sent.bad && 'notch-sent-bad')} role="status">
              {sent.line}
            </p>
          )}
          {!chatOf ? (
            <p className="notch-waiting">
              <Dots /> Checking that session
            </p>
          ) : sendRoute?.into === 'none' && inApp ? (
            <>
              {!sent && (
                <p className="notch-hint">
                  {pane?.draft
                    ? 'Its box in the Claude app already has words in it. Send or clear them there first.'
                    : chatOf.status === 'busy'
                      ? 'This goes into its box in the Claude app. It is mid-turn, so it waits for the turn to end, like Ctrl+Enter there.'
                      : 'This goes into its box in the Claude app, the same as typing it there.'}
                </p>
              )}
              <Composer
                value={text}
                onChange={setText}
                onSend={() => void sendToApp()}
                placeholder={sending ? 'Sending' : replyHint(chatAbout.title)}
              />
            </>
          ) : sendRoute?.into === 'none' ? (
            <>
              {                                                                                   
                                                                                             
                                                                                                 
                                     }
              <p className="notch-blocked" role="status">
                {sendRoute.why}
              </p>
              <PasteRow value={text} onChange={setText} onCopy={() => void copyForWindow()} />
            </>
          ) : (
            <>
              {                                                                                  
                                                                                              
                                                                         }
              {!sent && <p className="notch-hint">{sendRoute?.why}</p>}
              <Composer
                value={text}
                onChange={setText}
                onSend={() => void sendToSession()}
                placeholder={sending ? 'Sending' : replyHint(chatAbout.title)}
              />
            </>
          )}
        </>
      ) : (
        <>
      {                                                                               
                                                                              }
      {                                                                                                
                                                                                   }
      <section className="notch-chats" aria-label="Chats" data-live={live ? 'true' : undefined}>
      <div className="notch-sect-head">
        <p className="notch-label">{prevOpen ? 'Previous chats' : 'Chats'}</p>
        <button
          type="button"
          className="notch-prev-btn"
          aria-pressed={prevOpen}
          onClick={() => (prevPick ? setPrevPick(null) : prevOpen ? closePrev() : setPrevOpen(true))}
        >
          {                                                                           }
          {prevOpen && <ArrowLeft size={14} strokeWidth={1.5} aria-hidden />}
          {prevPick ? 'All chats' : prevOpen ? 'Back' : 'Previous'}
        </button>
      </div>
      {                                                                                      }
      <div className="notch-chats-scroll" ref={chatsScroll}>
      {prevOpen ? (
        prevPick ? (
          <PastTurns items={prevPick.turns} note={`${prevPick.title.slice(0, 80)}, ${chatWhen(prevPick.at)}`} onShow={onShowVisual} />
        ) : prevList === null ? (
          <p className="notch-waiting">
            <Dots /> Reading your chats
          </p>
        ) : earlierChats.length === 0 ? (
          <p className="notch-empty">No earlier chats yet.</p>
        ) : (
          <ul className="notch-prev-list" aria-label="Previous chats">
            {earlierChats.map((c) => (
              <li key={c.id}>
                <button type="button" className="notch-prev" onClick={() => setPrevPick(c)}>
                  <span className="notch-prev-t">{c.title}</span>
                  <span className="notch-prev-s">
                    {chatWhen(c.at)}
                    {c.turns.length > 1 ? `, ${c.turns.length} messages` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
      {                                                                                         
                                                                                                   
                                                                                                            
                                                                                         
                                 }
      {notice && (!live || (!turn.streaming && !saying)) && <NoticeCard text={notice} about={noticeAbout ?? null} onOpen={openChat} onDismiss={onDismissNotice} />}

      {past.length > 0 && !(notice && !live) && <PastTurns items={past} note={turn.threadNote ?? ''} onShow={onShowVisual} />}
      {                                                                                           
                                                                                                
                                                                                                      
                                                                          }
      {past.length === 0 && live && turn.threadNote && <p className="notch-past-note">{turn.threadNote}</p>}

      {                                                                                         
                                                                              }
      {live && turn.error ? (
        <Turn>
          {                                                                                              }
          <p className={turn.error === 'Stopped.' ? 'notch-stopped' : 'notch-error'}>{turn.error}</p>
          {                                                                                    
                                                                                               
                                                                             }
          {turn.error.startsWith(MIC_DEAD_MESSAGE) && (
            <Button size="sm" variant="secondary" className="notch-fix" onClick={() => void openMicSettings()}>
              Open sound settings
            </Button>
          )}
        </Turn>
      ) : live && !turn.answer ? (
        <Turn>
          {turn.question && <ChatAsk chat={past.length > 0}>{turn.question}</ChatAsk>}
          {                                                                                     
                                                                                                }
          {saying && !turn.question ? (
            <LiveWords view={turn.interim} />
          ) : tone === 'listening' || tone === 'dictating' ? (
            <p className="notch-waiting">{turn.detail || 'Listening'}</p>
          ) : (
                                                                                               
                                                                                               
                                               
            <div className="notch-waiting notch-pending" role="status">
              <p className="notch-pending-t">{turn.detail || 'Thinking'}</p>
              <span className="notch-bars" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
        </Turn>
      ) : shown?.answer ? (
        <Turn>
          {shown.question && <ChatAsk chat={past.length > 0}>{shown.question}</ChatAsk>}
          <Fold text={shown.answer} open={unfolded} onToggle={setUnfolded}>
            <Answer>
              <Markdown text={shown.answer} />
            </Answer>
          </Fold>
          {                                                                                }
          {shown.visual && onShowVisual && !(live && turn.streaming) && <VisualChip visual={shown.visual} onShow={onShowVisual} />}
          {                                                                                  
                                                                                                 }
          {shown.truncated && !(live && turn.streaming) && (
            <div className="cutoff" role="note">
              <span className="cutoff-text">The answer was cut off here.</span>
              <span className="cutoff-acts">
                <button type="button" className="cutoff-act" disabled={busy} onClick={() => onAsk(continueQuestion(shown.answer), true)}>
                  <CornerDownRight size={12} aria-hidden />
                  Continue
                </button>
              </span>
            </div>
          )}
          {                                                                                    
                                                                                       }
          {live && expanded && <Took timings={turn.timings} />}
          {                                                                                
                                                                   

                                                                                                
                                                                                                 
                                                                                            
                                                                                                
                                                                                               

                                                                                                
                                                                                            
                                                                           }
          <div className="notch-turn-foot">
            {live && !turn.streaming && (
              <Suggestions
                items={[...turn.followUps, ...(turn.lesson ? [SHOW_AGAIN] : [])]}
                max={expanded ? 4 : 2}
                disabled={busy}
                onPick={(q) => (q === SHOW_AGAIN && turn.lesson ? onReplay(turn.lesson.id) : onAsk(q, true))}
              />
            )}
            <IconButton size="sm" className="notch-copy" label={copied ? 'Copied' : 'Copy answer'} onClick={copy}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </IconButton>
          </div>
        </Turn>
      ) : notice || past.length ? null : (
        <p className="notch-empty">Nothing asked yet. Hold the talk keys, or type below.</p>
      )}
        </>
      )}
      </div>
      </section>

      {liveSessions.length > 0 && (
        <section className="notch-sessions" aria-label="Apps">
          {                                                                          }
          <div className="notch-sect-head">
            <p className="notch-label">
              Apps <span className="notch-count">{liveSessions.length}</span>
            </p>
          </div>
          <ul className="notch-sess-list">
            {appsShown.map((x) => (
              <li key={x.id}>
                <SessionRow
                  s={x}
                  mood={moods.get(x.id) ?? 'calm'}
                  preview={sessionPreview(tails[x.id], x.last_prompt)}
                  onOpen={() => void openChat({ kind: x.kind, id: x.id, title: x.title, cwd: x.cwd })}
                />
              </li>
            ))}
          </ul>
          {liveSessions.length > appsMax && <p className="notch-empty">and {liveSessions.length - appsMax} more</p>}
          {                                                                                  }
          {local && !expanded && <p className="notch-local-note">A session is its own program. Local only does not stop it.</p>}
        </section>
      )}
      {                                                                                     
                                                                                                   
                                                        }
      {liveSessions.length === 0 && !expanded && (
        <section className="notch-sessions notch-apps-none" aria-label="Apps">
          <div className="notch-sect-head">
            <p className="notch-label">Apps</p>
          </div>
          <div className="notch-none">
            <p className="notch-none-t">No sessions running</p>
            <p className="notch-none-s">Claude Code and Codex sessions show here while they run</p>
            <button type="button" className="notch-none-act" onClick={() => openPage('sessions')}>
              Start one
            </button>
          </div>
        </section>
      )}

      {tasks.length > 0 && (
        <div
          className="notch-tasks"
          role="list"
          aria-label="Running tasks"
                                                                                      
                                                                            
          onKeyDown={(e) => {
            const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('.quiet-row button')];
            const next = arrowStep(stops.indexOf(document.activeElement as HTMLElement), stops.length, e.key);
            if (next === null) return;
            e.preventDefault();
            stops[next].focus();
          }}
        >
          {tasks.slice(0, 3).map((t) => (
            <QuietRow
              key={t.id}
              tone={t.status === 'needs-you' ? 'attention' : 'working'}
              title={t.title}
              detail={t.status === 'needs-you' ? t.question || 'Needs you' : t.line}
              actions={
                <IconButton size="sm" label={`Stop ${t.title}`} onClick={() => taskApi.stop(t.id)}>
                  <Square size={12} />
                </IconButton>
              }
            />
          ))}
        </div>
      )}

      {                                                                                                                                                                         }
      <div className="notch-compose">
        <Composer value={text} onChange={setText} onSend={ask} placeholder="Ask Wren" busy={busy} onStop={onStop} inputRef={input} />
        {                                                                                        
                                                                                                 
                                                                                      }
        {compose && tone === 'listening' ? (
          <div className="notch-compose-foot notch-listen-foot">
            <span className="notch-compose-hint">
              {talkKeys.map((k) => (
                <kbd key={k} className="notch-kbd">
                  {keyName(k)}
                </kbd>
              ))}
              <span className="notch-hint-words">Let go to send</span>
            </span>
            <span className="notch-compose-hint">
              <kbd className="notch-kbd">Esc</kbd>
              <span className="notch-hint-words">Stop</span>
            </span>
          </div>
        ) : (
          compose && (
            <div className="notch-compose-foot">
              <ModelRow choosing={choosing} onChoosing={setChoosing} onPage={openPage} />
              {tone === 'speaking' ? (
                                                                                                       
                <span className="notch-compose-hint">
                  <kbd className="notch-kbd">Esc</kbd>
                  <span className="notch-hint-words">Stop</span>
                </span>
              ) : (
                <span className="notch-compose-hint">
                  Hold{' '}
                  {talkKeys.map((k) => (
                    <kbd key={k} className="notch-kbd">
                      {keyName(k)}
                    </kbd>
                  ))}{' '}
                  to talk
                </span>
              )}
            </div>
          )
        )}
      </div>
        </>
      )}

      {  
                                                                                                                                                                                            
   





}
      {                                                                                                }
    </>
  );
}

                                                                                               
                                                                                                               
                                                         
function ChatAsk({ chat, children }: { chat: boolean; children: ReactNode }) {
  return chat ? <p className="notch-past-q">{children}</p> : <Ask>{children}</Ask>;
}

                                                                                        
  
                                                                                             
                                                                                               
                                      
  
                                                                                                  
                                                                                                                    
                                                                                                 
       
function PastTurns({ items, note, onShow }: { items: { question: string; answer: string; error: string; visual?: StoredVisual }[]; note: string; onShow?: (v: StoredVisual) => void }) {
  const box = useRef<HTMLDivElement | null>(null);
                                                                                                  
                    
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length]);
  return (
    <div className="notch-past-group">
      {note && <p className="notch-past-note">{note}</p>}
      <div className="notch-past" ref={box} role="log" aria-label="Earlier in this chat">
        {items.map((x, i) => (
          <div key={i} className="notch-past-item">
            <p className="notch-past-q">{x.question}</p>
            {x.error && !x.answer ? <p className="notch-error">{x.error}</p> : <div className="notch-past-a"><Markdown text={x.answer} /></div>}
            {x.visual && onShow && <VisualChip visual={x.visual} onShow={onShow} />}
          </div>
        ))}
      </div>
    </div>
  );
}

const VISUAL_WORD: Record<StoredVisual['kind'], string> = { scene3d: '3D model', chart: 'Chart', card: 'Drawing' };

                                                                                            
const LAST_READ = 12;

   
                                                                                                                                                                               
   

function VisualChip({ visual, onShow }: { visual: StoredVisual; onShow: (v: StoredVisual) => void }) {
  const word = VISUAL_WORD[visual.kind];
  const name = visual.kind === 'scene3d' ? visual.title.replace(/\s+/g, ' ').trim() : '';
  const Glyph = visual.kind === 'scene3d' ? BoxIcon : visual.kind === 'chart' ? ChartColumn : PenLine;
  return (
                                                                                                   
                                                                                       
    <button type="button" className="notch-visual" data-visual={visual.kind} onClick={() => onShow(visual)} aria-label={`Open the ${word.toLowerCase()}${name ? `: ${name}` : ''}`}>
      <Glyph size={16} strokeWidth={1.5} aria-hidden />
      <span className="notch-visual-name">{name || word}</span>
      {name && <span className="notch-visual-kind">{word}</span>}
      <ChevronRight size={16} strokeWidth={1.5} className="notch-visual-open" aria-hidden />
    </button>
  );
}

                                                                                            
                                                                               
function Took({ timings }: { timings: Timings }) {
  const secs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
  const bits: string[] = [];
  if (timings.firstWord != null) bits.push(`spoke at ${secs(timings.firstWord)}`);
  else if (timings.firstToken != null) bits.push(`first word ${secs(timings.firstToken)}`);
  if (timings.total != null) bits.push(secs(timings.total));
  if (!bits.length) return null;
  return <p className="notch-took">{bits.join(' · ')}</p>;
}

                                                                                              
const FOLD_SHUT = 96;
                                                                                         
const FOLD_MIN = 240;

   
                                                                                                                                                                                                                                                                                     
   










let foldPref = true;

                                                                                              
                                                                                    
const chatCache = new Map<string, { msgs: SessionMsg[]; unreadable: boolean; error: string }>();
const CHAT_CACHE_MAX = 24;
const chatCacheSet = chatCache.set.bind(chatCache);
chatCache.set = (k, v) => {
  chatCache.delete(k);
  chatCacheSet(k, v);
  while (chatCache.size > CHAT_CACHE_MAX) chatCache.delete(chatCache.keys().next().value as string);
                                                                                               
  if (tailWatchers.size) queueMicrotask(() => tailWatchers.forEach((f) => f()));
  return chatCache;
};

                                                                                               
                                  
const tailWatchers = new Set<() => void>();
function onTails(f: () => void): () => void {
  tailWatchers.add(f);
  return () => {
    tailWatchers.delete(f);
  };
}

                                                                                       
const APPS_PEEK = 4;

   
                                                                                          
                                                                                                                    
                                                                                               
                                                                                                 
                                                                                                  
                                                                                 
   
export function warmApps(list: { kind: string; id: string }[]): void {
  for (const x of list.slice(0, APPS_PEEK)) {
    void sessionTail(x.kind, x.id, 6)
      .then((c) => {
        if (!c.error && !c.unreadable) chatCache.set(x.id, c);
      })
      .catch(() => {});
  }
}

                                                                                                 
                                                                              
let lastSeen: { question: string; answer: string; model: string; provider: string; truncated?: boolean; visual?: StoredVisual } | null = null;

                                                                                              
                                                                                                      
export function noteLastAnswer(t: NonNullable<typeof lastSeen>): void {
  if (t.answer.trim()) lastSeen = t;
}

   
                                                                                                                                                                                                                                                                                                                                                                  
   






















function Fold({ text, open, onToggle, children }: { text: string; open: boolean; onToggle: (v: boolean) => void; children: ReactNode }) {
  const inner = useRef<HTMLDivElement | null>(null);
  const [tall, setTall] = useState(false);

                                                                                                                                                                                                                            








  useLayoutEffect(() => {
    const el = inner.current;
                                                                                                                    


    setTall(!!el && el.scrollHeight > FOLD_MIN);
  }, [text]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <>
      <div className="notch-fold" data-open={open || !tall ? 'true' : 'false'} data-tall={tall ? 'true' : undefined}>
        <div ref={inner}>{children}</div>
      </div>
      {tall && (
        <button type="button" className="notch-link notch-fold-toggle" onClick={() => onToggle(!open)} aria-expanded={open}>
          {open ? 'Fold it away' : `Show the whole answer, ${words} words`}
        </button>
      )}
    </>
  );
}

                                            
function keyName(k: string): string {
  const named: Record<string, string> = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', meta: 'Win', esc: 'Esc', space: 'Space', enter: 'Enter' };
  return named[k.toLowerCase()] ?? (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));
}

const MOOD_WORDS: Record<Mood, string> = { working: 'working', asking: 'asking you something', failed: 'stopped on an error', calm: 'idle' };
                                                                                              
                                                                            
const MOOD_MARK: Record<Mood, FieldMark> = { working: 'working', asking: 'waiting', failed: 'failed', calm: 'calm' };

                                                                                                  
function shortAgo(ms: number, now: number): string {
  const m = Math.floor(Math.max(0, now - ms) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

   
                                                                        
                                                                                        
                                                                                                
                                                                                                   
                                                      
   
function SessionRow({ s, mood, preview, onOpen }: { s: LiveSession; mood: Mood; preview: string; onOpen: () => void }) {
  const svc = s.kind === 'claude' ? 'Claude' : 'ChatGPT';
  const title = s.title || (s.kind === 'claude' ? 'Claude Code' : 'Codex');
  const where = s.cwd ? ` in ${folderName(s.cwd)}` : '';
  return (
                                                                                           
    <button type="button" className="notch-sess" data-mood={mood} onClick={onOpen} title={`${title}${where}`} aria-label={`Open ${title}, ${svc}, ${MOOD_WORDS[mood]}${preview ? `: ${preview}` : ''}`}>
      <span className="notch-sess-mark" aria-hidden>
        <span className="notch-mark" data-mark={MOOD_MARK[mood]} />
      </span>
      <span className="notch-sess-top">
        <span className="notch-sess-t">{title}</span>
        <span className="notch-sess-svc" aria-hidden>
          {svc}
        </span>
      </span>
      <span className="notch-sess-when" aria-hidden>
        {shortAgo(s.updated_ms, Date.now())}
      </span>
      <span className="notch-sess-p">{preview && <span className="notch-sess-preview">{preview}</span>}</span>
    </button>
  );
}

   
                                                                                                 
                                                                                      
                           
   
export function noticeParts(text: string, about: NoticeAbout | null): { what: string; where: string } {
  const t = text.trim();
  const name = about?.title?.trim();
  if (name) {
    for (const tail of [` in ${name}.`, ` in ${name}`, `: ${name}.`, `: ${name}`]) {
      if (t.endsWith(tail) && t.length > tail.length) return { what: t.slice(0, -tail.length), where: name };
    }
  }
  return { what: t.replace(/\.$/, ''), where: '' };
}

   
                                                                                                                                                                                                                        
   









function NoticeCard({ text, about, onOpen, onDismiss }: { text: string; about: NoticeAbout | null; onOpen: (a: NoticeAbout) => void; onDismiss: () => void }) {
  const { what, where } = noticeParts(text, about);
                                                                                                 
                                             
  const done = /\b(finished|done|completed|ready)\b/i.test(what);
  return (
    <div className="notch-notice" role="status" data-tone={done ? 'done' : 'attention'}>
      <span className="notch-notice-glyph" aria-hidden>
        {done ? <Check size={14} strokeWidth={1.75} /> : <MessageSquare size={14} strokeWidth={1.5} />}
      </span>
      {about ? (
        <button type="button" className="notch-notice-body" onClick={() => void onOpen(about)} title={`Open ${about.title || 'this session'}`}>
          <span className="notch-notice-text">{what}</span>
          {where && <span className="notch-notice-where">{where}</span>}
          <span className="notch-notice-go">Open chat</span>
        </button>
      ) : (
        <span className="notch-notice-body notch-notice-plain">
          <span className="notch-notice-text">{what}</span>
          {where && <span className="notch-notice-where">{where}</span>}
        </span>
      )}
      <IconButton size="sm" className="notch-notice-x" label="Dismiss this" onClick={onDismiss}>
        <X size={13} />
      </IconButton>
    </div>
  );
}

                                                                                 
  
                                                                                              
                                                                                                  
                                                                                           
                                                                                                 
                          
                                                                                       
                                                                      
const DEPTH_WITH = 'That is the last thing asked in it. Wren could not read the rest of the transcript.';
const DEPTH_NONE = "Wren could not read this session's transcript, so it has none of it to show. That is not the same as the session being empty.";


                                                                                               
                         
function sameChat(a: ChatRead, b: ChatRead): boolean {
  if (a.unreadable !== b.unreadable || a.error !== b.error || a.msgs.length !== b.msgs.length) return false;
  return a.msgs.every((m, i) => m.role === b.msgs[i].role && m.at_ms === b.msgs[i].at_ms && m.text === b.msgs[i].text);
}

                                                                                            
const chatWhen = (ms: number) => whenLabel(new Date(ms).toISOString());

                                                   
function agoLabel(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

                                                                                                
                        
const FOLD_AT = 600;

function ChatMsg({ m, kind, whole }: { m: SessionMsg; kind: string; whole?: boolean }) {
                                                                                        
                                                                                                
                                                                      
  const [open, setOpen] = useState(!!whole);
  if (m.role === 'tool') {
                                                                                               
                          
    return (
      <div className="notch-chat-msg" data-role="tool" title={m.text}>
        <span className="notch-chat-tool">{m.text}</span>
      </div>
    );
  }
  const mine = m.role === 'user';
  const long = !whole && m.text.length > FOLD_AT;
  const shown = long && !open ? `${m.text.slice(0, FOLD_AT).replace(/\s+\S*$/, '')}…` : m.text;
  return (
    <div className="notch-chat-msg" data-role={mine ? 'user' : 'other'}>
      <span className="notch-chat-role">{mine ? 'You' : kind}</span>
      {mine ? <span className="notch-chat-text">{shown}</span> : <div className="notch-chat-md"><Markdown text={shown} /></div>}
      {long && (
        <button type="button" className="notch-chat-more" onClick={() => setOpen((v) => !v)}>
          {open ? 'Show less' : 'Show all'}
        </button>
      )}
    </div>
  );
}

function SessionChatView({ about, of, chat, checked }: { about: NoticeAbout; of: LiveSession | null; chat: ChatRead | null; checked: number }) {
  const kind = about.kind === 'claude' ? 'Claude Code' : 'Codex';
  const where = of?.cwd || about.cwd;
  const how = !of ? 'checking' : of.live ? (of.status === 'busy' ? 'open and mid-turn' : 'open and waiting') : 'not open right now';
                                                                                                                                                 


  const list = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);
  const [unseen, setUnseen] = useState(false);
  const newest = chat?.msgs.length ? chat.msgs[chat.msgs.length - 1] : null;
                                                                                        
  const lastReply = chat?.msgs ? chat.msgs.map((m) => m.role !== 'user' && m.role !== 'tool').lastIndexOf(true) : -1;
  const stamp = newest ? `${chat!.msgs.length}:${newest.at_ms}:${newest.text.length}` : '';
                                                                                              
                  
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !stamp) return;
    if (pinned.current) {
      el.scrollTop = el.scrollHeight;
      setUnseen(false);
    } else setUnseen(true);
  }, [stamp]);
  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (pinned.current) setUnseen(false);
  };
  const toBottom = () => {
    const el = list.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    pinned.current = true;
    setUnseen(false);
  };
  const live = !!of?.live && checked > 0;
  return (
    <div className="notch-chat">
      <p className="notch-chat-where">
        <span className="notch-chat-where-t">
          {kind}
          {where ? ` in ${folderName(where)}` : ''} · {how}
        </span>
        {chat && !chat.error && newest ? (
          <span className="notch-chat-live" data-live={live ? 'true' : undefined}>
            {live ? 'Live' : 'Read'} · last message {agoLabel(newest.at_ms, checked || Date.now())}
          </span>
        ) : null}
      </p>
      {chat === null ? (
                                                                                     
                                                                                              
                                                                                                  
        <div className="notch-chat-wait">
          <p className="notch-waiting">
            <Dots /> Reading that conversation
          </p>
        </div>
      ) : chat.error ? (
        <p className="notch-error">Wren could not read that conversation: {chat.error}</p>
      ) : chat.msgs.length > 0 ? (
        <div className="notch-chat-scroll">
          <div className="notch-chat-list" ref={list} onScroll={onScroll}>
            {chat.msgs.map((m, i) => (
              <ChatMsg key={`${m.at_ms}-${i}`} m={m} kind={kind} whole={i === lastReply} />
            ))}
          </div>
          {unseen && (
            <button type="button" className="notch-chat-pill" onClick={toBottom}>
              New messages
            </button>
          )}
        </div>
      ) : chat.unreadable ? (
        of?.last_prompt ? (
          <>
            <div className="notch-chat-msg" data-role="user">
              <span className="notch-chat-role">You, last</span>
              <span className="notch-chat-text">{of.last_prompt}</span>
            </div>
            <p className="notch-empty">{DEPTH_WITH}</p>
          </>
        ) : (
          <p className="notch-empty">{DEPTH_NONE}</p>
        )
      ) : (
        <p className="notch-empty">Nothing has been said in this session yet.</p>
      )}
    </div>
  );
}

                                                                                                 
                                                                                                 
                                                                                        
  
                                                                                                  
                                                                                     
function PasteRow({ value, onChange, onCopy }: { value: string; onChange: (v: string) => void; onCopy: () => void }) {
  const id = useId();
  const inner = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const el = inner.current;
    if (el && el.value !== value) el.value = value;
  }, [value]);
  return (
    <div className="composer">
      <input
        ref={inner}
        className="input"
        type="text"
        name={`wren-paste${id}`}
        autoComplete="off"
        placeholder="Write it here to copy"
        aria-label="A message to copy for that session's own window"
        defaultValue={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCopy();
          }
        }}
      />
      {                                                                                           
                                                                                                
                                               }
      <button type="button" className="composer-send" disabled={!value.trim()} onClick={onCopy} aria-label="Copy this message" title="Copy this message">
        <Copy size={14} />
      </button>
    </div>
  );
}

                                                                                             
                                                                              
                                                                                                                                                                                                                                  
















const PanelInNotch = lazy(async () => {
  const [{ App: PanelApp }, { ErrorBoundary }] = await Promise.all([import('../panel/App'), import('../panel/boundary')]);
  return {
    default: () => (
      <ErrorBoundary>
        <PanelApp />
      </ErrorBoundary>
    ),
  };
});

const SHOW_AGAIN = 'Show me again';

type ModelChoice = { provider: string; label: string; model: string; effort?: Effort };

   
                                                                                                                                                                                                                                                                                       
   







function ModelRow({ onChoosing, onPage }: { choosing: boolean; onChoosing: (on: boolean) => void; onPage: (page: string) => void }) {
  const [choice, setChoice] = useState<ModelChoice | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  const refresh = useCallback(() => {
    const picked = providers.pick('chat');
    setChoice(picked ? { provider: picked.provider, label: picked.def.label, model: picked.model, effort: picked.effort } : null);
  }, []);
  useEffect(refresh, [refresh]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => onChoosing(!!el.querySelector('button[aria-expanded="true"]'));
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'], childList: true });
    return () => {
      mo.disconnect();
      onChoosing(false);
    };
  }, [onChoosing]);

  return (
                                                                                       
    <div ref={box} className="sheet-foot" style={{ display: 'block' }}>
      {                                                                             
                                                                                        }
      <QuickModelMenu
        source={providers}
        value={choice ? { provider: choice.provider, model: choice.model, effort: choice.effort } : null}
        onChange={async (p: ModelPick) => {
                                                                                             
                                                                              
          await providers.choose('chat', p.provider, p.model, p.effort);
          refresh();
        }}
        side="up"
        label="Answers"
        onManage={() => onPage('models')}
      />
    </div>
  );
}

                                                                                     

                                                                                                 
                                                                             
function useSettings(): [any, (patch: any) => Promise<void>] {
  const [s, setS] = useState<any>(() => brainSettings.get());
  useEffect(() => brainSettings.onChange((next) => setS(next)), []);
  const patch = useCallback(async (p: any) => {
    try {
      setS(await brainSettings.set(p));
    } catch (e) {
      trace(`quick settings could not save: ${String((e as Error)?.message ?? e)}`);
    }
  }, []);
  return [s, patch];
}

function readPath(s: any, path: string, fallback: any) {
  let cur = s;
  for (const k of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return fallback;
    cur = cur[k];
  }
  return cur ?? fallback;
}

                                                                                                
                                                                       
function RolePick({ role, title, empty, onPage }: { role: 'chat' | 'fast'; title: string; empty: string; onPage: (page: string) => void }) {
  const [choice, setChoice] = useState<ModelChoice | null>(null);
  const refresh = useCallback(() => {
                                                                                                 
                                                                                           
    const stored = brainSettings.read<any>(`models.${role}`, null);
    if (role === 'fast' && !stored?.provider) {
      setChoice(null);
      return;
    }
    const picked = providers.pick(role);
    setChoice(picked ? { provider: picked.provider, label: picked.def.label, model: picked.model, effort: picked.effort } : null);
  }, [role]);
  useEffect(refresh, [refresh]);
  return (
    <div className="qs-pick">
      <span className="qs-label">{title}</span>
      <ModelPicker
        source={providers}
        value={choice ? { provider: choice.provider, model: choice.model, effort: choice.effort } : null}
        onChange={async (p: ModelPick) => {
          await providers.choose(role, p.provider, p.model, p.effort);
          refresh();
        }}
        role={role}
                                                                                              
                                                                   
        layout="popover"
        side="down"
        trigger="field"
        label={title}
        placeholder={empty}
        maxHeight={220}
        onManage={() => onPage('models')}
      />
    </div>
  );
}

type Mic = { id: string; label: string };

                                                                         
  
                                                                                              
                                                                                          
                                                                                                 
                                                         
function MicRow({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [mics, setMics] = useState<Mic[] | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);
  useFloating(open, triggerRef, menuRef, { prefer: 'down', width: 'anchor', listMax: 160, minList: 96, onScrollAway: () => close(false) });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
                                                                                                
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, close]);
                                                                                                                  

  const [hidden, setHidden] = useState(false);
  const [asking, setAsking] = useState(false);
                                                                                 
  const [note, setNote] = useState('');
  const read = useCallback(async () => {
    try {
      const r = await listMics();
      setMics(r.mics);
      setHidden(r.hidden);
      setNote(!r.hidden && r.mics.length === 0 ? 'No microphone found' : '');
    } catch {
      setMics([]);
      setHidden(true);
    }
  }, []);
  useEffect(() => {
    void read();
    navigator.mediaDevices?.addEventListener?.('devicechange', read);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', read);
  }, [read]);
  const reveal = async () => {
    setAsking(true);
    let failed = '';
    try {
      await revealMics();
    } catch (e) {
                                                                                              
      failed = (e as { name?: string })?.name === 'NotFoundError' ? 'No microphone found' : 'Windows did not allow the microphone';
    }
    await read();
    if (failed) setNote(failed);
    setAsking(false);
  };
  const options = [{ value: '', label: 'Same as Windows' }, ...(mics ?? []).map((m) => ({ value: m.id, label: m.label }))];
  const current = options.find((o) => o.value === value)?.label ?? (value ? 'A microphone that is not plugged in' : 'Same as Windows');
  return (
    <div ref={rowRef} className="qs-row qs-row-stack">
      <button ref={triggerRef} type="button" className="qs-disclose" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((v) => !v)}>
        <span className="qs-row-t">Microphone</span>
        <span className="qs-row-v">{current}</span>
        <ChevronDown size={16} strokeWidth={1.5} className="qs-chev" aria-hidden />
      </button>
      {open && (
        <div ref={menuRef} className="qs-pop">
          <Listbox
            label="Microphone"
            value={value}
            options={options}
            maxHeight={160}
            onChange={(v) => {
              onChange(v);
              close(true);
            }}
          />
          {hidden && (
            <button type="button" className="qs-reveal" onClick={() => void reveal()} disabled={asking}>
              {asking ? 'Asking Windows' : 'Show all my microphones'}
            </button>
          )}
          {note && (
            <p className="qs-note" role="status">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

                                                                                                                     







type QuickFocus = { what: 'mic' | 'speakers'; n: number } | null;

function QuickSettings({ onPage, onChoosing, focus = null }: { onPage: (page: string) => void; onChoosing: (on: boolean) => void; focus?: QuickFocus }) {
  const [s, patch] = useSettings();
  const box = useRef<HTMLDivElement | null>(null);
                                                                                                
                                                                                                   
  useEffect(() => {
    if (!focus) return;
    const want = focus.what === 'mic' ? 'Microphone' : 'Speakers';
    const row = [...(box.current?.querySelectorAll<HTMLButtonElement>('.qs-disclose') ?? [])].find((b) => b.querySelector('.qs-row-t')?.textContent === want);
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    row.focus({ preventScroll: true });
  }, [focus]);
                                                                                      
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => onChoosing(!!el.querySelector('button[aria-expanded="true"]'));
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'], childList: true });
    return () => {
      mo.disconnect();
      onChoosing(false);
    };
  }, [onChoosing]);
  const [local, setLocal] = useState(() => localOnly.get());
  useEffect(() => brainSettings.onChange(() => setLocal(localOnly.get())), []);
  const runner: string = readPath(s, 'models.agent.runner', 'claude');

  return (
    <div className="qs" ref={box}>
      <section className="qs-group" aria-label="Models">
        <RolePick role="chat" title={ROLE_TITLES.chat} empty="Choose a model" onPage={onPage} />
        <RolePick role="fast" title={ROLE_TITLES.fast} empty="Same as Answers" onPage={onPage} />
        <div className="qs-row">
          <span className="qs-row-t">Background tasks</span>
          <Tabs
            aria-label="Background task agent"
            tabs={[
              { id: 'claude', label: 'Claude Code' },
              { id: 'codex', label: 'Codex' },
            ]}
            value={runner}
            onChange={(v) => void patch({ models: { agent: { runner: v } } })}
          />
        </div>
      </section>

      {                                                                                
                                                                                       
                                                                                         
                                                                                      }
      <section className="qs-group" aria-label="Voice">
        <div className="qs-pick">
          <span className="qs-label">Voice</span>
          <VoicePicker source={voices} value={String(readPath(s, 'voice.voice', ''))} onChange={(id: string) => void voices.choose(id)} maxHeight={220} layout="popover" />
        </div>
        <div className="qs-pick">
          <span className="qs-label">Speech to text</span>
          <SpeechPicker
            value={{ stt: String(readPath(s, 'voice.stt', 'whisper-local')), whisperModel: String(readPath(s, 'voice.whisperModel', 'onnx-community/whisper-base')) }}
            onChange={(v: { stt: string; whisperModel: string }) => void patch({ voice: v })}
            keys={brainSettings.secrets()}
            localOnly={local}
            layout="popover"
          />
        </div>
        <MicRow value={readPath(s, 'voice.micDeviceId', '')} onChange={(id) => void patch({ voice: { micDeviceId: id } })} />
        {                                                                             
                                                                                                      }
        <SpeakerRow value={String(readPath(s, 'voice.outputDeviceId', ''))} onChange={(id) => void patch({ voice: { outputDeviceId: id } })} voice={String(readPath(s, 'voice.voice', ''))} />
      </section>

      {                                                                         }
      <section className="qs-group" aria-label="Before Wren acts">
        <div className="qs-row qs-row-col">
          <span className="qs-row-t">Before Wren acts</span>
          <Tabs
            aria-label="Before Wren acts"
            tabs={[
              { id: 'ask', label: 'Ask me' },
              { id: 'auto', label: 'Decide for me' },
              { id: 'allow', label: 'Never ask' },
            ]}
            value={String(readPath(s, 'actions.permission', 'ask'))}
            onChange={(v) => void patch({ actions: { permission: v } })}
          />
        </div>
      </section>

      <section className="qs-group" aria-label="Switches">
        <Toggle className="qs-row" label="Speak answers" checked={!!readPath(s, 'voice.speak', true)} onChange={(v) => void patch({ voice: { speak: v } })} />
        <Toggle className="qs-row" label="Say when a session finishes" checked={!!readPath(s, 'sessions.speakFinished', false)} onChange={(v) => void patch({ sessions: { speakFinished: v } })} />
        <Toggle className="qs-row" label="Pop-ups in the corner" checked={!!readPath(s, 'notifications.toasts', true)} onChange={(v) => void patch({ notifications: { toasts: v } })} />
        <Toggle
          className="qs-row"
          label="Local only"
          description="Nothing leaves this PC"
          checked={local}
          onChange={(v) => {
            void localOnly.set(v).then(() => setLocal(localOnly.get()));
          }}
        />
      </section>

      <button type="button" className="qs-all" onClick={() => onPage('settings')}>
        All settings
        <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <BuildLine />
    </div>
  );
}

                                                                                                               


function BuildLine() {
  const [b, setB] = useState<{ build: number; version: string } | null>(null);
  useEffect(() => {
    let on = true;
    void ipc
      .appBuild()
      .then((r) => on && setB(r))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  if (!b) return null;
  return (
    <p className="qs-build">
      Wren build {b.build} <span aria-hidden>·</span> {b.version}
    </p>
  );
}

const ROLE_TITLES = { chat: 'Answers', fast: 'Quick jobs' } as const;

