                                                                                    
                                                                                               
                                                                                               
                                                                             
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Copy, LocateFixed, Square, X } from 'lucide-react';
import { Dots, IconButton, Markdown, modelName } from '../ui';
import { arrive, arrivalTransition } from './arrival';
import { layoutBox, type Box } from './layoutbox';
import { BUBBLE_WIDTH, besidePointer, clampBox, droppedAt } from './bubblespot';
import { bubbleHead } from './bubblehead';
import type { ActionOutcome, State, Timings } from '@shared/brain';
import { LiveWords } from './LiveWords';
import { hasInterim, noInterim, type InterimView } from './interim';
import type { Exchange } from './state';

export type BubbleProps = {
  state: State;
  detail: string;
  question: string;
                                                                                              
  interim?: InterimView;
  answer: string;
  streaming: boolean;
  error: string;
  actions: ActionOutcome[];
  timings: Timings;
  provider: string;
  model: string;
                                                                                 
  pointMiss?: string;
                                                                                                     
  followUps?: string[];
                                                                                                     
                                                                                       
  thread?: Exchange[];
                                                                          
  threadNote?: string;
  anchor: { x: number; y: number };
  onClose: () => void;
  onStop: () => void;
                                                                                                   
  onFollowUp: (text: string, suggested?: boolean) => void;
                                                                                               
  onBox: (r: Box | null) => void;
                                                                                               
                                 
  placed?: { left: number; top: number } | null;
                                                                                               
                                                               
  onPlace?: (p: { left: number; top: number } | null) => void;
                                                                                                 
  onDragState?: (dragging: boolean) => void;
};

const WIDTH = BUBBLE_WIDTH;
                                                                                            
const DRAG_SLOP = 4;

