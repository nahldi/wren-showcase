#!/usr/bin/env node
                                                                                                                                                  
  
                                                   
                                                                                           
                                                                                      
                                                                
                                                                                    
                                                                      
                                                                    
                                                                                                
                                                        
                                                                         
                                    
                                                                    
                                                                                               
                                                                                                  
                                                         
                                                                                                        
                                                                                                        
                                                                                                         
                                                                                                 
  
                                                                               









import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { request } from 'node:http';

const DATA = join(process.env.APPDATA ?? '', 'Wren');
const EXE = join(process.env.LOCALAPPDATA ?? '', 'Wren', 'wren.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function call(method, path, body) {
  const b = readJson(join(DATA, 'bridge.json'));
  const t = readJson(join(DATA, 'test-channel.json'));
  if (!b) throw new Error('Wren is not running (no bridge.json)');
  const headers = { Authorization: `Bearer ${b.token}`, 'Content-Type': 'application/json' };
  if (t) headers['X-Wren-Test-Token'] = t.token;
                                                                                          
                                         
  const data = body ? JSON.stringify(body) : '';
  if (data) headers['Content-Length'] = Buffer.byteLength(data);
  const { status, text } = await new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: b.port, path, method, headers, timeout: 130000 }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(parts).toString('utf8') }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error(`${method} ${path}: no reply in 130 s`)));
    if (data) req.write(data);
    req.end();
  });
  let j = {};
  try {
    j = JSON.parse(text);
  } catch {
                                                          
  }
  if (status < 200 || status >= 300) throw new Error(`${method} ${path}: ${status} ${j.error ?? ''}`.trim());
  return j;
}

                                                                                            
                                                                              
                                                                                        
                                                                                                 
                                                                                             
const REAL = join(import.meta.dirname ?? new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'wren-real.ps1');
const real = (args) => execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', REAL, ...args], { encoding: 'utf8', timeout: 120000 }).trim();

async function quitWren() {
  const b = readJson(join(DATA, 'bridge.json'));
  const pid = b?.pid;
  if (!pid || !pidAlive(pid)) return 'not running';
  const said = real(['-Action', 'quit']);
  for (let i = 0; i < 100 && pidAlive(pid); i++) await sleep(100);
  if (pidAlive(pid)) throw new Error(`Wren pid ${pid} did not quit in 10 s; it is left alone (never Stop-Process). ${said}`);
  return `quit pid ${pid}: ${said}`;
}

async function startWren(test) {
  const said = real(['-Action', 'launch', ...(test ? ['-Test'] : [])]);
  const b = readJson(join(DATA, 'bridge.json'));
  if (!b || !pidAlive(b.pid)) throw new Error(`Wren did not come up: ${said}`);
  if (test) {
    const t = readJson(join(DATA, 'test-channel.json'));
    if (!t || t.pid !== b.pid) throw new Error(`Wren came up without the test channel: ${said}`);
  }
  return { pid: b.pid, test: !!test, said };
}

                                                                                         
const MIC_SCRIPT = `(() => {
  let m = window.__wrenTestMic;
  if (!m) {
    m = { ac: new AudioContext({ sampleRate: 48000 }) };
    window.__wrenTestMic = m;
    // Sound stays timed but silent: every other context's destination is a zero-gain node in
    // front of the real one, so Wren's speech and earcons play on schedule and nobody hears them.
    const destDesc = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination');
    const real = destDesc.get;
    const muted = new WeakMap();
    Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() {
      if (this === m.ac) return real.call(this);
      let g = muted.get(this);
      if (!g) { g = this.createGain(); g.gain.value = 0; g.connect(real.call(this)); muted.set(this, g); }
      return g;
    } });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
    const gum = navigator.mediaDevices.getUserMedia;
    // Restore the test microphone override during explicit cleanup and after its timeout, so an interrupted harness cannot leave later interactive turns using the test stream.


    m.restore = () => {
      Object.defineProperty(BaseAudioContext.prototype, 'destination', destDesc);
      HTMLMediaElement.prototype.play = play;
      navigator.mediaDevices.getUserMedia = gum;
      clearTimeout(m.timer);
      try { m.ac.close(); } catch {}
      delete window.__wrenTestMic;
      return 'restored';
    };
  }
  m.touch = () => { clearTimeout(m.timer); m.timer = setTimeout(() => m.restore(), 5 * 60 * 1000); };
  m.touch();
  // A fresh stream for every ask: the recorder stops its tracks when it lets the microphone go,
  // and a stopped track never plays again.
  m.fresh = () => { m.dest = m.ac.createMediaStreamDestination(); return m.dest.stream; };
  m.play = async (b64) => {
    m.touch();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const buf = await m.ac.decodeAudioData(bytes.buffer);
    if (m.ac.state === 'suspended') await m.ac.resume();
    if (!m.dest) m.fresh();
    const src = m.ac.createBufferSource();
    src.buffer = buf;
    src.connect(m.dest);
    src.start();
    return buf.duration;
  };
  navigator.mediaDevices.getUserMedia = async () => m.fresh();
  return 'installed';
})()`;

