                                                               
  
                                                                                   
                                                                                            
                                                                                            
                                                                                             
                                                                                         
                                                                         
  
                                                                                            
                                                                                       
  
                                                                           
                                                                                         
                                                                             
                                                                                       
                                                                                 
                                                                            
                                                                            
                                               
                                                                               
                                                                                  
                                                                                  
                                                                            
                                                                        
                                
  
                                                                                             
                                       
                                                
                                                              
                                                                                       
                                                                                   
  
                                                                                              
                                                                                             
                                                                                             
                                                                                              
                                                             
(function () {
  if (window.__wren && window.__wren.v) return;

  var V = '2026-10-29.3';
                                                                               
  if (window.top !== window) return;

                                                                                 

  var SEL = {
    composer: [
      'div.ProseMirror[contenteditable="true"][role="textbox"]',
      '[data-testid="prompt-textarea"]',
      '#prompt-textarea',
      '[contenteditable="true"][data-lexical-editor="true"]',
      '[contenteditable="true"][role="textbox"]',
      'form textarea[name="prompt"]',
    ].join(', '),
    send: ['button[aria-label="Send"]', '[data-testid="send-button"]', 'button[aria-label="Send message"]', 'form button[type="submit"]'].join(', '),
    stop: ['[data-testid="stop-button"]', 'button[aria-label="Stop streaming"]', 'button[aria-label="Stop generating"]', 'button[aria-label^="Stop"]'].join(', '),
                                                                                       
    answer: ['[data-markdown-text-style="assistant-message"]', '.markdown', '[data-message-author-role="assistant"] .prose'].join(', '),
                                                                           
    userTurn: ['[data-user-message-bubble]', '[data-turn="user"]', '[data-message-author-role="user"]'].join(', '),
                                                                                   
    noise: ['[data-streaming-response-status]', '[data-testid^="cot-v"]', '[data-thinking-panel]', '.sr-only', '[aria-hidden="true"]'].join(', '),
    streamStatus: '[data-streaming-response-status]',
                                                                
    picker: ['button[aria-label="Select ChatGPT model"]', 'button[data-testid="model-switcher-dropdown-button"]'].join(', '),
    menu: '[role="menu"]',
    modelItem: '[role="menuitemradio"]',
    power: ['[data-reasoning-slider="true"]', '[role="menuitem"][aria-label="Power"]', '[data-model-picker-power-slider]'].join(', '),
    powerThumb: '[role="slider"]',
    status: '[role="status"]',
    attachment: '.composer-attachment-surface',
    removeAttachment: 'button[aria-label^="Remove "]',
    fileInput: 'input[type="file"]',
    errorRetry: '[data-testid="regenerate-thread-error-button"]',
  };

  var SEEN = 'data-wren-seen';
  var MINE = 'data-wren-answer';

                                                                                     

  function vis(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function q(sel, root) {
    var out = [];
    var all;
    try {
      all = (root || document).querySelectorAll(sel);
    } catch (e) {
      return out;
    }
    for (var i = 0; i < all.length; i++) if (vis(all[i])) out.push(all[i]);
    return out;
  }

  function one(sel, root) {
    return q(sel, root)[0] || null;
  }

  function text(el, max) {
    var t = el ? el.innerText || el.textContent || '' : '';
    return max ? t.slice(0, max) : t;
  }

  function norm(s) {
    return String(s || '')
      .replace(/ /g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

                                                                                            
                                                               
  function press(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var x = r.left + r.width / 2;
    var y = r.top + r.height / 2;
    var base = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, detail: 1 };
    var up = Object.assign({}, base, { buttons: 0 });
    try {
      el.dispatchEvent(new PointerEvent('pointerover', base));
      el.dispatchEvent(new PointerEvent('pointerenter', base));
      el.dispatchEvent(new PointerEvent('pointermove', base));
      el.dispatchEvent(new PointerEvent('pointerdown', base));
      el.dispatchEvent(new MouseEvent('mousedown', base));
      if (typeof el.focus === 'function') el.focus();
      el.dispatchEvent(new PointerEvent('pointerup', up));
      el.dispatchEvent(new MouseEvent('mouseup', up));
      el.dispatchEvent(new MouseEvent('click', up));
      return true;
    } catch (e) {
      return false;
    }
  }

  function key(el, name) {
    var o = { key: name, code: name, bubbles: true, cancelable: true, composed: true, view: window };
    var target = el || document.activeElement || document.body;
    try {
      target.dispatchEvent(new KeyboardEvent('keydown', o));
      target.dispatchEvent(new KeyboardEvent('keyup', o));
      return true;
    } catch (e) {
      return false;
    }
  }

                                                                                  

                                                                                                 
  function walls() {
    var dialogs = q('[role="dialog"], [role="alert"]').map(function (d) {
      return norm(text(d, 600));
    });
    var joined = dialogs.join('\n');
    var body = document.body ? document.body.innerText || '' : '';
    var head = (document.title || '') + '\n' + body.slice(0, 800);
    var tail = body.slice(-2500);
    return {
      dialogs: dialogs.slice(0, 2).map(function (d) {
        return d.slice(0, 180);
      }),
      challenge: /verify you are human|checking your browser|just a moment|unusual activity|are you a robot|complete the security check/i.test(head),
      verifyFailed: /error occurred during verification|verification failed/i.test(joined + '\n' + tail),
      rateLimited: /too many requests|making requests too quickly|please slow down/i.test(joined + '\n' + tail),
      usageLimit: /(you've|you have) (hit|reached) (your|the)[^\n]{0,60}limit|usage (cap|limit)|limit resets|upgrade to keep|plan limit/i.test(joined + '\n' + tail),
      sessionExpired: /session has expired|please log in again|your session is no longer valid/i.test(joined + '\n' + tail),
      somethingWrong: /something went wrong/i.test(joined) || !!document.querySelector(SEL.errorRetry),
    };
  }

                                                                                         
  function wallReason(w) {
    if (w.challenge) return 'ChatGPT is asking you to confirm you are human';
    if (w.verifyFailed) return 'ChatGPT security check did not pass in this window';
    if (w.sessionExpired) return 'your ChatGPT session expired';
    if (w.usageLimit) return 'ChatGPT reports a usage limit';
    if (w.rateLimited) return 'ChatGPT says requests are arriving too quickly';
    return '';
  }

                                                                                             
  function loginVisible() {
    return q('button, a').some(function (b) {
      return /^(log ?in|sign ?up|sign ?up for free|get started)$/i.test(norm(text(b, 40)));
    });
  }

                                                                                           
                                                                                            
                                                  
  function appShell() {
    return q('nav a[href^="/c/"], button[data-testid="profile-button"], [data-testid="accounts-profile-button"], nav button[aria-label*="account" i]').length > 0;
  }

                                                                                                                                                                                                                





  function signedIn() {
    if (loginVisible()) return false;
    if (q(SEL.composer).length) return true;
    return appShell() ? true : null;
  }

                                                                                  
  function pickerLabel() {
    var b = one(SEL.picker);
    return b ? norm(text(b, 90)) : '';
  }

  function state() {
    var w = walls();
    return {
      v: V,
      url: location.href,
      ready: document.readyState,
      online: navigator.onLine !== false,
      hidden: document.visibilityState === 'hidden',
      signedIn: signedIn(),
      loginVisible: loginVisible(),
      appShell: appShell(),
      composers: q(SEL.composer).length,
      send: q(SEL.send).length > 0,
      generating: q(SEL.stop).length > 0,
      attachments: document.querySelectorAll(SEL.attachment).length,
      answers: q(SEL.answer).length,
      userTurns: q(SEL.userTurn).length,
      picker: pickerLabel(),
      temporary: /temporary-chat=true/.test(location.search),
      wall: wallReason(w),
      walls: w,
      jobs: JOBS.size,
    };
  }

                                                                            

  var JOBS = new Map();
  var NEXT = 1;

                                                                                            
                                                                                            
                                                                                             
                                                            
  function setText(j, next) {
    var prev = j.text || '';
    if (next === prev) return;
    if (next.indexOf(prev) !== 0) j.rev += 1;
    j.text = next;
    j.stableSince = Date.now();
  }

  function job(id, rev, offset) {
    var j = JOBS.get(String(id));
    if (!j) return { state: 'missing' };
                                                                                          
    if (j.state === 'running' && j.readNow) {
      try {
        j.readNow();
      } catch (e) {}
    }
    var full = j.text || '';
    var stale = Number(rev) !== j.rev;
    var off = stale ? 0 : Number(offset) || 0;
    var out = {
      state: j.state,
      rev: j.rev,
      reset: stale,
      delta: off < full.length ? full.slice(off) : '',
      len: full.length,
      status: j.status || '',
      hint: j.hint || '',
      walls: j.walls || null,
      ms: Date.now() - j.at,
    };
    if (j.state === 'done') out.result = j.result === undefined ? null : j.result;
    if (j.state === 'error') out.error = String(j.error || 'failed');
                                                                         
    if (j.state === 'running' && j.pump) {
      try {
        j.pump();
      } catch (e) {}
    }
    return out;
  }

  function start(name, args) {
    var fn = TASKS[name];
    if (!fn) return { error: 'unknown job ' + name };
                                                                                   
    var running = false;
    JOBS.forEach(function (j) {
      if (j.state === 'running') running = true;
    });
    if (running) return { error: 'busy' };
                                                                     
    if (JOBS.size > 1) {
      var oldest = null;
      JOBS.forEach(function (j, k) {
        if (!oldest || j.at < JOBS.get(oldest).at) oldest = k;
      });
      if (oldest) JOBS.delete(oldest);
    }
    var id = String(NEXT++);
    var j = { id: id, name: name, state: 'running', text: '', rev: 1, status: '', hint: '', at: Date.now(), stableSince: Date.now(), cancel: false, pump: null, readNow: null };
    JOBS.set(id, j);
    Promise.resolve()
      .then(function () {
        return fn(j, args || {});
      })
      .then(function (r) {
        if (j.state === 'running') {
          j.result = r === undefined ? null : r;
          j.state = 'done';
        }
        j.pump = null;
        j.readNow = null;
      })
      .catch(function (e) {
        if (j.state === 'running') {
          j.error = (e && e.message) || String(e);
          j.state = 'error';
        }
        j.pump = null;
        j.readNow = null;
      });
    return { id: id };
  }

  function fail(j, message, hint) {
    if (hint) j.hint = String(hint).slice(0, 400);
    throw new Error(message);
  }

                                                                                          
                                                                                                
  function until(j, test, ms, expired) {
    return new Promise(function (resolve, reject) {
      var due = Date.now() + ms;
      var timer = setInterval(tick, 150);
      function finish(fn) {
        clearInterval(timer);
        if (j.pump === tick) j.pump = null;
        fn();
      }
      function tick() {
        if (j.cancel) {
          finish(function () {
            reject(new Error('cancelled'));
          });
          return;
        }
        var r;
        try {
          r = test();
        } catch (e) {
          finish(function () {
            reject(e);
          });
          return;
        }
        if (r) {
          finish(function () {
            resolve(r);
          });
          return;
        }
        if (Date.now() >= due) {
          finish(function () {
            if (expired) reject(new Error(expired));
            else resolve(null);
          });
        }
      }
      j.pump = tick;
    });
  }

  function pause(j, ms) {
    var due = Date.now() + ms;
    return until(
      j,
      function () {
        return Date.now() >= due;
      },
      ms + 120000,
      null,
    );
  }

                                                                                

                                                                                            
  function dismiss() {
    var n = 0;
    q('[role="dialog"]').forEach(function (d) {
      var t = norm(text(d, 500));
      if (/not in history/i.test(t) || /memory off/i.test(t) || /temporary chat/i.test(t)) {
        var btn = q('button', d).filter(function (b) {
          return /^(continue|got it|ok|okay|start)$/i.test(norm(text(b, 30)));
        })[0];
        if (btn) {
          press(btn);
          n++;
          return;
        }
      }
      var close = q('button[data-testid="close-button"], button[aria-label="Close"]', d)[0];
      if (close && /announce|what's new|introducing|try the new/i.test(t)) {
        press(close);
        n++;
      }
    });
    return n;
  }

  function composer() {
    var comps = q(SEL.composer);
    return comps.length === 1 ? comps[0] : null;
  }

  function clearComposer(c) {
    if (!c) return false;
    c.focus();
    if (c.tagName === 'TEXTAREA') {
      var setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(c, '');
      c.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    var sel = window.getSelection();
    var r = document.createRange();
    r.selectNodeContents(c);
    sel.removeAllRanges();
    sel.addRange(r);
    return document.execCommand('delete', false);
  }

                                                                                             
                                                                    
  function insert(c, value) {
    c.focus();
    clearComposer(c);
    if (c.tagName === 'TEXTAREA') {
      var setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(c, value);
      c.dispatchEvent(new Event('input', { bubbles: true }));
      return { ok: norm(c.value) === norm(value), got: c.value.length, want: value.length };
    }
    var sel = window.getSelection();
    var end = document.createRange();
    end.selectNodeContents(c);
    end.collapse(false);
    sel.removeAllRanges();
    sel.addRange(end);
    var ok = document.execCommand('insertText', false, value);
    var got = text(c);
    return { ok: !!ok && norm(got) === norm(value), got: got.length, want: value.length };
  }

  function sendButton() {
    return q(SEL.send).filter(function (b) {
      return !b.disabled && b.getAttribute('aria-disabled') !== 'true';
    })[0];
  }

                                                                                   

  var CHUNKS = new Map();

  function chunk(k, data) {
    var key = String(k);
    var cur = (CHUNKS.get(key) || '') + String(data || '');
    CHUNKS.set(key, cur);
    return { len: cur.length };
  }

  function b64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

                                                                                                
                                                                                               
                                                                                               
  async function attach(j, args) {
    var slot = String(args.key || '');
    var b64 = CHUNKS.get(slot) || '';
    CHUNKS.delete(slot);
    if (!b64) fail(j, 'no screenshot bytes arrived');
    var mime = String(args.mime || 'image/png');
    var name = String(args.name || 'screen.png');
    var bytes;
    try {
      bytes = b64ToBytes(b64);
    } catch (e) {
      fail(j, 'the screenshot bytes were not valid base64');
    }
    var file = new File([bytes], name, { type: mime, lastModified: Date.now() });
    var before = document.querySelectorAll(SEL.attachment).length;
    var c = composer();
    if (!c) fail(j, 'Wren could not find the ChatGPT message box, so the screenshot could not be attached');

    var ways = ['paste', 'drop', 'input'];
    for (var i = 0; i < ways.length; i++) {
      var dt = new DataTransfer();
      dt.items.add(file);
      c.focus();
      j.status = 'attaching by ' + ways[i];
      if (ways[i] === 'paste') {
        c.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, composed: true, clipboardData: dt }));
      } else if (ways[i] === 'drop') {
        var target = c.closest('form') || c;
        var common = { bubbles: true, cancelable: true, composed: true, dataTransfer: dt };
        target.dispatchEvent(new DragEvent('dragenter', common));
        target.dispatchEvent(new DragEvent('dragover', common));
        target.dispatchEvent(new DragEvent('drop', common));
      } else {
        var input = document.querySelector('input[type="file"][accept*="image"]') || document.querySelector(SEL.fileInput);
        if (!input) continue;
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var landed = await until(
        j,
        function () {
          return document.querySelectorAll(SEL.attachment).length > before;
        },
        3000,
        null,
      );
      if (!landed) continue;                                           
                                                                                      
                             
      await until(
        j,
        function () {
          var reason = wallReason(walls());
          if (reason) throw new Error(reason);
          return !!sendButton();
        },
        30000,
        null,
      );
      return { ok: true, how: ways[i], attachments: document.querySelectorAll(SEL.attachment).length };
    }
    fail(j, 'ChatGPT did not accept the screenshot', 'tried paste, drop and the file input; attachments=' + document.querySelectorAll(SEL.attachment).length);
  }

  function clearAttachments() {
    var n = 0;
    q(SEL.removeAttachment).forEach(function (b) {
      press(b);
      n++;
    });
    return n;
  }

                                                                                          

                                                                                            
                                                                                       
  function answerOf(el) {
    if (!el || !el.isConnected) return '';
    if (!el.querySelector(SEL.noise) && !el.querySelector('button')) {
      return (el.innerText || '').replace(/ /g, ' ');
    }
    var copy = el.cloneNode(true);
    copy.querySelectorAll(SEL.noise).forEach(function (x) {
      x.remove();
    });
    copy.querySelectorAll('button').forEach(function (x) {
      x.remove();
    });
    return (copy.innerText || copy.textContent || '').replace(/ /g, ' ');
  }

  function answerElements() {
    return q(SEL.answer).filter(function (e) {
                                                                                               
                                    
      return e.getAttribute('data-markdown-text-tone') !== 'tertiary' && !e.closest(SEL.noise);
    });
  }

  function markSeen() {
    var answers = answerElements();
    for (var i = 0; i < answers.length; i++) answers[i].setAttribute(SEEN, '1');
    return { answers: answers.length, users: q(SEL.userTurn).length };
  }

  function myAnswer() {
    var mine = document.querySelector('[' + MINE + ']');
    if (mine && mine.isConnected) return mine;
    if (mine) mine.removeAttribute(MINE);
    var fresh = answerElements().filter(function (e) {
      return !e.hasAttribute(SEEN);
    });
    var el = fresh[fresh.length - 1] || null;
    if (el) el.setAttribute(MINE, '1');
    return el;
  }

                                                                                               
                                                                               
  function readAnswer(j) {
    var el = myAnswer();
    if (!el) return null;
    setText(j, answerOf(el));
    return el;
  }

                                                                                              
  function liveStatus() {
    var s = q(SEL.streamStatus)
      .map(function (e) {
        return norm(text(e, 90)).split('\n')[0];
      })
      .filter(Boolean);
    return s.length ? s[s.length - 1] : '';
  }

                                                                                

  var TURN_CAP_MS = 180000;
  var SEND_CONFIRM_MS = 20000;

  async function ask(j, args) {
    var prompt = String(args.text == null ? '' : args.text);
    var hasImage = document.querySelectorAll(SEL.attachment).length > 0;
    if (!prompt.trim() && !hasImage) fail(j, 'nothing to ask');

    dismiss();
    var w = walls();
    var reason = wallReason(w);
    if (reason) {
      j.walls = w;
      fail(j, reason);
    }

    var c = composer();
    if (!c) fail(j, 'Wren could not find the ChatGPT message box', 'composer matches=' + q(SEL.composer).length);

    document.querySelectorAll('[' + MINE + ']').forEach(function (e) {
      e.removeAttribute(MINE);
    });
    var before = markSeen();

    j.status = 'typing';
    var ins = insert(c, prompt);
    if (!ins.ok) {
      clearComposer(c);
      fail(j, 'Wren could not type into the ChatGPT message box', 'inserted ' + ins.got + ' of ' + ins.want);
    }

    j.status = 'sending';
                                                                        
    var sendBtn = await until(j, sendButton, 6000, null);
    if (!sendBtn) {
      clearComposer(c);
      fail(j, 'ChatGPT would not let the message be sent', 'no enabled send control');
    }
                                                    
    press(sendBtn);

    var confirmed = await until(
      j,
      function () {
        if (q(SEL.stop).length > 0) return 'stop control';
        if (
          answerElements().some(function (e) {
            return !e.hasAttribute(SEEN);
          })
        )
          return 'new answer';
        if (q(SEL.userTurn).length > before.users && norm(text(composer() || c)).length === 0) return 'new question';
        return false;
      },
      SEND_CONFIRM_MS,
      null,
    );
    if (!confirmed) fail(j, 'ChatGPT did not start answering', 'send pressed, then no stop control and no new turn');

    j.status = 'thinking';
    var started = Date.now();
    var sawStop = false;
    var missingSince = Date.now();
    j.stableSince = Date.now();
    j.readNow = function () {
      readAnswer(j);
    };

    try {
      while (true) {
        if (Date.now() - started > TURN_CAP_MS) {
          stop();
          fail(j, 'ChatGPT took longer than three minutes, so Wren stopped it');
        }
                                                                                    
        var generating = q(SEL.stop).length > 0;
        if (generating) {
          sawStop = true;
          missingSince = Date.now();
        }
        var w2 = walls();
        var reason2 = wallReason(w2);
        if (reason2) {
          j.walls = w2;
          fail(j, reason2);
        }
        if (w2.somethingWrong && !j.text) fail(j, 'ChatGPT reported that something went wrong');

        var el = readAnswer(j);
        if (!el) {
          if (!generating && Date.now() - missingSince > 45000) fail(j, 'ChatGPT never showed a reply', 'no answer element matched ' + SEL.answer);
          var waiting = liveStatus();
          if (waiting) j.status = waiting;
          await pause(j, 110);
          continue;
        }
        if (j.text) j.status = 'writing';
        else {
          var s = liveStatus();
          if (s) j.status = s;
        }

        var stable = Date.now() - j.stableSince;
        if (!generating && sawStop && j.text && stable >= 600) break;
                                                                               
        if (!generating && !sawStop && j.text && stable >= 2500) break;
        if (!generating && sawStop && !j.text && stable >= 30000) fail(j, 'ChatGPT finished without an answer');
        await pause(j, generating ? 90 : 150);
      }
    } finally {
      j.readNow = null;
    }

    return { text: j.text, picker: pickerLabel(), url: location.href, answers: answerElements().length, ms: Date.now() - started };
  }

                                                                                   
  function stop() {
    var b = one(SEL.stop);
    if (!b) return false;
    press(b);
    return true;
  }

  function cancel() {
    var hit = false;
    JOBS.forEach(function (j) {
      if (j.state === 'running') {
        j.cancel = true;
        hit = true;
        if (j.pump) {
          try {
            j.pump();
          } catch (e) {}
        }
      }
    });
    stop();
    return hit;
  }

                                                                                  

  function menu() {
    var ms = q(SEL.menu);
    for (var i = 0; i < ms.length; i++) if (ms[i].querySelector(SEL.power) || ms[i].querySelector(SEL.modelItem)) return ms[i];
    return null;
  }

  function closeMenu() {
    for (var i = 0; i < 4; i++) {
      if (!menu()) return true;
      key(document.activeElement, 'Escape');
      key(document, 'Escape');
    }
    return !menu();
  }

  async function openMenu(j) {
    if (menu()) return menu();
    var btn = await until(
      j,
      function () {
        return one(SEL.picker);
      },
      8000,
      null,
    );
    if (!btn) fail(j, 'Wren could not find the ChatGPT model picker');
    press(btn);
    var m = await until(j, menu, 4000, null);
    if (m) return m;
                                                  
    btn.focus();
    key(btn, 'Enter');
    m = await until(j, menu, 3000, null);
    if (m) return m;
    fail(j, 'the ChatGPT model picker did not open', 'picker label=' + pickerLabel());
  }

                                                                                             
                                                  
  function power(m) {
    var holder = m ? m.querySelector(SEL.power) : null;
    var thumb = holder ? holder.querySelector(SEL.powerThumb) || m.querySelector(SEL.powerThumb) : null;
    var status = '';
    if (m) {
      var els = m.querySelectorAll(SEL.status);
      for (var i = 0; i < els.length; i++) {
        var t = norm(els[i].textContent);
        if (/\d+\s+of\s+\d+/i.test(t)) status = t;
      }
    }
    var mm = /^(.*?)\s*,\s*(\d+)\s+of\s+(\d+)/.exec(status);
    return {
      holder: holder,
      thumb: thumb,
      status: status,
      name: mm ? mm[1].trim() : '',
      index: mm ? Number(mm[2]) - 1 : thumb ? Number(thumb.getAttribute('aria-valuenow')) : -1,
      count: mm ? Number(mm[3]) : thumb ? Number(thumb.getAttribute('aria-valuemax')) + 1 : 0,
    };
  }

  function powerNow(j, m) {
    var cur = power(menu() || m);
    if (!cur.holder) fail(j, 'the ChatGPT thinking effort control went away mid change');
    return cur;
  }

                                                                                          
                                                                                           
                                                                    
  async function models(j) {
    var m = await openMenu(j);
    await pause(j, 250);
    m = menu() || m;
    var out = [];
    var items = q(SEL.modelItem, m);
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      var label = norm(text(el, 80));
      if (!label) continue;
      out.push({
        label: label,
        selected: el.getAttribute('aria-checked') === 'true' || el.getAttribute('data-model-selected') === 'true',
        locked: el.getAttribute('aria-disabled') === 'true' || el.getAttribute('data-disabled') != null || /locked|usage limit reached/i.test(norm(text(el, 140))),
      });
    }
    var efforts = [];
    var p = power(m);
    var startIndex = p.index;
    if (p.holder && p.count > 0) {
      p.holder.focus();
      for (var b = 0; b <= p.count; b++) {
        key(powerNow(j, m).holder, 'ArrowLeft');
        await pause(j, 110);
      }
      for (var s = 0; s < p.count; s++) {
        var cur = powerNow(j, m);
        if (cur.name && efforts.indexOf(cur.name) < 0) efforts.push(cur.name);
        key(cur.holder, 'ArrowRight');
        await pause(j, 120);
      }
      var tail = powerNow(j, m);
      if (tail.name && efforts.indexOf(tail.name) < 0) efforts.push(tail.name);
      if (startIndex >= 0) {
        for (var r = 0; r <= p.count; r++) {
          key(powerNow(j, m).holder, 'ArrowLeft');
          await pause(j, 100);
        }
        for (var f = 0; f < startIndex; f++) {
          key(powerNow(j, m).holder, 'ArrowRight');
          await pause(j, 110);
        }
      }
    }
    var end = power(menu() || m);
    closeMenu();
    return { models: out, efforts: efforts, effort: end.name, picker: pickerLabel() };
  }

  async function setModel(j, args) {
    var want = norm(args.label || '');
    if (!want) fail(j, 'no model was named');
    var m = await openMenu(j);
    await pause(j, 220);
    m = menu() || m;
    var items = q(SEL.modelItem, m);
    var hit = null;
    for (var i = 0; i < items.length; i++) {
      var label = norm(text(items[i], 80)).toLowerCase();
      if (label === want.toLowerCase() || label.indexOf(want.toLowerCase()) === 0) {
        hit = items[i];
        break;
      }
    }
    if (!hit) {
      var had = items.map(function (e) {
        return norm(text(e, 40));
      });
      closeMenu();
      fail(j, 'ChatGPT does not offer "' + want + '" on this account', 'the menu had: ' + had.join(', '));
    }
    if (hit.getAttribute('aria-disabled') === 'true' || hit.getAttribute('data-disabled') != null) {
      closeMenu();
      fail(j, '"' + want + '" is not available on this account right now');
    }
    if (hit.getAttribute('aria-checked') === 'true' || hit.getAttribute('data-model-selected') === 'true') {
      closeMenu();
      return { ok: true, already: true, model: want, picker: pickerLabel() };
    }
    press(hit);
    await pause(j, 400);
    closeMenu();
                                                                                           
    await pause(j, 250);
    return { ok: true, model: want, picker: pickerLabel() };
  }

  async function setEffort(j, args) {
    var want = norm(args.label || '').toLowerCase();
    if (!want) fail(j, 'no thinking effort was named');
    var m = await openMenu(j);
    await pause(j, 220);
    m = menu() || m;
    var p = power(m);
    if (!p.holder || p.count <= 0) {
      closeMenu();
      fail(j, 'this ChatGPT model has no thinking effort control', 'picker=' + pickerLabel());
    }
    p.holder.focus();
    var names = [];
                                                                                              
                                                                     
    for (var i = 0; i <= p.count * 2 + 1; i++) {
      var cur = power(menu() || m);
      if (!cur.holder) break;
      if (cur.name && names.indexOf(cur.name) < 0) names.push(cur.name);
      if (cur.name && cur.name.toLowerCase() === want) {
        var level = cur.name;
        closeMenu();
        await pause(j, 250);
        return { ok: true, effort: level, picker: pickerLabel() };
      }
      key(cur.holder, i <= p.count ? 'ArrowLeft' : 'ArrowRight');
      await pause(j, 120);
    }
    var left = power(menu() || m).name;
    closeMenu();
    fail(j, 'ChatGPT does not offer "' + args.label + '" thinking effort', 'levels seen: ' + names.join(', ') + '; left at ' + left);
  }

                                                                               

  var TASKS = { ask: ask, attach: attach, models: models, setModel: setModel, setEffort: setEffort };

  var BRIDGE = {
    v: V,
    state: state,
    run: start,
    job: job,
    chunk: chunk,
    stop: stop,
    cancel: cancel,
    dismiss: dismiss,
    clearAttachments: clearAttachments,
    clearComposer: function () {
      return clearComposer(composer());
    },
  };

                                                                                                 
                                                                                            
                                                                                             
                                                                                              
                                                                                            
                              
  try {
    Object.defineProperty(window, '__wren', { value: Object.freeze(BRIDGE), writable: false, configurable: false, enumerable: false });
  } catch (e) {
    window.__wren = BRIDGE;
  }
})();
