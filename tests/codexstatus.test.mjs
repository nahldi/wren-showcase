                                                             
  
                                         
  
                                                                                                
                                                                  
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window = globalThis;
const { sessions } = await loadTogether({ sessions: 'shared/brain/sessions.ts' });

test('only an active thread is busy', () => {
  assert.equal(sessions.codexStatus('active'), 'busy');
  assert.equal(sessions.codexStatus('idle'), 'idle');
  assert.equal(sessions.codexStatus('systemError'), 'idle');
});
