                                                                                          
                                                                                    
                                                                                                
                                                                                      
  
                                     
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';
import { installCore } from './fakecore.mjs';

installCore();
const WIN = 4242;
const screen = {
                             
  front: { title: 'Profile - Example', process: 'chrome.exe', exe: 'C:\\chrome.exe', hwnd: WIN },
                                                             
  at: new Map(),
                                                                                                
  step: new Map(),
                                                                           
  focus: true,
  calls: [],
};
const coreInvoke = globalThis.__TAURI_INTERNALS__.invoke;
globalThis.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
  switch (cmd) {
    case 'active_window':
      return screen.front;
    case 'click_target': {
      const name = screen.at.get(args.x);
      return name == null ? null : { name, kind: 'button', x: args.x - 20, y: args.y - 10, w: 40, h: 20, distance: 0, clickable: true };
    }
    case 'ui_click_step': {
      screen.calls.push(['ui_click_step', args.hwnd, args.name]);
      const how = screen.step.get(args.name) ?? 'ok';
      if (how === 'not-the-step') throw new Error('not-the-step: the control at that point does not read as the step\'s control');
      if (how === 'needs-pointer') throw new Error('needs-pointer: that control offers no automation, so a real pointer click is needed');
      return { ok: true, how: how === 'focus' ? 'focus' : 'invoke', name: args.name, x: 0, y: 0, w: 40, h: 20 };
    }
    case 'ui_click':
      screen.calls.push(['ui_click', args.pointer ? 'pointer' : 'automation']);
      return { ok: true, how: args.pointer ? 'pointer' : 'invoke', name: '', x: 0, y: 0, w: 0, h: 0 };
    case 'focus_is_step':
      screen.calls.push(['focus_is_step', args.hwnd, args.name]);
      return screen.focus;
    case 'type_text':
      screen.calls.push(['type_text', args.text]);
      return null;
    default:
      return coreInvoke(cmd, args);
  }
};

const { store, actions } = await loadTogether({ store: 'shared/brain/store.ts', actions: 'shared/brain/actions.ts' });
await store.start();
await store.set({ actions: { permission: 'ask' } });

const steps = [
  { do: 'click', what: 'Settings tab' },
  { do: 'click', what: 'Display name field' },
  { do: 'type', what: 'Display name field', text: 'Quarterly report' },
  { do: 'click', what: 'Save' },
];
screen.at.set(100, 'Settings');
screen.at.set(200, 'Display name');
screen.at.set(300, 'Save');
screen.at.set(400, 'Delete account');
screen.step.set('Display name', 'focus');

                                                                                   
function begin(said = 'set my display name to Quarterly report and save it', kind = 'typed') {
  actions.endPlan();
  screen.calls.length = 0;
  screen.focus = true;
  screen.front = { title: 'Profile - Example', process: 'chrome.exe', exe: 'C:\\chrome.exe', hwnd: WIN };
  let who = { text: said, kind };
  actions.setAskedSource(() => who);
  const cards = [];
  let answer = true;
  actions.setConfirmer(async (r) => {
    cards.push(r);
    return typeof answer === 'function' ? answer(r) : answer;
  });
  return { cards, woken: () => (who = { text: 'Continue the approved list of steps.', kind: 'woken' }), answer: (a) => (answer = a) };
}
const click = (x) => actions.runAction('click', { sx: x, sy: 50, what: screen.at.get(x) });

test('one card, one yes, then every listed step runs with no further card and is counted', async () => {
  const t = begin();
  const offered = await actions.runAction('plan', { steps });
  assert.equal(offered.ok, true, offered.say);
  assert.equal(t.cards.length, 1);
  assert.equal(t.cards[0].title, 'Do these steps without asking at each one?');
  assert.match(t.cards[0].detail, /^1\. Click Settings tab\n2\. Click Display name field\n3\. Type "Quarterly report" into Display name field\n4\. Click Save$/);
  assert.deepEqual(actions.planState(), { left: 4, total: 4 });

  const a = await click(100);
  assert.equal(a.ok, true, a.say);
  assert.match(a.say, /^Step 1 of 4: clicked Settings\./);
                                                                          
  t.woken();
  const b = await click(200);
  assert.match(b.say, /^Step 2 of 4: clicked Display name\./);
  const c = await actions.runAction('type', { text: 'Quarterly report' });
  assert.match(c.say, /^Step 3 of 4: typed it in\./);
  const d = await click(300);
  assert.match(d.say, /^Step 4 of 4: clicked Save\./);

  assert.equal(t.cards.length, 1, `a step raised a card: ${t.cards.slice(1).map((r) => r.title).join(' | ')}`);
                                                                                               
  assert.deepEqual(screen.calls, [
    ['ui_click_step', WIN, 'Settings'],
    ['ui_click_step', WIN, 'Display name'],
    ['focus_is_step', WIN, 'Display name'],
    ['type_text', 'Quarterly report'],
    ['ui_click_step', WIN, 'Save'],
  ]);
                                   
  assert.equal(actions.planState(), null);
  assert.equal(actions.planAtTurnEnd(), null);
});

test('a first step the person named themselves is pressed the checked way and counted once', async () => {
  const t = begin('click the settings tab, then set my display name and save');
  await actions.runAction('plan', { steps });
  const a = await click(100);
  assert.match(a.say, /^Step 1 of 4/);
  assert.deepEqual(screen.calls, [['ui_click_step', WIN, 'Settings']]);
  assert.deepEqual(actions.planState(), { left: 3, total: 4 });
  assert.equal(actions.planAtTurnEnd().moved, 1);
                                                                   
  t.woken();
  t.answer(false);
  const again = await click(100);
  assert.equal(again.ok, false);
  assert.equal(t.cards.at(-1).title, 'Click this?');
});

