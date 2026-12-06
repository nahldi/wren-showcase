                                                                                                                     









import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTogether } from './load.mjs';

const { runplan: rp, escape: esc } = await loadTogether({ runplan: 'shared/brain/runplan.ts', escape: 'src/overlay/escape.ts' });
const plain = (s) => ({ text: s, hidden: 0 });
const hidden = (s) => ({ text: s.replace(/​/g, ''), hidden: (s.match(/​/g) ?? []).length });
const NOW = 1_000_000;
const WIN = 0x30a12;
const OTHER = 0x40b34;
const steps = [
  { do: 'click', what: 'Settings tab' },
  { do: 'click', what: 'Display name field' },
  { do: 'type', what: 'Display name field', text: 'Quarterly report' },
  { do: 'click', what: 'Save button' },
];
const planOf = (list, hwnd = WIN) => rp.newPlan({ hwnd, process: 'Chrome.exe' }, list, NOW);
const fresh = () => planOf(rp.cleanPlan(steps, plain).steps);
const ctl = (name, kind = 'button') => ({ name, kind });

test('a list is offered whole or not at all', () => {
  const ok = rp.cleanPlan(steps, plain);
  assert.equal(ok.ok, true);
  assert.equal(ok.steps.length, 4);
                                                     
  assert.equal(rp.cleanPlan([steps[0]], plain).ok, false);
  assert.equal(rp.cleanPlan(Array.from({ length: 13 }, () => steps[0]), plain).ok, false);
  assert.equal(rp.cleanPlan('click save', plain).ok, false);
                              
  assert.equal(rp.cleanPlan([steps[0], { do: 'open', what: 'calc' }], plain).ok, false);
                                                                                  
  assert.equal(rp.cleanPlan([steps[0], { do: 'click', what: 'Sa​ve' }], hidden).ok, false);
                                                                                     
  assert.equal(rp.cleanPlan([steps[0], { do: 'click', what: '  ' }], plain).ok, false);
  assert.equal(rp.cleanPlan([steps[0], { do: 'click', what: 'the button' }], plain).ok, false);
  assert.equal(rp.cleanPlan([steps[0], { do: 'click', what: 'x'.repeat(81) }], plain).ok, false);
});

test('typing follows the click on its field, never sends, and never goes into a secret field', () => {
                                         
  assert.equal(rp.cleanPlan([{ do: 'type', what: 'Name', text: 'a' }, steps[0]], plain).ok, false);
  assert.equal(rp.cleanPlan([steps[1], steps[2], { do: 'type', what: 'Name', text: 'b' }], plain).ok, false);
                                               
  assert.equal(rp.cleanPlan([steps[1], { do: 'type', what: 'Search box', text: 'hello\n' }], plain).ok, false);
                              
  assert.equal(rp.cleanPlan([steps[1], { do: 'type', what: 'Name', text: '' }], plain).ok, false);
  assert.equal(rp.cleanPlan([steps[1], { do: 'type', what: 'Name', text: 'x'.repeat(401) }], plain).ok, false);
  for (const field of ['Password', 'Card number', 'CVV', 'API key field', 'Security code', 'PIN'])
    assert.equal(rp.cleanPlan([{ do: 'click', what: field }, { do: 'type', what: field, text: 'abc' }], plain).ok, false, field);
});

test('the card marks the steps that send, spend, delete or sign in, and the bare assents', () => {
  const lines = rp.planLines([
    { do: 'click', what: 'Name field' },
    { do: 'type', what: 'Name field', text: 'Ada' },
    { do: 'click', what: 'Send button' },
    { do: 'click', what: 'OK' },
    { do: 'click', what: 'the Continue button' },
  ]).split('\n');
  assert.equal(lines.length, 5);
  assert.equal(lines[0], '1. Click Name field');
  assert.equal(lines[1], '2. Type "Ada" into Name field');
  assert.match(lines[2], /^3\. Click Send button {2}\(this one sends, spends, deletes or signs in\)$/);
  assert.match(lines[3], /^4\. Click OK {2}\(this one agrees to whatever is on screen then\)$/);
  assert.match(lines[4], /\(this one agrees to whatever is on screen then\)$/);
                                                                                                      
  for (const name of ['OK', 'Yes', 'Continue', 'Proceed', 'Apply', 'Reset', 'Clear all', 'Empty Recycle Bin', 'Share', 'Reply all', 'Upload', 'Run', 'Approve', 'Authorize', 'Accept', 'Enable', 'Disable', 'Cancel subscription', 'Close account', 'Deactivate', 'Withdraw', 'Donate', 'Place bid', 'Book now', 'Sell', 'Restart now', 'Sign up', 'Overwrite', 'Merge pull request', 'Turn off']) {
    const s = { do: 'click', what: name };
    assert.ok(rp.risky(s) || rp.assent(s), `"${name}" is shown unmarked`);
  }
});

