                                                    
                                                                                         
                                                                                             
                                                                                            
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./lessons');
const { Recorder, scaleMark, planReplay, runReplay, whenLabel, lessonTitle, isAbsent, errorLine, MAX_MARKS, MAX_LINES } = (await import(new URL('./lessons.ts', import.meta.url).href)) as Mod;

const ring = { kind: 'ring', id: 'r1', monitor: 1, x: 100, y: 200, w: 50, h: 30, label: 'Send', snapped: true } as const;
const arrow = { kind: 'arrow', id: 'a1', monitor: 1, x1: 10, y1: 20, x2: 110, y2: 120, label: 'then' } as const;

test('the recorder stamps marks and lines against the turn start and ignores misses and clears', () => {
  let t = 1000;
  const r = new Recorder(() => t);
  t = 1500;
  r.mark(ring as never);
  r.mark({ kind: 'miss', id: 'm', what: 'ring', label: '' } as never);
  t = 2000;
  r.line('Click Send.');
  r.line('   ');
  r.mark({ kind: 'clear', id: 'c' } as never);
  t = 2600;
  const out = r.finish();
  assert.equal(r.count, 1);
  assert.deepEqual(out.marks.map((m) => m.at_ms), [500]);
  assert.deepEqual(out.narration, [{ at_ms: 1000, text: 'Click Send.' }]);
  assert.equal(out.durationMs, 1600);
});

test('scaling moves every coordinate a mark has and leaves a sheet to be placed again', () => {
  const r = scaleMark(ring as never, 2, 0.5) as typeof ring;
  assert.deepEqual([r.x, r.y, r.w, r.h], [200, 100, 100, 15]);
  const a = scaleMark(arrow as never, 2, 2) as typeof arrow;
  assert.deepEqual([a.x1, a.y1, a.x2, a.y2], [20, 40, 220, 240]);
  const s = scaleMark({ kind: 'sheet', id: 's', w: 100, h: 60, title: 't', box: { x: 1, y: 2, w: 3, h: 4 } } as never, 2, 2) as { box?: unknown };
  assert.equal(s.box, undefined);
});

const lesson = {
  v: 1,
  id: 'l1',
  title: 'How to send',
  created_at: '2026-10-30T10:00:00Z',
  duration_ms: 3000,
  process: 'Notepad',
  window_title: 'Untitled - Notepad',
  screen: { w: 1920, h: 1080, scale: 1 },
  marks: [
    { at_ms: 2500, mark: arrow },
    { at_ms: 800, mark: ring },
    { at_ms: 900, mark: { kind: 'hologram', id: 'x' } },
  ],
  narration: [{ at_ms: 700, text: 'Click Send.' }],
};

test('the same screen and the same app replay as recorded, in time order, with nothing to say', () => {
  const p = planReplay(lesson as never, { screen: { w: 1920, h: 1080, scale: 1 }, process: 'notepad' });
  assert.equal(p.scaled, false);
  assert.equal(p.otherApp, false);
  assert.equal(p.skipped, 1);
  assert.deepEqual(p.steps.map((s) => [s.at_ms, s.kind]), [[700, 'say'], [800, 'mark'], [2500, 'mark']]);
  assert.match(p.note, /1 of the marks/);
  assert.equal(p.durationMs, 3000);
});

test('another screen scales the marks and says so; another app is named and not guessed past', () => {
  const p = planReplay(lesson as never, { screen: { w: 960, h: 540, scale: 2 }, process: 'chrome' });
  assert.equal(p.scaled, true);
  assert.equal(p.otherApp, true);
  const m = p.steps.find((s) => s.kind === 'mark' && (s.mark as { id: string }).id === 'r1') as { mark: typeof ring };
  assert.deepEqual([m.mark.x, m.mark.y, m.mark.w, m.mark.h], [50, 100, 25, 15]);
  assert.match(p.note, /drawn over Untitled - Notepad/);
  assert.match(p.note, /1920 by 1080 screen at 100 percent, scaled/);
});

