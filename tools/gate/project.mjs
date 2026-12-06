                                                                                        
                                                                                                 
                                                                         
                   
                                                                                       
                                                                                               
                                       
                                                                              
                                                                                         
                                                                                           
                                                                                                 
                                                                                            
                                                                                                   
import { existsSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { channel as c } from '../wren-test.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (js) => c.eval('overlay', js);
let fails = 0;
const say = (ok, name, detail) => {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};
const DATA = `${process.env.APPDATA}\\Wren`;
const TASKS = `${DATA}\\tasks`;
const LOG = `${DATA}\\logs\\wren.log`;
const name = `wren-gate-${Date.now().toString(36)}`;
const ask = `Build me a single page, index.html, that shows the words Gate check in large type, as a new project called ${name}. One file only, no build step, and nothing else.`;
const CARD = `(() => {
  const t = document.querySelector('.confirm-title');
  if (!t) return null;
  const yes = [...document.querySelectorAll('.confirm-row button')].find((x) => x.textContent.trim() === 'Yes');
  return { title: t.textContent, subject: document.querySelector('.confirm-subject')?.textContent ?? '', detail: document.querySelector('.confirm-detail')?.textContent ?? '', note: document.querySelector('.confirm-note')?.textContent ?? '', yes: !!yes };
})()`;

let folder = null;
let taskId = null;
let session = null;
try {
  const st = await c.stage(true);
  await c.mic();
  await c.holdOpens(true);
  const before = new Set(existsSync(TASKS) ? readdirSync(TASKS) : []);
  const logFrom = statSync(LOG).size;
  console.log(`stage at ${st.stage.x},${st.stage.y}; asking: ${ask}`);
  const asked = c.call('POST', '/ask', { text: ask, timeout_ms: 420000 }).catch((e) => ({ error: String(e) }));

  let card = null;
  for (let i = 0; i < 180 && !card; i++) {
    await sleep(500);
    card = await ev(CARD).catch(() => null);
  }
  if (!card) {
    say(false, 'the request raised a card', `no confirm card in 90 s; the turn said: ${JSON.stringify(await Promise.race([asked, sleep(1000).then(() => 'still going')])).slice(0, 300)}`);
  } else {
    console.log(`card: ${JSON.stringify(card).slice(0, 900)}`);
    const where = /in "([A-Za-z]:\\[^"]+)"/.exec(card.note);
    folder = where ? where[1] : null;
    say(/project\?$/.test(card.title.trim()), 'the card asks about a project', `title "${card.title}"`);
    say(!!folder && folder.toLowerCase().endsWith(`\\${name}`), 'the card names the exact folder, under the projects folder', folder ?? `no quoted folder in the note: ${card.note.slice(0, 200)}`);
    say(/a new folder I will make in your projects folder/.test(card.note), 'the card says the folder is new', card.note.slice(0, 160));
    const model = / It runs on (.+?)\. It has full tools/.exec(card.note);
    say(!!model, 'the card names the model', model ? model[1] : 'no model in the note');
    say(!!folder && !existsSync(folder), 'nothing is made before the yes', folder ? `${folder} exists: ${existsSync(folder)}` : 'no folder to check');

                                                                             
    await sleep(900);
    const pressed = await ev(`(() => { const b = [...document.querySelectorAll('.confirm-row button')].find((x) => x.textContent.trim() === 'Yes'); if (!b) return false; b.click(); return true; })()`);
    const yesAt = Date.now();
    say(pressed === true, 'Yes was pressed on the card', String(pressed));
    for (let i = 0; i < 40 && folder && !existsSync(folder); i++) await sleep(250);
    say(!!folder && existsSync(folder), 'the folder is made after the yes', folder ? `${folder} after ${Date.now() - yesAt} ms` : 'no folder');

                                                                                            
    for (let i = 0; i < 420; i++) {
      await sleep(1000);
      if (!taskId) taskId = (existsSync(TASKS) ? readdirSync(TASKS) : []).find((d) => !before.has(d)) ?? null;
      if (taskId && existsSync(`${TASKS}\\${taskId}\\log.txt`)) break;
    }
    const logPath = taskId ? `${TASKS}\\${taskId}\\log.txt` : null;
    const log = logPath && existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
    say(!!log, 'the task ran to its end', taskId ? `task ${taskId}, ${Math.round((Date.now() - yesAt) / 1000)} s after the yes, log ${log.length} characters` : 'no task folder appeared');
    if (log) {
      const using = /Using (\S+)/.exec(log);
      say(!!using && !!model && using[1].toLowerCase().includes(model[1].toLowerCase().split(' ')[0]), 'it ran on the model the card named', `log: ${using ? using[0] : 'no Using line'}; card: ${model ? model[1] : 'none'}`);
      const setup = /Setup: [^\n]+/.exec(log);
      console.log(`setup line: ${setup ? setup[0] : 'none'}`);
    }
    const made = folder && existsSync(folder) ? readdirSync(folder, { recursive: true }).map(String) : [];
    say(made.some((f) => /index\.html$/i.test(f)), 'its work is in the project folder', `${made.length} entries: ${made.slice(0, 8).join(', ')}`);
    const spawn = readFileSync(LOG).subarray(logFrom).toString('utf8').split(/\r?\n/).filter((l) => /spawn\s+claude started/.test(l)).pop();
    console.log(`spawn line: ${spawn ? spawn.slice(26, 200) : 'none'}`);

                                                                                               
    const slug = folder ? folder.replace(/[^A-Za-z0-9]/g, '-') : null;
    const shelf = slug ? `${homedir()}\\.claude\\projects\\${slug}` : null;
    const scripts = shelf && existsSync(shelf) ? readdirSync(shelf).filter((f) => /^[0-9a-f-]{36}\.jsonl$/.test(f)) : [];
    session = scripts.length ? scripts[0].replace(/\.jsonl$/, '') : null;
    say(scripts.length >= 1, 'it is a real saved Claude Code session', shelf ? `${scripts.length} transcript(s) in ${shelf}${session ? `, session ${session}` : ''}` : 'no folder to look under');
    const shown = await ev(`(() => { const rows = [...document.querySelectorAll('button')].filter((b) => /Open in the Claude app/.test(b.textContent)); return rows.length; })()`).catch(() => 0);
    console.log(`"Open in the Claude app" buttons in the overlay now: ${shown} (the button is on the Tasks page of the panel; it is not pressed here, since it brings the Claude app to the front)`);

                                               
    const mine = /\\wren-gate-[a-z0-9]+$/.test(folder ?? '');
    if (mine && existsSync(folder)) {
      const all = readdirSync(folder, { recursive: true }).map((f) => `${folder}\\${f}`);
      for (const p of all.filter((p) => statSync(p).isFile())) unlinkSync(p);
      for (const p of all.filter((p) => existsSync(p) && statSync(p).isDirectory()).sort((a, b) => b.length - a.length)) rmdirSync(p);
      rmdirSync(folder);
    }
    if (mine && shelf && /-wren-gate-[a-z0-9]+$/.test(shelf) && existsSync(shelf)) {
      for (const f of readdirSync(shelf)) if (statSync(`${shelf}\\${f}`).isFile()) unlinkSync(`${shelf}\\${f}`);
      if (!readdirSync(shelf).length) rmdirSync(shelf);
    }
    console.log(`removed: project folder ${folder && !existsSync(folder)}, transcript folder ${shelf ? !existsSync(shelf) : 'none'}; left for the session's clean-up: task ${taskId} in Wren's data and its history row`);
  }
  await Promise.race([asked, sleep(3000)]);
} catch (e) {
  fails++;
  console.log('SCRIPT ERROR', e?.stack ?? e);
} finally {
  await c.call('POST', '/test/key', { name: 'esc', over: true }).catch(() => {});
  console.log(JSON.stringify(await c.tidy().catch((e) => String(e))));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
}
