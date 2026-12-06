                                                                                                                                                                                                  










export const HUSH_MS = 120_000;

export type Hushed = 'speech' | 'words' | 'mark' | 'clear';

export class Hush {
  private until = 0;
  private ended = false;
  private readonly now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

                                                                                                     
  start(endsChat: boolean) {
    this.until = this.now() + HUSH_MS;
    this.ended = endsChat;
  }

  on(): boolean {
    if (this.until && this.now() > this.until) this.clear();
    return this.until > 0;
  }

                                                                                                 
  refuses(what: Hushed): boolean {
    return what !== 'clear' && this.on();
  }

                                                                                                
                                                                                  
  finish(): { endsChat: boolean } {
    const endsChat = this.on() && this.ended;
    this.clear();
    return { endsChat };
  }

  clear() {
    this.until = 0;
    this.ended = false;
  }
}
