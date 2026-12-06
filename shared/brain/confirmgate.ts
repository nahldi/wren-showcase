   
                                                                                  
  
                                                                                                
                                                                                               
                                                                 
  
                                                            
                                                                                        
                                                                                             
                                                                                             
  
                                       
   

export const ARM_MS = 600;

export type GateCard<R> = R & { id: number; shownAt: number };

export type ConfirmGate<R> = {
                                                                        
  request(req: R): Promise<boolean>;
                                                                                                  
  answer(id: number | undefined, yes: boolean): boolean;
                                                    
  armed(id: number | undefined): boolean;
                                                                                         
  cancelAll(): void;
};

export function confirmGate<R extends { danger?: boolean }>(show: (card: GateCard<R> | null) => void, now: () => number = () => Date.now()): ConfirmGate<R> {
  type Item = { id: number; req: R; resolve: (yes: boolean) => void };
  const queue: Item[] = [];
  let current: (Item & { shownAt: number }) | null = null;
  let next = 1;

  const pump = () => {
    if (current) return;
    const it = queue.shift();
    if (!it) {
      show(null);
      return;
    }
    current = { ...it, shownAt: now() };
    show({ ...it.req, id: it.id, shownAt: current.shownAt });
  };

  const armed = (id: number | undefined) => !!current && current.id === id && (!current.req.danger || now() - current.shownAt >= ARM_MS);

  return {
    request(req) {
      return new Promise<boolean>((resolve) => {
        queue.push({ id: next++, req, resolve });
        pump();
      });
    },
    answer(id, yes) {
      if (!current || current.id !== id) return false;
      if (yes && !armed(id)) return false;
      const c = current;
      current = null;
      c.resolve(yes);
      pump();
      return true;
    },
    armed,
    cancelAll() {
      const all = [...(current ? [current] : []), ...queue.splice(0)];
      current = null;
      for (const c of all) c.resolve(false);
      show(null);
    },
  };
}
