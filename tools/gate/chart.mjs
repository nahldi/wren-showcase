                                                                                          
                                                      
                                                                                        
                                                                                                  
                                                                                                  
                                                                            
import { channel as c } from '../wren-test.mjs';

const ask = process.argv[2] ?? 'Chart the heights of the five tallest mountains on Earth';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
                                                                                          
const pic = (name) => (process.env.GATE_OUT ? `${process.env.GATE_OUT.replace(/\\/g, '/')}/${name}` : new URL(`./${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
                                                                                               
                                                           
const FRONT = `window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'overlay:foreground', payload: { hwnd: 1, process: 'notepad.exe', exe: 'C:/Windows/notepad.exe', title: 'Untitled', ours: false } }).then(() => 'sent', (e) => 'refused: ' + e)`;
const ev = (js) => c.eval('overlay', js);
let fails = 0;
const say = (ok, name, detail) => {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};
const CARD = `(() => {
  const el = document.querySelector('.chart-card-host');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const bar = el.querySelector('.visual-bar');
  const b = bar ? bar.getBoundingClientRect() : null;
  const x = el.querySelector('.visual-bar-close');
  const q = x ? x.getBoundingClientRect() : null;
  return {
    box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    bar: b ? { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), title: bar.querySelector('.visual-bar-title')?.textContent ?? '' } : null,
    close: q ? { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) } : null,
    drawn: el.querySelectorAll('svg, canvas').length,
  };
})()`;
const press = (type, at, clickCount, buttons) => c.cdp('overlay', 'Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', buttons, clickCount });
const drag = async (from, to) => {
  await c.move('overlay', from.x, from.y);
  await press('mousePressed', from, 1, 1);
  for (let i = 1; i <= 12; i++) {
    await c.cdp('overlay', 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12, button: 'left', buttons: 1 });
    await sleep(16);
  }
  await press('mouseReleased', to, 1, 0);
  await sleep(250);
};

try {
  const st = await c.stage(true);
  await c.mic();
  await c.holdOpens(true);
  console.log(`stage at ${st.stage.x},${st.stage.y}; asking: ${ask}`);
  const asked = c.call('POST', '/ask', { text: ask, timeout_ms: 120000 }).catch((e) => ({ error: String(e) }));
  let s = null;
  for (let i = 0; i < 220 && !s; i++) {
    await sleep(500);
    s = await ev(CARD).catch(() => null);
  }
  const first = await asked;
  console.log(`answer: ${String(first.answer ?? first.error ?? '').replace(/\s+/g, ' ').slice(0, 200)}`);
  if (!s) {
    say(false, 'a chart card was drawn', 'no .chart-card-host within 110 s (the ask may have drawn something else)');
  } else {
    await sleep(1500);
    s = await ev(CARD);
    say(s.drawn > 0, 'a chart card was drawn', `card ${s.box.w}x${s.box.h} at ${s.box.x},${s.box.y}, ${s.drawn} drawing(s) in it`);
    say(!!s.bar && s.bar.h === 28 && s.bar.x >= s.box.x && s.bar.x + s.bar.w <= s.box.x + s.box.w, 'the card has its handle', s.bar ? `handle ${s.bar.w}x${s.bar.h} titled "${s.bar.title}"` : 'no .visual-bar');
    await c.snap('overlay', pic('chart.png'));
                                                                                                 
    const front = await ev(FRONT).catch((e) => `threw: ${e}`);
    await sleep(800);
    const kept = await ev(`!!document.querySelector('.chart-card-host')`).catch(() => false);
    say(front === 'sent' && kept, 'the card stays when another program comes to the front', `event ${front}; card on screen after it: ${kept}`);
    if (!kept) throw new Error('the card is gone, so the handle checks below have nothing to read');
    const home = s.box;
    const grab = { x: s.bar.x + 24, y: s.bar.y + 14 };
    const travel = { x: -260, y: 180 };
    await drag(grab, { x: grab.x + travel.x, y: grab.y + travel.y });
    const moved = await ev(CARD);
    say(!!moved && moved.box.x === home.x + travel.x && moved.box.y === home.y + travel.y, 'a drag moves it by the travel', moved ? `from ${home.x},${home.y} to ${moved.box.x},${moved.box.y}, wanted ${travel.x},${travel.y}` : 'the card is gone');
    if (moved) {
      const at = { x: moved.bar.x + 24, y: moved.bar.y + 14 };
      await c.move('overlay', at.x, at.y);
      await press('mousePressed', at, 1, 1);
      await press('mouseReleased', at, 1, 0);
      await sleep(60);
      await press('mousePressed', at, 2, 1);
      await press('mouseReleased', at, 2, 0);
      await sleep(600);
      const back = await ev(CARD);
      say(!!back && Math.abs(back.box.x - home.x) <= 1 && Math.abs(back.box.y - home.y) <= 1, 'a double press on the handle puts it back', back ? `at ${back.box.x},${back.box.y}; Wren placed it at ${home.x},${home.y}` : 'the card is gone');
      if (back?.close) {
        await c.click('overlay', back.close.x, back.close.y);
        await sleep(500);
        const gone = await ev(`!document.querySelector('.chart-card-host')`);
        say(gone, 'the cross closes it', gone ? 'card gone after the click' : 'the card is still up');
      } else say(false, 'the cross closes it', 'no cross on the handle');
    }
  }
} catch (e) {
  fails++;
  console.log('SCRIPT ERROR', e?.stack ?? e);
} finally {
  await c.call('POST', '/test/key', { name: 'esc', over: true }).catch(() => {});
  console.log(JSON.stringify(await c.tidy().catch((e) => String(e))));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
}
