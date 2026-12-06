                                                              
                                                                                            
                                                                                          
                                                                                          
                                                                                          
                                                             
                                                                                           


















export type PlanStep = { do: 'click' | 'type'; what: string; text?: string };
export type Plan = {
                                                                                               
  hwnd: number;
                                                                              
  process: string;
  steps: PlanStep[];
  done: boolean[];
                               
  until: number;
                                                                                          
  last: number;
};

export const PLAN_MAX_STEPS = 12;
export const PLAN_MS = 5 * 60_000;
export const STEP_WHAT_MAX = 80;
export const STEP_TEXT_MAX = 400;

                                                                                                
                                                                                                 
                                                                                             
                                                                         
export const RISKY = /\b(delete|remove|erase|discard|uninstall|format|send|post|publish|submit|pay|buy|purchase|order|checkout|subscribe|unsubscribe|transfer|confirm|sign ?in|log ?in|sign ?up|sign ?out|log ?out|accept all|agree|install|allow|grant|reset|clear|empty|share|reply|forward|upload|approve|authorize|authorise|enable|disable|cancel|close account|deactivate|withdraw|donate|bid|book|sell|restart|shut ?down|turn off|overwrite|replace|merge|run|execute|leave|quit|exit)\b/i;
                                                                                     
export const ASSENT = /^(ok|okay|yes|yep|sure|continue|proceed|apply|accept|done|next|finish|got it|i agree|i understand)$/i;
                                                           
export const SECRET_FIELD = /pass ?word|pass ?code|pass ?phrase|\bpin\b|\bcvv\b|\bcvc\b|security code|card number|\bssn\b|social security|secret|api[ -]?key|token|seed phrase|private key/i;

                                                                                                
const FILLER = new Set(['the', 'a', 'an', 'this', 'that', 'it', 'its', 'my', 'your', 'on', 'in', 'to', 'of', 'for', 'and', 'or', 'click', 'press', 'tap', 'select', 'choose', 'tick', 'type', 'enter', 'fill', 'button', 'link', 'tab', 'field', 'box', 'checkbox', 'menu', 'item', 'option', 'icon', 'input', 'text']);
   
                                                                                                                                                                                                             
   

export function words(s: string): string[] {
  return (String(s ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => w.replace(/(?<=..)s$/, ''));
}

   
                                                    
  
                                                                                             
                                                                            
                                                                                                 
                                                                                               
                                         
  
                                                                                             
                                                                                   
   
export function names(step: string, control: string): boolean {
  const said = new Set(words(step));
  const named = new Set(words(control));
  if (!said.size || !named.size) return false;
  for (const w of named) if (!said.has(w)) return false;
  for (const w of said) if (!FILLER.has(w) && !named.has(w)) return false;
  return true;
}

                                                                                             
function bare(what: string): string {
                                                                                                   
  return (String(what ?? '').toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).filter((w) => !FILLER.has(w) && !FILLER.has(w.replace(/(?<=..)s$/, ''))).join(' ');
}

export type CleanPlan = { ok: true; steps: PlanStep[] } | { ok: false; why: string };

   
                                                                                              
                                                                                                 
                                                                                                 
                                                                                       
   
export function cleanPlan(raw: unknown, clean: (s: string) => { text: string; hidden: number }): CleanPlan {
  if (!Array.isArray(raw) || raw.length < 2) return { ok: false, why: 'A plan is for two steps or more. One step is asked about on its own.' };
  if (raw.length > PLAN_MAX_STEPS) return { ok: false, why: `That is more than ${PLAN_MAX_STEPS} steps, which is too many to say yes to at once. Ask for it in parts.` };
  const steps: PlanStep[] = [];
  for (const r of raw) {
    const kind = (r as any)?.do;
    if (kind !== 'click' && kind !== 'type') return { ok: false, why: 'A plan can only click and type.' };
    const what = clean(String((r as any)?.what ?? ''));
    const whatText = what.text.replace(/\s+/g, ' ').trim();
    if (!whatText || what.hidden || whatText.length > STEP_WHAT_MAX || !bare(whatText)) return { ok: false, why: 'A step did not name its control plainly, so I did not offer the plan.' };
    if (kind === 'click') {
      steps.push({ do: 'click', what: whatText });
      continue;
    }
    const text = clean(String((r as any)?.text ?? ''));
    if (!text.text.trim() || text.hidden || text.text.length > STEP_TEXT_MAX) return { ok: false, why: 'A step had no plain text to type, or too much, so I did not offer the plan.' };
    if (/[\r\n]/.test(text.text)) return { ok: false, why: 'A step would type a line break, which sends or runs what is typed. That is asked about on its own.' };
    if (SECRET_FIELD.test(whatText)) return { ok: false, why: 'I do not type into a password or card field, so I did not offer the plan.' };
    steps.push({ do: 'type', what: whatText, text: text.text });
  }
                                                                                             
                                  
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].do === 'type' && (i === 0 || steps[i - 1].do !== 'click')) return { ok: false, why: 'Each piece of typing has to come right after the click on its field, so I did not offer the plan.' };
  }
  return { ok: true, steps };
}

                                                                                              
export function risky(step: PlanStep): boolean {
  return step.do === 'click' && RISKY.test(step.what);
}

                                                                                                    
export function assent(step: PlanStep): boolean {
  return step.do === 'click' && ASSENT.test(bare(step.what));
}

                                                                                           
export function planLines(steps: PlanStep[]): string {
  return steps
    .map((s, i) => {
      const n = `${i + 1}. `;
      if (s.do === 'type') return `${n}Type "${s.text}" into ${s.what}`;
      const mark = risky(s) ? '  (this one sends, spends, deletes or signs in)' : assent(s) ? '  (this one agrees to whatever is on screen then)' : '';
      return `${n}Click ${s.what}${mark}`;
    })
    .join('\n');
}

