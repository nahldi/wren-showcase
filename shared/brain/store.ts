                                                                                           
                                                                                                
                                             
import { ipc, listen, type UnlistenFn } from '../ipc';
import { setLocalOnly } from './net';
import { configure } from '../providers/registry';

export type Settings = any;

let settings: Settings = {};
let secretNames: string[] = [];
   
                                       
  
                                                                                            
                                                                                             
                                                                                          
                                                                                           
                                                                                             
                    
   
let secretsKnown = true;
let secretsDetail = '';
const watchers = new Set<(s: Settings) => void>();
let stops: UnlistenFn[] = [];
let started = false;

export function get(): Settings {
  return settings;
}

export function secrets(): string[] {
  return secretNames;
}

                                                                                          
export function secretsProblem(): string {
  return secretsKnown ? '' : secretsDetail;
}

                                                                                                
                                                                                      
export function has(secret: string): boolean {
  return secretsKnown && secretNames.includes(secret);
}

                                                                                      
export function read<T>(path: string, fallback: T): T {
  let cur: any = settings;
  for (const part of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return fallback;
    cur = cur[part];
  }
  return (cur ?? fallback) as T;
}

export function onChange(fn: (s: Settings) => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

function apply(next: Settings) {
  settings = next ?? {};
  setLocalOnly(!!read('localOnly', false));
  configure(settings, secretNames, secretsKnown);
  for (const w of watchers) {
    try {
      w(settings);
    } catch {}
  }
}

                                          
export async function start() {
  if (started) return;
  started = true;
  const [s, names] = await Promise.all([
    ipc.settingsGet().catch(() => ({})),
    ipc.secretNames().then(
      (n) => {
        secretsKnown = true;
        secretsDetail = '';
        return n;
      },
      (e) => {
        secretsKnown = false;
        secretsDetail = `Wren could not read the file your keys are saved in, so it cannot tell which ones you have. Nothing has been changed, and your saved keys are still there: ${String((e as Error)?.message ?? e).slice(0, 200)}`;
        return null;
      },
    ),
  ]);
  secretNames = names ?? [];
  apply(s);
  stops.push(await listen<Settings>('settings', (e) => apply(e.payload)));
  stops.push(
                                                                                               
                               
    await listen<string[]>('secrets', (e) => {
      secretNames = e.payload ?? [];
      secretsKnown = true;
      secretsDetail = '';
      apply(settings);
    }),
  );
}

export function stop() {
  for (const s of stops) {
    try {
      s();
    } catch {}
  }
  stops = [];
  watchers.clear();
  started = false;
}

                                                                                       
export async function set(patch: any) {
  const next = await ipc.settingsSet(patch);
  apply(next);
  return next;
}

                                                                                              
export async function setLocalOnlyMode(on: boolean) {
  await set({ localOnly: !!on });
}

export function localOnly(): boolean {
  return !!read('localOnly', false);
}
