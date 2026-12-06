                                                                                     
                                                                                            
                                         
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noteNotch, notchQuietFor, resetNotchQuiet } from '../shared/brain/notchquiet.ts';

test('a notch that never moved is quiet', () => {
  resetNotchQuiet();
  assert.equal(notchQuietFor(4000, 10_000), true);
});

test('an open notch is never quiet, however long it has been open', () => {
  resetNotchQuiet();
  noteNotch(true, 1000);
  assert.equal(notchQuietFor(4000, 100_000), false);
});

test('a fold is quiet only after the stretch has passed', () => {
  resetNotchQuiet();
  noteNotch(true, 1000);
  noteNotch(false, 2000);
  assert.equal(notchQuietFor(4000, 5999), false);
  assert.equal(notchQuietFor(4000, 6000), true);
});

test('turn.ts waits on the rule before the launch load, and Notch.tsx feeds it', () => {
  const turn = readFileSync(new URL('../shared/brain/turn.ts', import.meta.url), 'utf8');
  const body = turn.slice(turn.indexOf('async function bootWarmStt'), turn.indexOf("warmStt(cfg, 'launch')"));
  assert.match(body, /while \(!notchQuietFor\(BOOT_STT_QUIET_MS\)\)/);
  const notch = readFileSync(new URL('../src/overlay/Notch.tsx', import.meta.url), 'utf8');
  assert.match(notch, /flightTrace\(\)\?\.openChanged\(open\);\s*noteNotch\(open\);/);
});
