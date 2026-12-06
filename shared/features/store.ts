                                                       
  
                                                                                             
                                                                                                
                                                                          
  
                                                                                       
                                                                                                 
                                                                                          
                                       
import { ipc } from '../ipc';

export type FileStore<T> = {
                                                                     
  read(): Promise<T>;
                            
  write(value: T): Promise<void>;
                                                                
  update(fn: (current: T) => T): Promise<T>;
                                                                                              
  invalidate(): void;
                                             
  rel: string;
};

export function message(e: unknown): string {
  return String((e as Error)?.message ?? e);
}

                                                                                               
                                                                                              
                                                                                                
export function missing(e: unknown): boolean {
  return /os error (2|3)\b|cannot find the (file|path)|no such file/i.test(message(e));
}

export function jsonFile<T>(rel: string, fallback: () => T): FileStore<T> {
  let cache: T | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const run = <R>(fn: () => Promise<R>): Promise<R> => {
    const next = queue.then(fn, fn);
                                                                                         
    queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const readNow = async (): Promise<T> => {
    if (cache !== null) return cache;
    let text: string;
    try {
      text = await ipc.fsRead(rel);
    } catch (e) {
                                                                                           
                                                                                            
                                                                                                 
      if (missing(e)) {
        cache = fallback();
        return cache;
      }
      throw new Error(`Wren could not read ${rel}: ${message(e)}`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.replace(/^﻿/, ''));
    } catch (e) {
                                                                                              
                                                                               
      throw new Error(`${rel} is on disk but is not readable JSON, so Wren has left it alone rather than overwriting it. ${message(e)}`);
    }
    cache = parsed == null ? fallback() : (parsed as T);
    return cache;
  };

  const writeNow = async (value: T): Promise<void> => {
    cache = value;
    await ipc.fsWrite(rel, JSON.stringify(value, null, 2));
  };

  return {
    rel,
    read: () => run(readNow),
    write: (value) => run(() => writeNow(value)),
    update: (fn) =>
      run(async () => {
        const next = fn(await readNow());
        await writeNow(next);
        return next;
      }),
    invalidate: () => {
      cache = null;
    },
  };
}

                                                                                               
export function newId(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

                                                                                                    
export async function dataPath(...parts: string[]): Promise<string> {
  const base = (await ipc.dataDir()).replace(/[\\/]+$/, '');
  return [base, ...parts.filter(Boolean)].join('\\').replace(/\//g, '\\');
}

                                                                                                    
export function line(value: unknown, max = 200): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, max);
}

                                                
export function text(value: unknown, max = 8000): string {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, max);
}
