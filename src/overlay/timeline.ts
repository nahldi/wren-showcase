                                                                                                                    





















export const STAGES = ['heard', 'sent', 'token', 'speech', 'audio', 'card', 'box', 'closed', 'end'] as const;
export type Stage = (typeof STAGES)[number];

                                                                                                    
export const AUDIO_FLOOR = 0.02;

                                                                                  
                                                                                                
export const PAUSE_MS = 300;

export type BrainTimings = Partial<Record<'stt' | 'firstToken' | 'firstWord' | 'visualFirstBox' | 'total', number>>;

export class TurnTimeline {
  readonly kind: string;
  private readonly t0: number;
  private at: Partial<Record<Stage, number>> = {};
  private spoken: string[] = [];
  private words = 0;
  private firstAudio = 0;
  private lastAudio = 0;
  private marksAfterClose = 0;
  private heldMarks = 0;
  private heldSpeech = 0;
                                                                                    
  private quietFrom = 0;
                                                                                      
  private pauses: number[] = [];
  fallback = '';
  done = false;

  constructor(kind: string, t0: number) {
    this.kind = kind;
    this.t0 = t0;
  }

                                                                                      
  mark(stage: Stage, now: number) {
    if (this.at[stage] === undefined) this.at[stage] = Math.max(0, Math.round(now - this.t0));
  }

  has(stage: Stage) {
    return this.at[stage] !== undefined;
  }

                                      
  caption(text: string) {
    const t = text.trim();
    const n = t.split(/\s+/).filter(Boolean).length;
    if (!n) return;
    this.spoken.push(t);
    this.words += n;
  }

                                               
  level(v: number, now: number) {
    if (!(v >= AUDIO_FLOOR)) {
      if (this.firstAudio && !this.quietFrom) this.quietFrom = now;
      return;
    }
                                                                              
    if (this.quietFrom) {
      const gap = now - this.quietFrom;
      if (gap >= PAUSE_MS) this.pauses.push(Math.round(gap));
      this.quietFrom = 0;
    }
    if (!this.firstAudio) this.firstAudio = now;
    this.lastAudio = now;
    this.mark('audio', now);
  }

                                                                                                       
  ink(now: number) {
    if (this.at.closed !== undefined && now - this.t0 > this.at.closed) this.marksAfterClose++;
  }

                                                                                           
  held(what: 'mark' | 'speech') {
    if (what === 'mark') this.heldMarks++;
    else this.heldSpeech++;
  }

                                                                           
  line(how: 'done' | 'superseded' | 'error' | 'unfinished', voice: string, brain?: BrainTimings): string {
    const present = STAGES.filter((s) => this.at[s] !== undefined);
    const stages = ['up 0', ...present.map((s) => `${s} ${this.at[s]}`)].join(', ');
                                                                                                   
    let worst = '';
    let gap = -1;
    let prev: { s: string; t: number } = { s: 'up', t: 0 };
    for (const s of present) {
      if (s === 'closed') continue;
      const t = this.at[s]!;
      if (t - prev.t > gap) {
        gap = t - prev.t;
        worst = `${prev.s} to ${s} ${gap} ms`;
      }
      if (t >= prev.t) prev = { s, t };
    }
    const parts = [`timeline ${this.kind}, ${how}: ${stages} ms`];
    if (worst) parts.push(`longest ${worst}`);
    const audible = this.lastAudio > this.firstAudio ? this.lastAudio - this.firstAudio : 0;
    const voiced = voice.startsWith('system') ? 'the Windows voice, not measured by level' : voice;
    parts.push(`voice ${voiced || 'none'}${this.fallback ? `, ${this.fallback}` : ''}`);
    if (this.words) {
                                                                                                 
                                                                                                                    
      const wpm = audible >= 3000 && this.at.closed === undefined ? Math.round(this.words / (audible / 60000)) : null;
      parts.push(`spoke ${this.spoken.length} lines, ${this.words} words over ${(audible / 1000).toFixed(1)} s${wpm ? `, ${wpm} wpm` : ''}`);
    }
    if (this.firstAudio) {
      const s = (ms: number) => (ms / 1000).toFixed(1);
      parts.push(this.pauses.length
        ? `pauses over ${s(PAUSE_MS)} s: ${this.pauses.length}, longest ${s(Math.max(...this.pauses))} s (${this.pauses.slice(0, 12).map(s).join(', ')}${this.pauses.length > 12 ? ', ...' : ''})`
        : `pauses over ${s(PAUSE_MS)} s: 0`);
    }
    if (this.at.closed !== undefined) {
      const after = this.lastAudio && this.lastAudio - this.t0 > this.at.closed ? Math.round(this.lastAudio - this.t0 - this.at.closed) : 0;
      const held = this.heldMarks || this.heldSpeech ? `; refused from the stopped turn: ${this.heldMarks} marks, ${this.heldSpeech} starts of speech` : '';
      parts.push(`after the close: sound ${after ? `for ${after} ms more` : 'none'}, marks ${this.marksAfterClose}${held}`);
    }
    if (brain) {
      const b = (['stt', 'firstToken', 'firstWord', 'visualFirstBox', 'total'] as const).filter((k) => typeof brain[k] === 'number').map((k) => `${k} ${brain[k]}`);
      if (b.length) parts.push(`brain ${b.join(' ')}`);
    }
    if (this.spoken.length) {
      const said = this.spoken.map((l) => (l.length > 64 ? `${l.slice(0, 61)}...` : l)).join(' | ');
      parts.push(`lines: ${said.length > 900 ? `${said.slice(0, 897)}...` : said}`);
    }
    return parts.join('; ');
  }
}
