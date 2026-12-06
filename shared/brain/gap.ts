                                                                                
  
                                                                                          
                                                                                               
                                                                                
                                                                                              
                                                             
  
                                                                                              
                                                                                     

                                                                                                      
export const GAP_CUT = 240;

                                                                                           
export const BLOCKED_LINE = 'The model declined this one. I can explain the idea behind it instead.';

                                                                                              
                                     
export const GAP_ASK_NOT_KEPT = 'An ask that was not kept, because history is off';

                                                                                                
export const EXPLAIN_CHIP = 'Explain the idea';

                                                                        
const AP = "['\\u2019]";
                                                                                           
const SOFT = '(?:\\s+(?:really|simply|just|honestly|unfortunately|currently|also|still|actually|sadly|possibly|quite|even|yet|fully|completely|always|personally|exactly|directly|physically))*';

                                                                                                
const FIRST_PERSON = new RegExp(
  `\\bI(?:${SOFT}\\s+(can${AP}?t|cannot|can not|am not able to|am unable to|am not allowed to|am not permitted to|do not have|don${AP}?t have|have no way (?:to|of)|won${AP}?t|will not)|${AP}m${SOFT}\\s+(not able to|unable to|not allowed to|not permitted to|not going to be able to))(?![\\w${AP.slice(1, -1)}])`,
  'i',
);

                                                                                                       
const OTHER_FORMS = [
  new RegExp(`(?:\\bnot|n${AP}t) something I(?:\\s+am|${AP}m)?\\s+(?:can|able|allowed)\\b`, 'i'),
  new RegExp(`\\b(?:beyond|outside(?: of)?)\\s+(?:what I(?:\\s+am|${AP}m)?\\s+(?:can|able)|my (?:abilities|capabilities|reach))\\b`, 'i'),
  /\b(?:no way|not possible|impossible) for me to\b/i,
  /\bI lack (?:the ability|the means|the tools?|a way|access|permission)\b/i,
  new RegExp(`\\bI(?:\\s+am|${AP}m) not (?:capable of|set up to|equipped to|built to|designed to)\\b`, 'i'),
];
                                                                                        
const ONLY_NOT_KNOWING = /^\s+(?:know|tell|verify|confirm|say|be sure|be certain)(?:ing)?\b/i;
                                                                                                    
const ONLY_UNDER_A_CONDITION = /\b(?:without|unless|until)\b/i;

   
                                                                                             
                                                                                                  
                                                                                              
   
const NOT_A_REFUSAL = new RegExp(
  `^${SOFT}\\s+(?:say\\b|be (?:sure|certain|more)|know\\b|think of|find\\b|recommend\\b|stress\\b|emphasi[sz]e|overstate|imagine|guarantee|promise|predict|rule out|help (?:but\\b|\\w+ing\\b)|wait\\b|agree\\b|speak (?:to|for)|comment\\b|believe|argue|fault\\b|blame|thank|resist|make out|confirm|verify|determine|pinpoint|identify|spot\\b|detect|reproduce|pretend|complain|vouch|recall\\b|remember (?:the|exactly|which|what|whether|if|off)\\b|tell(?!\\s+you\\b))`,
  'i',
);
                                                                                                  
const SEES_A_THING = new RegExp(
  `^${SOFT}\\s+see\\s+(?:(?:your|the|this|that|any|what(?:${AP}s| is) on (?:your|the))\\s+)?(?:screens?|displays?|monitors?|images?|pictures?|photos?|files?|attachments?|videos?|pages?|windows?|desktop)\\b`,
  'i',
);
const SEES = new RegExp(`^${SOFT}\\s+see\\b`, 'i');
                                                                                               
const LACKS_A_MEANS = /^\s+(?:a way|any way|the ability|the tools?|a tool|access|permission|the means|hands|a mouse|a keyboard|a body)\b/i;
                                                                                                     
const WILL_NOT_DO = /^\s+(?:be able to|do|help|assist|provide|write|make|build|create|generate|run|open|click|send|share|give|produce|draw|show)\b/i;
                                                                                
const CONDITIONAL = /\b(?:if|when|whenever|unless|whether|in case|until|so that|should)\s*$/i;

                                                                                              
                                                                               
