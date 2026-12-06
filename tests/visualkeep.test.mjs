                                                                                                                                                 
  
                                             






import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/overlay/App.tsx', import.meta.url), 'utf8');

test('a clear closes a model and a chart only when the flag is down; a new card always does', () => {
  assert.match(app, /if \(\(mark\.kind === 'clear' && !keepVisual\.current\) \|\| mark\.kind === 'sheet'\) \{\s*const why = [^\n]+\n\s*sceneHost\.current\?\.dispose\(why\);\s*chartHost\.current\?\.dispose\(why\);/);
                                                                  
  assert.doesNotMatch(app, /if \(mark\.kind === 'clear' \|\| mark\.kind === 'sheet'\) \{/);
});

test('the front window leaving raises the flag round both of its clears, and always lowers it', () => {
  const at = app.indexOf("'overlay:foreground'");
  assert.ok(at > 0, 'the foreground listener is gone');
  const end = app.indexOf("'reminder:due'", at);
  const body = app.slice(at, end);
  const raised = body.match(/keepVisual\.current = true;\s*try \{\s*(endGuide|clearInk)\(\);\s*\} finally \{\s*keepVisual\.current = false;\s*\}/g) ?? [];
  assert.equal(raised.length, 2, `expected the flag round endGuide() and round clearInk(), found ${raised.length}`);
  assert.ok(raised.some((r) => r.includes('endGuide();')));
  assert.ok(raised.some((r) => r.includes('clearInk();')));
                                                      
  const bare = body.replace(/keepVisual\.current = true;\s*try \{\s*(endGuide|clearInk)\(\);/g, '');
  assert.doesNotMatch(bare, /\b(endGuide|clearInk)\(\);/);
});

test('nothing else raises the flag: Escape, Clear, Close and a new question still close a model', () => {
  const raises = app.match(/keepVisual\.current = true;/g) ?? [];
  assert.equal(raises.length, 2);
});

test('R17: a session newly at work is told to the page, which reads its list then and not on the next open', () => {
  const core = readFileSync(new URL('../src-tauri/src/sessions.rs', import.meta.url), 'utf8');
                                                                                                
  assert.match(core, /if newly_at_work\(before, &at_work\) \{\s*let _ = app\.emit\("sessions:changed", \(\)\);/);
  assert.match(core, /was_at_work = Some\(at_work\);/);
  assert.match(core, /pub fn newly_at_work\(before: &HashSet<String>, now: &HashSet<String>\) -> bool \{\s*now\.iter\(\)\.any\(\|k\| !before\.contains\(k\)\)/);
                                                                                          
  assert.ok(core.indexOf('if !announce {') > core.indexOf('was_at_work = Some(at_work);'), 'the announcements switch stops the list being told again');
  assert.match(core, /const REFRESH: Duration = Duration::from_secs\(15\);/);
                                                                                           
  assert.match(app, /listen\('sessions:changed', \(\) => \{\s*sessions\.invalidate\(\);\s*warmSessions\.current\(\);/);
});

                                                                                  
const frame = readFileSync(new URL('../src/overlay/visualFrame.ts', import.meta.url), 'utf8');
const scene = readFileSync(new URL('../src/overlay/sceneHost.ts', import.meta.url), 'utf8');
const chart = readFileSync(new URL('../src/overlay/chartHost.ts', import.meta.url), 'utf8');
const { fitSpot } = await import(new URL('../src/overlay/visualspot.ts', import.meta.url).href);

test('a window parked on a wide screen comes back inside a narrower one, and a kept place wins', () => {
                                                                              
  const win = { w: 720, h: 568 };
  const at = fitSpot({ x: 2440, y: 300 }, win, { w: 1920, h: 1080 }, 28);
  assert.ok(at.x < 1920, `still off the screen at x ${at.x}`);
  assert.ok(at.x + 120 <= 1920, `less than a hand's width of it is on the screen at x ${at.x}`);
                                                                                            
  assert.match(scene, /refit\(kept: Spot \| null\) \{[\s\S]*?fitSpot\(kept \?\? \{ x: this\.box\.x, y: this\.box\.y \}, \{ w: this\.box\.w, h: this\.box\.h \}, screen, BAR_H\);[\s\S]*?this\.hooks\.onBox\(this\.box\);/);
  assert.match(chart, /this\.refitNow = \(keptNow\) => \{[\s\S]*?fitSpot\(keptNow \?\? \{ x: this\.box\.x, y: this\.box\.y \}, win, screen\(\), BAR_H\);[\s\S]*?this\.onBox\(this\.box\);/);
  const refits = scene.slice(scene.indexOf('refit(kept: Spot | null)'), scene.indexOf('cancelDrag()'));
  assert.doesNotMatch(refits, /onPlaced/);
                                                                                       
  assert.match(app, /sceneHost\.current\?\.refit\(kept\);\s*chartHost\.current\?\.refit\(kept\);/);
  assert.match(app, /window\.addEventListener\('resize', refit\);\s*return \(\) => window\.removeEventListener\('resize', refit\);\s*\}, \[monKey\]\);/);
});

test('a drag whose release never comes is ended, not left holding the overlay', () => {
                                                                                               
  assert.match(frame, /bar\.addEventListener\('lostpointercapture', onUp\);/);
  assert.match(frame, /bar\.removeEventListener\('lostpointercapture', onUp\);/);
  assert.match(frame, /const at = p\.moved && e\.type === 'pointerup' \? where\(e\) : null;/);
                                                             
  assert.match(frame, /cancel: \(\) => \{\s*if \(!press\) return;[\s\S]*?opts\.onDrag\(false\);\s*if \(p\.moved\) opts\.onMove\(p\.from, true\);/);
  assert.match(app, /listen\('overlay:regions-dropped', \(\) => \{\s*sceneHost\.current\?\.cancelDrag\(\);\s*chartHost\.current\?\.cancelDrag\(\);\s*visualDragging\.current = false;/);
});
