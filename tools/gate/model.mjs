                                                                                                 
                                                             
                                                                                           
                                              
                                                                                                           
                                                                                             
                                                                                           
                              
                                                                                             
                                                                              
                                                                   
                                                                                                        
import { channel as c } from '../wren-test.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const ask = process.argv[2] ?? 'Show me a 3D model of how a hand bicycle pump works';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
                                                                                          
const pic = (name) => (process.env.GATE_OUT ? `${process.env.GATE_OUT.replace(/\\/g, '/')}/${name}` : new URL(`./${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
                                                                                               
                                                           
const FRONT = `window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'overlay:foreground', payload: { hwnd: 1, process: 'notepad.exe', exe: 'C:/Windows/notepad.exe', title: 'Untitled', ours: false } }).then(() => 'sent', (e) => 'refused: ' + e)`;
const ev = (js) => c.eval('overlay', js);
let fails = 0;
const say = (ok, name, detail) => {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};
const until = async (js, ms, every = 250) => {
  const t0 = Date.now();
  for (;;) {
    const v = await ev(js).catch(() => null);
    if (v) return v;
    if (Date.now() - t0 > ms) return null;
    await sleep(every);
  }
};

const SCENE = `(() => {
  const el = document.querySelector('.scene3d-host');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const bar = el.querySelector('.visual-bar');
  const b = bar ? bar.getBoundingClientRect() : null;
  const body = el.querySelector('.scene3d-body');
  const pills = body ? [...body.querySelectorAll('div')].filter((d) => /nowrap/.test(d.style.whiteSpace) && Number(d.style.opacity) > 0.5).map((d) => {
    const q = d.getBoundingClientRect();
    return { text: d.textContent, x: Math.round(q.left), y: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height) };
  }) : [];
  return {
    box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    bar: b ? { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), title: bar.querySelector('.visual-bar-title')?.textContent ?? '' } : null,
    canvas: !!(body && body.querySelector('canvas')),
    pills,
  };
})()`;
const TURN = `(() => {
  const n = document.querySelector('.notch');
  return {
    answer: (document.querySelector('.notch .sheet-answer, .notch [class*="answer"]')?.textContent ?? '').length,
    text: (n?.textContent ?? '').slice(0, 4000),
    chips: [...document.querySelectorAll('.notch-visual')].map((b) => ({ label: b.getAttribute('aria-label'), kind: b.dataset.visual })),
  };
})()`;
const drag = async (from, to) => {
  await c.move('overlay', from.x, from.y);
  await c.cdp('overlay', 'Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await c.cdp('overlay', 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps, button: 'left', buttons: 1 });
    await sleep(16);
  }
  await c.cdp('overlay', 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(200);
};

const st = await c.stage(true);
const origin = st.stage;
await c.mic();
await c.holdOpens(true);
                                                                                                     
                                                                                                
                                                                                                           
                                                            
const NAMES_KEY = 'wren.visual.names';
const namesBefore = await ev(`(() => { try { const v = localStorage.getItem('${NAMES_KEY}'); localStorage.setItem('${NAMES_KEY}', 'off'); return v; } catch { return null; } })()`).catch(() => null);
const tidy = async () => {
  await ev(`(() => { try { const v = ${JSON.stringify(namesBefore)}; if (v === null) localStorage.removeItem('${NAMES_KEY}'); else localStorage.setItem('${NAMES_KEY}', v); return 'restored'; } catch { return 'no storage'; } })()`).catch(() => {});
  return c.tidy();
};
console.log(`stage at ${origin.x},${origin.y}; asking: ${ask}; names switch was ${JSON.stringify(namesBefore)}, set off for the run`);

                                  
const asked = c.call('POST', '/ask', { text: ask, timeout_ms: 120000 }).catch((e) => ({ error: String(e) }));
const up = await until(`!!document.querySelector('.scene3d-host canvas')`, 110000, 500);
say(!!up, 'a model was drawn', up ? 'the scene window is on the stage' : 'no scene window within 110 s (the ask may have drawn a card or a chart instead)');
if (!up) {
  console.log(JSON.stringify(await asked).slice(0, 600));
  await tidy();
  process.exit(1);
}
                                                                                   
await sleep(1500);
const front = await ev(FRONT).catch((e) => `threw: ${e}`);
await sleep(800);
const stayed = await ev(`!!document.querySelector('.scene3d-host canvas')`).catch(() => false);
say(front === 'sent' && stayed, 'FW the model stays when another program comes to the front', `event ${front}; model on screen after it: ${stayed}`);

const first = await asked;
console.log(`answer:${String(first.answer ?? first.error ?? '').replace(/\s+/g, ' ').slice(0, 200)}`);
                                                                                               
let s = await ev(SCENE);
for (let i = 0, same = 0; i < 60 && same < 6; i++) {
  await sleep(500);
  const n = await ev(SCENE);
  same = n && s && n.pills.length === s.pills.length ? same + 1 : 0;
  s = n;
}

if (!s) {
                                                                                                
                                                                                                            
  say(false, 'the model stayed up while it drew', 'no scene window after the answer; read the scene lines in wren.log for what disposed it');
  console.log(JSON.stringify(await tidy()));
  process.exit(1);
}

                                                                                            
say(s.pills.length === 0, 'R14 no names at rest', `${s.pills.length} pills showing before anything is pointed at: ${JSON.stringify(s.pills.map((p) => p.text))}`);
await c.snap('overlay', pic('model-rest.png'));

                                                                                
const centre = { x: s.box.x + s.box.w / 2, y: s.box.y + 28 + (s.box.h - 28) / 2 };
const wheel = (deltaY) => c.cdp('overlay', 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: centre.x, y: centre.y, deltaX: 0, deltaY });
const zoomNow = async () => Number(await ev(`document.querySelector('.scene3d-body')?.dataset.zoom ?? ''`)) || null;
await c.move('overlay', centre.x, centre.y);
for (let i = 0; i < 8; i++) await wheel(-240);
await sleep(400);
const zin = await zoomNow();
say(zin !== null && zin >= 5, 'R13 the wheel zooms in on the model', `zoom ${zin} after eight notches in (it stopped at 3 before, and the model on screen took no wheel at all)`);
await c.snap('overlay', pic('model-zoomed.png'));
for (let i = 0; i < 20; i++) await wheel(240);
await sleep(300);
const zout = await zoomNow();
                                                                                        
await wheel(-340.55);
await sleep(500);
const zback = await zoomNow();
say(zout !== null && zout <= 0.61 && zback !== null && Math.abs(zback - 1) < 0.02, 'R13 and back out to the whole model', `zoom ${zout} at its widest, ${zback} set back for the checks below`);

                                                                                                                                                                             



const hovered = (await ev(SCENE))?.pills.map((p) => p.text) ?? [];
const off = s.box.x > 80 ? { x: s.box.x - 40, y: centre.y } : { x: s.box.x + s.box.w + 40, y: centre.y };
await c.move('overlay', off.x, off.y);
await sleep(300);
console.log(`pointer on the model showed ${JSON.stringify(hovered)}; moved off to ${off.x},${off.y}, now ${JSON.stringify((await ev(SCENE))?.pills.map((p) => p.text) ?? [])}`);

                                                                 
const namesOn = await ev(`(() => { const b = document.querySelector('.scene3d-host .visual-bar-names'); if (!b) return 'no switch'; b.click(); return b.getAttribute('aria-pressed'); })()`);
await sleep(900);
s = await ev(SCENE);
say(namesOn === 'true' && s.pills.length > 0, 'R14 the Names switch shows the names', `switch ${namesOn}, ${s.pills.length} pills after it`);

                   
const texts =s.pills.map((p) => p.text.replace(/^\d+ · /, ''));
const longest = texts.reduce((m, t) => Math.max(m, t.length), 0);
const words = texts.reduce((m, t) => Math.max(m, t.split(' ').length), 0);
const overlap = [];
for (let i = 0; i < s.pills.length; i++) for (let j = i + 1; j < s.pills.length; j++) {
  const a = s.pills[i], b = s.pills[j];
  if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) overlap.push(`${a.text} / ${b.text}`);
}
const out = s.pills.filter((p) => p.x < s.box.x || p.x + p.w > s.box.x + s.box.w || p.y < s.box.y || p.y + p.h > s.box.y + s.box.h).map((p) => p.text);
console.log(`pills (${s.pills.length}): ${JSON.stringify(s.pills.map((p) => p.text))}`);
say(longest <= 24 && words <= 3, 'R3 pills are names', `longest ${longest} characters, most words ${words}`);
say(s.pills.length <= 4, 'R3 at most four names with the switch on', `${s.pills.length} pills showing`);
say(overlap.length === 0 && out.length === 0, 'R3 no pill on another or outside the window', `overlapping ${JSON.stringify(overlap)}, outside ${JSON.stringify(out)}`);
await c.snap('overlay', pic('model.png'));

                                  
                                                                                                                
                                                                                                
                                            
say(!!s.bar && s.bar.h === 28 && s.bar.x + s.bar.w <= s.box.x + s.box.w && Math.abs(s.bar.x - s.box.x) <= 1, 'R2 the window has its bar', s.bar ? `bar ${s.bar.w}x${s.bar.h} titled "${s.bar.title}", window ${s.box.w}x${s.box.h} at ${s.box.x},${s.box.y}` : 'no .visual-bar');
const grab = { x: s.bar.x + 24, y: s.bar.y + 14 };
const want = { x: s.box.x < 900 ? 420 : -380, y: s.box.y < 500 ? 260 : -240 };
await drag(grab, { x: grab.x + want.x, y: grab.y + want.y });
const moved = await ev(SCENE);
say(moved.box.x - s.box.x === want.x && moved.box.y - s.box.y === want.y, 'R2 a drag moves it by the travel', `from ${s.box.x},${s.box.y} to ${moved.box.x},${moved.box.y}, wanted ${want.x},${want.y}`);
const kept = await ev(`localStorage.getItem('wren.visual.spots')`);
say(!!kept && kept.includes(`"x":${moved.box.x}`) && kept.includes(`"y":${moved.box.y}`), 'R2 the place is kept', String(kept));
                                                                    
const mid = { x: moved.box.x + 280, y: moved.box.y + 240 };
await drag(mid, { x: mid.x + 90, y: mid.y + 10 });
const turned = await ev(SCENE);
say(turned.box.x === moved.box.x && turned.box.y === moved.box.y, 'R2 a drag on the model does not move the window', `window at ${turned.box.x},${turned.box.y}`);

                                                                                          
                                                                                                  
                                                  
const HIST = `${process.env.APPDATA}\\Wren\\history`;
const histRows = () => {
  const f = readdirSync(HIST).filter((n) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(n)).sort().pop();
  return f ? readFileSync(`${HIST}\\${f}`, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [];
};
const LOG = `${process.env.APPDATA}\\Wren\\logs\\wren.log`;
const logFrom = statSync(LOG).size;
                                                                                                               
                                                                                                  
                                                                                                 
                                                                                     
await c.pointer(origin.x + turned.box.x + 280, origin.y + turned.box.y + 240);
await sleep(300);
const before = (await ev(SCENE))?.pills ?? [];
await sleep(300);
const now = (await ev(SCENE))?.pills ?? [];
const drift = now.map((p) => {
  const was = before.find((q) => q.text === p.text);
  return { ...p, went: was ? Math.round(Math.hypot(p.x - was.x, p.y - was.y)) : 999 };
}).sort((a, b) => a.went - b.went);
console.log(`pills in 300 ms: ${drift.map((p) => `${p.text} ${p.went} px`).join(', ') || 'none'}`);
const pill = drift[0];
if (!pill) say(false, 'R5 a pill to click', 'the model has no pills');
else {
  say(drift.every((p) => p.went <= 2), 'R3 a pill stays where it is while the model plays', `most any pill went in 300 ms: ${Math.max(...drift.map((p) => p.went))} px`);
  const had = histRows().length;
  const tClick = Date.now();
  await c.click('overlay', pill.x + pill.w / 2, pill.y + pill.h / 2);
  await sleep(700);
  const up = await ev(`!!document.querySelector('.scene3d-host')`);
  const tEsc = Date.now();
  await c.call('POST', '/test/key', { name: 'esc', over: true });
  await sleep(500);
  const gone = await ev(`!document.querySelector('.scene3d-host')`);
  say(up && gone, 'R5 Escape on the model closed the model', `model up before ${up}, gone after ${gone}`);
  let row = null;
  for (let i = 0; i < 120 && !row; i++) {
    await sleep(500);
    const now = histRows();
    row = now.length > had ? now.slice(had).find((r) => /^About the /.test(r.question)) ?? null : null;
  }
                                                                                                                  
                                                                                                  
  const TIMELINE = /part picked from the [\s\S]*?timeline typed, done: [^\n]*?sent \d+, token \d+, end \d+ ms/;
  let log = readFileSync(LOG).subarray(logFrom).toString('utf8');
  for (let i = 0; i < 20 && row && !TIMELINE.test(log); i++) {
    await sleep(500);
    log = readFileSync(LOG).subarray(logFrom).toString('utf8');
  }
  const picked = /part picked from the (pill|model): (.*)/.exec(log);
  say(!!picked && !!row, 'R5 the click asked about the part', row ? `"${row.question}" (log: picked from the ${picked?.[1]}: ${picked?.[2]})` : `no history row in 60 s; log said: ${picked?.[0] ?? 'nothing'}`);
  if (row) {
    const ans = String(row.answer ?? '');
    say(!row.error && ans.trim().length > 80, 'R5 the answer went on to its end', `${ans.trim().length} characters, error ${JSON.stringify(row.error ?? '')}`);
    const end = /timeline typed, done: [^\n]*?sent (\d+), token (\d+), end (\d+) ms/.exec(log.slice(picked ? picked.index : 0));
    if (end) {
      const escAt = tEsc - tClick;
      console.log(`${escAt < Number(end[3]) - 100 ? 'PASS' : 'INCONCLUSIVE'} R5 Escape came while the answer was in flight: Escape ${escAt} ms after the click, the turn ended at ${end[3]} ms (first word ${end[2]} ms)`);
      say(Number(end[1]) < 60, 'R5 the turn looked at nothing', `question sent ${end[1]} ms after it began (a turn that reads the screen took 292 ms on this build)`);
    } else say(false, 'R5 the turn has a timeline line', 'none in the log');
    const screeny = /can(?:no|')t see|your screen|on screen it shows|\(it shows /i.exec(ans);
    say(!screeny, 'R5 the answer is about the part, not the screen', screeny ? `it said: "${ans.slice(Math.max(0, screeny.index - 60), screeny.index + 80).replace(/\s+/g, ' ')}"` : `starts: "${ans.trim().replace(/\s+/g, ' ').slice(0, 160)}"`);
  }
}

                                                               
const openPeek = async () => {
  await c.pointer(origin.x + 960, origin.y + 4);
  await until(`!!document.querySelector('.notch-chats')`, 6000, 200);
                                                                                                  
  await sleep(1500);
};
const rowAt = () => ev(`(() => { const all = [...document.querySelectorAll('.notch-visual[data-visual="scene3d"]')]; const b = all[all.length - 1]; if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const at = document.elementFromPoint(x, y); return { x, y, label: b.getAttribute('aria-label'), reachable: !!at && b.contains(at) }; })()`);
const closeModel = async () => {
  const b = await ev(SCENE);
  if (!b?.bar) return false;
  await c.click('overlay', b.bar.x + b.bar.w - 14, b.bar.y + 14);
  await sleep(400);
  return ev(`!document.querySelector('.scene3d-host')`);
};
await openPeek();
let at = await rowAt();
say(!!at && at.reachable, 'R4 the open chat has a row for the model', JSON.stringify(at));
if (at) {
  await c.click('overlay', at.x, at.y);
  const again = await until(`!!document.querySelector('.scene3d-host canvas')`, 8000, 200);
  await sleep(3500);
  const back = await ev(SCENE);
  say(!!again && !!back && back.pills.length > 0, 'R4 the row opened the model again', back ? `window at ${back.box.x},${back.box.y}, ${back.pills.length} pills, bar "${back.bar?.title}"` : 'no scene window');
  say(!!back && back.box.x === moved.box.x && back.box.y === moved.box.y, 'R2 a model opened again comes up where the last was left', back ? `${back.box.x},${back.box.y} against ${moved.box.x},${moved.box.y}` : 'no window');
  await c.snap('overlay', pic('model-again.png'));
  say(await closeModel(), 'R2 the cross on the bar closes it', 'window gone after the click');
}
                                                                                                 
                                                                                     
await c.pointer(origin.x + 200, origin.y + 900);
await sleep(1800);
await c.call('POST', '/test/key', { name: 'esc', over: true });
await sleep(600);
await openPeek();
const text = await ev(`(document.querySelector('.notch-chats')?.textContent ?? '').replace(/\\s+/g, ' ').slice(0, 160)`);
at = await rowAt();
say(!!at && at.reachable, 'R4 with the chat closed, the newest answer still has the row', `${JSON.stringify(at)}; the peek shows: "${text}"`);
if (at) {
  await c.click('overlay', at.x, at.y);
  const again = await until(`!!document.querySelector('.scene3d-host canvas')`, 8000, 200);
  say(!!again, 'R4 and it opens the model', again ? 'the scene window is up' : 'no scene window');
  await sleep(1500);
  await closeModel();
}

                                                                                 
await c.call('POST', '/test/key', { name: 'esc', over: true }).catch(() => {});
await sleep(600);
await c.call('POST', '/test/key', { name: 'esc', over: true }).catch(() => {});
await ev(`localStorage.removeItem('wren.visual.spots')`);
console.log(JSON.stringify(await tidy()));
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
