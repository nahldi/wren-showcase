                                                                                                                                                                                                                                               










import { http } from '../ipc';
import * as store from '../brain/store';
import { jsonFile, line } from './store';

export type Meeting = {
  title: string;
  start: number;
  end?: number;
  allDay?: boolean;
  location?: string;
                                                                                 
  url?: string;
};

export type FeedResult = {
  meetings: Meeting[];
                                                                                  
  skipped: number;
  errors: string[];
};

type Data = { v: 1; feeds: string[] };

const file = jsonFile<Data>('features/calendar.json', () => ({ v: 1, feeds: [] }));

export async function feeds(): Promise<string[]> {
  return (await file.read()).feeds;
}

export async function setFeeds(urls: string[]): Promise<void> {
  const cleaned = urls.map((u) => line(u, 600)).filter((u) => /^(https?|webcal):\/\//i.test(u)).slice(0, 5);
  await file.write({ v: 1, feeds: cleaned });
  cache = null;
}

let cache: { at: number; result: FeedResult } | null = null;
const CACHE_MS = 5 * 60 * 1000;
const HORIZON_DAYS = 14;

                                                                                           
                                                                                 
export async function upcoming(count = 5, opts?: { fresh?: boolean }): Promise<FeedResult> {
  if (!opts?.fresh && cache && Date.now() - cache.at < CACHE_MS) return { ...cache.result, meetings: cache.result.meetings.slice(0, count) };
  const urls = await feeds();
  const out: FeedResult = { meetings: [], skipped: 0, errors: [] };
  if (urls.length === 0) {
    cache = { at: Date.now(), result: out };
    return out;
  }
  if (store.read('localOnly', false)) {
    out.errors.push('Local only mode is on, so the calendar feed was not fetched.');
    return out;
  }
  for (const raw of urls) {
    const url = raw.replace(/^webcal:/i, 'https:');
    try {
      const r = await http({ url, method: 'GET', timeout_ms: 15000 });
      if (r.status >= 400) {
        out.errors.push(`${host(url)} answered HTTP ${r.status}.`);
        continue;
      }
      const parsed = parseIcs(r.body);
      out.meetings.push(...parsed.meetings);
      out.skipped += parsed.skipped;
    } catch (e: any) {
      out.errors.push(`${host(url)}: ${String(e?.message ?? e).slice(0, 140)}`);
    }
  }
  out.meetings.sort((a, b) => a.start - b.start);
  cache = { at: Date.now(), result: out };
  return { ...out, meetings: out.meetings.slice(0, count) };
}

function host(url: string): string {
  const m = /^https?:\/\/([^/]+)/i.exec(url);
  return m ? m[1]! : 'That feed';
}

                                                                               

                                                                  
function unfold(body: string): string[] {
  const lines: string[] = [];
  for (const raw of body.split(/\r?\n/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && lines.length) lines[lines.length - 1] += raw.slice(1);
    else lines.push(raw);
  }
  return lines;
}

function unescape(v: string): string {
  return v.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').replace(/\s+/g, ' ').trim();
}

                                                                                           
function when(value: string, params: string): { ms: number; allDay: boolean } | null {
  const v = value.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (dateOnly || /VALUE=DATE(?!-TIME)/i.test(params)) {
    const m = dateOnly ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { ms: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0).getTime(), allDay: true };
  }
  const full = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!full) return null;
  const [, y, mo, d, h, mi, s, z] = full;
  const nums = [Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)] as const;
                                                                                                
                                                                                             
                                                                 
  const ms = z === 'Z' ? Date.UTC(...nums) : new Date(...nums).getTime();
  return { ms, allDay: false };
}

