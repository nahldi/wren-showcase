                                                                                                                                                                                                                                                                                                













import { ipc } from '../ipc';
import { jsonFile, line, message, missing } from './store';

                                                                              

type VocabData = { v: 1; words: string[] };

const vocabFile = jsonFile<VocabData>('features/vocabulary.json', () => ({ v: 1, words: [] }));

export const MAX_WORDS = 50;
const MAX_WORD = 60;

export async function words(): Promise<string[]> {
  return (await vocabFile.read()).words;
}

export async function setWords(list: string[]): Promise<string[]> {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of list) {
    const w = line(raw, MAX_WORD);
    const key = w.toLowerCase();
    if (!w || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(w);
    if (cleaned.length >= MAX_WORDS) break;
  }
  await vocabFile.write({ v: 1, words: cleaned });
  return cleaned;
}

export async function addWord(word: string): Promise<string[]> {
  return setWords([...(await words()), word]);
}

export async function removeWord(word: string): Promise<string[]> {
  const key = word.toLowerCase();
  return setWords((await words()).filter((w) => w.toLowerCase() !== key));
}

   
                                                                                                 
                                                                                
   
export async function hint(): Promise<string> {
  const list = await words();
  if (!list.length) return '';
  return `Words that may come up: ${list.join(', ')}.`;
}

   
                                                                                                                                                                                                                                                 
   





export function correct(text: string, list: string[]): { text: string; changed: string[] } {
  if (!text || !list.length) return { text, changed: [] };
  const changed: string[] = [];
  let out = text;

                                                                                                                                                          


  const spaced = list
    .filter((w) => w.replace(/[^A-Za-z0-9]/g, '').length >= (/\s/.test(w) ? 5 : 7))
    .sort((a, b) => b.length - a.length);
  for (const entry of spaced) {
    const letters = entry.toLowerCase().replace(/[^a-z0-9]/g, '');
    const pattern = new RegExp(`\\b${letters.split('').join('\\s?')}\\b`, 'i');
    const found = pattern.exec(out);
    if (found && found[0] !== entry) {
      out = `${out.slice(0, found.index)}${entry}${out.slice(found.index + found[0].length)}`;
      changed.push(entry);
    }
  }

  const singles = list.filter((w) => !/\s/.test(w));
  if (singles.length) {
    const exact = new Set(singles.map((w) => w.toLowerCase()));
    out = out.replace(/[A-Za-z][A-Za-z'-]{2,}/g, (token) => {
      const lower = token.toLowerCase();
      if (exact.has(lower)) {
                                                                           
        const want = singles.find((w) => w.toLowerCase() === lower)!;
        if (want !== token) changed.push(want);
        return want;
      }
      let best: { word: string; d: number } | null = null;
      for (const want of singles) {
        const w = want.toLowerCase();
        if (Math.abs(w.length - lower.length) > 2) continue;
        const allowed = w.length >= 7 ? 2 : w.length >= 5 ? 1 : 0;
        if (allowed === 0) continue;
        const d = distance(lower, w, allowed);
        if (d <= allowed && (!best || d < best.d)) best = { word: want, d };
      }
      if (!best) return token;
      changed.push(best.word);
                                                                  
      return token[0] === token[0]!.toUpperCase() ? best.word[0]!.toUpperCase() + best.word.slice(1) : best.word;
    });
  }
  return { text: out, changed: [...new Set(changed)] };
}

                                                                     
function distance(a: string, b: string, cap: number): number {
  if (a === b) return 0;
  const prev = new Array<number>(b.length + 1);
  const cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0]!;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      rowMin = Math.min(rowMin, cur[j]!);
    }
    if (rowMin > cap) return cap + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j]!;
  }
  return prev[b.length]!;
}

                                                     
export async function applyVocabulary(text: string): Promise<{ text: string; changed: string[] }> {
  return correct(text, await words());
}

                                                                              

export type Dictated = {
  at: number;
  text: string;
                                                
  app?: string;
                                                                                 
  inserted: boolean;
                                             
  fixed?: string[];
};

const DAYS_KEPT = 14;
const dayFile = (day: string) => `dictation/${day}.json`;
const today = () => new Date().toISOString().slice(0, 10);

   
                                                                                
  
                                                                                             
                                                                                                 
                                                                         
   
export async function record(entry: Dictated): Promise<{ ok: boolean; error?: string }> {
  const body = line(entry.text, 4000);
  if (!body) return { ok: false, error: 'Nothing to record.' };
  const rel = dayFile(today());
  let items: Dictated[] = [];
  try {
    const parsed = JSON.parse(await ipc.fsRead(rel));
    if (Array.isArray(parsed?.items)) items = parsed.items;
  } catch (e) {
    const why = String((e as Error)?.message ?? e);
    const firstToday = /os error (2|3)\b|cannot find the (file|path)|no such file/i.test(why);
    if (!firstToday) return { ok: false, error: `Today's dictation history could not be read, so Wren did not write over it: ${why}` };
  }
  items.push({ ...entry, text: body });
  if (items.length > 400) items = items.slice(-400);
  try {
    await ipc.fsWrite(rel, JSON.stringify({ v: 1, items }, null, 2));
  } catch (e) {
    return { ok: false, error: `That dictation could not be saved: ${String((e as Error)?.message ?? e)}` };
  }
  await prune().catch(() => 0);
  return { ok: true };
}

   
                                          
  
                                                                                             
                                                                                           
                                                                                                
                                                            
   
export async function days(): Promise<string[]> {
  let files: string[];
  try {
    files = await ipc.fsList('dictation');
  } catch (e) {
    if (!missing(e)) throw new Error(`Wren could not read your dictation folder: ${message(e)}`);
    files = [];
  }
  return files
    .map((f) => f.replace(/^.*[\\/]/, '').replace(/\.json$/i, ''))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .reverse();
}

export async function read(day: string): Promise<Dictated[]> {
  try {
    const parsed = JSON.parse(await ipc.fsRead(dayFile(day)));
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

                                                               
export async function recent(limit = 20): Promise<Dictated[]> {
  const out: Dictated[] = [];
  for (const day of await days()) {
    out.push(...(await read(day)).reverse());
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

export async function prune(keepDays = DAYS_KEPT): Promise<number> {
  const cutoff = new Date(Date.now() - keepDays * 86_400_000).toISOString().slice(0, 10);
  let removed = 0;
  for (const day of await days()) {
    if (day < cutoff) {
      await ipc.fsRemove(dayFile(day)).catch(() => {});
      removed++;
    }
  }
  return removed;
}

export async function clear(): Promise<void> {
  for (const day of await days()) await ipc.fsRemove(dayFile(day)).catch(() => {});
}