test('replay runs on one clock: one pending timer at a time, each step at its distance from the last', () => {
  const pending = new Map<number, { f: () => void; ms: number }>();
  let next = 1;
  const timers = { set: (f: () => void, ms: number) => { pending.set(next, { f, ms }); return next++; }, clear: (id: number) => { pending.delete(id); } };
  const fire = () => { assert.equal(pending.size, 1, 'exactly one timer pending'); const [id, t] = [...pending.entries()][0]; pending.delete(id); t.f(); return t.ms; };
  const got: string[] = [];
  const p = planReplay(lesson as never, { screen: { w: 1920, h: 1080, scale: 1 }, process: 'notepad' });
  runReplay(p, { mark: (m) => got.push(`mark@${(m as { id: string }).id}`), say: (t) => got.push(`say@${t}`), done: () => got.push('done') }, timers);
  const waits = [fire(), fire(), fire(), fire()];
  assert.deepEqual(waits, [700, 100, 1700, 1200], 'the gaps between moments, then the tail');
  assert.deepEqual(got, ['say@Click Send.', 'mark@r1', 'mark@a1', 'done']);
  assert.equal(pending.size, 0);
});

test('stop cancels the one pending timer and nothing fires after it', () => {
  const pending = new Map<number, { f: () => void; ms: number }>();
  let next = 1;
  const timers = { set: (f: () => void, ms: number) => { pending.set(next, { f, ms }); return next++; }, clear: (id: number) => { pending.delete(id); } };
  const got: string[] = [];
  const p = planReplay(lesson as never, { screen: { w: 1920, h: 1080, scale: 1 }, process: 'notepad' });
  const stop = runReplay(p, { mark: (m) => got.push(`mark@${(m as { id: string }).id}`), say: (t) => got.push(`say@${t}`), done: () => got.push('done') }, timers);
  const [id, t] = [...pending.entries()][0]; pending.delete(id); t.f();
  assert.deepEqual(got, ['say@Click Send.']);
  stop();
  assert.equal(pending.size, 0, 'the pending timer was cleared');
  assert.deepEqual(got, ['say@Click Send.'], 'nothing fired after stop');
});

test('the recorder has a ceiling and counts what it dropped', () => {
  const r = new Recorder(() => 0);
  for (let i = 0; i < MAX_MARKS + 5; i++) r.mark({ ...ring, id: `r${i}` } as never);
  for (let i = 0; i < MAX_LINES + 2; i++) r.line(`line ${i}`);
  assert.equal(r.count, MAX_MARKS);
  assert.equal(r.finish().narration.length, MAX_LINES);
  assert.equal(r.dropped, 7);
});

test('absence is os error 2 or 3; anything else is a failure with its reason', () => {
  assert.equal(isAbsent('The system cannot find the file specified. (os error 2)'), true);
  assert.equal(isAbsent(new Error('path not found (os error 3)')), true);
  assert.equal(isAbsent('lesson not found'), true);
  assert.equal(isAbsent('Access is denied. (os error 5)'), false);
  assert.equal(isAbsent('invalid JSON at line 3'), false);
  assert.equal(isAbsent(undefined), false);
  assert.equal(errorLine(new Error('Access is denied. (os error 5)')), 'Access is denied. (os error 5)');
  assert.equal(errorLine(undefined), 'unknown error');
});

test('labels: when, and the title from the question', () => {
  const now = Date.parse('2026-10-30T12:00:00Z');
  assert.equal(whenLabel('2026-10-30T11:59:40Z', now), 'just now');
  assert.equal(whenLabel('2026-10-30T11:48:00Z', now), '12 min ago');
  assert.equal(whenLabel('2026-10-30T09:00:00Z', now), '3 h ago');
  assert.equal(whenLabel('2026-10-29T10:00:00Z', now), 'yesterday');
  assert.equal(whenLabel('garbage', now), '');
  assert.equal(lessonTitle('  Show me   how  '), 'Show me how');
  assert.equal(lessonTitle('x'.repeat(100)).length, 80);
  assert.equal(lessonTitle(''), 'Untitled drawing');
});
