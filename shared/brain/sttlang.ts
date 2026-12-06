                                                                                                                                                                                                                                                                                                                                                         













































                                                                                                 
                                                                 
export type Detection = { language: string; p: number; noSpeech: number; second: string; p2: number };

                                                                                         
export const DETECT_MIN_SECONDS = 2;

                                                                                              
export const LANG_FLOOR = 0.75;

                                                                                   
export const HOLD_FLOOR = 0.9;

                                                
export const NO_SPEECH_CEIL = 0.5;

                                                                                                
                                                       
export const MAX_MISSES = 3;

   
                                                                        
  
                                                                                                  
                                                                                                 
                                                                                          
   
export function pickLanguage(logits: ArrayLike<number>, langs: readonly (readonly [number, string])[], noSpeechId = -1): Detection | null {
  let top = -Infinity;
  for (const [id] of langs) {
    const v = logits[id];
    if (Number.isFinite(v) && v > top) top = v;
  }
  if (!langs.length || top === -Infinity) return null;
  let sum = 0;
  const shares: { code: string; e: number }[] = [];
  for (const [id, code] of langs) {
    const v = logits[id];
    const e = Number.isFinite(v) ? Math.exp(v - top) : 0;
    sum += e;
    shares.push({ code, e });
  }
  shares.sort((a, b) => b.e - a.e);
  let noSpeech = 0;
  if (noSpeechId >= 0 && Number.isFinite(logits[noSpeechId])) {
                                                                                  
    let all = -Infinity;
    for (let i = 0; i < logits.length; i++) if (Number.isFinite(logits[i]) && logits[i] > all) all = logits[i];
    let total = 0;
    for (let i = 0; i < logits.length; i++) if (Number.isFinite(logits[i])) total += Math.exp(logits[i] - all);
    noSpeech = Math.exp(logits[noSpeechId] - all) / total;
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { language: shares[0].code, p: round(shares[0].e / sum), noSpeech: round(noSpeech), second: shares[1]?.code ?? '', p2: round((shares[1]?.e ?? 0) / sum) };
}

                                            
export function believed(d: Detection | null | undefined): boolean {
  return !!d && !!d.language && d.p >= LANG_FLOOR && d.noSpeech < NO_SPEECH_CEIL;
}

export type Resolved = {
                                     
  language: string;
                                                                                                 
                                                                                                  
                                           
  from: 'set' | 'held' | 'detected' | 'kept';
};

   
                                                                                            
                                                                                                 
                                                                          
   
export function resolveLanguage(setting: string, held: string | undefined, keep: string | undefined, detection: Detection | null): Resolved {
  if (setting && setting !== 'auto') return { language: setting, from: 'set' };
  if (held) return { language: held, from: 'held' };
  if (believed(detection)) return { language: (detection as Detection).language, from: 'detected' };
  return { language: keep || 'en', from: 'kept' };
}

                                                                                      
export function enoughToDetect(samples: number): boolean {
  return samples >= DETECT_MIN_SECONDS * 16000;
}

                                                                                           

                                                                                      
export type LangMemory = { last: string; utterance: { language: string; p: number } | null; misses: number };

export function newMemory(): LangMemory {
  return { last: 'en', utterance: null, misses: 0 };
}

                                                                                             
export function beginUtterance(m: LangMemory): void {
  m.utterance = null;
  m.misses = 0;
}

   
                                                                                          
                                                                                             
                                                                                              
                                                                                             
   
export function askWith(m: LangMemory, kind: 'interim' | 'final'): { held?: string; keep: string } {
  const u = m.utterance;
  if (kind === 'interim') return { held: u?.language ?? (m.misses >= MAX_MISSES ? m.last : undefined), keep: m.last };
  return { held: u && u.p >= HOLD_FLOOR ? u.language : undefined, keep: u?.language ?? m.last };
}

   
                                                                                               
                                                                                                 
                                                                                                
                                                                                         
                                                                              
                                                      
   
export function settleOnShown(m: LangMemory): void {
  if (m.utterance && m.utterance.p >= HOLD_FLOOR) m.last = m.utterance.language;
  beginUtterance(m);
}

                                                              
export type LangAnswer = { language?: string; languageFrom?: string; detection?: Detection | null };

   
                                                                                                  
                                                                                               
                                 
   
export function learn(m: LangMemory, kind: 'interim' | 'final', r: LangAnswer): boolean {
  const before = m.utterance?.language ?? m.last;
  if (r.languageFrom === 'detected' && r.language && r.detection) {
    m.utterance = { language: r.language, p: r.detection.p };
    if (kind === 'final' || r.detection.p >= HOLD_FLOOR) m.last = r.language;
  } else if (r.languageFrom === 'kept' && r.detection) {
    m.misses++;
  } else if (kind === 'final' && r.languageFrom === 'held' && r.language) {
    m.last = r.language;
  }
  const after = m.utterance?.language ?? m.last;
  if (kind === 'final') beginUtterance(m);
  return after !== before;
}
