                                                                                       
                                                                                  
  
                                       
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { actions } = await loadTogether({ actions: 'shared/brain/actions.ts' });
const gate = actions.clickNeedsAsking;
const typed = (text) => ({ text, kind: 'typed' });

test('a click injected from the screen is held', () => {
                                                                       
  assert.ok(gate(typed('what does this page say?'), { name: 'Download now', kind: 'button' }, 'Download now'));
                                                              
  assert.ok(gate({ text: 'click download', kind: 'woken' }, { name: 'Download', kind: 'button' }, 'Download'));
                    
  assert.ok(gate(null, { name: 'OK', kind: 'button' }, 'OK'));
});

test('a click on something other than what they asked for is held', () => {
  assert.ok(gate(typed('click the privacy policy'), { name: 'Accept all cookies', kind: 'button' }, 'privacy policy'));
  assert.ok(gate(typed('click the settings tab'), { name: 'Profile', kind: 'tab' }, 'settings'));
                                                       
  assert.ok(gate(typed('click the settings tab'), { name: '', kind: 'button' }, 'settings'));
});

test('anything that sends, spends or deletes is held even when asked', () => {
  for (const name of ['Delete account', 'Send', 'Buy now', 'Confirm payment', 'Sign out', 'Accept all'])
    assert.ok(gate(typed(`click ${name.toLowerCase()}`), { name, kind: 'button' }, name), name);
});

test('what they asked for goes ahead', () => {
  assert.equal(gate(typed('Can you click and take me to the privacy policy?'), { name: 'Privacy Policy', kind: 'hyperlink' }, 'privacy policy link'), null);
  assert.equal(gate(typed('open the settings tab'), { name: 'Settings', kind: 'tab item' }, 'Settings tab'), null);
  assert.equal(gate({ text: 'tick the remember me box', kind: 'voice' }, { name: 'Remember me', kind: 'check box' }, 'Remember me'), null);
  assert.equal(gate(typed('press the dark mode toggle'), { name: 'Dark mode', kind: 'button' }, 'Dark mode'), null);
});

test('a shared stopword or a pronoun is never a match (security review 18:20)', () => {
                                                                                      
  assert.ok(gate(typed('click the button for your settings'), { name: 'Download your free gift', kind: 'button' }, 'settings'));
  assert.ok(gate(typed('what does this click do'), { name: 'What is this?', kind: 'link' }, 'What is this'));
  assert.ok(gate(typed('open this for me'), { name: 'Open in app', kind: 'button' }, 'Open in app'));
                                                                                            
  assert.ok(gate(typed('click that'), { name: 'Next page', kind: 'button' }, 'Next page button'));
                                                   
  assert.ok(gate(typed('click the account menu'), { name: 'Account recovery and security options', kind: 'button' }, 'account'));
                                                 
  assert.ok(gate(typed('check the weather for me'), { name: 'Enable notifications', kind: 'check box' }, 'weather'));
});
