                                                                                                                                                                                                














export interface HoldDeps {
                                                                                                 
  focus: (on: boolean) => Promise<void>;
                                                                                               
                                                             
  fallbackTake?: () => Promise<void>;
                                          
  fallbackRelease?: () => Promise<void>;
  trace?: (line: string) => void;
}

export interface KeyboardHold {
                                                                                             
  held: boolean;
                                                                                           
  take(): Promise<void>;
                                                        
  release(): Promise<void>;
}

export function keyboardHold(deps: HoldDeps): KeyboardHold {
  const trace = deps.trace ?? (() => {});
  let wanted = false;
  let queue: Promise<void> = Promise.resolve();
  const hold: KeyboardHold = {
    held: false,
    take() {
      wanted = true;
      return enqueue();
    },
    release() {
      wanted = false;
      return enqueue();
    },
  };
  async function step() {
    if (wanted && !hold.held) {
      try {
        await deps.focus(true);
        hold.held = true;
        trace('focus taken');
        return;
      } catch (e) {
        trace(`overlay_focus unavailable ${String(e)}`);
      }
      try {
        await deps.fallbackTake?.();
        trace('focus asked (fallback)');
      } catch (e) {
        trace(`focus refused ${String(e)}`);
      }
    } else if (!wanted && hold.held) {
      hold.held = false;
      try {
        await deps.focus(false);
        trace('focus released');
        return;
      } catch {}
      try {
        await deps.fallbackRelease?.();
        trace('focus released (fallback)');
      } catch {}
    }
  }
  function enqueue(): Promise<void> {
    queue = queue.then(step, step);
    return queue;
  }
  return hold;
}