export function Bubble(props: BubbleProps) {
  const { state, detail, question, answer, streaming, error, actions, timings, provider, model, anchor, pointMiss } = props;
  const interim = props.interim ?? noInterim;
  const thread = props.thread ?? [];
                                                                
  const chat = thread.length > 0;
                                                                                            
  const live = !question && !answer && !error && hasInterim(interim);
                                                                                         
  const between = chat && !question && !answer && !error && !live && !streaming && state !== 'thinking' && state !== 'listening';
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [followUp, setFollowUp] = useState('');

                                                                                                
                                                                                 
  useEffect(() => {
    const report = () => props.onBox(layoutBox(box.current));
    report();
    const ro = new ResizeObserver(report);
    if (box.current) ro.observe(box.current);
    return () => {
      ro.disconnect();
      props.onBox(null);
    };
  }, [props.onBox]);

                                                                                              
                                                        
    
                                                                                            
                                                                                              
                                                                                                
                                                                           
                                                                        
  const follow = useRef(true);
                                                                                                 
                                                                                          
  const pinned = useRef<number | null>(null);
  useEffect(() => {
    if (question) follow.current = true;
  }, [question]);
  const pin = () => {
    const el = body.current;
    if (!el || !follow.current) return;
    el.scrollTop = el.scrollHeight;
    pinned.current = el.scrollTop;
  };
  useEffect(pin, [answer, interim, thread.length, question, props.threadNote, error, actions.length, pointMiss]);
                                                                                                  
                                                                                                   
                                                                                                             
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const ro = new ResizeObserver(pin);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onBodyScroll = () => {
    const el = body.current;
    if (!el) return;
    if (pinned.current !== null && Math.abs(el.scrollTop - pinned.current) <= 1) return;
    pinned.current = null;
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answer);
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

                                                                                                                                                                      





  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [dragAt, setDragAt] = useState<{ left: number; top: number } | null>(null);
  const sw = window.innerWidth;
  const sh = window.innerHeight;
                                                                                              
                                         
  const spot = dragAt ? droppedAt(dragAt.left, dragAt.top, sw, sh) : props.placed ? droppedAt(props.placed.left, props.placed.top, sw, sh) : besidePointer(anchor, sw, sh);
  const left = spot.left;
  const top = spot.top;
  const bottom = spot.bottom;
  const spoken = actions.filter((a) => a.say);

                                                                                              
                                                                                             
                                                                                                 
                                                               
  useEffect(() => {
    if (dragAt) return;
    props.onBox(layoutBox(box.current));
  }, [left, top, bottom, dragAt, props.onBox]);

  const onHeadDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
                                                        
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    e.preventDefault();
                                                                                                  
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left, top: top ?? layoutBox(box.current)?.top ?? 0, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };
  const onHeadMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_SLOP) return;
      d.moved = true;
      props.onDragState?.(true);
    }
    setDragAt({ left: d.left + dx, top: d.top + dy });
  };
  const onHeadUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    const end = clampBox(d.left + (e.clientX - d.x), d.top + (e.clientY - d.y), window.innerWidth, window.innerHeight);
    setDragAt(null);
    props.onPlace?.(end);
    props.onDragState?.(false);
  };

  return (
    <motion.div
      ref={box}
      className="bubble"
      data-dragging={dragAt ? 'true' : undefined}
      style={{ left, top, bottom, width: WIDTH, maxHeight: spot.maxHeight }}
      initial={still ? { opacity: 1 } : arrive.bubble.from}
      animate={arrive.bubble.to}
      transition={arrivalTransition(still)}
    >
      <div
        className="bubble-head"
        title="Drag to move. Double-click to put it back by the cursor."
        onPointerDown={onHeadDown}
        onPointerMove={onHeadMove}
        onPointerUp={onHeadUp}
        onPointerCancel={onHeadUp}
        onLostPointerCapture={onHeadUp}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button, input, a')) return;
          setDragAt(null);
          props.onPlace?.(null);
        }}
      >
        <span className="bubble-state" data-state={state} />
        {                                                                      }
        <span className="bubble-q">{bubbleHead({ question, live, thread, error, detail })}</span>
        {streaming ? (
          <IconButton label="Stop" size="sm" onClick={props.onStop}>
            <Square size={13} />
          </IconButton>
        ) : (
          answer && (
            <IconButton label={copied ? 'Copied' : 'Copy'} size="sm" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </IconButton>
          )
        )}
        {props.placed && !dragAt && (
                                                                                               
                                                           
          <IconButton label="Put it back by the cursor" size="sm" onClick={() => props.onPlace?.(null)}>
            <LocateFixed size={14} />
          </IconButton>
        )}
        <IconButton label="Close" size="sm" onClick={props.onClose}>
          <X size={14} />
        </IconButton>
      </div>

      <div className="bubble-body" ref={body} onScroll={onBodyScroll}>
        {props.threadNote && <p className="bubble-note">{props.threadNote}</p>}
        {thread.map((x, i) => (
          <div key={i} className="bubble-past">
            {                                                                                    
                                                      }
            <p className="bubble-ask">{x.question}</p>
            {x.error && !x.answer ? <p className="bubble-error">{x.error}</p> : <Markdown text={x.answer} />}
          </div>
        ))}
        {chat && question && <p className="bubble-ask">{question}</p>}
        {between ? null : error ? (
                                                                                                 
          <p className={error === 'Stopped.' ? 'bubble-stopped' : 'bubble-error'}>{error}</p>
        ) : answer ? (
          <Markdown text={answer} />
        ) : live ? (
                                                                                               
                                                                             
          <LiveWords view={interim} />
        ) : (
          <p className="bubble-waiting">
            <Dots /> {detail || 'Thinking'}
          </p>
        )}
        {spoken.map((a, i) => (
          <p key={i} className={a.ok ? 'bubble-act' : 'bubble-act bubble-act-bad'}>
            {a.say}
          </p>
        ))}
        {pointMiss && (
          <p className="bubble-act bubble-act-warn" role="status">
            {pointMiss}
          </p>
        )}
      </div>

      {                                                                                       
                                                        }
      {!streaming && !error && (props.followUps?.length ?? 0) > 0 && (
        <div className="chips bubble-chips" role="group" aria-label="Suggested follow-ups">
          {props.followUps!.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => props.onFollowUp(q, true)}>
              {q}
            </button>
          ))}
        </div>
      )}

      {                                                                                       
                                                                                               
                                                                             }
      {!live && (
        <div className="bubble-foot">
          <input
            className="bubble-followup"
            placeholder="Follow up…"
            value={followUp}
            onChange={(e) => setFollowUp(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && followUp.trim()) {
                e.preventDefault();
                props.onFollowUp(followUp.trim());
                setFollowUp('');
              }
              if (e.key === 'Escape') props.onClose();
            }}
          />
          {model && (
            <button className="bubble-model" onClick={() => setShowTime((v) => !v)} title="Where the time went">
              {modelName(model)}
            </button>
          )}
        </div>
      )}

      {showTime && (
        <div className="bubble-time">
          {row('Heard you', timings.stt)}
          {row('Saw the screen', timings.capture)}
          {row('First word out', timings.firstWord)}
          {row('First token', timings.firstToken)}
          {row('Whole answer', timings.total)}
        </div>
      )}
    </motion.div>
  );
}

function row(label: string, ms?: number) {
  if (ms == null) return null;
  return (
    <span className="bubble-time-row">
      <b>{label}</b>
      {ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`}
    </span>
  );
}
