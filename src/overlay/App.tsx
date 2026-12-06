                                                                                               
                                                                                                
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Toaster, applyCompanion, applyTheme, keyName, normalizeChord, toast } from '../ui';
import {
  beginListening,
  cancel,
  cancelListening,
  clearInk,
  closeChat,
  dictation,
  endGuide,
  history,
  isListening,
  loops,
  on,
  outputLevel,
  reminders,
  runTurn,
  sessions,
  setConfirmer,
  confirmGate,
  ARM_MS as CONFIRM_ARM_MS,
  type ConfirmRequest,
  settings,
  speak,
  tasks,
  warmUp,
  warmForQuestion,
  redrawCard,
  watch,
  type Ink,
  type LiveSession,
  type TurnInput,
} from '@shared/brain';
import { ipc, listen } from '@shared/ipc';
import { endCooling, SIGNED_OUT_WHY } from '@shared/providers/routing';
import { say, stopSpeaking } from '@shared/brain/speech';
import { Hush } from './hush';
import { escapePlan } from './escape';
import { finishedLine } from '@shared/brain/sessions';
import { localRuntime, localWarm, resolveVoiceAtCall } from '@shared/brain/voices';
import { routines, sounds } from '@shared/features';
import { Beacon } from './Beacon';
import { Bubble } from './Bubble';
import { farCorner, keepClear, markAnchor, markBox, marksBox, onThisMonitor, SHEET_KINDS, sheetPlace, TASKBAR, type Box, type Mark, isCardMark } from './marks';
import { CALLOUT_QUIET, HOLD_MS, Pacer } from './pace';
import { AUDIO_FLOOR, TurnTimeline, type BrainTimings, type Stage } from './timeline';
import type { Box as LayoutBox } from './layoutbox';
import { pickFollowUps } from './followups';
import { applyInterim, hasInterim, interimText, noInterim, settleInterim } from './interim';
import { Recorder, errorLine, isAbsent, lessonTitle, planReplay, runReplay, type LessonRecord } from './lessons';
import type { LessonMeta } from '@shared/ipc';
import { Highlight } from './Highlight';
import { markedRegion, Pen, type MarkedRegion, type MonitorInfo } from './stroke';
import { CARD_DRAG_CANCEL, cardSize, InkLayer } from './Ink';
import { HOME, HOME_DOCK_DX, Notch, noteLastAnswer, setNotchTrace, warmApps, type NoticeAbout, type NotchTurn, type ShakePrefs, type Tone } from './Notch';
import { hopVeil } from './hop';
import { FOLD_MS, LeaveIntent } from './leave';
import { monitorKey, notchFraction, placeNotch, readSpots } from './place';
import { ShakeDetector, configFor } from './shake';
import { startShiftLog } from './shiftlog';
import { appendAnswer, closeThread, get, resetTurn, set, subscribe, type Overlay } from './state';
import { ellipsis } from './text';
import './overlay.css';
                                                                                     
                                                                  
import '../../brand/fonts/hand.css';
import '../charts/notecard.css';
import { sceneWin, SceneHost, type SceneBox } from './sceneHost';
import { BAR_H, installVisualStyle } from './visualFrame';
import { fitSpot, loadSpot, saveSpot } from './visualspot';
import type { StoredVisual } from '@shared/brain/history';
import { partAsk } from '../scene3d/prompt';
import { captionTail } from './captiontail';
import { ChartHost, type ChartBox } from './chartHost';
import { flightTrace, installFlightTrace } from './flighttrace';

                                                                              
const HOVER_MS = 400;
                                                                                       
                                                                                                     
const WARM_MS = 120;
   
                                                                                                                                                  
   
  
                                                                                               
                                                                                                
                                                                                           
                                                                                    
const ARM_MS = 300;
                                                                                            
const DRAG_BAND = 240;
                                                                                             
                                                                                              
const PEEK_MARGIN = 16;
                                                                                               
const LINGER_MS = 700;
                                                                                                
                                                                                                  
const HOME_Y = HOME.h / 2;
                                                                                       
const HIGHLIGHT_FADE_MS = 1000;