export function newPlan(win: { hwnd: number; process: string }, steps: PlanStep[], now: number): Plan {
  return { hwnd: Number(win.hwnd) || 0, process: String(win.process ?? '').toLowerCase(), steps, done: steps.map(() => false), until: now + PLAN_MS, last: -1 };
}

export function left(plan: Plan): number {
  return plan.done.filter((d) => !d).length;
}

export type StepMatch = { ok: true; index: number } | { ok: false; why: string };

const live = (plan: Plan | null, hwnd: number, now: number): string | null => {
  if (!plan) return 'there is no approved plan';
  if (now > plan.until) return 'the approved plan has run out';
  if (!plan.hwnd || !hwnd || hwnd !== plan.hwnd) return 'this is another window than the plan was approved in';
  return null;
};

   
                                                                                              
                                                                                             
                                                                                                
                                                                                              
   
export function clickStep(plan: Plan | null, control: { name: string; kind: string } | null, hwnd: number, now: number): StepMatch {
  const dead = live(plan, hwnd, now);
  if (dead) return { ok: false, why: dead };
  if (!control || !control.name.trim()) return { ok: false, why: 'I could not read what that control is' };
  const p = plan as Plan;
  const index = p.steps.findIndex((s, i) => !p.done[i] && s.do === 'click' && names(s.what, control.name));
  if (index < 0) return { ok: false, why: 'that control is not a step of the plan you approved' };
  if (RISKY.test(control.name) && !risky(p.steps[index])) return { ok: false, why: 'it looks like it sends, spends, deletes or signs in, and the plan did not say so' };
  if (ASSENT.test(control.name.trim()) && !risky(p.steps[index]) && !assent(p.steps[index])) return { ok: false, why: 'it agrees to whatever is on screen, and the plan did not say so' };
  return { ok: true, index };
}

   
                                                                                              
                                                                                                 
                                                                                                 
                                                                                               
                                       
   
export function typeStep(plan: Plan | null, text: string, lastClicked: { name: string; kind: string } | null, hwnd: number, now: number): StepMatch {
  const dead = live(plan, hwnd, now);
  if (dead) return { ok: false, why: dead };
  const p = plan as Plan;
  const index = p.last + 1;
  const s = p.steps[index];
  if (p.last < 0 || !s || p.done[index] || s.do !== 'type') return { ok: false, why: 'typing is not the next step of the plan you approved' };
  if (s.text !== text) return { ok: false, why: 'that is not the text the plan gave for this step' };
  if (!lastClicked) return { ok: false, why: 'the field for this step was not the last thing clicked' };
  if (SECRET_FIELD.test(`${lastClicked.name} ${lastClicked.kind}`)) return { ok: false, why: 'I do not type into a password or card field' };
  return { ok: true, index };
}

   
                                                                                               
                                                                                                 
                                                                                   
   
export function nextTyping(plan: Plan, text: string): number {
  const index = plan.last + 1;
  const s = plan.last >= 0 ? plan.steps[index] : undefined;
  return s && !plan.done[index] && s.do === 'type' && s.text === text ? index : -1;
}

                                                                               
export function take(plan: Plan, index: number): Plan {
  plan.done[index] = true;
  plan.last = index;
  return plan;
}