const DAY = 86_400_000;
const WEEKDAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

   
                                                                                                  
                                                                                             
                                                                                        
   
function occurrences(start: number, rrule: string, horizonEnd: number, skipped: { n: number }): number[] {
  if (!rrule) return start >= Date.now() - DAY && start <= horizonEnd ? [start] : [];
  const parts = Object.fromEntries(
    rrule
      .split(';')
      .map((p) => p.split('='))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k!.toUpperCase(), v!]),
  ) as Record<string, string>;
  const freq = (parts.FREQ ?? '').toUpperCase();
  if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(freq)) {
    skipped.n++;
    return [];
  }
  const interval = Math.max(1, Number(parts.INTERVAL ?? 1) || 1);
  const until = parts.UNTIL ? when(parts.UNTIL, '')?.ms ?? horizonEnd : horizonEnd;
  const count = parts.COUNT ? Math.max(1, Number(parts.COUNT) || 1) : Infinity;
  const byDay = (parts.BYDAY ?? '')
    .split(',')
    .map((d) => WEEKDAYS[d.replace(/^[+-]?\d+/, '').toUpperCase()])
    .filter((d) => d !== undefined) as number[];

  const hits: number[] = [];
  const from = Date.now() - 60 * 60 * 1000;
  const limit = Math.min(until, horizonEnd);
  let emitted = 0;
  const base = new Date(start);

  if (freq === 'MONTHLY') {
    for (let i = 0; i < 24 && emitted < count; i++) {
      const d = new Date(base);
      d.setMonth(base.getMonth() + i * interval);
      const t = d.getTime();
      emitted++;
      if (t > limit) break;
      if (t >= from) hits.push(t);
    }
    return hits;
  }

  const step = freq === 'DAILY' ? DAY * interval : DAY * 7 * interval;
                                                                                    
  for (let t = start, guard = 0; t <= limit && guard < 800 && emitted < count; t += step, guard++) {
    if (freq === 'WEEKLY' && byDay.length) {
                                                                                          
      for (const day of byDay) {
        const d = new Date(t);
        d.setDate(d.getDate() - d.getDay() + day);
        const occ = d.getTime();
        if (occ < start) continue;
        emitted++;
        if (occ > limit) break;
        if (occ >= from) hits.push(occ);
      }
    } else {
      emitted++;
      if (t >= from) hits.push(t);
    }
  }
  return hits;
}

export function parseIcs(body: string): { meetings: Meeting[]; skipped: number } {
  const lines = unfold(body ?? '');
  const meetings: Meeting[] = [];
  const skipped = { n: 0 };
  const horizonEnd = Date.now() + HORIZON_DAYS * DAY;
  let cur: { title?: string; start?: number; allDay?: boolean; end?: number; location?: string; url?: string; rrule?: string; cancelled?: boolean } | null = null;

  for (const raw of lines) {
    const l = raw.trim();
    if (l === 'BEGIN:VEVENT') {
      cur = {};
      continue;
    }
    if (l === 'END:VEVENT') {
      if (cur && cur.start && cur.title && !cur.cancelled) {
        const dur = cur.end && cur.end > cur.start ? cur.end - cur.start : undefined;
        for (const at of occurrences(cur.start, cur.rrule ?? '', horizonEnd, skipped)) {
          meetings.push({ title: cur.title, start: at, end: dur ? at + dur : undefined, allDay: cur.allDay, location: cur.location, url: cur.url });
          if (meetings.length > 400) break;
        }
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const split = l.indexOf(':');
    if (split < 0) continue;
    const head = l.slice(0, split);
    const value = l.slice(split + 1);
    const name = head.split(';')[0]!.toUpperCase();
    const params = head.slice(name.length);
    if (name === 'SUMMARY') cur.title = unescape(value).slice(0, 120);
    else if (name === 'DTSTART') {
      const w = when(value, params);
      if (w) {
        cur.start = w.ms;
        cur.allDay = w.allDay;
      }
    } else if (name === 'DTEND') cur.end = when(value, params)?.ms;
    else if (name === 'LOCATION') cur.location = unescape(value).slice(0, 120);
    else if (name === 'RRULE') cur.rrule = value.trim();
    else if (name === 'STATUS' && /CANCELLED/i.test(value)) cur.cancelled = true;
    else if (name === 'URL' || name === 'X-GOOGLE-CONFERENCE') cur.url = cur.url ?? value.trim().slice(0, 400);
    else if (name === 'DESCRIPTION' && !cur.url) {
      const m = /(https:\/\/[^\s<>"]*(?:zoom\.us|teams\.microsoft\.com|meet\.google\.com|webex\.com)[^\s<>"]*)/i.exec(value);
      if (m) cur.url = m[1]!.slice(0, 400);
    }
  }
  meetings.sort((a, b) => a.start - b.start);
  return { meetings, skipped: skipped.n };
}

                                                                            
export function sayWhen(ms: number, allDay?: boolean): string {
  const diff = ms - Date.now();
  const time = new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (allDay) return 'all day';
  if (diff < 0) return `started at ${time}`;
  if (diff < 60 * 60 * 1000) return `in ${Math.max(1, Math.round(diff / 60000))} minutes`;
  const sameDay = new Date(ms).toDateString() === new Date().toDateString();
  return sameDay ? `at ${time}` : `${new Date(ms).toLocaleDateString([], { weekday: 'long' })} at ${time}`;
}
