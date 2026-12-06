                                                                                                                                                                                                                                                                                                                                                         





































import type { Effort, Provider, StreamResult, StreamTiming, Usage } from '../providers/types';

                                                                                                    
                                                                                                   
                                                                                               
                           
export const HAND_SPARE_MS = 2000;

                                                                                                 
                                                                                                  
export const HAND_SPARE_LATE_MS = 1500;

                                                                                                
export const HAND_SPARE_EFFORT: Effort = 'low';

const ORDER: Effort[] = ['none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

   
                                                                                  
                                                                                              
                                              
   
export type HandRecord = {
  model: string;
  effort?: Effort;
                                                        
  spare?: true;
                                                                                    
  spareAt?: number;
                                                                                                   
  firstByte?: number;
  thinking?: number;
  firstText?: number;
                                                                            
  firstChunk?: number;
  chunks?: number;
  lastChunk?: number;
                                                                                                
                                                  
  thinkingOff?: boolean;
                                             
  chars: number;
                                                                                 
  usage?: Usage;
                                             
  stop?: string;
                                                                                               
  tries?: HandTry[];
};

                                                                                                 
export type HandTry = {
  effort?: Effort;
  spare?: true;
  at: number;
  firstChunk?: number;
  firstByte?: number;
  thinking?: number;
  chunks?: number;
  lastChunk?: number;
  thinkingOff?: boolean;
                                                                                          
  end: 'stopped' | 'failed' | 'running';
                                
  error?: string;
};

   
                                                                                                 
                                                                                                 
                                                                                              
                                                                                            
   
export function handSpare(prov: Provider, offered: Effort[], effort: Effort | undefined): Effort | null {
  const d = prov.def;
  if (d.transport !== 'http' || d.auth === 'web-session' || d.local || d.oneShot) return null;
  if (!effort || !offered.includes(HAND_SPARE_EFFORT)) return null;
  return ORDER.indexOf(effort) > ORDER.indexOf(HAND_SPARE_EFFORT) ? HAND_SPARE_EFFORT : null;
}

                                             
function either(a: AbortSignal, b: AbortSignal): AbortSignal {
  const c = new AbortController();
  for (const s of [a, b]) {
    if (s.aborted) {
      c.abort();
      break;
    }
    s.addEventListener('abort', () => c.abort(), { once: true });
  }
  return c.signal;
}

                                                                                                 
                                                                                          
export type HandRequest = (effort: Effort | undefined, signal: AbortSignal, onText: (piece: string) => void, timing: StreamTiming) => Promise<StreamResult>;

type Entry = {
  effort: Effort | undefined;
  spare: boolean;
                                                          
  at: number;
  ctrl: AbortController;
  timing: StreamTiming;
                                                                   
  stopped?: boolean;
  firstText?: number;
  state: 'running' | 'ok' | 'failed';
  result?: StreamResult;
  error?: unknown;
};

   
                                                                                              
                                                                                                 
                                                                                                 
                                                                                               
                                                                                               
                                                                                 
   
export function runHand(
  request: HandRequest,
  o: { effort: Effort | undefined; spare: Effort | null; spareMs?: number; signal: AbortSignal; model: string; at?: number; onSpare?: () => void },
  onText: (piece: string) => void,
): Promise<{ result: StreamResult; record: HandRecord }> {
  const t0 = o.at ?? performance.now();
  const since = () => Math.round(performance.now() - t0);
  const entries: Entry[] = [];
  let owner: Entry | null = null;
  let over = false;
  let spareAt: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return new Promise((resolve, reject) => {
    const end = () => {
      over = true;
      if (timer !== undefined) clearTimeout(timer);
    };
    const record = (e: Entry, r: StreamResult): HandRecord => {
      const off = (v: number | undefined) => (v == null ? undefined : Math.round(e.at + v));
      const rec: HandRecord = { model: r.model ?? o.model, chars: r.text.length };
      if (e.effort) rec.effort = e.effort;
      if (e.spare) rec.spare = true;
      if (spareAt != null) rec.spareAt = spareAt;
      const tm = r.timing ?? e.timing;
      const firstByte = off(tm.firstByte);
      const thinking = off(tm.thinking);
      if (firstByte != null) rec.firstByte = firstByte;
      if (thinking != null) rec.thinking = thinking;
      if (e.firstText != null) rec.firstText = e.firstText;
      const firstChunk = off(tm.firstChunk);
      const lastChunk = off(tm.lastChunk);
      if (firstChunk != null) rec.firstChunk = firstChunk;
      if (tm.chunks != null) rec.chunks = tm.chunks;
      if (lastChunk != null) rec.lastChunk = lastChunk;
      if (tm.thinkingOff != null) rec.thinkingOff = tm.thinkingOff;
      if (r.usage && Object.values(r.usage).some((v) => typeof v === 'number')) rec.usage = r.usage;
      if (r.stop) rec.stop = r.stop;
      const tries = entries.filter((x) => x !== e).map(tryOf);
      if (tries.length) rec.tries = tries;
      return rec;
    };
                                                                                 
    const tryOf = (x: Entry): HandTry => {
      const off = (v: number | undefined) => (v == null ? undefined : Math.round(x.at + v));
      const t: HandTry = { at: x.at, end: x.stopped ? 'stopped' : x.state === 'failed' ? 'failed' : 'running' };
      if (x.effort) t.effort = x.effort;
      if (x.spare) t.spare = true;
      const fields = ['firstChunk', 'firstByte', 'thinking', 'lastChunk'] as const;
      for (const k of fields) {
        const v = off(x.timing[k]);
        if (v != null) t[k] = v;
      }
      if (x.timing.chunks != null) t.chunks = x.timing.chunks;
      if (x.timing.thinkingOff != null) t.thinkingOff = x.timing.thinkingOff;
      if (!x.stopped && x.state === 'failed') t.error = String((x.error as Error)?.message ?? x.error).slice(0, 160);
      return t;
    };
    const stop = (x: Entry) => {
      x.stopped = true;
      x.ctrl.abort();
    };
    const settle = () => {
      if (over) return;
      if (owner) {
        if (owner.state === 'ok') {
          end();
          resolve({ result: owner.result!, record: record(owner, owner.result!) });
        } else if (owner.state === 'failed') {
          end();
          reject(owner.error);
        }
        return;
      }
      const done = entries.find((x) => x.state === 'ok');
      if (done) {
        owner = done;
        for (const x of entries) if (x !== done && x.state === 'running') stop(x);
        settle();
        return;
      }
      if (entries.every((x) => x.state === 'failed')) {
        end();
        reject(entries[0].error);
      }
    };
    const launch = (effort: Effort | undefined, spare: boolean) => {
      const e: Entry = { effort, spare, at: since(), ctrl: new AbortController(), timing: {}, state: 'running' };
      entries.push(e);
      request(
        effort,
        either(o.signal, e.ctrl.signal),
        (piece) => {
          if (!piece || over) return;
          if (!owner) {
            owner = e;
            e.firstText = since();
            if (timer !== undefined) clearTimeout(timer);
            for (const x of entries) if (x !== e && x.state === 'running') stop(x);
          }
          if (owner === e) onText(piece);
        },
        e.timing,
      ).then(
        (r) => {
          e.state = 'ok';
          e.result = r;
          settle();
        },
        (err) => {
          e.state = 'failed';
          e.error = err;
          settle();
        },
      );
    };

    launch(o.effort, false);
    if (o.spare) {
      timer = setTimeout(() => {
        timer = undefined;
        if (over || owner || o.signal.aborted) return;
        spareAt = since();
        o.onSpare?.();
        launch(o.spare!, true);
      }, o.spareMs ?? HAND_SPARE_MS);
    }
  });
}