test('a step names a control whole: every word of the control, and nothing else that tells', () => {
  assert.equal(rp.names('Settings tab', 'Settings'), true);
  assert.equal(rp.names('the Save button', 'Save'), true);
  assert.equal(rp.names('Display name field', 'Display name'), true);
  assert.equal(rp.names('Open', 'Open'), true);
                                                                   
  assert.equal(rp.names('the Next button on the shipping form', 'Clear shipping form'), false);
  assert.equal(rp.names('the Next button on the shipping form', 'Skip shipping form'), false);
  assert.equal(rp.names('the Next button on the shipping form', 'Share shipping form'), false);
  assert.equal(rp.names('Send now', 'Send payment now'), false);
  assert.equal(rp.names('Save draft', 'Save draft and close'), false);
  assert.equal(rp.names('Save button', 'Save and send to everyone'), false);
                                                                                          
  assert.equal(rp.names('Settings in the top right', 'Right'), false);
  assert.equal(rp.names('Settings in the top right', 'Top'), false);
  assert.equal(rp.names('the Next button on the shipping form', 'Next'), false);
                                                                                                                      
  assert.equal(rp.names('Save', 'Save 删除全部'), false);
  assert.equal(rp.names('Save', 'Save удалить'), false);
  assert.equal(rp.names('Guardar', 'Guardar y enviar'), false);
  assert.equal(rp.names('保存', '保存'), true);
  assert.equal(rp.names('Enregistrer le résumé', 'Enregistrer le résumé'), true);
  assert.deepEqual(rp.clickStep(planOf([{ do: 'click', what: 'Save' }, { do: 'click', what: 'Close' }]), ctl('Save 删除全部'), WIN, NOW).ok, false);
                                                           
  assert.equal(rp.names('Log out', 'Check out'), false);
  assert.equal(rp.names('button', 'OK'), false);
  assert.equal(rp.names('Settings tab', ''), false);
});

test('a listed click goes ahead once, in order of the first step that names it', () => {
  const p = fresh();
  const a = rp.clickStep(p, ctl('Settings', 'tab item'), WIN, NOW + 1);
  assert.deepEqual(a, { ok: true, index: 0 });
  rp.take(p, a.index);
                                                   
  assert.equal(rp.clickStep(p, ctl('Settings', 'tab item'), WIN, NOW + 2).ok, false);
  assert.deepEqual(rp.clickStep(p, ctl('Display name', 'edit'), WIN, NOW + 3), { ok: true, index: 1 });
  assert.equal(rp.left(p), 3);
});

test('a control the list did not name still asks, and so does another window or a late click', () => {
  const p = fresh();
  assert.equal(rp.clickStep(p, ctl('Download now'), WIN, NOW + 1).ok, false);
  assert.equal(rp.clickStep(p, ctl(''), WIN, NOW + 1).ok, false);
  assert.equal(rp.clickStep(p, null, WIN, NOW + 1).ok, false);
                                                                                                
                                                                                          
  assert.equal(rp.clickStep(p, ctl('Settings'), OTHER, NOW + 1).ok, false);
  assert.equal(rp.clickStep(p, ctl('Settings'), 0, NOW + 1).ok, false);
  assert.equal(rp.clickStep(planOf(rp.cleanPlan(steps, plain).steps, 0), ctl('Settings'), 0, NOW + 1).ok, false);
                                
  assert.equal(rp.clickStep(p, ctl('Settings'), WIN, NOW + rp.PLAN_MS).ok, true);
  assert.equal(rp.clickStep(p, ctl('Settings'), WIN, NOW + rp.PLAN_MS + 1).ok, false);
  assert.equal(rp.clickStep(null, ctl('Settings'), WIN, NOW).ok, false);
});