export const channel = {
  call,
  quit: quitWren,
  async launch() {
    const q = await quitWren();
    const s = await startWren(true);
    return { ...s, before: q };
  },
  async normal() {
    const q = await quitWren();
    const s = await startWren(false);
    return { ...s, before: q };
  },
  async cdp(window, method, params = {}) {
    return (await call('POST', '/test/cdp', { window, method, params })).result;
  },
  async eval(window, expression) {
    const r = await this.cdp(window, 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r?.exceptionDetails) throw new Error(`page threw: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r?.result?.value;
  },
  async move(window, x, y, buttons = 0) {
    return this.cdp(window, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons, button: buttons & 1 ? 'left' : 'none' });
  },
  async click(window, x, y) {
    await this.move(window, x, y);
    await this.cdp(window, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(40);
    return this.cdp(window, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  },
  pointer: (x, y, buttons = 0) => call('POST', '/test/pointer', { x, y, buttons }),
  release: () => call('POST', '/test/pointer', { release: true }),
  ptt: (state) => call('POST', '/test/ptt', { state }),
  key: (name) => call('POST', '/test/key', { name }),
  panel: (page) => call('POST', '/test/panel', page ? { page } : {}),
                                                                                               
                                                                                              
  async stage(on = true) {
    const r = await call('POST', '/test/stage', { on });
    if (on && r.stage) await this.pointer(r.stage.x + 200, r.stage.y + 700);
    else await this.release();
    await sleep(600);
    return r;
  },
  async state() {
    return { test: await call('GET', '/test/state'), hit: await call('GET', '/hit-test') };
  },
  async snap(window, file) {
    const r = await this.cdp(window, 'Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
    return { file, bytes: Buffer.from(r.data, 'base64').length };
  },
  mic() {
    return this.eval('overlay', MIC_SCRIPT);
  },
                                                                            
  unmic() {
    return this.eval('overlay', `window.__wrenTestMic ? window.__wrenTestMic.restore() : 'not installed'`);
  },
                                                                                                   
  async tidy() {
    const mic = await this.unmic().catch((e) => String(e));
    await this.release().catch(() => {});
    await this.stage(false).catch(() => {});
                                                                               
    await this.holdOpens(false).catch(() => {});
    return { mic, pointer: 'released', stage: 'off' };
  },
                                                                                                
                                                                                               
                                                                                       
  holdOpens: (on = true) => call('POST', '/test/hold-opens', { on }),
                                                                                         
  async say(wav, { lead = 250, tail = 300 } = {}) {
    if (!existsSync(wav)) throw new Error(`no such file ${wav}`);
    await this.mic();
    const b64 = readFileSync(wav).toString('base64');
                                                                                               
                                                                                                
    await this.eval('overlay', `(window.__wrenWav = '', true)`);
    for (let i = 0; i < b64.length; i += 120_000) await this.eval('overlay', `(window.__wrenWav += ${JSON.stringify(b64.slice(i, i + 120_000))}, true)`);
    await this.ptt('down');
    await sleep(lead);
    const dur = await this.eval('overlay', `window.__wrenTestMic.play(window.__wrenWav).finally(() => { window.__wrenWav = ''; })`);
    await sleep(Math.round(dur * 1000) + tail);
    const upAt = Date.now();
    await this.ptt('up');
    return { duration_s: dur, up_at: upAt };
  },
};

async function main(argv) {
  const [cmd, ...a] = argv;
  const c = channel;
  const n = (s) => Number(s);
  switch (cmd) {
    case 'launch':
      return c.launch();
    case 'normal':
      return c.normal();
    case 'quit':
      return c.quit();
    case 'state':
      return c.state();
    case 'eval':
      return c.eval(a[0], a.slice(1).join(' '));
    case 'move':
      return c.move(a[0], n(a[1]), n(a[2]));
    case 'click':
      return c.click(a[0], n(a[1]), n(a[2]));
    case 'pointer':
      return a[0] === 'release' ? c.release() : c.pointer(n(a[0]), n(a[1]), n(a[2] ?? 0));
    case 'ptt':
      return c.ptt(a[0]);
    case 'key':
      return c.key(a[0]);
    case 'panel':
      return c.panel(a[0]);
    case 'stage':
      return c.stage(a[0] !== 'off');
    case 'snap':
      return c.snap(a[0], a[1]);
    case 'mic':
      return c.mic();
    case 'unmic':
      return c.unmic();
    case 'tidy':
      return c.tidy();
    case 'say':
      return c.say(a[0]);
    default:
      throw new Error(`unknown command ${cmd ?? '(none)'}; see the header of tools/wren-test.mjs`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  main(process.argv.slice(2))
    .then((r) => console.log(JSON.stringify(r ?? { ok: true })))
    .catch((e) => {
      console.error(String(e?.message ?? e));
      process.exit(1);
    });
}