export function App() {
  const [o, setO] = useState<Overlay>(get);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
                                                                                
  const recorder = useRef<Recorder | null>(null);
                                                                                                 
  const recApp = useRef<{ process: string; title: string }>({ process: '', title: '' });
                                                                                      
  const frontApp = useRef<{ process: string; title: string }>({ process: '', title: '' });
  const stopReplay = useRef<(() => void) | null>(null);
  const [lessons, setLessons] = useState<LessonMeta[]>([]);
                                                                                             
                                                                                          
                  
  const [lessonsError, setLessonsError] = useState('');
                                                                                                
  const [lessonsUnreadable, setLessonsUnreadable] = useState(0);
  const refreshLessons = useCallback(
    () =>
      ipc
        .lessonList()
        .then((r) => {
                                                                                             
          const rows = Array.isArray(r) ? (r as LessonMeta[]) : Array.isArray(r?.lessons) ? r.lessons : [];
          setLessons(rows);
          setLessonsUnreadable(Array.isArray(r) ? 0 : Math.max(0, Number(r?.unreadable) || 0));
          setLessonsError('');
        })
        .catch((e) => setLessonsError(`Could not read the saved drawings: ${errorLine(e)}`)),
    [],
  );
                                                                                      
    
                                                                                                
                                                                                               
                                                                                            
                                                                                                 
                                                                                       
                                                                     
  const askLessons = useCallback(() => {
    void refreshLessons();
  }, [refreshLessons]);

  const bubbleBox = useRef<LayoutBox | null>(null);
  const confirmBox = useRef<HTMLDivElement | null>(null);
  const chipRef = useRef<HTMLButtonElement | null>(null);
                                                                               
  const misses = useRef<{ what: string; label?: string }[]>([]);

               
  const [peek, setPeek] = useState(false);
  const [latched, setLatched] = useState(false);
                                                                                                 
  const [overPanel, setOverPanel] = useState(false);
                                                                                 
  const [wanted, setWanted] = useState(0);
                                                                               
    
                                                                                               
                                                                                                
                                                                                              
                                                                                               
                                                            
  const [wantedPage, setWantedPage] = useState<string | null>(null);
  const overPanelRef = useRef(false);
  const [notchTick, setNotchTick] = useState(0);
                                                                                         
  const [notchArmed, setNotchArmed] = useState(false);
  const notchArmedRef = useRef(false);
  const armTimer = useRef(0);
                                                                                                 
  const notchDragging = useRef(false);
  const [dragBand, setDragBand] = useState(false);
                                                                      
  const [monKey, setMonKey] = useState('');
                                                                                              
                                                                                            
                                                                                                   
  const veiledRef = useRef(false);
  const [hopTick, setHopTick] = useState(0);
  const veil = useMemo(
    () =>
      hopVeil({
        setHidden: (on) => {
          veiledRef.current = on;
          document.body.style.opacity = on ? '0' : '';
          if (!on) setHopTick((t) => t + 1);
        },
        frame: () => new Promise<void>((r) => requestAnimationFrame(() => r())),
        later: (fn, ms) => {
          const t = window.setTimeout(fn, ms);
          return () => window.clearTimeout(t);
        },
      }),
    [],
  );
                                                                                                  
  const [notchSpots, setNotchSpots] = useState<Record<string, number>>({});
                                                                                            
                                                                                              
                                                                                                 
  const [bubbleSpots, setBubbleSpots] = useState<Record<string, { left: number; top: number }>>({});
  const bubbleDragging = useRef(false);
  const [bubbleDragBand, setBubbleDragBand] = useState<DOMRect | null>(null);
                                                                                      
  const [bubbleTick, setBubbleTick] = useState(0);
  const [shakePrefs, setShakePrefs] = useState<ShakePrefs>({ enabled: true, sensitivity: 0.5 });
  const notchEl = useRef<HTMLDivElement | null>(null);
  const notchRect = useRef<DOMRect | null>(null);
  const peekRef = useRef(false);
  const latchedRef = useRef(false);

                                                                                               
                                                                                             
  const setOverPanelAt = useCallback((x: number, y: number): { open: boolean; inside: boolean } => {
    const r = notchRect.current;
    const open = peekRef.current;
    const mx = open ? PEEK_MARGIN : 8;
    const my = open ? PEEK_MARGIN : 6;
    const inside = !!r && x >= r.left - mx && x <= r.right + mx && y >= r.top - 2 && y <= r.bottom + my;
    const over = open && inside;
    if (over !== overPanelRef.current) {
      overPanelRef.current = over;
      setOverPanel(over);
    }
    return { open, inside };
  }, []);
                                                                                                  
  const held = useRef(false);
  const hoverTimer = useRef(0);
                                                                          
  const warmTimer = useRef(0);
  const leaveTimer = useRef(0);
                                                                            
  const leaveIntent = useRef(new LeaveIntent());
  const shake =useRef(new ShakeDetector(configFor(0.5)));
  peekRef.current = peek;
  latchedRef.current = latched;

                                                                                                  
  const [hl, setHl] = useState<{ d: string; fading: boolean } | null>(null);
  const highlightOn = useRef(true);
                                                                                             
  const stroke = useRef<Pen | null>(null);
  const hlTimer = useRef(0);
  const monitor = useRef<MonitorInfo | null>(null);
                                                                       
  const spoke = useRef(false);

                                                                                                 
                                                                                               
                                                                                                  
  const turnBusy = useRef(false);
  const [kbHeld, setKbHeld] = useState(false);
  const kbHeldRef = useRef(false);
  const pushBusy = useCallback(() => {
    void ipc.overlayBusy(turnBusy.current || kbHeldRef.current).catch(() => {});
  }, []);
  const onKeyboard = useCallback(
    (held: boolean) => {
      kbHeldRef.current = held;
      setKbHeld(held);
      pushBusy();
    },
    [pushBusy],
  );
  const onAskText = useCallback((has: boolean) => {
    askHasText.current = has;
  }, []);

  const clearHighlight = useCallback((fade: boolean) => {
    const s = stroke.current;
    stroke.current = null;
    window.clearTimeout(hlTimer.current);
    hlTimer.current = 0;
    if (fade && s?.meaningful()) {
      setHl({ d: s.path(), fading: true });
      hlTimer.current = window.setTimeout(() => {
        hlTimer.current = 0;
        setHl(null);
      }, HIGHLIGHT_FADE_MS);
    } else {
      setHl(null);
    }
  }, []);

  useEffect(() => subscribe(setO), []);

                                                                               
                                                                                                 
                                                                                                
                                                            
  const busyRef = useRef<{ cols: number; rows: number; cells: number[]; front: Box | null; monitor: number; at: number } | null>(null);
                                                                                             
                               
  const [sceneBox, setSceneBox] = useState<SceneBox | null>(null);
  const sceneHost = useRef<SceneHost | null>(null);
                                                                                              
                                                                                            
                                                                                              
                                                                                                        
  const keepVisual = useRef(false);
                                                                                              
                                                                                         
  const pickPart = useRef<(name: string, title: string) => void>(() => {});
                                                                                         
  const warmSessions = useRef<() => void>(() => {});
                                                                                    
                                                                          
  const visualDragging = useRef(false);
  const [visualDragBand, setVisualDragBand] = useState<DOMRect | null>(null);
                                                                                                
                                                                                                
  const onCardDrag = useCallback((on: boolean) => {
    visualDragging.current = on;
    setVisualDragBand(on ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : null);
  }, []);
                                                                                                 
                                                                                               
  const onCardMoved = useCallback((id: string, dx: number, dy: number) => {
    set({
      marks: get().marks.map((m) =>
        m.kind === 'sheet' && m.id === id && m.box
          ? { ...m, box: { ...m.box, x: Math.max(0, Math.min(window.innerWidth - 48, m.box.x + dx)), y: Math.max(0, Math.min(window.innerHeight - 28, m.box.y + dy)) } }
          : m,
      ),
    });
  }, []);
                                                                                                  
                                                                                                  
                                                                                                   
                                                                               
  const onCardClose = useCallback((id: string) => {
    const all = get().marks;
    const at = all.findIndex((m) => 'id' in m && m.id === id);
    if (at < 0) return;
    const next = all.findIndex((m, i) => i > at && m.kind === 'sheet');
    const end = next < 0 ? all.length : next;
    const left = all.filter((m, i) => i < at || i >= end || !isCardMark(m));
    if (left.some((m) => m.kind !== 'clear')) set({ marks: left });
    else clearInk();
  }, []);
                                                                                     
  const placeRef = useRef<(w: number, h: number) => Box>(() => ({ x: 0, y: 0, w: 0, h: 0 }));
                                                                                              
  const spotStore = (): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };
                                                                                                 
                                                                
  const sceneSpot = (): SceneBox => {
    const kept = loadSpot(monKeyRef.current, spotStore());
    const screen = { w: window.innerWidth, h: window.innerHeight };
    const win = sceneWin(screen);
    if (kept) return { ...fitSpot(kept, win, screen, BAR_H), ...win };
    const b = placeRef.current(win.w, win.h);
    return { x: Math.round(b.x), y: Math.round(b.y), ...win };
  };
  if (!sceneHost.current) {
    sceneHost.current = new SceneHost({
      onBox: (b) => setSceneBox(b ? { ...b } : null),
      log: (line) => void ipc.logNote('scene', line).catch(() => {}),
      onFirstPart: () => timelineMark('box'),
      onPick: (name, title) => pickPart.current(name, title),
      onDrag: (on) => {
        visualDragging.current = on;
        setVisualDragBand(on ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : null);
      },
      onPlaced: (at) => saveSpot(monKeyRef.current, at, spotStore()),
      autoPlace: () => {
        const win = sceneWin({ w: window.innerWidth, h: window.innerHeight });
        const b = placeRef.current(win.w, win.h);
        return { x: Math.round(b.x), y: Math.round(b.y), ...win };
      },
    });
  }
                                                                                                  
                                                                                              
                                                                                               
  const sceneAsked = useRef('');
                                                                                     
  const [scenePicks, setScenePicks] = useState(0);
                                                                                              
                                                                                               
                
  useEffect(() => {
    if (!sceneBox) return;
    const t = window.setTimeout(() => sceneHost.current?.dispose('five minutes up'), 5 * 60 * 1000);
    return () => window.clearTimeout(t);
  }, [sceneBox, scenePicks]);
  useEffect(() => () => sceneHost.current?.dispose('the overlay unmounted'), []);
                                                                                         
                                                                                         
  if (!flightTrace()) installFlightTrace((reason, trace) => ipc.flightSave(`overlay saw ${reason}`, trace));
                                                                                   
                                                                                        
                                                            
  const chartBoxRef = useRef<ChartBox | null>(null);
                                                                              
  const [chartUp, setChartUp] = useState(0);
  const chartSeq = useRef(0);
  const chartHost = useRef<ChartHost | null>(null);
  if (!chartHost.current) {
    chartHost.current = new ChartHost(
      (b) => {
        chartBoxRef.current = b;
        chartSeq.current += 1;
        setChartUp(b ? chartSeq.current : 0);
      },
      (line) => void ipc.logNote('chart', line).catch(() => {}),
                                                                                              
      {
        onDrag: (on) => {
          visualDragging.current = on;
          setVisualDragBand(on ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : null);
        },
        onPlaced: (at) => saveSpot(monKeyRef.current, at, spotStore()),
        kept: () => loadSpot(monKeyRef.current, spotStore()),
      },
    );
  }
                                                                                                
  useEffect(() => {
    if (!chartUp) return;
    const t = window.setTimeout(() => chartHost.current?.dispose('five minutes up'), 5 * 60 * 1000);
    return () => window.clearTimeout(t);
  }, [chartUp]);
  useEffect(() => () => chartHost.current?.dispose('the overlay unmounted'), []);
                                                                                                  
                                                                                           
  const placeVisual = (w: number, h: number): Box => {
    const taken: Box[] = [];
    const ours: Box[] = [];
    const mine = notchRect.current;
    if (mine) taken.push({ x: mine.left, y: mine.top, w: mine.width, h: mine.height });
    if (mine && peekRef.current) {
      const col = { x: mine.left - 16, y: 0, w: mine.width + 32, h: Math.round(window.innerHeight * 0.75) };
      taken.push(col);
      ours.push(col);
    }
    const bub = bubbleBox.current;
    if (bub) {
      taken.push({ x: bub.left, y: bub.top, w: bub.width, h: bub.height });
      ours.push({ x: bub.left, y: bub.top, w: bub.width, h: bub.height });
    }
    const c = get().cursor;
    taken.push({ x: c.x - 120, y: c.y - 90, w: 240, h: 180 });
    const b = busyRef.current;
    const busy = b && b.monitor === monitor.current?.id && Date.now() - b.at < 60_000 ? b : null;
    const spot = sheetPlace({ w, h }, taken, window.innerWidth, window.innerHeight, marksBox(get().marks), { w, h }, busy);
    return keepClear({ ...spot, w, h }, ours, window.innerWidth);
  };
  placeRef.current = placeVisual;
  const thinking = o.state === 'thinking';
  useEffect(() => {
    if (!thinking) return;
    const m = monitor.current;
    if (!m) return;
    void ipc.screenDetail(m.x, m.y, m.w, m.h).then(
      (d) => {
                                                                                               
                                                     
        const k = m.scale || window.devicePixelRatio || 1;
        const f = d.front;
        const front = f ? { x: (f[0] - m.x) / k, y: (f[1] - m.y) / k, w: f[2] / k, h: f[3] / k } : null;
        busyRef.current = { cols: d.cols, rows: d.rows, cells: d.cells, front, monitor: m.id, at: Date.now() };
      },
      () => {},
    );
  }, [thinking]);

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
                                                                                                
                                                                                   
  useLayoutEffect(() => {
    veil.check({ w: size.w, h: size.h, dpr: window.devicePixelRatio });
  }, [size.w, size.h, monKey, veil]);

                                     
  useEffect(() => {
    let stop = () => {};
    void (async () => {
      await settings.start();
      const apply = (s: any) => {
        applyTheme(s?.theme ?? s?.appearance?.theme ?? 'system');
        applyCompanion(s?.companion?.color ?? '#7c9cff');
        const c = s?.companion ?? {};
        setNotchTrace(!!s?.diagnostics?.notchTrace);
        setLayoutTrace(!!s?.diagnostics?.layoutTrace);
        highlightOn.current = c.highlightWhileTalking !== false;
        set({ docked: !!c.docked || c.followCursor === false });
        const enabled = c.shakeToDetach !== false;
        const sensitivity = typeof c.shakeSensitivity === 'number' ? c.shakeSensitivity : 0.5;
        setShakePrefs((p) => (p.enabled === enabled && p.sensitivity === sensitivity ? p : { enabled, sensitivity }));
        shake.current.configure(configFor(sensitivity));
                                                                                               
                                                                  
        const spots = readSpots(s?.notch?.positions);
        setNotchSpots((p) => (JSON.stringify(p) === JSON.stringify(spots) ? p : spots));
      };
      apply(settings.get());
      stop = settings.onChange(apply);
                                                                                  
                                                                                                   
      void ipc.logNote('overlay', `page cross-origin isolated: ${globalThis.crossOriginIsolated === true}; ${navigator.hardwareConcurrency ?? 0} logical cores`).catch(() => {});
      void warmUp();
    })();
    return () => stop();
  }, []);

                            
  useEffect(() => {
    const offs = [
      on('state', (s, detail) => {
                                                                                               
                                                                                                  
                                                                                          
        if (s === 'speaking' && hush.refuses('speech')) {
          stopSpeaking();
          turnLine?.t.held('speech');
          return;
        }
        set({ state: s, detail: detail ?? '' });
        if (s === 'error' && detail) set({ error: detail });
                                                                                              
                                                                     
        if (s === 'idle' && detail) {
          set({ quietLine: detail });
          window.setTimeout(() => {
            if (get().quietLine === detail) set({ quietLine: '' });
          }, 6000);
        } else if (s === 'listening' || s === 'thinking') set({ quietLine: '' });
                                                                                   
        if (s === 'thinking' && detail === 'Thinking') timelineMark('sent');
        if (s === 'speaking') {
          timelineMark('speech');
          if (turnLine && detail?.startsWith('Voice fell back')) turnLine.t.fallback = detail.slice(0, 160);
        }
        if (s === 'speaking' && !spoke.current) {
                                                                                        
          spoke.current = true;
          sounds.play('receive');
        }
                                                                                              
                                                                                                
                                                             
        if ((s === 'idle' || s === 'error') && !get().question && hasInterim(get().interim)) {
          notchTrace(`interim dropped with no transcript: ${interimText(get().interim).slice(0, 48)}`);
          set({ interim: noInterim });
        }
        turnBusy.current = s !== 'idle';
        pushBusy();
      }),
                                                                                              
                                                                                              
                                                                                                
                                                                                                 
      on('interim', (e) => {
        const before = get().interim;
        const after = applyInterim(before, e);
        if (after === before) return;
        if (e.kind === 'stopped' && e.reason) notchTrace(`interim stopped: ${e.reason}`);
                                                                                              
                                                                           
        set({ interim: after, anchor: get().anchor ?? (hasInterim(after) ? bubbleAnchor() : null) });
      }),
      on('question', (q) => {
                                                                                                
                                                                                               
                                                                                   
        pacer.current?.flush();
        misses.current = [];
                                                               
        hush.clear();
        guardSound(0);
        timelineMark('heard');
        set({ question: q, interim: noInterim, anchor: get().anchor ?? bubbleAnchor() });
                                                                                          
                                                                                              
        stopReplay.current?.();
        stopReplay.current = null;
        if (get().replaying) set({ replaying: '' });
        recorder.current = settings.read('lessons.save', false) ? new Recorder() : null;
        recApp.current = frontApp.current;
      }),
      on('partial', (t) => {
        if (hush.refuses('words')) return;
        if (t.trim()) timelineMark('token');
                                                                       
        appendAnswer(t);
      }),
                                                                                           
                                                                                                 
      on('ink', (mark) => {
        if (hush.refuses(mark.kind === 'clear' ? 'clear' : 'mark')) {
          turnLine?.t.held('mark');
          return;
        }
                                                                                                   
                                                                                               
                          
        if ((mark.kind === 'clear' && !keepVisual.current) || mark.kind === 'sheet') {
          const why = mark.kind === 'clear' ? 'a clear mark (Escape, Clear, Close or a new question)' : 'a card opened';
          sceneHost.current?.dispose(why);
          chartHost.current?.dispose(why);
        }
        paced().push(mark as Mark);
      }),
                                                                                             
                                                       
      on('scene', (e) => {
        const host = sceneHost.current;
        if (!host) return;
        if (e.kind === 'start') {
          if (hush.refuses('mark')) {
            turnLine?.t.held('mark');
            return;
          }
          chartHost.current?.dispose('a 3D scene started');
          sceneAsked.current = get().question;
          const box = sceneSpot();
          timelineMark('card');
          notchTrace(`scene ${e.id} placed at ${Math.round(box.x)},${Math.round(box.y)} size ${box.w}x${box.h}`);
          void ipc.logNote('scene', `placed at ${Math.round(box.x)},${Math.round(box.y)} size ${box.w}x${box.h}`).catch(() => {});
                                                                                             
                                                                         
          host.start(e.id, box, cardDark() ? 'dark' : 'light');
        } else if (e.kind === 'chunk') {
          if (!hush.refuses('mark')) host.push(e.id, e.text);
        } else {
          host.end(e.id);
        }
      }),
                                                                                      
                                                                                               
      on('chart', (e) => {
        const host = chartHost.current;
        if (!host || e.kind !== 'show') return;
        if (hush.refuses('mark')) {
          turnLine?.t.held('mark');
          return;
        }
        sceneHost.current?.dispose('a chart card opened');
        void host.show(e.id, e.spec, placeVisual, cardDark() ? 'dark' : 'paper').then((ok) => ok && timelineMark('card'));
      }),
      on('caption', (line) => {
        if (hush.refuses('words')) return;
        set({ caption: line });
        recorder.current?.line(line);
        turnLine?.t.caption(line);
      }),
      on('level', (v) => set({ level: v })),
      on('timings', (t) => set({ timings: t })),
      on('action', (a) => set({ actions: [...get().actions, a] })),
                                                                                                  
                                                                    
      on('thread', (e) => {
        if (!e.resumed) return;
        set({ threadId: e.id, threadNote: e.summary ? `Continuing: ${e.summary}` : 'Continuing an earlier chat' });
        void history
          .list(80)
          .then((turns) => {
            if (get().threadId !== e.id) return;
            const q = get().question;
            const past = turns
              .filter((t) => t.threadId === e.id && t.question && t.question !== q)
              .sort((a, b) => a.at - b.at)
              .slice(-8)
              .map((t) => ({ question: t.question, answer: t.answer ?? '', error: t.error ?? '', model: t.model ?? '', provider: t.provider ?? '', truncated: t.truncated === true, ...(t.visual ? { visual: t.visual } : {}) }));
            set({ thread: past });
          })
          .catch(() => {});
      }),
      on('done', (r) => {
        timelineMark('end');
        timelineEnd(r.error ? 'error' : 'done', r.timings);
                                                                                           
                                                                                         
        if (hush.finish().endsChat) return;
                                                                                              
                                                                                                   
        const was = get().threadId;
        if (r.threadId && was && r.threadId !== was) set({ thread: [], threadNote: '' });
        if (r.threadId) set({ threadId: r.threadId });
                                                                                                 
                                                                                                 
                                                            
                                                                                    
        if (r.moved?.reason === 'signed out' && r.routeNote) popup({ title: 'A plan is signed out', description: r.routeNote, tone: 'attention', duration: 0, action: { label: 'Open Models', onClick: () => void ipc.panelOpen('models').catch(() => {}) } });
                                                                                            
        set({ streaming: false, provider: r.provider, model: r.model, timings: r.timings, error: r.error ?? '', followUps: r.error ? [] : pickFollowUps(r), truncated: !r.error && r.truncated === true, visual: r.visual ?? null });
                                                                                                
                                                                                                
                                                                                        
        const drew = r.visual ?? [...get().thread].reverse().find((x) => x.visual)?.visual;
        if (!r.error) noteLastAnswer({ question: get().question, answer: r.answer, model: r.model, provider: r.provider, truncated: r.truncated === true, ...(drew ? { visual: drew } : {}) });
                                                                                         
                                                                                               
                                                                                               
                                         
          
                                                                                                   
                                                                                                 
                                                                                                  
                                                  
        const rec = recorder.current;
        const question = get().question;
        const app = recApp.current;
        paced().whenIdle(() => {
          if (recorder.current === rec) recorder.current = null;
          if (rec && !r.error && rec.count > 0) {
            const { marks, narration, durationMs } = rec.finish();
            if (rec.dropped) notchTrace(`lesson cut at the ceiling: ${rec.dropped} dropped`);
            const screen = { w: window.innerWidth, h: window.innerHeight, scale: monitor.current?.scale ?? 1 };
            void ipc
              .lessonSave(lessonTitle(question), app.process, app.title, screen, durationMs, marks, narration)
              .then((meta) => {
                set({ lessonSaved: meta });
                void refreshLessons();
              })
              .catch((e) => notchTrace(`lesson not saved: ${String((e as Error)?.message ?? e)}`));
          }
        });
                                                                                            
                                                                                             
                                                                                               
        if (r.error) return;
        const wanted = r.directives.filter((d) => d.type === 'point' || d.type === 'box');
        if (!wanted.length) return;
        paced().whenIdle(() => window.setTimeout(() => {
                                                                                                  
                                                                                                
          if (get().question !== question) return;
          const got = get().marks.filter((m) => m.kind !== 'clear').length;
          if (got >= wanted.length) return;
          const missing = wanted.length - got;
          const label = wanted.length === 1 ? (wanted[0] as { label: string }).label?.trim().slice(0, 48) : '';
          const line =
            wanted.length === 1
              ? `I could not find ${label ? `"${label}"` : 'that'} on your screen, so nothing is marked.`
              : `I could not find ${missing} of the ${wanted.length} things I meant to point at, so ${missing === wanted.length ? 'nothing is' : 'they are not'} marked.`;
          notchTrace(`point miss: ${missing} of ${wanted.length}`);
          set({ pointMiss: line, pointMissStrip: true });
          window.setTimeout(() => {
            if (get().pointMiss === line) set({ pointMissStrip: false });
          }, 8000);
        }, 250));
      }),
    ];
    return () => {
      offs.forEach((f) => f());
      pacer.current?.flush();
    };
  }, []);

                                                                       
  const addMark = useCallback((m: Mark) => {
    if (m.kind === 'clear') {
      set({ marks: [] });
      return;
    }
    if (m.kind === 'miss') {
      misses.current.push({ what: m.what, label: m.label });
      const n = misses.current.length;
      const first = misses.current[0];
      const label = first.label?.trim().slice(0, 48);
                                                                                         
                                                                                             
                                                            
      const onSheet = SHEET_KINDS.has((first.what || '').split(' ')[0]);
      const line =
        n === 1
          ? onSheet
            ? `I could not draw the ${first.what}${label ? ` for "${label}"` : ''}, so it is left out.`
            : `I could not place the ${first.what || 'mark'}${label ? ` for "${label}"` : ''} on your screen, so it is not drawn.`
          : `I could not place ${n} of the marks I meant to draw, so they are missing.`;
      notchTrace(`mark miss: ${first.what} ${n}`);
      set({ pointMiss: line, pointMissStrip: true });
      window.setTimeout(() => {
        if (get().pointMiss === line) set({ pointMissStrip: false });
      }, 8000);
      return;
    }
    if (m.kind === 'sheetClose') {
                                                                                                 
                                                                                                  
                                                                                               
      const all = get().marks;
      const si = all.findIndex((x) => x.kind === 'sheet');
      const open = si >= 0 ? (all[si] as Extract<Mark, { kind: 'sheet' }>) : null;
      if (open && !open.closed) set({ marks: all.map((x, i) => (i === si ? { ...open, closed: true } : x)) });
      return;
    }
    if (!SHEET_KINDS.has(m.kind) && m.kind !== 'sheet' && typeof m.monitor === 'number') {
      const here = pinnedTo.current ?? monitor.current?.id;
      if (!onThisMonitor(m.monitor, here)) {
        if (pinnedTo.current === null) {
                                                                                               
                                                                                                
                                                                                           
                                                                                               
                                                                                   
          pinnedTo.current = m.monitor;
          void ipc.overlayPinMonitor(m.monitor).catch(() => {
            pinnedTo.current = null;
          });
        } else {
                                                                             
          addMarkRef.current({ kind: 'miss', id: `local${Date.now()}`, what: `${m.kind} on another screen`, label: 'label' in m ? m.label : '' });
          return;
        }
      }
    }
                                                                                    
    const placeCard = (sheet: Extract<Mark, { kind: 'sheet' }>, kept: Mark[], items: Mark[]) => {
      const taken = kept.map(markBox).filter((b): b is Box => !!b);
                                                                                     
        
                                                                                               
                                                                                               
                                                                                            
                                                                                              
                                                                                                
                                                       
        
                                                                                             
                                                                                             
                                                                                              
                                                   
      const mine = notchRect.current;
      if (mine) taken.push({ x: mine.left, y: mine.top, w: mine.width, h: mine.height });
                                                                                      
      const ours: Box[] = [];
                                                                                                  
                                                                                                                 
      if (mine && peekRef.current) {
        const col = { x: mine.left - 16, y: 0, w: mine.width + 32, h: Math.round(window.innerHeight * 0.75) };
        taken.push(col);
        ours.push(col);
      }
                                                                                                            



      const bub = bubbleBox.current;
      if (bub) {
        taken.push({ x: bub.left, y: bub.top, w: bub.width, h: bub.height });
        ours.push({ x: bub.left, y: bub.top, w: bub.width, h: bub.height });
      }
      const c = get().cursor;
      taken.push({ x: c.x - 120, y: c.y - 90, w: 240, h: 180 });
      const subject = marksBox(kept);
                                                                                                                                                                                                                                 






      const known = cardSize({ ...sheet, avoid: ours } as Mark, items, window.innerWidth, window.innerHeight);
      const room = known ?? (sheet.layout === 'auto' ? { w: 420, h: Math.min(560, Math.round(window.innerHeight * 0.6)) } : undefined);
                                                                                           
      const b = busyRef.current;
      const busy = b && b.monitor === monitor.current?.id && Date.now() - b.at < 60_000 ? b : null;
      const spot = sheetPlace(sheet, taken, window.innerWidth, window.innerHeight, subject, room, busy);
                                                                                       
                                                                                               
                                                                                                   
                                                                                        
      const box = keepClear(known ? { ...spot, w: Math.min(spot.w, known.w) } : spot, ours, window.innerWidth);
      const f = busy?.front;
                                                                                                   
      const why = `subject ${subject ? `${Math.round(subject.x)},${Math.round(subject.y)}` : 'none'}; screen detail ${busy ? `${Date.now() - busy.at} ms old` : 'none'}; window in front ${f ? `${Math.round(f.x)},${Math.round(f.y)} ${Math.round(f.w)}x${Math.round(f.h)}` : 'none'}`;
      return { box, avoid: ours, why, known };
    };
                                                              
    const queuedForCard = () => {
      const waiting = pacer.current?.peek() ?? [];
      const next = waiting.findIndex((x) => x.kind === 'sheet');
      return next < 0 ? waiting : waiting.slice(0, next);
    };
    if (m.kind === 'sheet') {
                                                                                               
                                                                                                 
                                                                             
      const kept = get().marks.filter((x) => x.kind !== 'sheet' && !SHEET_KINDS.has(x.kind));
      const at = placeCard(m, kept, queuedForCard());
      const placed = { ...m, box: at.box, avoid: at.avoid };
      timelineMark('card');
      turnLine?.t.ink(performance.now());
      void ipc.logNote('card', `placed at ${Math.round(at.box.x)},${Math.round(at.box.y)} size ${Math.round(at.box.w)}x${Math.round(at.box.h)}; ${at.why}`).catch(() => {});
      recorder.current?.mark(m);
      set({ marks: [...kept, placed].slice(-60) });
      return;
    }
    if (SHEET_KINDS.has(m.kind) && !get().marks.some((x) => x.kind === 'sheet')) {
                                                                                 
      addMarkRef.current({ kind: 'miss', id: `local${Date.now()}`, what: `${m.kind} with no sheet to draw it on`, label: '' });
      return;
    }
    if ((m.kind === 'graph' && (m.points?.length ?? 0) < 2) || (m.kind === 'timeline' && (m.events?.length ?? 0) < 2)) {
                                                                                          
      addMarkRef.current({ kind: 'miss', id: `local${Date.now()}`, what: `${m.kind} with fewer than two ${m.kind === 'graph' ? 'points' : 'events'}`, label: m.title ?? '' });
      return;
    }
                                                                                                           
                                                                                            
                                                                                                                  
                                                                                                
                                                       
    recorder.current?.mark(m);
    turnLine?.t.ink(performance.now());
    set({ marks: [...get().marks, m].slice(-60) });
  }, []);
  const addMarkRef = useRef<(m: Mark) => void>(() => {});
  addMarkRef.current = addMark;
                                                                                             
  const escRef = useRef<(from: 'hook' | 'peek', over?: boolean) => void>(() => {});
  const lastEsc = useRef(-Infinity);
                                                                                               
                                                                                                    
  const pacer = useRef<Pacer<Mark> | null>(null);
  const paced = () => {
    if (pacer.current) return pacer.current;
    const p = new Pacer<Mark>(
      (m) => addMarkRef.current(m),
      () => performance.now(),
      (fn, ms) => window.setTimeout(fn, ms),
      (t) => window.clearTimeout(t as number),
    );
                                                                                           
    p.onChange = () => set({ upcoming: p.peek() });
                                                                                           
                                                                                     
    p.onFirstBox = (r) => {
      timelineMark('box');
      void ipc
        .logNote('card', `first box ${r.ms} ms after the card opened, let go by ${r.why === 'free' ? 'nothing (not held)' : r.why === 'closed' ? 'its close' : r.why === 'hold' ? `the ${HOLD_MS} ms limit` : 'the card going quiet'}; closed ${r.closedMs == null ? 'not yet' : `at ${r.closedMs} ms`}; last mark at ${r.lastMs} ms`)
        .catch(() => {});
    };
    pacer.current = p;
    return p;
  };
                                                                                                
  const pinnedTo = useRef<number | null>(null);

                                                               
  useEffect(() => {
    if (o.state !== 'speaking') return;
    let raf = 0;
    const tick = () => {
      set({ level: outputLevel() });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      set({ level: 0 });
    };
  }, [o.state]);

                                                                                                   
                                                                                                  
                                                                            
  const confirmGateRef = useRef(confirmGate<ConfirmRequest>((card) => set({ confirm: card })));
  const [confirmArmed, setConfirmArmed] = useState(true);
  useEffect(() => {
    const gate = confirmGateRef.current;
    setConfirmer((req) => gate.request(req));
    return () => {
      setConfirmer(null);
      gate.cancelAll();
    };
  }, []);
  useEffect(() => {
    const c = o.confirm;
    if (!c?.danger) {
      setConfirmArmed(true);
      return;
    }
    setConfirmArmed(false);
    const t = window.setTimeout(() => setConfirmArmed(true), Math.max(0, CONFIRM_ARM_MS - (Date.now() - c.shownAt)) + 20);
    return () => window.clearTimeout(t);
  }, [o.confirm?.id]);

  const answerConfirm = useCallback((yes: boolean) => {
    confirmGateRef.current.answer(get().confirm?.id, yes);
  }, []);

                                                                                           
  useEffect(() => {
    let detach: (() => void) | null = null;
    let gone = false;
    void routines
      .attach()
      .then((d) => {
        if (gone) d();
        else detach = d;
      })
      .catch((e) => {
                                                                                               
                                                                                             
                              
        void ipc.errorLogAdd('routines', 'Routines are not armed in the overlay, so none of them will run until Wren is restarted.', String((e as Error)?.message ?? e)).catch(() => {});
      });
    return () => {
      gone = true;
      detach?.();
    };
  }, []);

                                                                  
  const dock = useCallback((docked: boolean) => {
    set({ docked });
    void settings.set({ companion: docked ? { docked: true } : { docked: false, followCursor: true } }).catch(() => {});
  }, []);

  const changeShake = useCallback((patch: Partial<ShakePrefs>) => {
    const companion: Record<string, unknown> = {};
    if (patch.enabled !== undefined) companion.shakeToDetach = patch.enabled;
    if (patch.sensitivity !== undefined) companion.shakeSensitivity = patch.sensitivity;
    void settings.set({ companion }).catch(() => {});
  }, []);

                                                                                              
                                                                                        
  const openPeek = useCallback((open: boolean, latch = false) => {
    notchTrace(`openPeek ${open} latch=${latch}`);
    window.clearTimeout(hoverTimer.current);
    window.clearTimeout(leaveTimer.current);
    hoverTimer.current = 0;
    leaveTimer.current = 0;
    leaveIntent.current.inside();
                                                                                               
                                                                                             
                                                   
    if (open) warmForQuestion('typed');
    setPeek(open);
    setLatched(open && latch);
    latchedRef.current = open && latch;
    if (!open) held.current = false;
                                                                                               
                                                                                                 
                                                                                           
    if (!open && get().notice) set({ notice: '' });
  }, []);

                                                                     
    
                                                                                                  
                                                                                                 
                                                                                               
                                                                                                   
                                                       
  const dismissNotice = useCallback(() => {
    notchTrace('notice dismissed');
    noticeHeld = null;
    set({ notice: '', heldLine: '' });
  }, []);

                                                                                               
                           
  useEffect(() => {
    if (!wanted) return;
    const t = window.setTimeout(() => {
      setWanted(0);
                                                                                               
                                                                                               
      setWantedPage(null);
    }, 400);
    return () => window.clearTimeout(t);
  }, [wanted]);

                                                                                             
    
                                                                                                
                                                                                                
                                                                                         
                                                                                            
                                 
  const cardMarks = o.marks.filter(isCardMark).length;
  useEffect(() => {
    if (!cardMarks) return;
    const t = window.setTimeout(() => {
      notchTrace('card cleared: five minutes with nothing touching it');
      clearInk();
    }, 5 * 60 * 1000);
    return () => window.clearTimeout(t);
  }, [cardMarks, o.marks]);

                                                                                                                                                                                                            






  useEffect(() => {
    if (peek && o.heldLine) set({ notice: o.heldLine, heldLine: '' });
  }, [peek, o.heldLine]);

                                                                                             
                                                                                              
                                                                                              
                                                                                              
                                       
  useEffect(() => {
    const c = get().cursor;
    setOverPanelAt(c.x, c.y);
  }, [peek, notchTick, setOverPanelAt]);

  const hold = useCallback((on: boolean) => {
    held.current = on;
    if (on) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = 0;
    }
  }, []);

                                                                                                   
                                                                         
  const monKeyRef = useRef('');
  monKeyRef.current = monKey;
                                                                                                
                                                                                              
                                                             
  useEffect(() => {
    const refit = () => {
      const kept = loadSpot(monKeyRef.current, spotStore());
      sceneHost.current?.refit(kept);
      chartHost.current?.refit(kept);
    };
    refit();
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  }, [monKey]);
  const onNotchDrag = useCallback((on: boolean) => {
    notchDragging.current = on;
    setDragBand(on);
    if (on) {
                                                                                              
      window.clearTimeout(hoverTimer.current);
      window.clearTimeout(leaveTimer.current);
      hoverTimer.current = 0;
      leaveTimer.current = 0;
    }
  }, []);
  const placeNotchHere = useCallback((x: number | null) => {
    const key = monKeyRef.current;
                                                                                              
    const frac = notchFraction(x, window.innerWidth);
    notchTrace(`notch placed: ${frac ?? 'middle'} on ${key || 'an unknown monitor'}`);
    if (!key) return;
    setNotchSpots((p) => {
      const n = { ...p };
      if (frac == null) delete n[key];
      else n[key] = frac;
      return n;
    });
                                                                                                
                                                                                            
                                                                               
    void settings.set({ notch: { positions: { [key]: frac } } }).catch(() => {});
  }, []);
  const notchCentreX = monKey && notchSpots[monKey] != null ? notchSpots[monKey] * size.w : null;

                                                                                                 
                                                                                                 
  const onBubbleDrag = useCallback((on: boolean) => {
    bubbleDragging.current = on;
    setBubbleDragBand(on ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : null);
  }, []);
  const placeBubble = useCallback((p: { left: number; top: number } | null) => {
    const key = monKeyRef.current || 'here';
    notchTrace(`bubble ${p ? `placed at ${Math.round(p.left)},${Math.round(p.top)}` : 'back by the cursor'}`);
    setBubbleSpots((s) => {
      const n = { ...s };
      if (p) n[key] = p;
      else delete n[key];
      return n;
    });
  }, []);

                                                                                              
  const refreshNotchRect = useCallback(() => {
    notchRect.current = notchEl.current?.getBoundingClientRect() ?? null;
    setNotchTick((n) => n + 1);
  }, []);

  const onNotchElement = useCallback(
    (el: HTMLDivElement | null) => {
      notchEl.current = el;
      refreshNotchRect();
    },
    [refreshNotchRect],
  );

  useEffect(refreshNotchRect, [peek, o.home, size.w, refreshNotchRect]);

                                                                                                
  const onCursor = useCallback(
    (x: number, y: number, buttons: number) => {
      set({ cursor: { x, y } });
                                                                                                
                                                                                           
                                                                                             
      const s = stroke.current;
      if (s && s.feed(x, y, buttons)) setHl({ d: s.path(), fading: false });
                                                                                            
                                                                                               
                                                   
      if (notchDragging.current || bubbleDragging.current || visualDragging.current) return;
      const { open, inside } = setOverPanelAt(x, y);
      if (open) {
        if (inside) {
          leaveIntent.current.inside();
          if (leaveTimer.current) {
            window.clearTimeout(leaveTimer.current);
            leaveTimer.current = 0;
          }
        } else if (latchedRef.current && buttons & 1) {
                                                                                            
                                                             
          notchTrace(`press outside a latched peek at ${Math.round(x)},${Math.round(y)}: dismissed`);
          openPeek(false);
        } else if (!held.current) {
                                                                                          
                                                                                              
                                                                                         
                                                                                                 
                                                                                            
          const r = notchRect.current;
          if (r) {
            const box = { left: r.left - PEEK_MARGIN, top: r.top - 2, right: r.right + PEEK_MARGIN, bottom: r.bottom + PEEK_MARGIN };
            const now = performance.now();
            const due = leaveIntent.current.outside({ x, y }, now, box);
            window.clearTimeout(leaveTimer.current);
            const fold = () => {
              leaveTimer.current = 0;
              if (held.current || !peekRef.current) return;
              const t = performance.now();
              if (!leaveIntent.current.due(t)) return;
              notchTrace(`pointer left the peek: folded to the sliver ${Math.round(t - (due - FOLD_MS))} ms after its last move out`);
              openPeek(false);
            };
            leaveTimer.current = window.setTimeout(fold, Math.max(0, due - now) + 1);
          }
        }
      } else if (inside) {
                                                                                                  
                                                                                              
        const carrying = (buttons & 1) !== 0;
                                                                                                 
                                                                                             
        if (carrying && hoverTimer.current) {
          window.clearTimeout(hoverTimer.current);
          hoverTimer.current = 0;
        }
        if (!carrying && !hoverTimer.current) {
                                                                                              
                                                                                                  
                                                                               
          window.clearTimeout(warmTimer.current);
          warmTimer.current = window.setTimeout(() => {
            warmTimer.current = 0;
            warmSessions.current();
          }, WARM_MS);
          hoverTimer.current = window.setTimeout(() => {
            hoverTimer.current = 0;
                                                                                               
                                                                                                           
            warmForQuestion('typed');
            setPeek(true);
          }, HOVER_MS);
        }
        if (!carrying && !armTimer.current && !notchArmedRef.current) {
          armTimer.current = window.setTimeout(() => {
            armTimer.current = 0;
            notchArmedRef.current = true;
            setNotchArmed(true);
          }, ARM_MS);
        }
      } else {
        if (hoverTimer.current) {
          window.clearTimeout(hoverTimer.current);
          hoverTimer.current = 0;
        }
        if (warmTimer.current) {
          window.clearTimeout(warmTimer.current);
          warmTimer.current = 0;
        }
        if (armTimer.current) {
          window.clearTimeout(armTimer.current);
          armTimer.current = 0;
        }
        if (notchArmedRef.current) {
          notchArmedRef.current = false;
          setNotchArmed(false);
        }
      }
                                                                                                                                                         




      if (pttOwner.current) shake.current.reset();
      else if (shakePrefs.enabled && !get().docked && shake.current.feed(x, y, performance.now(), buttons)) dock(true);
    },
    [shakePrefs.enabled, dock, openPeek],
  );
  const onCursorRef = useRef(onCursor);
  onCursorRef.current = onCursor;

                                                                                                
                                                                                              
                                                                                              
                                                                                                
  const pttOwner = useRef<'hook' | 'page' | null>(null);
  const ptt = useMemo(
    () => ({
      down(source: 'hook' | 'page'): boolean {
        if (pttOwner.current) return false;
        pttOwner.current = source;
                                                                                                     
        timelineEnd('superseded');
                                                                                             
                                                                                                   
                                                                       
        const wasNotch = get().turnFrom === 'notch';
        resetTurn();
        spoke.current = false;
        set({ anchor: get().anchor ?? bubbleAnchor() });
                                                                          
        if (peekRef.current && (source === 'page' || (wasNotch && get().thread.length > 0))) set({ turnFrom: 'notch' });
        clearHighlight(false);
                                                                         
        if (highlightOn.current) stroke.current = new Pen();
        sounds.play('open');
        void beginListening().catch(() => {});
        return true;
      },
      up(source: 'hook' | 'page') {
        if (pttOwner.current !== source) return;
        pttOwner.current = null;
                                                                                    
        const marked: MarkedRegion | null = stroke.current?.meaningful() ? markedRegion(stroke.current.merged(), monitor.current) : null;
        clearHighlight(true);
                                                                                               
                                                                                                  
        set({ interim: settleInterim(get().interim) });
        if (!isListening()) return;
        sounds.play('send');
                                                                                      
                                                            
        const input: TurnInput & { marked?: MarkedRegion } = { kind: 'voice' };
        if (marked) input.marked = marked;
        timelineBegin('voice');
        void runTurn(input).catch(() => {});
      },
      cancel(source: 'hook' | 'page') {
        if (pttOwner.current !== source) return;
        pttOwner.current = null;
        clearHighlight(false);
        cancelListening();
                                               
        resetTurn({ stay: true });
      },
    }),
    [clearHighlight],
  );
  const pttRef = useRef(ptt);
  pttRef.current = ptt;

                                                                                               
                                                                                            
                                                                                           
                                                                                            
                                                   
  const askHasText = useRef(false);
  useEffect(() => {
    if (!kbHeld) return;
    const chord = normalizeChord((settings.read('hotkeys.talk', ['ctrl', 'alt']) as string[]).map((k) => String(k).toLowerCase()));
    const minHold = Number(settings.read('hotkeys.minHoldMs', 300)) || 300;
    if (!chord.length) return;
    const down = new Set<string>();
    let holding = false;
    let at = 0;
    const release = () => {
      down.clear();
      if (!holding) return;
      holding = false;
      if (performance.now() - at >= minHold) pttRef.current.up('page');
      else pttRef.current.cancel('page');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = keyName(e);
      if (!k || !chord.includes(k)) return;
      if (k === 'alt' || k === 'win') e.preventDefault();
      if (e.repeat) return;
      down.add(k);
      if (holding || !chord.every((c) => down.has(c))) return;
      if (askHasText.current) {
        notchTrace('chord ignored: the ask box has text');
        return;
      }
      at = performance.now();
      holding = pttRef.current.down('page');
      notchTrace(holding ? 'chord down (page)' : 'chord down (page) ignored: the hook owns the turn');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = keyName(e);
      if (!k) return;
      if (k === 'alt' || k === 'win') e.preventDefault();
      if (chord.includes(k) && holding) {
        notchTrace('chord up (page)');
        release();
        return;
      }
      down.delete(k);
    };
    const onBlur = () => {
      if (holding) notchTrace('blur mid-hold (page): released');
      release();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
                                                                                
      if (holding) notchTrace('keyboard released mid-hold (page): released');
      release();
    };
  }, [kbHeld]);

                                                 
  useEffect(() => {
    const stops: Array<() => void> = [];
    void (async () => {
      stops.push(
        await listen<string>('ptt', (e) => {
          const phase = e.payload;
          if (phase === 'down') pttRef.current.down('hook');
          else if (phase === 'up') pttRef.current.up('hook');
          else pttRef.current.cancel('hook');
        }),
      );
      stops.push(
        await listen<string>('dictate', (e) => {
                                                                                            
                                                                                             
                                                                                             
                                                                       
          if (e.payload !== 'toggle' && dictation.isHandsFree()) return;
          if (e.payload === 'down') {
            set({ dictating: 'listening' });
            void dictation.begin();
          } else if (e.payload === 'up') {
            set({ dictating: 'working' });
            void dictation.finish().then((r) => {
              set({ dictating: 'idle' });
              if (!r.ok && r.error) popup({ title: r.error, tone: 'attention' });
            });
          } else if (e.payload === 'toggle') {
                                                                                            
                                                                                            
                                                                                        
            const starting = !dictation.isHandsFree();
            set({ dictating: starting ? 'listening' : 'working' });
            void dictation.toggle().then((r) => {
              if (r === null) {
                                                                                       
                if (!dictation.isHandsFree()) set({ dictating: 'idle' });
                return;
              }
              set({ dictating: 'idle' });
              if (!r.ok && r.error) popup({ title: r.error, tone: 'attention' });
            });
          } else {
            dictation.cancel();
            set({ dictating: 'idle' });
          }
        }),
      );
                                                                                               
                                                                                                                
                                                                                                 
                                                                 
      escRef.current = (from, over = true) => {
                                                                                              
                                                                
        const t = performance.now();
        if (t - lastEsc.current < 400) return;
                                                                                      
                                                                                                 
                                                                                                   
                                                                                                 
                                                                                                
        const sb = sceneHost.current?.box;
        const at = get().cursor;
        if (from === 'hook' && sb && sceneHost.current?.whole() && at.x >= sb.x && at.x <= sb.x + sb.w && at.y >= sb.y && at.y <= sb.y + sb.h) {
          lastEsc.current = t;
          notchTrace('esc on the 3D model: the model is closed, a turn in flight goes on');
          sceneHost.current?.dispose('Escape with the pointer on it');
          return;
        }
                                                                                              
                                                                                          
        const o = get();
        const inFlight = o.streaming || o.state === 'thinking' || o.state === 'listening' || hasInterim(o.interim);
                                                                                               
                                                                                                  
                                                           
                                                                                                 
                                                                                              
                                                                                              
                                                                                            
                                   
        const looping = loops.state();
        const running = inFlight || o.state === 'speaking' || outputLevel() >= AUDIO_FLOOR || !!looping.guide || !!looping.watch || !!looping.plan || !!o.replaying;
        const plan = escapePlan({ from, over, focused: document.hasFocus(), running });
        if (plan === 'ignore') {
          notchTrace('esc ignored: aimed at another app, nothing of Wren running');
          return;
        }
        lastEsc.current = t;
        if (plan === 'stop') {
          notchTrace('esc aimed at another app: the turn is stopped, the screen is kept');
                                                                        
          stopReplay.current?.();
          stopReplay.current = null;
          if (o.replaying) set({ replaying: '' });
          stopTurnHere(false);
          cancel({ keepInk: true });
          endGuide();
          void watch.cancel();
          resetTurn({ stay: true, keepMarks: true });
          confirmGateRef.current.cancelAll();
          return;
        }
                                                              
        stopReplay.current?.();
        stopReplay.current = null;
        if (get().replaying || get().lessonNote) set({ replaying: '', lessonNote: '', lessonNoteId: '' });
        openPeek(false);
        clearHighlight(false);
        stopTurnHere(!inFlight);
                                                                                               
                                                                                            
                                                                               
        const keepModel = inFlight && !!sceneHost.current?.whole();
        cancel(keepModel ? { keepInk: true } : undefined);
        endGuide();
        void watch.cancel();
                                                                                                
                                                                             
        resetTurn({ stay: true, keepMarks: keepModel });
        if (!inFlight) endChat();
                                                                                  
        confirmGateRef.current.cancelAll();
      };
      stops.push(
        await listen<{ over?: boolean } | null>('esc', (e) => {
          notchTrace('esc');
                                                                                         
          escRef.current('hook', e.payload?.over !== false);
        }),
      );
      stops.push(
        await listen<{ x: number; y: number; buttons?: number }>('overlay:cursor', (e) => {
          onCursorRef.current(e.payload.x, e.payload.y, e.payload.buttons ?? 0);
        }),
      );
                                                                                                
                                                                    
                                                                                             
                                                             
      stops.push(
        await listen('overlay:hop', () => {
          void veil
            .hide()
            .then(() => ipc.overlayHopReady())
            .catch(() => {});
        }),
      );
                                                                                             
                                                                                             
                                                                                   
      stops.push(
        await listen('sessions:changed', () => {
          sessions.invalidate();
          warmSessions.current();
        }),
      );
                                                                                             
                                                                             
      stops.push(
        await listen<{ provider?: string }>('plan:signed-in', (e) => {
          const id = e.payload?.provider;
          if (id === 'claude-plan' || id === 'chatgpt-plan') endCooling(id, SIGNED_OUT_WHY);
        }),
      );
                                                                                                
                                                                                               
                                                                                                  
      stops.push(
        await listen('overlay:regions-dropped', () => {
          sceneHost.current?.cancelDrag();
          chartHost.current?.cancelDrag();
          visualDragging.current = false;
                                                                                      
          window.dispatchEvent(new Event(CARD_DRAG_CANCEL));
        }),
      );
      stops.push(
        await listen<MonitorInfo>('overlay:monitor', (e) => {
          if (e.payload) veil.target(e.payload);
          monitor.current = e.payload ?? null;
          setMonKey(monitorKey(e.payload));
          shake.current.reset();
                                                                                                                                                                                                                                                                                                                                 
























          const ours = pinnedTo.current !== null && e.payload?.id === pinnedTo.current;
          if (get().marks.length && !ours) clearInk();
          if (stroke.current) {
            stroke.current = new Pen();
            setHl(null);
          }
        }),
      );
                                                                                               
                                                                                                 
                                                                                            
                                                                                             
                                    
      void ipc
        .monitors()
        .then((ms) => {
          if (monitor.current || !ms.length) return;
          const c = get().cursor;
          const w = window.innerWidth;
          const h = window.innerHeight;
          const here = ms.find((m) => Math.round(m.w / m.scale) === w && Math.round(m.h / m.scale) === h) ?? ms[0];
          monitor.current = here as MonitorInfo;
          void c;
                                                                                               
                                                                                                
                                                                                            
                              
          void import('@tauri-apps/api/window')
            .then(({ getCurrentWindow }) => getCurrentWindow().outerPosition())
            .then((p) => {
              if (monitor.current !== here) return;                                         
              const exact = ms.find((m) => m.x === p.x && m.y === p.y) ?? here;
              monitor.current = exact as MonitorInfo;
              setMonKey((k) => k || monitorKey(exact));
            })
            .catch(() => setMonKey((k) => k || monitorKey(here)));
        })
        .catch((e) => {
          void ipc.errorLogAdd('overlay', 'Windows did not report any monitor, so pointing has no screen to map onto until the cursor moves.', String((e as Error)?.message ?? e)).catch(() => {});
        });
                                                                                        
        
                                                                                         
                                                                                             
                                                                                                 
                                                                                                    
                                                                                                
                                                                            
      const heldCallouts: Mark[] = [];
      let calloutTimer = 0;
      const letCalloutsGo = () => {
        window.clearTimeout(calloutTimer);
        for (const m of heldCallouts.splice(0)) addMark(m);
      };
      stops.push(() => window.clearTimeout(calloutTimer));
      stops.push(
        await listen<Mark>('dth:ink', (e) => {
          const m = e.payload;
          if (!m) return;
          if (m.kind === 'sheetCallout') {
            heldCallouts.push(m);
            window.clearTimeout(calloutTimer);
            calloutTimer = window.setTimeout(letCalloutsGo, CALLOUT_QUIET);
            return;
          }
          letCalloutsGo();
          addMark(m);
        }),
      );
                                                                                              
                                                                                                
                                                                                               
                                                                                          
      stops.push(
        await listen<{ hwnd?: number; process?: string; exe?: string; title?: string; ours?: boolean }>('overlay:foreground', (e) => {
          if (e.payload?.ours) return;
          if (e.payload?.process) frontApp.current = { process: e.payload.process, title: e.payload.title ?? '' };
                                                                                             
                                                                                            
                                                                                             
                                                                                               
                                                                                              
                                                                          
          stopReplay.current?.();
          stopReplay.current = null;
          if (get().replaying) set({ replaying: '' });
                                                                                             
          keepVisual.current = true;
          try {
            endGuide();
          } finally {
            keepVisual.current = false;
          }
                                                                                          
                                                                                               
                                                                                                
                                                                                                
                                                          
          const marks = get().marks;
          if (marks.length) {
            const card = marks.filter(isCardMark);
            if (card.length) set({ marks: card });
            else {
              keepVisual.current = true;
              try {
                clearInk();
              } finally {
                keepVisual.current = false;
              }
            }
          }
        }),
      );
      stops.push(
        await listen<{ text: string; kind?: string }>('reminder:due', (e) => {
                                                                                                 
                                                                                               
                                                                                            
                                               
            
                                                                                                 
                                                                                                              
                                                                                                                  
                                                                       
          if (!reminders.remindsAloud(e.payload.kind)) return;
          popup({ title: 'Reminder', description: e.payload.text, duration: 0 });
          void speakLine(e.payload.text);
        }),
      );
      stops.push(
                                                                                                
                                                                                                
                                                                                               
                                                                                       
                                                                                                  
                                                                               
          
                                                                                            
                                                                                                
                                                                                                
                                                                                                 
                                                                                                  
                                                                            
        await listen<{ kind: string; id: string; title: string; cwd: string }>('sessions:finished', (e) => {
          const p = e.payload;
                                                                                                    
          const line = finishedLine(p.kind, p.title, p.cwd ?? '');
          const about: NoticeAbout | null = p.id ? { kind: p.kind === 'codex' ? 'codex' : 'claude', id: p.id, title: p.title ?? '', cwd: p.cwd ?? '' } : null;
          sessions.invalidate();
          popup({ title: line });
          if (settings.read('sessions.speakFinished', true)) {
            void speakLine(line, about);
          } else {
                                                                                             
                                                                           
            sounds.play('done');
            recordNotice(line, true, about);
          }
        }),
      );
                                                                                             
                                                                                        
                                                                                            
                                                                                 
                                                                                              
                                                                                                
                                                                                  
      stops.push(
                                                                        
          
                                                                                          
                                                                                                
                                                                                             
                                                                                                 
                                                                                    
        await listen<string | null>('taskbar:activate', (e) => {
          const page = typeof e.payload === 'string' && e.payload.trim() ? e.payload.trim() : null;
          notchTrace(page ? `asked for, on page ${page}` : 'asked for, no page named');
          setWantedPage(page);
          setWanted((n) => n + 1);
        }),
      );
      stops.push(
        await listen<{ text: string }>('bridge:say', (e) => {
          const text = (e.payload?.text ?? '').trim();
          if (text) void speakLine(text);
        }),
      );
      stops.push(
        await listen<{ x: number; y: number; label?: string }>('bridge:point', (e) => {
          const p = e.payload;
          if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
                                                                                           
                                                                             
          const m = monitor.current;
          const s = m?.scale || 1;
          const at = m ? { x: (p.x - m.x) / s, y: (p.y - m.y) / s } : { x: p.x, y: p.y };
                                                                                                    
          const mark: Ink = { kind: 'point', id: `b${bridgeInk++}`, monitor: m?.id ?? 0, x: at.x, y: at.y, label: p.label ?? '', snapped: false };
          set({ marks: [...get().marks, mark].slice(-40) });
        }),
      );
                                                                              
                                                                                            
      stops.push(
        await listen<{ kind?: string; script?: string }>('visual:redraw', (e) => {
          if (e.payload?.kind !== 'card' || !e.payload.script) return;
                                                                                                
                                                                                                                
          hush.clear();
          void ipc.logNote('overlay', `redrawing a stored card, ${e.payload.script.length} chars`).catch(() => {});
          void redrawCard(e.payload.script).catch((err) => void ipc.logNote('overlay', `redraw failed: ${String((err as Error)?.message ?? err).slice(0, 200)}`).catch(() => {}));
        }),
      );
                                                                                              
                                                                                                
      stops.push(
        await listen<{ id: string; text: string; at?: string }>('bridge:ask', (e) => {
          const id = e.payload?.id ?? '';
          const text = (e.payload?.text ?? '').trim();
          if (!id) return;
          if (!text) {
            void ipc.bridgeReply(id, 'There was no question in that request.').catch(() => {});
            return;
          }
          cancel();
          resetTurn();
          spoke.current = false;
                                                                                                
                                                                                                   
          if (e.payload?.at === 'cursor') set({ turnFrom: 'cursor', anchor: bubbleAnchor() });
          else set({ turnFrom: 'notch' });
          timelineBegin('typed');
                                                                                              
                                                          
          void runTurn({ kind: 'typed', text, suggested: true }).then(
            (r) => {
                                                                                           
                                                                                        
              const did = r.actions.filter((a) => a.say?.trim()).map((a) => `[${a.ok ? 'done' : 'not done'}] ${a.name}: ${a.say}`);
              const body = [r.answer || 'I had nothing to say.', ...(did.length ? ['', ...did] : [])].join('\n');
              void ipc.bridgeReply(id, body).catch(() => {});
            },
            (err) => void ipc.bridgeReply(id, `Wren could not answer: ${String((err as Error)?.message ?? err)}`).catch(() => {}),
          );
        }),
      );
    })();
    return () => stops.forEach((s) => s());
  }, [openPeek, clearHighlight]);

                                                                                               
  useEffect(() => {
    void watch.onAlert((line) => {
      popup({ title: line });
      void speakLine(line);
    });
                                                                                               
                                                                                            
                                                                                              
    const publish = () => {
      void ipc
        .bridgeSetTasks(tasks.list().map((t) => ({ id: t.id, title: t.title, status: t.status, line: t.line, runner: t.runner, startedAt: t.startedAt, endedAt: t.endedAt, question: t.question, summary: t.summary, error: t.error })))
        .catch(() => {});
    };
    publish();
    const off = tasks.onUpdate(() => {
      set({ tasksRunning: tasks.running().length, taskTick: get().taskTick + 1 });
      publish();
    });
    return () => off();
  }, []);

                                                                              
  const active = o.state !== 'idle' || o.streaming || o.dictating !== 'idle' || o.marks.length > 0;
  useEffect(() => {
    if (!o.docked || active) {
      if (get().home) set({ home: false });
      return;
    }
    const t = window.setTimeout(() => set({ home: true }), LINGER_MS);
    return () => window.clearTimeout(t);
  }, [o.docked, active]);

                                                                                                 
  const drawing = o.marks.some((m) => m.kind !== 'clear' && m.kind !== 'miss');
                                                                                                                                                                                                                                                                             









  const visualUp = drawing || !!sceneBox || chartUp > 0;
  useEffect(() => {
    if (visualUp) {
      const here = monitor.current?.id;
      if (pinnedTo.current === null && typeof here === 'number') {
        pinnedTo.current = here;
        void ipc.overlayPinMonitor(here).catch(() => {
          if (pinnedTo.current === here) pinnedTo.current = null;
        });
      }
      return;
    }
    if (pinnedTo.current === null) return;
    pinnedTo.current = null;
    void ipc.overlayPinMonitor(null).catch(() => {});
  }, [visualUp]);
  useEffect(
    () => () => {
      if (pinnedTo.current !== null) void ipc.overlayPinMonitor(null).catch(() => {});
    },
    [],
  );
  const chipAt = useMemo(() => {
    if (!drawing) return null;
    const c = farCorner(marksBox(o.marks), size.w, size.h);
                                                                                                                 
    return { left: c.x === 0 ? 16 : undefined, right: c.x === 0 ? undefined : 16, top: c.y === 0 ? 16 : undefined, bottom: c.y === 0 ? undefined : 16 + TASKBAR };
  }, [drawing, o.marks, size.w, size.h]);

                                                                
  useEffect(() => {
    const rects: [number, number, number, number][] = [];
    const add = (r: LayoutBox | null, pad = 0) => {
      if (!r || r.width < 2) return;
      rects.push([Math.round(r.left - pad), Math.round(Math.max(0, r.top - pad)), Math.round(r.width + pad * 2), Math.round(r.height + pad * 2)]);
    };
                                                                                           
                                                                                               
                                                                                         
                                                      
      
                                                                                               
                                                                                                 
                                                                                                
                         
    if (peek || notchArmed) add(notchRect.current, peek ? PEEK_MARGIN : 6);
                                                                                               
                                                                                             
                                                                                                 
                                                 
    if (dragBand) rects.push([0, 0, Math.round(size.w), Math.round(Math.min(size.h * 0.6, Math.max(DRAG_BAND, (notchRect.current?.bottom ?? 0) + DRAG_BAND)))]);
    add(bubbleBox.current);
    if (sceneBox) add({ left: sceneBox.x, top: sceneBox.y, width: sceneBox.w, height: sceneBox.h } as LayoutBox);
                                                                                              
    const chartBar = chartUp ? chartHost.current?.bar() : null;
    if (chartBar) add({ left: chartBar.x, top: chartBar.y, width: chartBar.w, height: chartBar.h } as LayoutBox);
    add(confirmBox.current?.getBoundingClientRect() ?? null);
    add(chipRef.current?.getBoundingClientRect() ?? null);
                                                                                 
    for (const tab of document.querySelectorAll('.ink-sheet-tab')) add(tab.getBoundingClientRect());
    add(bubbleDragBand);
    add(visualDragBand);
                                                                                                  
                                                            
    if (veiledRef.current) return;
    notchTrace(`hit rects ${JSON.stringify(rects)} peek=${peek} armed=${notchArmed} page=${document.visibilityState}`);
    void ipc.overlayHitRects(rects).catch(() => {});
  }, [o.anchor, o.answer, o.confirm, o.question, o.marks, size.w, size.h, peek, notchTick, chipAt, notchArmed, dragBand, bubbleDragBand, visualDragBand, bubbleTick, hopTick, sceneBox, chartUp]);

                                                                                        
                                                                                             
  const dropHold = useCallback(
    (why: string) => {
      if (!kbHeldRef.current) return;
      notchTrace(`hold dropped: ${why}`);
      kbHeldRef.current = false;
      setKbHeld(false);
      pushBusy();
      void ipc.overlayFocus(false).catch(() => {});
      openPeek(false);
    },
    [openPeek, pushBusy],
  );
  useEffect(() => {
                                                                                                   
                                                                                              
                                                                                                  
                                                                                                  
                                                                                      
                                                                                          
    const onError = (e: Event) => {
      const msg = e instanceof ErrorEvent ? e.message : '';
      if (/ResizeObserver loop/i.test(msg)) return;
      dropHold(msg ? `page error: ${msg.slice(0, 120)}` : 'page error');
    };
    const onHide = () => dropHold('page hidden');
    const onVis = () => {
      if (document.hidden) dropHold('window hidden');
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [dropHold]);

                                                                                            
                                                                                         
                                                                                       
                                                                                      
                                                                                        
                                          
  const onFocusLost = useCallback(() => {
    if (!latchedRef.current && !kbHeldRef.current) return;
    const r = notchRect.current;
    const c = get().cursor;
    const inside = !!r && c.x >= r.left - PEEK_MARGIN && c.x <= r.right + PEEK_MARGIN && c.y >= r.top - 2 && c.y <= r.bottom + PEEK_MARGIN;
    if (!inside) {
      notchTrace('focus lost with the pointer outside: dismissed');
      openPeek(false);
      return;
    }
    window.setTimeout(() => {
      if (!document.hasFocus() && peekRef.current) {
        notchTrace('focus lost and not back: dismissed');
        openPeek(false);
      }
    }, 120);
  }, [openPeek]);

  const onBox = useCallback((r: LayoutBox | null) => {
    const p = bubbleBox.current;
    bubbleBox.current = r;
                                                                                               
                                                                                             
                                                                                        
    const same = !!p && !!r && Math.round(p.left) === Math.round(r.left) && Math.round(p.top) === Math.round(r.top) && Math.round(p.width) === Math.round(r.width) && Math.round(p.height) === Math.round(r.height);
    if (!same && (p || r)) setBubbleTick((n) => n + 1);
  }, []);

  const pointTarget = useMemo(() => {
    for (let i = o.marks.length - 1; i >= 0; i--) {
      const a = markAnchor(o.marks[i]);
      if (a) return a;
    }
    return null;
  }, [o.marks]);


                                                                           
    
                                                                                         
                                                                                        
                                                                                               
                                                                                                
                                                                                               
              
  const replay = useCallback(
    async (id: string, anyway = false) => {
      stopReplay.current?.();
      stopReplay.current = null;
      let lesson: LessonRecord;
      try {
        lesson = (await ipc.lessonGet(id)) as LessonRecord;
      } catch (e) {
                                                                                        
        if (isAbsent(e)) {
          set({ lessonNote: 'That drawing is gone. The store keeps the newest 50, and the oldest go first.', lessonNoteId: '' });
          void refreshLessons();
        } else {
          set({ lessonNote: `That drawing could not be read: ${errorLine(e)}`, lessonNoteId: '' });
        }
        return;
      }
      const screen = { w: window.innerWidth, h: window.innerHeight, scale: monitor.current?.scale ?? 1 };
      const plan = planReplay(lesson, { screen, process: frontApp.current.process });
      if (plan.otherApp && !anyway) {
        set({ lessonNote: plan.note, lessonNoteId: id });
        return;
      }
      if (!plan.steps.length) {
        set({ lessonNote: plan.note || 'That drawing holds nothing this version can draw.', lessonNoteId: '' });
        return;
      }
      clearInk();
      set({ replaying: lesson.title || 'Saved drawing', lessonNote: plan.scaled || plan.skipped ? plan.note : '', lessonNoteId: '' });
      const here = monitor.current?.id;
      stopReplay.current = runReplay(plan, {
        mark: (m) => addMarkRef.current(typeof here === 'number' && 'monitor' in m ? { ...m, monitor: here } : m),
        say: (text) =>
          void say(text, {
            speak: settings.read('voice.speak', true),
            voice: settings.read('voice.voice', 'system:default'),
            rate: settings.read('voice.rate', 0),
            volume: settings.read('voice.volume', 1),
          }).catch(() => {}),
        done: () => {
          stopReplay.current = null;
          set({ replaying: '' });
        },
      });
    },
    [refreshLessons],
  );
  const deleteLesson = useCallback(
    (id: string) => {
      void ipc
        .lessonDelete(id)
        .catch(() => {})
        .then(() => refreshLessons());
    },
    [refreshLessons],
  );

                                                                                              
                                                                                                  
                                                                                                   
  pickPart.current = (name, title) => {
    const text = partAsk(name, title || sceneAsked.current);
    setScenePicks((n) => n + 1);
    cancel({ keepInk: true });
    resetTurn({ stay: true, keepMarks: true });
    spoke.current = false;
    if (get().turnFrom !== 'notch') set({ anchor: get().anchor ?? bubbleAnchor() });
    timelineBegin('typed');
                                                                                              
                                                                                                                    
                                                                     
    const told = sceneHost.current?.about() ?? { title: '', parts: [] };
    void runTurn({ kind: 'typed', text, suggested: true, about: { title: told.title || title || sceneAsked.current, parts: told.parts } }).catch(() => {});
  };

                                                                                    
                                                                                                 
                                                                                                 
                                                  
  const visualSeq = useRef(0);
  const showVisual = useCallback((v: StoredVisual) => {
    hush.clear();
    const id = `again${++visualSeq.current}`;
    if (v.kind === 'scene3d') {
      const host = sceneHost.current;
      if (!host) return;
      chartHost.current?.dispose('a 3D scene was opened again');
      sceneAsked.current = v.title;
      const box = sceneSpot();
      void ipc.logNote('scene', `opened again from the chat at ${box.x},${box.y} size ${box.w}x${box.h}, ${v.lines.length} chars`).catch(() => {});
      host.start(id, box, 'light', v.title);
      host.push(id, v.lines.endsWith('\n') ? v.lines : `${v.lines}\n`);
      host.end(id);
    } else if (v.kind === 'chart') {
      sceneHost.current?.dispose('a chart was opened again');
      void chartHost.current?.show(id, v.spec, placeRef.current);
    } else {
      void ipc.logNote('overlay', `redrawing a stored card from the chat, ${v.script.length} chars`).catch(() => {});
      void redrawCard(v.script).catch((err) => void ipc.logNote('overlay', `redraw failed: ${String((err as Error)?.message ?? err).slice(0, 200)}`).catch(() => {}));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

                                                                                     
  const ask = useCallback((text: string, suggested?: boolean) => {
    cancel();
    resetTurn();
    spoke.current = false;
    set({ turnFrom: 'notch' });
    sounds.play('send');
    timelineBegin('typed');
    void runTurn({ kind: 'typed', text, suggested: !!suggested }).catch(() => {});
  }, []);

  const running = useMemo(() => tasks.running(), [o.tasksRunning, o.taskTick]);

                                                                                                                                                                                                                 






  const [live, setLive] = useState<LiveSession[]>([]);
  const refreshSessions = useCallback(() => {
    void sessions
      .live()
      .then((all: LiveSession[]) => {
                                                                                            
        const key = (l: LiveSession[]) => l.map((x) => `${x.kind}:${x.id}:${x.status ?? ''}:${x.updated_ms}:${x.title}`).join('|');
        setLive((had) => (key(had) === key(all) ? had : all));
                                                                                   
        warmApps(all);
      })
      .catch(() => {});
  }, []);
                                                                                      
                                                                                                 
                                                                                             
                                                                                             
                                                             
  warmSessions.current = refreshSessions;
  useEffect(() => {
    const t = window.setTimeout(refreshSessions, 4000);
    return () => window.clearTimeout(t);
  }, [refreshSessions]);
                                                                                              
                                                                                        
                                                                                               
                                        
  useEffect(() => {
    if (peek) refreshSessions();
  }, [peek, o.notice, refreshSessions]);
                                                                                             
                                                                                               
  const about = useMemo(() => noticeAbout(o.notice), [o.notice]);
  const tone: Tone =
    o.dictating !== 'idle' ? 'dictating' : o.state === 'listening' || o.state === 'thinking' || o.state === 'speaking' || o.state === 'error' ? o.state : o.replaying ? 'speaking' : o.heldLine ? 'attention' : running.length > 0 ? 'working' : 'idle';
  const turn = useMemo<NotchTurn>(
    () => ({ question: o.question, interim: o.interim, answer: o.answer, streaming: o.streaming, error: o.error, detail: o.detail, model: o.model, provider: o.provider, from: o.turnFrom, timings: o.timings, followUps: o.followUps, truncated: o.truncated, lesson: o.lessonSaved, thread: o.thread, threadNote: o.threadNote, visual: o.visual }),
    [o.question, o.interim, o.answer, o.streaming, o.error, o.detail, o.model, o.provider, o.turnFrom, o.timings, o.followUps, o.truncated, o.lessonSaved, o.thread, o.threadNote, o.visual],
  );
                                                                         
  const homeAt = useMemo(() => (o.home ? { x: placeNotch(notchCentreX, HOME.w, size.w) + HOME_DOCK_DX, y: HOME_Y } : null), [o.home, size.w, notchCentreX]);
                                                                                         
                                                                                             
  const { line: stage, news: stageNews } = stageWord(o);
                                                                                                                                                                                                                          



  const showBubble = !!(o.question || o.answer || o.error || o.state === 'thinking' || o.streaming || hasInterim(o.interim) || o.thread.length > 0) && o.turnFrom !== 'notch';
                                                                                         
  const foldedCaption = !peek && o.turnFrom === 'notch' && (o.streaming || o.state === 'speaking') ? o.caption || (o.streaming ? captionTail(o.answer) : '') : '';

                                                                                                    
                                                                                 
  const busyNow = busyRef.current && busyRef.current.monitor === monitor.current?.id && Date.now() - busyRef.current.at < 60_000 ? busyRef.current : null;

  return (
    <>
      <InkLayer marks={o.marks} upcoming={o.upcoming} w={size.w} h={size.h} busy={busyNow} onCardDrag={onCardDrag} onCardClose={onCardClose} onCardMoved={onCardMoved} />

      {hl && <Highlight d={hl.d} fading={hl.fading} w={size.w} h={size.h} />}

      {chipAt && (
        <button ref={chipRef} type="button" className="ink-clear" style={chipAt} onClick={() => clearInk()} aria-label="Clear the drawing">
          Clear <kbd>Esc</kbd>
        </button>
      )}

      <Notch
        tone={o.pointMissStrip && tone === 'idle' ? 'attention' : tone}
        stage={stage}
        stageNews={stageNews}
        notice={o.notice}
        noticeAbout={about}
        onDismissNotice={dismissNotice}
        sessions={live}
        wanted={wanted > 0}
        wantedPage={wantedPage}
        state={o.state}
        level={o.state === 'listening' || o.state === 'speaking' ? o.level : 0}
        tasks={running}
        docked={o.docked}
        home={o.home}
        open={peek}
        latched={latched}
        turn={turn}
        shake={shakePrefs}
        onOpen={openPeek}
        onHold={hold}
        onAsk={ask}
        onStop={() => {
          stopTurnHere(false);
          cancel();
        }}
        onEscape={() => escRef.current('peek')}
        onEndChat={() => {
          stopTurnHere(true);
          cancel();
          clearInk();
          resetTurn();
          endChat();
        }}
        onDock={dock}
        onShake={changeShake}
        onElement={onNotchElement}
        onResize={refreshNotchRect}
        onKeyboard={onKeyboard}
        onAskText={onAskText}
        onFocusLost={onFocusLost}
        lessons={lessons}
        lessonsError={lessonsError}
        lessonsUnreadable={lessonsUnreadable}
        lessonsOn={settings.read('lessons.save', false)}
        lessonNote={o.lessonNote}
        lessonNoteId={o.lessonNoteId}
        replaying={o.replaying}
        onReplay={(id, anyway) => void replay(id, anyway)}
        onShowVisual={showVisual}
        onDeleteLesson={deleteLesson}
        onLessons={askLessons}
        centreX={notchCentreX}
        armed={notchArmed}
        onDragState={onNotchDrag}
        onPlace={placeNotchHere}
      />

      <Beacon
        x={o.cursor.x}
        y={o.cursor.y}
        state={o.dictating === 'listening' ? 'listening' : o.state}
        level={o.level}
        target={pointTarget}
        home={homeAt}
        faded={overPanel && peek}
        tasks={o.tasksRunning}
      />

      {                                                                                    
                                                                                              
                                                                                       }
      {showBubble && o.anchor && (
          <Bubble
            key="bubble"
            state={o.state}
            detail={o.detail}
            question={o.question}
            interim={o.interim}
            answer={o.answer}
            streaming={o.streaming}
            error={o.error}
            actions={o.actions}
            timings={o.timings}
            provider={o.provider}
            model={o.model}
            pointMiss={o.pointMiss}
            followUps={o.followUps}
            thread={o.thread}
            threadNote={o.threadNote}
            anchor={o.anchor}
            onBox={onBox}
            placed={bubbleSpots[monKey || 'here'] ?? null}
            onPlace={placeBubble}
            onDragState={onBubbleDrag}
            onClose={() => {
              stopTurnHere(true);
              cancel();
              clearInk();
              resetTurn();
              endChat();
            }}
            onStop={() => {
              stopTurnHere(false);
              cancel();
            }}
            onFollowUp={(text, suggested) => {
              resetTurn();
              set({ anchor: get().anchor ?? bubbleAnchor() });
              timelineBegin('typed');
              void runTurn({ kind: 'typed', text, suggested: !!suggested }).catch(() => {});
            }}
          />
      )}

      {                                                                                              
                                                                                    
                                                                                                 
                                              }
      {o.caption && settings.read('voice.captions', false) ? (
        <div className="caption">{o.caption}</div>
      ) : (
        foldedCaption && (
          <div className="caption" data-folded="true">
            {foldedCaption}
          </div>
        )
      )}

      {o.confirm && (
        <div className="confirm-wrap">
          {                                                                                      
                                                                      }
          <div className="confirm" ref={confirmBox} role="alertdialog" aria-labelledby="wren-confirm-title" data-long={o.confirm.detail && o.confirm.detail.length > 160 ? 'true' : undefined}>
            <div className="confirm-tab" aria-hidden>
              <svg className="confirm-wedge" width="14" height="14" viewBox="0 0 14 14">
                <path d="M2 2l10 4.5-4.2 1.3L6.5 12z" />
              </svg>
              Wren
            </div>
            <div className="confirm-card">
              <p className="confirm-title" id="wren-confirm-title">
                {o.confirm.title}
              </p>
              {                                                                                     }
              {o.confirm.subject && <p className="confirm-subject">{o.confirm.subject}</p>}
              {o.confirm.detail && (
                <pre className="confirm-detail" tabIndex={0}>
                  {o.confirm.detail}
                </pre>
              )}
              {o.confirm.note && <p className="confirm-note">{o.confirm.note}</p>}
              {                                                                                 
                                                                                          }
              <div className="confirm-row">
                <Button variant={o.confirm.danger ? 'primary' : 'secondary'} size="sm" onClick={() => answerConfirm(false)}>
                  No
                </Button>
                <Button variant={o.confirm.danger ? 'danger' : 'primary'} size="sm" disabled={!confirmArmed} aria-label={confirmArmed ? undefined : 'Yes, available in a moment'} onClick={() => answerConfirm(true)}>
                  Yes
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Toaster />
    </>
  );
}

                                                                                                   
                                                                                            
function cardDark(): boolean {
  const t = document.documentElement.dataset.theme;
  if (t === 'dark') return true;
  if (t === 'light') return false;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

                                                                         
                                                                                             
                                                                                            
let stopShiftLog: (() => void) | null = null;
function setLayoutTrace(on: boolean) {
  if (on && !stopShiftLog) {
    const stamp = () => {
      const d = new Date();
      const p = (n: number, w = 2) => String(n).padStart(w, '0');
      const off = -d.getTimezoneOffset();
      return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)} ${off >= 0 ? '+' : '-'}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
    };
    stopShiftLog = startShiftLog((text) => void ipc.fsWrite('layout-trace.txt', text).catch(() => {}), stamp);
  } else if (!on && stopShiftLog) {
    stopShiftLog();
    stopShiftLog = null;
  }
}

function notchTrace(line: string) {
  if (!(window as any).__notchTrace) return;
  void import('./Notch').then((m) => m.notchTraceLine(line));
}

                                                                                     
let bridgeInk = 0;

                                                                                       
                                                                                         
                             
  
                                                                                              
                                                                                              
                                                                                               
                                                                                                
                                                                                                 
function stageWord(o: Overlay): { line: string; news: boolean } {
  const progress = (line: string) => ({ line, news: false });
  if (o.dictating === 'listening') return progress('Taking dictation');
  if (o.dictating === 'working') return progress('Writing it down');
  if (o.replaying) return progress('Showing it again');
  if (o.state === 'listening') return progress('Listening');
  if (o.state === 'thinking') {
    if (o.streaming) return progress('Answering');
    const d = o.detail || 'Thinking';
    if (/reading what you said/i.test(d)) return progress('Heard you');
    if (/looking at your screen/i.test(d)) return progress('Looking at the screen');
    return progress(d.length > 40 ? 'Thinking' : d);
  }
  if (o.state === 'speaking') return progress('Speaking');
  if (o.streaming) return progress('Answering');
  if (o.state === 'error') return { line: 'Something went wrong', news: true };
  if (o.pointMissStrip) return { line: 'Could not find it', news: true };
  if (o.quietLine) return { line: ellipsis(o.quietLine, 48), news: true };
                                                                                           
                                                                                           
  if (o.heldLine) return { line: ellipsis(o.heldLine, 48), news: true };
  return { line: '', news: false };
}

                                                                            
function bubbleAnchor() {
  const c = get().cursor;
  return { x: c.x + 36, y: c.y + 28 };
}

                                                                                              
                                                                                                
                                                                                          
                                                                                              
                                                                               
   
                                                                                                                                                                                                                                                                                                                     
   














                                                                                           
                                                                                        
                                                                        
let turnLine: { t: TurnTimeline; level: number; cap: number } | null = null;

                                                                                       
const hush = new Hush(() => performance.now());
                                                                                             
if (typeof document !== 'undefined') installVisualStyle();

                                                                                                   
function stopTurnHere(endsChat: boolean) {
  timelineMark('closed');
  hush.start(endsChat);
  guardSound(SOUND_GUARD_MS);
}

                                                                           
const SOUND_GUARD_MS = 10_000;
let soundGuard = 0;

                                                                                    
                                                                                                                  
                                                                                                 
                                                 
function guardSound(ms: number) {
  window.clearInterval(soundGuard);
  soundGuard = 0;
  if (ms <= 0) return;
  const from = performance.now() + 150;                                                     
  const until = performance.now() + ms;
  let counted = false;
  soundGuard = window.setInterval(() => {
    if (performance.now() < from) return;
    if (performance.now() > until) {
      window.clearInterval(soundGuard);
      soundGuard = 0;
      return;
    }
    if (outputLevel() >= AUDIO_FLOOR) {
      stopSpeaking();
      if (!counted) turnLine?.t.held('speech');
      counted = true;
    }
  }, 50);
}

function timelineBegin(kind: string) {
  timelineEnd('superseded');
                                                                                   
  guardSound(0);
  const t = new TurnTimeline(kind, performance.now());
                                                                                                
                                                                                                  
                                                   
  const level = window.setInterval(() => t.level(outputLevel(), performance.now()), 40);
  const cap = window.setTimeout(() => timelineEnd('unfinished'), 180_000);
  turnLine = { t, level, cap };
}

function timelineMark(stage: Stage) {
  turnLine?.t.mark(stage, performance.now());
}

                                                                                                 
                                                                             
function timelineEnd(how: 'done' | 'superseded' | 'error' | 'unfinished', brain?: BrainTimings) {
  const held = turnLine;
  if (!held) return;
  turnLine = null;
  window.clearTimeout(held.cap);
  const tail = how === 'superseded' ? 0 : held.t.has('closed') ? 1500 : 400;
  window.setTimeout(() => {
    window.clearInterval(held.level);
    const setting = String(settings.read('voice.voice', '') ?? '');
    void resolveVoiceAtCall(setting)
      .catch(() => setting || 'unknown')
      .then((id) => ipc.logNote('turn', held.t.line(how, `${id}${id.startsWith('kokoro') ? kokoroState() : ''}${setting === '' ? ' under Automatic' : ''}`, brain)))
      .catch(() => {});
  }, tail);
}

                                                                                   
                                                                                          
function kokoroState(): string {
  if (!localWarm()) return ' (not loaded)';
  const r = localRuntime();
  if (!r) return ' (loaded)';
  return ` (loaded, Kokoro-82M on ${r.device === 'webgpu' ? 'the GPU' : `the CPU${r.isolated === false ? ', one thread' : ''}`}, ${r.dtype})`;
}

                                                                                              
                                                                        
function endChat() {
  closeThread();
  closeChat();
}

                                                                                                                                                                          







function popup(input: Parameters<typeof toast>[0]) {
  if (settings.read('notifications.toasts', true)) {
    toast(input);
    return;
  }
  if (input.tone === 'attention' || input.tone === 'danger') recordNotice(input.title, false, null);
}

async function speakLine(text: string, about?: NoticeAbout | null) {
  try {
    const voice = settings.read('voice.voice', 'system:default');
    let outcome = '';
    const spoken = await say(text, {
      speak: settings.read('voice.speak', true),
      voice,
      rate: settings.read('voice.rate', 0),
      volume: settings.read('voice.volume', 1),
      volunteered: true,
      onResult: (r) => {
        outcome = 'reason' in r && r.reason ? `${r.status}, ${r.reason}` : r.status;
      },
    });
    recordNotice(text, spoken, about ?? null);
    void noteVoice(voice, outcome);
  } catch {}
}

                                                                                                  
                                                                                          
                                                                                                
                                                                                             
                                                                                        
async function noteVoice(setting: string, outcome: string) {
  try {
    const id = await resolveVoiceAtCall(setting);
    await ipc.logNote('voice', `spoke a line: ${outcome || 'no result'}; the voice setting ${setting === '' ? 'Automatic' : setting} resolves to ${id}; local voice loaded after: ${localWarm()}`);
  } catch {}
}

                                                                                   
  
                                                                                            
                                                                                                  
                                                                                                
                                                                                             
                                                                                        
                                                                                                
                                                                                                 
               
let noticeHeld: (NoticeAbout & { text: string }) | null = null;

function recordNotice(text: string, spoken: boolean, about: NoticeAbout | null) {
  noticeHeld = about ? { ...about, text } : null;
  set(spoken ? { notice: text } : { notice: text, heldLine: text });
}

function noticeAbout(notice: string): NoticeAbout | null {
  if (!notice || !noticeHeld || noticeHeld.text !== notice) return null;
  const { kind, id, title, cwd } = noticeHeld;
  return { kind, id, title, cwd };
}