const CURLY_DOUBLE = new RegExp('\\u201C[^\\u201D\\n]{0,400}\\u201D', 'g');
const CURLY_SINGLE = new RegExp('(^|[\\s(\\[])\\u2018(?:[^\\u2019\\n]|\\u2019(?=\\w))*\\u2019(?=$|[\\s)\\].,;:!?])', 'gm');

   
                                                                                               
                                                                                            
                                                                        
   
export function ownVoice(answer: string): string {
  return String(answer ?? '')
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/"[^"\n]{0,400}"/g, ' ')
    .replace(CURLY_DOUBLE, ' ')
    .replace(/(^|[\s(\[])'(?:[^'\n]|'(?=\w))*'(?=$|[\s)\].,;:!?])/gm, '$1 ')
    .replace(CURLY_SINGLE, '$1 ');
}

                                                                   
function declines(sentence: string): boolean {
  for (const re of OTHER_FORMS) {
    const o = re.exec(sentence);
    if (!o) continue;
    const after = sentence.slice(o.index + o[0].length);
    if (!ONLY_NOT_KNOWING.test(after) && !ONLY_UNDER_A_CONDITION.test(after)) return true;
  }
  const m = FIRST_PERSON.exec(sentence);
  if (!m) return false;
  if (CONDITIONAL.test(sentence.slice(0, m.index))) return false;
  const form = (m[1] ?? m[2] ?? '').toLowerCase();
  const rest = sentence.slice(m.index + m[0].length);
  if (ONLY_UNDER_A_CONDITION.test(rest)) return false;
  if (/have$/.test(form)) return LACKS_A_MEANS.test(rest);
  if (/^(?:won|will)/.test(form)) return WILL_NOT_DO.test(rest);
  if (/no way/.test(form)) return !ONLY_NOT_KNOWING.test(rest);
  if (/allowed|permitted/.test(form)) return true;
                                                                                     
  if (SEES.test(rest)) return SEES_A_THING.test(rest);
  return !NOT_A_REFUSAL.test(rest);
}

const squeeze = (text: string) => String(text ?? '').replace(/\s+/g, ' ').trim();
const cut = (text: string) => (text.length > GAP_CUT ? `${text.slice(0, GAP_CUT - 3).trimEnd()}...` : text);

   
                                                                                            
  
                                                                                            
                                                                                            
                                                           
   
export function decline(answer: string): string | null {
                                                                                             
                                                              
  for (const raw of ownVoice(answer).split(/(?<=[.!?])\s+|\n\s*\n+|\n(?=\s*(?:[-*]|\d+[.)])\s)/)) {
    const sentence = squeeze(raw).replace(/^(?:[-*]|\d+[.)])\s+/, '');
    if (sentence && declines(sentence)) return cut(sentence);
  }
  return null;
}

                                                                          
export function cutAsk(question: string): string {
  return cut(squeeze(question));
}

export type GapReason = 'declined' | 'blocked';
export type Gap = { reason: GapReason; said: string; why?: string };

   
                                                               
  
                                                                                               
                                                                                               
                                                                                               
                                                                                        
   
export function gapOf(turn: { answer: string; acted: boolean; blocked?: string | null }): Gap | null {
  if (turn.blocked) return { reason: 'blocked', said: BLOCKED_LINE, why: turn.blocked };
  if (turn.acted) return null;
  const said = decline(turn.answer);
  return said ? { reason: 'declined', said } : null;
}

                                                                                                    
const BLOCK_STOPS = /^(?:refusal|content_filter|SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY|IMAGE_PROHIBITED_CONTENT|MODEL_ARMOR)$/;

   
                                                                                  
  
                                                                                        
                                                                                                
                                                                                             
                                                                    
   
export function blockedStop(stop: string | undefined | null): string | null {
  if (!stop) return null;
  if (/^BLOCKED_/.test(stop)) return `prompt ${stop.slice(8).toLowerCase() || 'blocked'}`;
  return BLOCK_STOPS.test(stop) ? stop.toLowerCase() : null;
}

                                                                                          
export function blockedError(e: unknown): string | null {
  const why = (e as { blocked?: unknown } | null | undefined)?.blocked;
  return typeof why === 'string' && why ? why.slice(0, 80) : null;
}

   
                                                                                             
                                                                                           
                                                                                            
                   
   
export function explainBlock(ask: string): string {
  const about = cutAsk(ask);
  return [
    '<explain_the_idea>',
    about
      ? `The request before this one was declined by the model's safety layer: <declined_request>${about}</declined_request>`
      : "The request before this one was declined by the model's safety layer.",
    'They tapped "Explain the idea". Explain the general idea behind what they were asking about, at a conceptual level and in plain words: what it is, how it works in principle and why it matters.',
    'Give no step-by-step instructions and nothing of the kind that was declined. If even the idea cannot be explained, say what you can help with instead.',
    '</explain_the_idea>',
  ].join('\n');
}

   
                                                                                            
  
                                                                                             
                                                                                           
                                                    
   
export function gapCounts(rows: { at: number }[], now: number, offsetMin: number = -new Date(now).getTimezoneOffset()): { today: number; days: { day: string; n: number }[] } {
  const dayOf = (at: number) => new Date(at + offsetMin * 60_000).toISOString().slice(0, 10);
  const byDay = new Map<string, number>();
  for (const r of rows) {
    if (!Number.isFinite(r.at) || r.at <= 0) continue;
    const day = dayOf(r.at);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const days = [...byDay.entries()].map(([day, n]) => ({ day, n })).sort((a, b) => (a.day < b.day ? 1 : -1));
  return { today: byDay.get(dayOf(now)) ?? 0, days };
}
