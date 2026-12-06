                                                                                                                                       
                                           



import { channel as c } from '../wren-test.mjs';

const rounds = Number(process.argv[2] ?? 3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (js) => c.eval('overlay', js);
const esc = () => c.call('POST', '/test/key', { name: 'esc', over: true });
const INSTALL = `(() => {
  window.__m45 = (ms) => new Promise((res) => {
    const frames = []; const long = []; const t0 = performance.now(); let po = null;
    try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push(Math.round(e.duration)); }); po.observe({ type: 'longtask' }); } catch {}
    const tick = (t) => {
      const n = document.querySelector('.notch'); const r = n ? n.getBoundingClientRect() : null;
      frames.push([Math.round((t - t0) * 10) / 10, r ? Math.round(r.width * 10) / 10 : 0, r ? Math.round(r.height * 10) / 10 : 0, r ? Math.round(r.left * 10) / 10 : 0]);
      if (t - t0 < ms) requestAnimationFrame(tick); else { if (po) po.disconnect(); res({ frames, long }); }
    };
    requestAnimationFrame(tick);
  });
  return 'installed';
})()`;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;

function read(name, { frames, long }) {
  const gaps = frames.slice(1).map((f, i) => f[0] - frames[i][0]);
  const first = frames[0];
  const last = frames[frames.length - 1];
                                         
  const moved = frames.map((f, i) => (i > 0 && (Math.abs(f[1] - frames[i - 1][1]) > 0.2 || Math.abs(f[2] - frames[i - 1][2]) > 0.2) ? i : -1)).filter((i) => i >= 0);
  const from = moved.length ? frames[moved[0] - 1][0] : null;
  const to = moved.length ? frames[moved[moved.length - 1]][0] : null;
  const grows = last[2] >= first[2];
  const hs = frames.map((f) => f[2]);
  const ws = frames.map((f) => f[1]);
  const past = (vals, end, up) => Math.max(0, ...vals.map((v) => (up ? v - end : end - v)));
                                                                    
  let turns = 0;
  let dirPrev = 0;
  for (let i = 1; i < hs.length; i++) {
    const d = hs[i] - hs[i - 1];
    if (Math.abs(d) < 0.5) continue;
    const dir = Math.sign(d);
    if (dirPrev && dir !== dirPrev) turns++;
    dirPrev = dir;
  }
  const gapsIn = from != null ? frames.slice(1).filter((f) => f[0] >= from && f[0] <= to + 1).map((f) => f[0] - frames[frames.indexOf(f) - 1][0]) : [];
  console.log(
    name.padEnd(8),
    `size ${first[1]}x${first[2]} to ${last[1]}x${last[2]}`,
    `| moved ${from == null ? 'never' : `${Math.round(to - from)} ms (from ${Math.round(from)} to ${Math.round(to)})`}`,
    `| frames ${frames.length}, gap median ${median(gaps).toFixed(1)} ms, longest ${Math.max(...gaps).toFixed(1)} ms, over 25 ms: ${gaps.filter((g) => g > 25).length}`,
    `| while moving: longest gap ${gapsIn.length ? Math.max(...gapsIn).toFixed(1) : '-'} ms`,
    `| past its final size: height ${past(hs, last[2], grows).toFixed(1)} px, width ${past(ws, last[1], last[1] >= first[1]).toFixed(1)} px`,
    `| turns ${turns}`,
    `| long tasks ${long.length ? long.join(',') + ' ms' : 'none'}`,
  );
  return { moved: from == null ? null : Math.round(to - from), longest: Math.max(...gaps), over: gaps.filter((g) => g > 25).length, turns, long: long.length, slowIn: gapsIn.filter((g) => g > 25).length, h: last[2] };
}

try {
  await esc().catch(() => {});
  await sleep(1000);
  const stage = (await c.stage(true)).stage;
  await c.pointer(stage.x + 300, stage.y + 700);
  await sleep(2000);
  console.log(await ev(INSTALL));
  const where = await ev(`(() => { const n = document.querySelector('.notch'); const r = n.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: r.width, h: r.height, dpr: devicePixelRatio }; })()`);
  console.log('notch at rest', JSON.stringify(where), 'stage', JSON.stringify(stage));
  const all = [];
  for (let k = 0; k < rounds; k++) {
    await ev(`(window.__m45p = window.__m45(1600), 'sampling')`);
    await sleep(150);
    await c.pointer(stage.x + where.x, stage.y + where.y);
    const open = await ev('window.__m45p');
    all.push(['open', read(`open ${k + 1}`, open)]);
    await sleep(700);
    await ev(`(window.__m45p = window.__m45(2600), 'sampling')`);
    await sleep(150);
    await c.pointer(stage.x + 300, stage.y + 700);
    const fold = await ev('window.__m45p');
    all.push(['fold', read(`fold ${k + 1}`, fold)]);
    await sleep(900);
  }
  for (const kind of ['open', 'fold']) {
    const rs = all.filter(([k]) => k === kind).map(([, r]) => r);
                                                                                                  
                                                                                                               
                                                                                                  
                                                                                                   
                                                 
    const bad = rs.filter((r) => r.moved == null || r.slowIn > 0 || r.turns > 0 || r.moved > 500);
    const after = rs.reduce((a, r) => a + r.over - r.slowIn, 0);
    console.log(`${bad.length ? 'FAIL' : 'PASS'} the notch ${kind === 'open' ? 'opens' : 'folds'} in one clean move: ${rs.length} of them, ${bad.length} that never moved, had a slow frame while moving, turned back or took over 500 ms; slow frames outside the move: ${after}`);
    console.log(kind, 'summary: moved', rs.map((r) => r.moved).join(', '), 'ms | longest gap', rs.map((r) => r.longest.toFixed(1)).join(', '), 'ms | frames over 25 ms', rs.map((r) => r.over).join(', '), '| turns', rs.map((r) => r.turns).join(', '), '| long tasks', rs.map((r) => r.long).join(', '));
  }
                                                                                                          

  const opens = all.filter(([k]) => k === 'open').map(([, r]) => r.h);
  const spread = opens.length ? Math.max(...opens) - Math.min(...opens) : 0;
  console.log(`${opens.length > 1 && spread <= 1 ? 'PASS' : 'FAIL'} the hover peek is one height: ${opens.map((h) => `${h} px`).join(', ')}${opens.length > 1 ? `, spread ${spread.toFixed(1)} px` : ' (needs two opens)'}`);
} catch (e) {
  console.log('SCRIPT ERROR', e?.stack ?? e);
} finally {
  await esc().catch(() => {});
  console.log('tidy', JSON.stringify(await c.tidy().catch((e) => String(e))));
}
