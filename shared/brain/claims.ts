                                                                                                                                                                                                                                                              















import { isMark, type Directive } from './directives';

export type ClaimKind = 'remember' | 'forget' | 'remind' | 'task' | 'routine' | 'session_send' | 'copy' | 'open' | 'type' | 'switch_model' | 'watch' | 'point';

type Rule = {
  kind: ClaimKind;
                                                                  
  needs: string[];
                                             
  re: RegExp;
                                                           
  correction: string;
                                                                                                
  pending?: string;
};

                                                                             
const RULES: Rule[] = [
  {
    kind: 'remember',
    needs: ['remember'],
    re: /\b(i(?:'ve| have)? (?:saved|stored|noted|remembered|written (?:that |this )?down)|saved that|noted that|i(?:'ll| will) remember|remembering that)\b|^\s*(?:saved|noted|got it, (?:saved|noted))\b/im,
    correction: 'I did not actually save that, so it is not in your memory.',
    pending: 'I have not saved that yet: it is waiting for you to confirm.',
  },
  {
    kind: 'forget',
    needs: ['forget'],
    re: /\b(i(?:'ve| have)? (?:forgotten|deleted|removed) (?:that|it|those)|forgotten that)\b|^\s*(?:forgotten|deleted)\b/im,
    correction: 'I did not actually delete that, so it is still in your memory.',
    pending: 'I have not deleted that yet: it is waiting for you to confirm.',
  },
  {
    kind: 'remind',
    needs: ['remind'],
    re: /\b(i(?:'ve| have)? set (?:a |the )?(?:reminder|timer)|i(?:'ll| will) remind you|reminder set|timer set|i(?:'ve| have)? got (?:a |that )?(?:reminder|timer))\b/im,
    correction: 'I did not actually set that reminder, so nothing will prompt you.',
    pending: 'I have not set that reminder yet: it is waiting for you to confirm.',
  },
  {
    kind: 'task',
                                                                                          
                                                                                               
              
    needs: ['task', 'routine'],
    re: /\b(i(?:'ve| have)? (?:started|kicked off|set (?:it|that) (?:going|running))|started (?:it|that|a task|working)|(?:it|that|this)(?:'s| is) (?:now )?running\b|working on (?:it|that) in the background|i(?:'ll| will) tell you when (?:it|that)(?:'s| is) done|i(?:'ve| have)? handed (?:it|that) (?:to|off))\b|^\s*started it\b/im,
    correction: 'I did not actually start that, so nothing is running.',
    pending: 'I have not started that yet: it is waiting for you to confirm.',
  },
  {
    kind: 'routine',
    needs: ['routine'],
                                                                                                 
                                                                                        
    re: /\b(i(?:'ve| have)? (?:set up|scheduled|created|added|made) (?:a |an |the |that |this |your )?(?:(?:new|daily|weekly|hourly|recurring|repeating) )?routine|(?:the |that |your )?routine (?:is|has been) (?:now )?(?:set up|scheduled|created|in place)|i(?:'ve| have)? (?:scheduled|set) (?:it|that|this) (?:up )?to (?:run|repeat)|(?:it|that|this)(?:'ll| will) (?:now )?run every (?:day|week|hour|morning|evening|night|weekday|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d+ (?:minutes|hours|days|weeks)))\b|^\s*routine (?:set up|scheduled|created)\b/im,
    correction: 'I did not actually set up that routine, so nothing will run.',
    pending: 'I have not set up that routine yet: it is waiting for you to confirm.',
  },
  {
    kind: 'session_send',
    needs: ['session_send'],
    re: /\b(i(?:'ve| have)? (?:sent|passed|messaged|forwarded) (?:it|that|them|the message)|sent (?:it|that) (?:to|over)|message sent)\b|^\s*sent\b/im,
    correction: 'I did not actually send that, so the other session has not seen it.',
    pending: 'I have not sent that yet: it is waiting for you to confirm.',
  },
  {
    kind: 'copy',
    needs: ['copy'],
    re: /\b(i(?:'ve| have)? copied|copied (?:it|that) (?:to|for)|(?:it|that)(?:'s| is) (?:now )?(?:on|in) your clipboard)\b|^\s*copied\b/im,
    correction: 'I did not actually copy that, so your clipboard is unchanged.',
  },
  {
    kind: 'open',
    needs: ['open'],
    re: /\b(i(?:'ve| have)? opened|opening (?:it|that) (?:now|for you))\b|^\s*opened\b/im,
    correction: 'I did not actually open that.',
  },
  {
    kind: 'type',
    needs: ['type'],
    re: /\b(i(?:'ve| have)? (?:typed|filled (?:it|that) in|written (?:it|that) in)|typed (?:it|that) in)\b|^\s*typed it\b/im,
    correction: 'I did not actually type that in.',
  },
  {
    kind: 'switch_model',
    needs: ['switch_model'],
    re: /\b(i(?:'ve| have)? switched|switching (?:to|over to) \w+ now|(?:now|from now on) (?:i(?:'m| am) )?(?:using|on) \w+)\b|^\s*switched\b/im,
    correction: 'I did not actually switch, so the same model is still answering.',
  },
  {
    kind: 'point',
    needs: ['point'],
                                                                                              
                                                                                              
                                                                                               
                                                                      
    re: /\b(i(?:'ve| have)? (?:marked|circled|highlighted|ringed|framed|underlined|boxed|ticked|spotlighted|pointed (?:at|to)|crossed (?:it|that|them) out|struck (?:it|that|them) through|drawn (?:a |an )?(?:ring|circle|box|frame|arrow|line|note|card|graph|chart|timeline)|put (?:a |an )?(?:note|card|arrow|number|badge)|numbered (?:them|those|these|it|the steps)? ?(?:on|up on) (?:your|the) screen|dimmed (?:everything|the rest|the screen))|marked (?:it|that) (?:on|for)|highlighted (?:it|that)\b|circled (?:it|that)\b)/im,
    correction: 'I did not actually mark anything on your screen.',
    pending: 'I could not draw that on your screen, so there is nothing there to look at.',
  },
  {
    kind: 'watch',
    needs: ['watch'],
                                                                                               
                                                                           
    re: /\b(i(?:'ll| will) (?:watch\b|keep an eye)|i(?:'m| am) watching\b|watching (?:it|that|for) )/im,
    correction: 'I am not actually watching for that, so nothing will tell you when it happens.',
  },
];

                                                                                      
const NOT_A_CLAIM = [
  /\b(you can|you could|you(?:'ll| will) need to|to save|if you want me to|do you want me to|should i|shall i|i can|i could|would you like)\b/i,
                                                   
  /\b(i (?:cannot|can't|could not|couldn't|did not|didn't|won't|will not) )/i,
];

   
                                                                                             
                                                                                          
                                                                                                
                                                               
   
export type ClaimState = 'missing' | 'pending';

export type UnbackedClaim = { kind: ClaimKind; state: ClaimState; correction: string; matched: string };

                                                                                            
export type ClaimContext = {
                                                                                             
                                                         
  outcomes?: { name: string; ok: boolean }[];
                                                                                               
                                                                                            
                                                        
  drew?: number;
};

   
                                                                                           
                                                                                     
   
export function unbackedClaims(answer: string, directives: Directive[] = [], ctx: ClaimContext = {}): UnbackedClaim[] {
  const text = (answer ?? '').trim();
  if (!text) return [];

  const written = new Set<string>();
  let pointsWritten = 0;
  for (const d of directives) {
    if (d.type === 'act') written.add(d.name);
                                                                                           
                                                                                             
    else if (isMark(d)) pointsWritten++;
  }
  const finished = new Map<string, boolean>();
  for (const o of ctx.outcomes ?? []) finished.set(o.name, o.ok);
  const drew = ctx.drew ?? pointsWritten;                                                

  const out: UnbackedClaim[] = [];
  for (const rule of RULES) {
    const m = rule.re.exec(text);
    if (!m) continue;
                                                                                              
    const around = sentenceAround(text, m.index);
    if (NOT_A_CLAIM.some((re) => re.test(around))) continue;

    const state = rule.kind === 'point' ? pointState(pointsWritten, drew) : actState(rule.needs, written, finished);
    if (!state) continue;                                                              
    out.push({
      kind: rule.kind,
      state,
      correction: state === 'pending' ? rule.pending ?? rule.correction : rule.correction,
      matched: m[0].trim().slice(0, 60),
    });
  }
  return out;
}

function actState(needs: string[], written: Set<string>, finished: Map<string, boolean>): ClaimState | null {
  for (const n of needs) {
    if (finished.has(n)) return finished.get(n) === false ? null : null;                              
    if (written.has(n)) return 'pending';                             
  }
  return 'missing';
}

function pointState(written: number, drew: number): ClaimState | null {
  if (drew > 0) return null;
                                                                                  
  return written > 0 ? 'pending' : 'missing';
}

function sentenceAround(text: string, at: number): string {
  const start = Math.max(0, text.lastIndexOf('.', at) + 1, text.lastIndexOf('\n', at) + 1);
  const dot = text.indexOf('.', at);
  const nl = text.indexOf('\n', at);
  const ends = [dot, nl].filter((n) => n >= 0);
  const end = ends.length ? Math.min(...ends) + 1 : text.length;
  return text.slice(start, end);
}

                                                                                 
export function correctionLine(claims: UnbackedClaim[]): string {
  if (!claims.length) return '';
  if (claims.length === 1) return claims[0].correction;
                                                                                 
  const order: ClaimKind[] = ['remember', 'task', 'routine', 'session_send', 'remind', 'forget', 'type', 'copy', 'open', 'switch_model', 'watch', 'point'];
  const sorted = claims.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return `${sorted[0].correction} The same goes for the rest of what I just said I did.`;
}