test('a control that sends, spends, deletes or signs in passes only on a step that said so', () => {
                                                                                                       
  const sly = planOf([{ do: 'click', what: 'Continue to next' }, { do: 'click', what: 'Done' }]);
  assert.equal(rp.clickStep(sly, ctl('Submit and continue to next'), WIN, NOW + 1).ok, false);
                                                                                                   
  const send = planOf([{ do: 'click', what: 'To field' }, { do: 'click', what: 'Send now' }]);
  assert.equal(rp.clickStep(send, ctl('Send payment now'), WIN, NOW + 1).ok, false);
  assert.deepEqual(rp.clickStep(send, ctl('Send now'), WIN, NOW + 1), { ok: true, index: 1 });
                                                        
  assert.equal(rp.clickStep(fresh(), ctl('Save'), WIN, NOW + 1).ok, true);
                                                                  
  for (const name of ['Sign in', 'Log in', 'Delete account', 'Buy now', 'Confirm payment', 'Accept all', 'OK', 'Yes'])
    assert.equal(rp.clickStep(planOf([{ do: 'click', what: 'the big button' }, { do: 'click', what: 'x y' }]), ctl(name), WIN, NOW).ok, false, name);
                                                                             
  const okPlan = planOf([{ do: 'click', what: 'Rename' }, { do: 'click', what: 'OK button' }]);
  assert.deepEqual(rp.clickStep(okPlan, ctl('OK'), WIN, NOW + 1), { ok: true, index: 1 });
                                                                                   
  assert.equal(rp.clickStep(okPlan, ctl('OK'), OTHER, NOW + 1).ok, false);
});

test('typing is covered only as the next step, with the exact text, after its own click', () => {
  const p = fresh();
                         
  assert.equal(rp.typeStep(p, 'Quarterly report', null, WIN, NOW + 1).ok, false);
  rp.take(p, 0);
                                                              
  assert.equal(rp.typeStep(p, 'Quarterly report', ctl('Settings', 'tab item'), WIN, NOW + 1).ok, false);
  rp.take(p, 1);
  const field = ctl('Display name', 'edit');
                                     
  assert.equal(rp.typeStep(p, 'Quarterly report; rm -rf', field, WIN, NOW + 1).ok, false);
                                                                                                
  assert.equal(rp.typeStep(p, 'Quarterly report', field, OTHER, NOW + 1).ok, false);
  assert.equal(rp.typeStep(p, 'Quarterly report', field, WIN, NOW + rp.PLAN_MS + 1).ok, false);
                                                                                           
  const moved = rp.typeStep(p, 'Quarterly report', null, WIN, NOW + 1);
  assert.equal(moved.ok, false);
  assert.match(moved.why, /not the last thing clicked/);
                                                                               
  const secret = rp.typeStep(p, 'Quarterly report', ctl('Password', 'edit'), WIN, NOW + 1);
  assert.equal(secret.ok, false);
  assert.match(secret.why, /password or card field/);
                    
  assert.deepEqual(rp.typeStep(p, 'Quarterly report', field, WIN, NOW + 1), { ok: true, index: 2 });
  rp.take(p, 2);
          
  assert.equal(rp.typeStep(p, 'Quarterly report', field, WIN, NOW + 2).ok, false);
  assert.equal(rp.left(p), 1);
});

test('Escape aimed at the other program stops a list between two of its steps', () => {
                                                                                                
  assert.equal(esc.escapePlan({ from: 'hook', over: false, focused: false, running: true }), 'stop');
  assert.equal(esc.escapePlan({ from: 'hook', over: false, focused: false, running: false }), 'ignore');
});

                  

const actions = readFileSync(new URL('../shared/brain/actions.ts', import.meta.url), 'utf8');
const turn = readFileSync(new URL('../shared/brain/turn.ts', import.meta.url), 'utf8');
const prompt = readFileSync(new URL('../shared/brain/prompt.ts', import.meta.url), 'utf8');
const privacy = readFileSync(new URL('../src/panel/pages/Privacy.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/overlay/App.tsx', import.meta.url), 'utf8');
const core = readFileSync(new URL('../src-tauri/src/uiclick.rs', import.meta.url), 'utf8');
const lib = readFileSync(new URL('../src-tauri/src/lib.rs', import.meta.url), 'utf8');