test('a control the list did not name asks, and so does anything in another window', async () => {
  const t = begin();
  await actions.runAction('plan', { steps });
  t.woken();
  t.answer(false);
  const other = await click(400);
  assert.equal(other.ok, false);
  assert.equal(t.cards.at(-1).title, 'Click this?');
                                                                                        
  screen.front = { ...screen.front, hwnd: 9999, title: 'Leave site?' };
  const prompt = await click(300);
  assert.equal(prompt.ok, false);
  assert.equal(t.cards.at(-1).title, 'Click this?');
  assert.equal(screen.calls.filter((c) => c[0] === 'ui_click_step' || c[0] === 'ui_click').length, 0, 'something was pressed');
  assert.deepEqual(actions.planState(), { left: 4, total: 4 });
});

test('a press the core refuses is asked about even when the person named it, then counted', async () => {
  const t = begin('click the settings tab and go on from there');
  await actions.runAction('plan', { steps });
  screen.step.set('Settings', 'not-the-step');
  const a = await click(100);
  screen.step.delete('Settings');
  assert.equal(t.cards.length, 2);
  assert.equal(t.cards[1].title, 'Click this?');
  assert.match(t.cards[1].note, /changed as I went to click it/);
                                                                                                    
  assert.equal(a.ok, true);
  assert.match(a.say, /^Step 1 of 4/);
  assert.deepEqual(screen.calls, [['ui_click_step', WIN, 'Settings'], ['ui_click', 'automation']]);
  assert.deepEqual(actions.planState(), { left: 3, total: 4 });
});

test('a control with nothing to press gets a pointer click only on a card of its own', async () => {
  const t = begin();
  await actions.runAction('plan', { steps });
  t.woken();
  screen.step.set('Settings', 'needs-pointer');
  const a = await click(100);
  screen.step.delete('Settings');
  assert.equal(t.cards.length, 2);
  assert.equal(a.ok, true);
  assert.equal(screen.calls.at(-1)[0], 'ui_click');
  assert.equal(screen.calls.at(-1)[1], 'pointer');
});

test('typing with the cursor somewhere else asks, is counted, and is not typed twice', async () => {
  const t = begin();
  await actions.runAction('plan', { steps });
  await click(100);
  t.woken();
  await click(200);
                                                      
  screen.focus = false;
  const typed = await actions.runAction('type', { text: 'Quarterly report' });
  assert.equal(t.cards.length, 2, 'typing went ahead with the cursor not known to be in the field');
  assert.equal(t.cards[1].title, 'Type this into the app in front?');
  assert.match(t.cards[1].note, /could not tell that the cursor is in the field the list named/);
  assert.equal(typed.ok, true);
  assert.match(typed.say, /^Step 3 of 4: typed it in\./);
  assert.equal(screen.calls.filter((c) => c[0] === 'type_text').length, 1);
  assert.deepEqual(actions.planState(), { left: 1, total: 4 });
                                                                       
  t.answer(false);
  const again = await actions.runAction('type', { text: 'Quarterly report' });
  assert.equal(again.ok, false);
  assert.equal(screen.calls.filter((c) => c[0] === 'type_text').length, 1);
});

test('other text than the card showed is not a step, and asks in a turn the list woke', async () => {
  const t = begin();
  await actions.runAction('plan', { steps });
  await click(100);
  t.woken();
  await click(200);
  t.answer(false);
  const typed = await actions.runAction('type', { text: 'Quarterly report and my password' });
  assert.equal(typed.ok, false);
  assert.equal(screen.calls.filter((c) => c[0] === 'type_text').length, 0);
  assert.deepEqual(actions.planState(), { left: 2, total: 4 });
});

test('a no to the list starts nothing, and every click and typing after it asks', async () => {
  const t = begin('click the settings tab, then type Quarterly report and save');
  t.answer(false);
  const offered = await actions.runAction('plan', { steps });
  assert.equal(offered.ok, false);
  assert.equal(actions.planState(), null);
                                                                                        
  const a = await click(100);
  assert.equal(a.ok, false);
  assert.equal(t.cards.at(-1).title, 'Click this?');
  assert.match(t.cards.at(-1).note, /you said no to the list/);
  const typed = await actions.runAction('type', { text: 'Quarterly report' });
  assert.equal(typed.ok, false);
  assert.match(t.cards.at(-1).note, /You said no to the list/);
  assert.equal(screen.calls.length, 0, 'something was pressed or typed after a no');
                                                 
  actions.endPlan();
  t.answer(true);
  const next = await click(100);
  assert.equal(next.ok, true);
});

test('the list is never offered by a woken turn, with the setting off, or by a mode that does not ask', async () => {
  const t = begin('anything', 'woken');
  assert.equal((await actions.runAction('plan', { steps })).ok, false);
  assert.equal(t.cards.length, 0);
  const u = begin();
  await store.set({ actions: { planRuns: false } });
  assert.equal((await actions.runAction('plan', { steps })).ok, false);
  assert.equal(u.cards.length, 0);
  await store.set({ actions: { planRuns: true, permission: 'allow' } });
                                                                      
  const v = begin();
  assert.equal((await actions.runAction('plan', { steps })).ok, true);
  assert.equal(v.cards.length, 1);
  await store.set({ actions: { permission: 'ask' } });
  actions.endPlan();
  actions.setConfirmer(null);
});
