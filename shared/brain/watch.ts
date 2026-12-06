                                                                                             
                                                                                             
                                                                              
import { ipc } from '../ipc';
import * as store from './store';

export type Watch = {
  id: string;
  what: string;
  until: number;
                                                         
  checks: number;
  hits: number;
                                                                      
  captures?: number;
};

let active: Watch | null = null;
let stop: (() => void) | null = null;
let onSay: ((line: string) => void) | null = null;

export function onAlert(fn: (line: string) => void) {
  onSay = fn;
}

export function current(): Watch | null {
  return active;
}

export function cancelWatch() {
  const had = !!active;
  stop?.();
  stop = null;
  active = null;
  if (had) void told();
}

   
                                                                                 
  
                                                                                             
                                                                                             
                                                      
   
let registered = false;
async function told() {
  const { registerWatch } = await import('./turn');
  if (!registered) {
    registered = true;
    registerWatch(
      () => (active ? { what: active.what, until: active.until } : null),
      () => cancelWatch(),
    );
  }
  const t = await import('./turn');
  t.loopsPing();
}

                                                                                          
export function startWatch(what: string, minutes: number) {
  cancelWatch();
  void told();
  const w: Watch = { id: `w${Date.now().toString(36)}`, what, until: Date.now() + Math.min(30, Math.max(1, minutes)) * 60_000, checks: 0, hits: 0 };
  active = w;

                                                                                                                                                                                                                                                                                                                             











  const TICK_MS = 2500;
  const FLOOR_MIN_MS = 5_000;
  const FLOOR_MAX_MS = 30_000;
  let floorMs = FLOOR_MIN_MS;
  let lastShot = 0;
  let front = '';
  let baseline: string | null = null;
  let busy = false;
  let timer: number | undefined;
                                                                                               
  let captures = 0;
                                                                                              
                                                                                               
                                                                                            
  let blind = 0;
  let blindWhy = '';
  const BLIND_LIMIT = 3;

  const tick = async () => {
    if (!active || active.id !== w.id) return;
    if (Date.now() > w.until) {
      const line = `I stopped watching for ${w.what}. It did not happen in time.`;
      cancelWatch();
      onSay?.(line);
      return;
    }
    if (!busy) {
      busy = true;
      try {
        w.checks++;
                                                                                               
        let moved = false;
        try {
          const win = await ipc.activeWindow();
          const now = `${win?.process ?? ''}|${win?.title ?? ''}`;
          moved = !!front && now !== front;
          front = now;
        } catch {
                                                                                            
        }
        const due = Date.now() - lastShot >= floorMs;
        if (!moved && !due) {
          busy = false;
          timer = window.setTimeout(tick, TICK_MS);
          return;
        }
        lastShot = Date.now();
        captures++;
        const shots = await ipc.captureNow(false, 180);
        blind = 0;
        const sig = shots[0]?.jpeg_b64 ? hash(shots[0].jpeg_b64) : null;
        if (sig) {
          if (baseline == null) baseline = sig;
          else if (sig === baseline) {
                                                                                                 
                                                                 
            floorMs = Math.min(FLOOR_MAX_MS, Math.round(floorMs * 1.6));
          } else {
            baseline = sig;
            floorMs = FLOOR_MIN_MS;                                            
                                                                             
            if (await looksDone(w.what)) {
              const line = `${w.what} is done.`;
              cancelWatch();
              onSay?.(line);
              return;
            }
            w.hits++;
                                                                           
            if (w.hits >= 8) {
              const line = `I am still watching for ${w.what}, but I have checked enough times that I will stop now.`;
              cancelWatch();
              onSay?.(line);
              return;
            }
          }
        }
      } catch (e) {
        blind++;
        blindWhy = String((e as Error)?.message ?? e).slice(0, 200);
        if (blind >= BLIND_LIMIT) {
          const line = `I stopped watching for ${w.what} because I could not see your screen: ${blindWhy}`;
          cancelWatch();
          onSay?.(line);
          return;
        }
      }
      busy = false;
    }
    timer = window.setTimeout(tick, TICK_MS);
  };
  timer = window.setTimeout(tick, TICK_MS);
  stop = () => {
    window.clearTimeout(timer);
    if (captures) w.captures = captures;
  };
}

                                                                                              
                                                                                   
async function looksDone(what: string): Promise<boolean> {
                                                                                            
                                                                                               
                                                               
  const shots = await ipc.captureNow(false, 900);
  try {
    const { makeProvider, pick } = await import('../providers/registry');
    const choice = pick('fast') ?? pick('chat');
    if (!choice) return false;
    const prov = makeProvider(choice.provider);
    if (!prov) return false;
    if (!shots[0]) return false;
    let text = '';
    await prov.stream(
      {
        model: choice.model,
        effort: 'low',
        maxTokens: 8,
        system: 'You answer with exactly one word: YES or NO. Nothing else.',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', mime: 'image/jpeg', data: shots[0].jpeg_b64 },
              { type: 'text', text: `Looking at this screen, is this true now: "${what}"? Answer YES or NO.` },
            ],
          },
        ],
      },
      (c) => {
        text += c;
      },
    );
    return /\byes\b/i.test(text);
  } catch {
    return false;
  }
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 5) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

                                                                                             
export function watchCost(): string {
  return store.read('privacy.allMonitors', false)
    ? 'A 180 px grab of your main screen every 2.5 seconds while a watch is running.'
    : 'A 180 px grab of the active screen every 2.5 seconds while a watch is running.';
}
