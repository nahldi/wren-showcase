import type { SessionMsg } from '@shared/brain/sessions';
import type { StoredVisual } from '@shared/brain/history';

   
                                                                                   
                                                                                        
                                                                     
   

                                               
export type ChatRead = { msgs: SessionMsg[]; unreadable: boolean; error: string };

                                                                                  
const FENCE = /(```|~~~)[\s\S]*?(\1|$)/g;

                                           
export type Mood = 'working' | 'asking' | 'failed' | 'calm';

   
                                                                                        
                                                                                                
                                                                                                  
                                                                                               
             
   
function endsAsking(text: string): boolean {
  const body = text.replace(FENCE, ' ').trim();
  const sentences = body.split(/(?<=[.!?])\s+|\n+/).map((x) => x.replace(/^[\s>*_`#-]+|[\s*_`"')\]]+$/g, '')).filter(Boolean);
  const last = sentences.at(-1) ?? '';
  if (/\?$/.test(last)) return true;
                                                                                    
  if (/^(let me know|tell me) (if|whenever|when)\b/i.test(last)) return false;
  if (/^(please )?(confirm|approve|choose|pick|decide|let me know|tell me)\b/i.test(last)) return true;
                                                                 
  if (/^(want me to|should i|shall i|do you want|would you like)\b/i.test(last)) return true;
  if (/,?\s*please confirm\.?$/i.test(last)) return true;
  return /\b(your call|waiting (for|on) your|need your (ok|okay|approval|go-ahead|answer|confirmation))\b/i.test(last);
}

   
                                                                                                
                                                                                     
                                                                                    
   
const FAILED_LINE = /(^|\n)\s*(api error\b|error:|request failed|credit balance is too low|prompt is too long|stream (error|disconnected)|you('|’)ve hit your [\w ]{0,20}limit|usage limit (reached|exceeded)|session limit reached)/i;
const FAILED_CODE = /\b(overloaded_error|rate_limit_error)\b/;

                                                                     
function lastSaid(c: ChatRead | undefined): SessionMsg | null {
  const msgs = c?.msgs ?? [];
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role !== 'tool') return msgs[i];
  return null;
}

   
                                                                                     
  
                                                                                               
                                                                                            
                                                                                                  
                                                                                                
                                                                                              
                                     
   
export function sessionMood(s: { status?: string }, c: ChatRead | undefined, seenAt: number | undefined): Mood {
  if (s.status === 'busy') return 'working';
  const last = lastSaid(c);
  if (!last || last.role === 'user') return 'calm';
  if ((seenAt ?? 0) >= last.at_ms) return 'calm';
                                                                                                    
  const prose = last.text.replace(FENCE, '\n');
  const t = prose.length > 1200 ? `${prose.slice(0, 400)}\n${prose.slice(-800)}` : prose;
  if (FAILED_LINE.test(t) || FAILED_CODE.test(t)) return 'failed';
  if (endsAsking(last.text.slice(-2000))) return 'asking';
  return 'calm';
}

                                                                                                
export function sessionPreview(c: ChatRead | undefined, lastPrompt = ''): string {
  const last = lastSaid(c);
                                                                                                     
  const plain = (t: string) =>
    t
      .replace(FENCE, '\n')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .split('\n')
      .map((l) => l.replace(/^\s*(#+|>+|[-*+]|\d+\.)\s+/, '').replace(/(\*\*|__|~~|`|\*)(?=\S)(.+?)(?<=\S)\1/g, '$2').replace(/`/g, '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .map((l, i, all) => (i < all.length - 1 && !/[.!?:;,]$/.test(l) ? `${l}.` : l))
      .join(' ')
      .slice(0, 160);
  if (last) {
                                                                                                     
                                                                                                                   
                                                                                        
                                                                      
    const t = plain(last.text);
    if (t) return last.role === 'user' ? `You: ${t}` : t;
  }
  const p = plain(lastPrompt);
  return p ? `You: ${p}` : '';
}

                                                                                                   
export const seenAt = new Map<string, number>();

                                                                                                
export function markSeen(id: string, c: ChatRead) {
  const newest = c.msgs.reduce((n, m) => Math.max(n, m.at_ms), 0);
  if (newest > (seenAt.get(id) ?? 0)) seenAt.set(id, newest);
}

                                                                            
export type PastChat = { id: string; at: number; title: string; turns: { question: string; answer: string; error: string; visual?: StoredVisual }[] };

                                                                                             
export function groupChats(rows: { id: string; at: number; question: string; answer: string; error?: string; threadId?: string; visual?: StoredVisual }[], max = 30): PastChat[] {
  const by = new Map<string, { at: number; turns: { question: string; answer: string; error: string; at: number; visual?: StoredVisual }[] }>();
  for (const r of rows) {
    const id = r.threadId ?? r.id;
    const c = by.get(id) ?? { at: 0, turns: [] };
    c.at = Math.max(c.at, r.at);
                                                                                     
    c.turns.push({ question: r.question, answer: r.answer, error: r.error ?? '', at: r.at, ...(r.visual ? { visual: r.visual } : {}) });
    by.set(id, c);
  }
  return [...by.entries()]
    .map(([id, c]) => {
      const turns = c.turns.sort((a, b) => a.at - b.at);
      const title = (turns.find((t) => t.question.trim())?.question ?? 'Untitled chat').replace(/\s+/g, ' ').trim();
      return { id, at: c.at, title, turns: turns.map(({ question, answer, error, visual }) => ({ question, answer, error, ...(visual ? { visual } : {}) })) };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, max);
}

   
                                                                                                                                                                                                            
   




export function chatVisual<T extends { id: string; at: number; threadId?: string; visual?: StoredVisual }>(rows: T[], turn: T): StoredVisual | undefined {
  if (turn.visual) return turn.visual;
  const chat = turn.threadId ?? turn.id;
  return rows
    .filter((r) => r.visual && r.at <= turn.at && (r.threadId ?? r.id) === chat)
    .sort((a, b) => b.at - a.at)[0]?.visual;
}
