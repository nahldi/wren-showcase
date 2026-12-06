                                                                                           
                             
  
                                                                                               
                                                                                                
                                                    
import { ipc } from '../ipc';

export type FailKind = 'session-send' | 'session-create' | 'turn' | 'task' | 'provider' | 'memory' | 'history' | 'gap';

export type FailEntry = {
  at: number;
  kind: FailKind;
                                                             
  what: string;
                                                        
  command?: string;
                                                                
  stderr?: string;
                                                     
  reason?: string;
  provider?: string;
  model?: string;
                                                                                                  
  said?: string;
};

const FILE = 'logs/errors.jsonl';
const MAX_FIELD = 2000;

let queue: Promise<void> = Promise.resolve();
let recent: FailEntry[] = [];

                                                                                  
export function redact(text: string): string {
  return String(text ?? '')
    .replace(/\{\{secret:[^}]*\}\}/g, '{{secret}}')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{16,}|xox[baprs]-[A-Za-z0-9-]{8,})\b/g, '<redacted>')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}[.A-Za-z0-9_-]*/g, '<redacted-jwt>')
    .replace(/((?:api[-_ ]?key|authorization|bearer|token|password)\s*[:=]\s*)\S+/gi, '$1<redacted>')
    .slice(0, MAX_FIELD);
}

                                                                                      
export function fail(entry: Omit<FailEntry, 'at'>): void {
  const row: FailEntry = {
    at: Date.now(),
    kind: entry.kind,
    what: redact(entry.what),
    command: entry.command ? redact(entry.command) : undefined,
    stderr: entry.stderr ? redact(entry.stderr) : undefined,
    reason: entry.reason,
    provider: entry.provider,
    model: entry.model,
  };
  recent.push(row);
  if (recent.length > 50) recent.splice(0, recent.length - 50);
                                                                        
    
                                                                                              
                                                                                             
                                                                                                 
                                                                                                 
                                                                                                 
                                                                                       
    
                                                                                                 
                                                                                               
                                                       
  queue = queue
    .then(() =>
      ipc.errorLogAdd(row.kind, row.what, {
        command: row.command,
        stderr: row.stderr,
        reason: row.reason,
        provider: row.provider,
        model: row.model,
        at: row.at,
      }),
    )
    .catch(() => {});
}

   
                                                                                            
                                
  
                                                                                                 
                                                                                               
                                                                                             
                                                                                                
                                                                                                
                                                                           
   
export function gap(entry: { ask: string; said: string; reason: 'declined' | 'blocked'; why?: string; provider?: string; model?: string }): void {
  const row: FailEntry = {
    at: Date.now(),
    kind: 'gap',
    what: redact(entry.ask),
    said: redact(entry.said),
    reason: entry.reason,
    stderr: entry.why ? redact(entry.why) : undefined,
    provider: entry.provider,
    model: entry.model,
  };
  recent.push(row);
  if (recent.length > 50) recent.splice(0, recent.length - 50);
  queue = queue
    .then(() =>
      ipc.errorLogAdd(row.kind, row.what, {
        said: row.said,
        reason: row.reason,
        stderr: row.stderr,
        provider: row.provider,
        model: row.model,
        at: row.at,
        level: 'gap',
      }),
    )
    .catch(() => {});
}

                                                                          
export function recentFailures(): FailEntry[] {
  return recent.slice().reverse();
}

                                                         
export async function list(limit = 100): Promise<FailEntry[]> {
  try {
                                                                                              
                                                                                        
    const rows = (await ipc.errorLogTail(limit)).map(toEntry);
    return rows.reverse().slice(0, limit);
  } catch {
    return [];
  }
}

export async function clear(): Promise<void> {
  recent = [];
                                                                                       
                                                       
  await ipc.errorLogClear().catch(() => {});
}

                                                                                           
  
                                                                                           
                                                                                             
                   
function toEntry(row: Record<string, unknown>): FailEntry {
  const at = typeof row.at === 'number' ? row.at : Date.parse(String(row.at ?? ''));
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  return {
    at: Number.isFinite(at) ? (at as number) : 0,
    kind: (str(row.kind) ?? str(row.area) ?? 'turn') as FailKind,
    what: str(row.what) ?? str(row.message) ?? '',
    command: str(row.command),
    stderr: str(row.stderr),
    reason: str(row.reason),
    provider: str(row.provider),
    model: str(row.model),
    said: str(row.said),
  };
}

                                                                                     
export const LOG_PATH = FILE;

                                                                                         
export function argvLine(program: string, args: string[]): string {
  return [program, ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))].join(' ');
}
