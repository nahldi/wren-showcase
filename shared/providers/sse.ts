import type { StreamTiming } from './types';

                                                                                                
                                                                  
export function chunkTimer(timing: StreamTiming, at: () => number, push: (chunk: string) => void): (chunk: string) => void {
  return (chunk) => {
    const now = at();
    timing.firstChunk ??= now;
    timing.chunks = (timing.chunks ?? 0) + 1;
    timing.lastChunk = now;
    push(chunk);
  };
}

                                                                                     
export class SSE {
  private buf = '';
                                                                                     
  error: Error | null = null;
  constructor(private onEvent: (event: string, data: string) => void) {}

  push(chunk: string) {
    this.buf += chunk;
    let idx: number;
                                                   
    while ((idx = this.findBoundary()) >= 0) {
      const raw = this.buf.slice(0, idx);
      this.buf = this.buf.slice(idx).replace(/^(\r?\n){1,2}/, '');
      this.dispatch(raw);
    }
  }

  end() {
    if (this.buf.trim()) this.dispatch(this.buf);
    this.buf = '';
  }

  private findBoundary() {
    const a = this.buf.indexOf('\n\n');
    const b = this.buf.indexOf('\r\n\r\n');
    if (a < 0) return b;
    if (b < 0) return a;
    return Math.min(a, b);
  }

  private dispatch(raw: string) {
    let event = 'message';
    const data: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (!data.length) return;
    try {
      this.onEvent(event, data.join('\n'));
    } catch (e) {
      this.error ??= e instanceof Error ? e : new Error(String(e));
    }
  }

                                          
  check() {
    if (this.error) throw this.error;
  }
}

                                              
export class NDJSON {
  private buf = '';
  error: Error | null = null;
  constructor(private onObj: (o: any) => void) {}
  push(chunk: string) {
    this.buf += chunk;
    let i: number;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim();
      this.buf = this.buf.slice(i + 1);
      if (!line) continue;
      let obj: any;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      try {
        this.onObj(obj);
      } catch (e) {
        this.error ??= e instanceof Error ? e : new Error(String(e));
      }
    }
  }
  check() {
    if (this.error) throw this.error;
  }
}
