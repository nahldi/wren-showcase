                                                  
  
                                                                                               
                                                                                                 
                                                                                                 
                                                                                               
                                        
  
                                                                             
                                                                                     
                                                
                                                                              
                                                                                     
import { ipc } from '../ipc';

export type FileState = 'missing' | 'ok' | 'unreadable' | 'failed';

export type ReadOutcome = {
  state: FileState;
                                         
  text?: string;
                                                    
  detail?: string;
};

export function message(e: unknown): string {
  return String((e as any)?.message ?? e ?? '').slice(0, 300);
}

   
                                                                                               
                                                                                        
                         
   
export function missing(e: unknown): boolean {
  return /os error (2|3)\b|cannot find the (file|path)|no such file/i.test(message(e));
}

function parentOf(rel: string): { dir: string; name: string } {
  const norm = rel.replace(/\\/g, '/');
  const cut = norm.lastIndexOf('/');
  return cut < 0 ? { dir: '', name: norm } : { dir: norm.slice(0, cut), name: norm.slice(cut + 1) };
}

                                                                                                                                                                                                                                                                                                           










export async function readForUpdate(rel: string): Promise<ReadOutcome> {
  let text: string;
  try {
    text = await ipc.fsRead(rel);
  } catch (e) {
    if (missing(e)) return { state: 'missing' };
    const { dir, name } = parentOf(rel);
    let listed: string[] | null = null;
    try {
      listed = await ipc.fsList(dir);
    } catch {
      listed = null;
    }
    if (listed && listed.some((f) => f === name || f.replace(/\\/g, '/').endsWith(`/${name}`))) {
      return { state: 'unreadable', detail: `${rel} is on disk but could not be read: ${message(e)}` };
    }
    if (listed === null) return { state: 'failed', detail: `Wren could not read ${rel} or list its folder: ${message(e)}` };
    return { state: 'missing' };
  }
  return { state: 'ok', text };
}

                                                                                           
export async function readJsonForUpdate<T>(rel: string): Promise<ReadOutcome & { value?: T }> {
  const r = await readForUpdate(rel);
  if (r.state !== 'ok') return r;
  try {
                                                                                      
    const value = JSON.parse((r.text ?? '').replace(/^﻿/, '')) as T;
    return { state: 'ok', text: r.text, value };
  } catch (e) {
    return {
      state: 'unreadable',
      detail: `${rel} is on disk but is not readable JSON, so Wren has left it alone rather than overwriting it. ${message(e)}`,
    };
  }
}

                                                                               
export function mayWrite(state: FileState): boolean {
  return state === 'ok' || state === 'missing';
}

                                                            
export function holdingBack(rel: string, state: FileState, detail?: string): string {
  if (state === 'unreadable') return detail ?? `${rel} is on disk but Wren could not read it, so it has been left alone rather than overwritten.`;
  if (state === 'failed') return detail ?? `Wren could not reach its own data folder to read ${rel}, so nothing has been changed.`;
  return '';
}
