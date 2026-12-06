                                                                                         
                                                         
                                                                              
                                                                                                
                                                                                                 
                                                                            
  
                                                                                                  
                                                                                                 
                                                                                                   
                                                                                                   
                                                            
import { channel as c } from '../wren-test.mjs';

const wait = Number(process.argv[2] ?? 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (js) => c.eval('overlay', js);
const SAMPLE = `(() => {
  window.__r1 = (ms) => new Promise((res) => {
    const frames = []; const t0 = performance.now();
    const tick = (t) => {
      const peek = document.querySelector('.notch-chats, .notch-sessions');
      const rows = [...document.querySelectorAll('.notch-sess')];
      frames.push([Math.round(t - t0), peek ? 1 : 0, rows.length, rows.filter((r) => ((r.querySelector('.notch-sess-preview') ?? (r.querySelector('.notch-sess-tile') ? null : r.querySelector('.notch-sess-p')))?.textContent ?? '').trim().length > 0).length, Math.round(document.querySelector('.notch')?.getBoundingClientRect().height ?? 0)]);
      if (t - t0 < ms) requestAnimationFrame(tick); else res(frames);
    };
    requestAnimationFrame(tick);
  });
  return 'installed';
})()`;

const st = await c.stage(true);
const o = st.stage;
console.log(`stage at ${o.x},${o.y}; waiting ${wait} s after launch before the first open`);
await sleep(wait * 1000);
await ev(SAMPLE);
const notch = await ev(`(() => { const r = document.querySelector('.notch').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
const verdicts = [];
const rounds = [];
for (let round = 1; round <= 3; round++) {
  const run = ev(`window.__r1(1500)`);
  await c.pointer(o.x + notch.x, o.y + notch.y);
  const frames = await run;
  const firstPeek = frames.find((f) => f[1] === 1);
  const firstRows = frames.find((f) => f[2] > 0);
  const last = frames[frames.length - 1];
  const firstAll = frames.find((f) => f[2] === last[2] && f[3] === last[3]);
  const line = `open ${round}: peek drawn at ${firstPeek ? firstPeek[0] : 'never'} ms; rows first at ${firstRows ? firstRows[0] : 'never'} ms (${firstRows ? firstRows[2] : 0} rows, ${firstRows ? firstRows[3] : 0} with a preview); settled ${last[2]} rows, ${last[3]} with a preview, first seen so at ${firstAll ? firstAll[0] : 'never'} ms; height ${frames[0][4]} to ${last[4]} px`;
  console.log(line);
  rounds.push({ firstPeek, firstRows, firstAll, last });
                                                 
  await c.pointer(o.x + 200, o.y + 900);
  await sleep(1800);
}
                                                                                                
                                                                                                                       
const most = Math.max(...rounds.map((r) => r.last[2]));
const mostPreviews = Math.max(...rounds.map((r) => r.last[3]));
rounds.forEach((r, i) => {
  let v;
  if (!r.firstPeek) v = 'FAIL (the peek never opened)';
  else if (most === 0) v = 'INCONCLUSIVE (no session is running in the whole run, so there is nothing to be late)';
  else {
    const atPeek = r.firstPeek;
    v = atPeek[2] === most && atPeek[3] === mostPreviews ? 'PASS' : `FAIL (the frame the peek was drawn on had ${atPeek[2]} of ${most} rows and ${atPeek[3]} of ${mostPreviews} previews; all of them ${r.last[2] === most && r.last[3] === mostPreviews && r.firstAll ? `${r.firstAll[0] - atPeek[0]} ms later` : 'not within the 1.5 s sampled'})`;
  }
  console.log(`open ${i + 1}: ${v}`);
  verdicts.push(v);
});
console.log(JSON.stringify(await c.tidy()));
const fails = verdicts.filter((v) => v.startsWith('FAIL')).length;
console.log(fails ? `${fails} FAILED` : verdicts.every((v) => v === 'PASS') ? 'ALL PASS' : 'NOT SETTLED');
process.exit(fails ? 1 : 0);