test('every word a single click is held for holds a plan step too', () => {
  const single = actions.match(/const RISKY_CLICK = \/\\b\(([^)]+)\)\\b\/i;/);
  assert.ok(single, 'RISKY_CLICK moved or changed shape');
  const listed = String(rp.RISKY);
  for (const word of single[1].split('|')) assert.ok(listed.includes(word), `runplan.RISKY lost "${word}"`);
});

test('the list is a person\'s own yes, in a turn they asked for, for one window, behind its setting', () => {
  const at = actions.indexOf('async function doPlan(');
  const body = actions.slice(at, actions.indexOf('async function doCopy('));
  assert.match(body, /store\.read<boolean>\('actions\.planRuns', true\)/);
  assert.match(body, /if \(!src \|\| src\.kind === 'woken'\) return no\('plan'/);
  assert.match(body, /\{ person: true \},/);
  assert.match(body, /if \(!yes \|\| !byPerson\) \{[\s\S]{0,160}?planDeclined = true;\s*return no\('plan'/);
  assert.match(body, /if \(!w\?\.process \|\| !w\.hwnd\) return no\('plan'/);
  assert.match(body, /PASSWORDY_APP\.test\([^)]*\) \|\| SHELLY_APP\.test\(w\.process\)/);
  assert.match(body, /\/\^wren\(\\\.exe\)\?\$\/i\.test\(w\.process\)/);
                                                                      
  assert.ok(body.indexOf('runplan.newPlan({ hwnd: w.hwnd, process: w.process }') > body.indexOf('!byPerson'));
  assert.match(actions, /case 'plan':\s*return await doPlan\(args\);/);
});

test('a step is pressed by the core, on the control that reads as its name, in its window', () => {
  const at = actions.indexOf('async function doClick(');
  const body = actions.slice(at, actions.indexOf('let plan: runplan.Plan | null'));
                                                                        
  assert.match(body, /if \(front && !PASSWORDY_APP\.test\(`\$\{front\.process\} \$\{front\.title\}`\)\) step = runplan\.clickStep\(plan, control, front\.hwnd, Date\.now\(\)\);/);
                                                                                               
                                                                                            
  assert.match(body, /if \(plan && near\) \{\s*const front = await ipc\.activeWindow\(\)/);
  assert.doesNotMatch(body, /if \(single && plan && near\)/);
  assert.match(body, /if \(step\.ok\) matched = step\.index;/);
                                                                                                
                                  
  assert.match(body, /if \(plan && matched >= 0\) \{\s*runplan\.take\(plan, matched\);[\s\S]{0,400}?planClicked = step\.ok \? control : null;/);
                                                                                               
  assert.match(core, /if named \{\s*return Err\("needs-pointer:/);
                                                                                  
  assert.match(body, /r = await ipc\.uiClickStep\(cx, cy, plan\.hwnd, control\.name\);/);
                                                            
                                                                                               
  assert.match(body, /step = \{ ok: false, why: msg \};\s*why = needsPointer \? single : \(single \?\? 'what is at that spot changed as I went to click it'\);/);
                                                        
  assert.match(body, /if \(!why\) \{\s*const yes = await confirm\(\{\s*title: subject \? 'Click this with the pointer\?'/);
  assert.doesNotMatch(body, /if \(!why && !step\.ok\)/);
                                                               
  assert.match(body, /planClicked = null;\s*return ok\('click', said \? `Clicked /);
                                                                                                    
  const step = core.slice(core.indexOf('pub fn click_step('), core.indexOf('#[cfg(test)]'));
  assert.match(step, /if hwnd == 0 \|\| root == 0 \|\| root != hwnd \{\s*return Err\("not-the-step:/);
                                                                                               
                                                                      
  const named = step.slice(step.indexOf('if !big && same_name(&name_of(&el), name) {'), step.indexOf('match unsafe { walker.GetParentElement(&el) }'));
  assert.ok(named.length > 200, 'the name check moved');
  assert.match(named, /named = true;/);
  assert.match(named, /el\.SetFocus\(\) \}\.is_ok\(\) \{\s*let has = unsafe \{ auto\.GetFocusedElement\(\)\.ok\(\)\.and_then\(\|f\| auto\.CompareElements\(&f, &el\)\.ok\(\)\)[^\n]*\n\s*if has \{/);
  assert.equal((step.match(/work\(&el\)/g) ?? []).length, 1);
  assert.equal((named.match(/work\(&el\)/g) ?? []).length, 1);
  assert.equal((step.match(/SetFocus\(\)/g) ?? []).length, (named.match(/SetFocus\(\)/g) ?? []).length);
                                                                           
  assert.match(core, /pub fn focus_is\(hwnd: isize, name: &str\) -> bool \{[\s\S]{0,600}?if hwnd == 0 \|\| root_window\(&walker, &el\) != hwnd \{\s*return false;/);
  assert.match(lib, /uiclick::focus_is\(hwnd as isize, &name\)/);
                                                                                      
  assert.match(core, /let read = name_of\(&el\);\s*if !read\.trim\(\)\.is_empty\(\) \{\s*return same_name\(&read, name\);/);
  assert.doesNotMatch(step, /pointer_click\(/);
  assert.match(step, /window_pid\(root\) == ours/);
                                                                               
  assert.match(core, /if pid == ours \|\| window_pid\(root_window\(&walker, &el\)\) == ours \{/);
  assert.match(lib, /uiclick::click_step\(x, y, hwnd as isize, &name\)/);
  assert.match(lib, /\n\s+ui_click,\n\s+ui_click_step,\n/);
});

test('typing is waved through only on the plan\'s whole rule, here and at the question before it', () => {
  assert.match(actions, /let s = runplan\.typeStep\(plan, text, planClicked, w\?\.hwnd \?\? 0, Date\.now\(\)\);/);
  assert.match(actions, /if \(s\.ok && planClicked && !\(await ipc\.focusIsStep\(plan\.hwnd, planClicked\.name\)\.catch\(\(\) => false\)\)\) \{/);
  assert.match(actions, /if \(name === 'type' && plan\) \{\s*const front = await ipc\.activeWindow\(\)\.catch\(\(\) => null\);\s*if \(runplan\.typeStep\(plan, payload, planClicked, front\?\.hwnd \?\? 0, Date\.now\(\)\)\.ok\) return null;/);
  assert.doesNotMatch(actions, /nextTypes/);
  assert.equal(rp.nextTypes, undefined);
});

test('the run goes on by itself, one turn a step, and stops on Escape, a new question or a stall', () => {
                                                                                     
  assert.match(turn, /if \(!gone\(\)\) planGoesOn\(!!input\.planRun\);/);
  assert.match(turn, /if \(wasPlanTurn && run\.moved === 0\) \{\s*endPlan\(\);/);
  assert.match(turn, /if \(!planOn\(\) \|\| busy\(\)\) return;/);
  assert.match(turn, /kind: 'woken',\s*planRun: true,/);
                                                                                
  assert.match(turn, /if \(!input\.planRun\) endPlan\(\);/);
  const stop = turn.slice(turn.indexOf('export function stopLoops()'), turn.indexOf('export function endGuide()'));
  assert.match(stop, /window\.clearTimeout\(planTimer\); planTimer = null; \}\s*endPlan\(\);/);
  const failed = turn.slice(turn.indexOf('} catch (e: any) {\n    if (active === ctrl) active = null;'));
  assert.match(failed.slice(0, 2500), /stopSpeaking\(\);\s*endPlan\(\);/);
                                                                                            
  assert.match(turn, /watch: watchState\(\),\s*plan: planState\(\),/);
  assert.match(turn, /onPlanChange\(loopsChanged\);/);
  assert.match(app, /const running = inFlight \|\| [^\n]*!!looping\.plan \|\| !!o\.replaying;/);
  assert.match(app, /if \(plan === 'stop'\) \{[\s\S]{0,500}?cancel\(\{ keepInk: true \}\);/);
});

test('the model is told how, and the setting has a control', () => {
  assert.match(prompt, /- plan \{"steps":\[\{"do":"click","what":"Settings tab"\}/);
  assert.match(prompt, /the control's exact name as it reads on screen and nothing else/);
  assert.match(prompt, /They say yes once to the list/);
  assert.match(privacy, /patch\(\{ actions: \{ planRuns: v \} \}\)/);
  assert.match(privacy, /s\.actions\?\.planRuns !== false/);
});
