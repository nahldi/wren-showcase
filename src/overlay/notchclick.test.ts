                                                       
                                                                                 
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./notchclick');
const { notchClick } = (await import(new URL('./notchclick.ts', import.meta.url).href)) as Mod;

const base = { open: false, latched: false, dragged: false, docked: false, inBody: false };

test('a click that reaches the grip of a hover-opened peek latches it (the 10:30:46 click)', () => {
  assert.equal(notchClick({ ...base, open: true }), 'latch');
});

test('a click on the closed sliver opens it latched, or undocks a docked companion', () => {
  assert.equal(notchClick(base), 'open-latched');
  assert.equal(notchClick({ ...base, docked: true }), 'undock');
});

test('a click inside the body asks nothing more: its press already latched it', () => {
  assert.equal(notchClick({ ...base, open: true, inBody: true }), 'none');
});

test('an already latched peek and the release of a drag do nothing', () => {
  assert.equal(notchClick({ ...base, open: true, latched: true }), 'none');
  assert.equal(notchClick({ ...base, open: true, dragged: true }), 'none');
  assert.equal(notchClick({ ...base, dragged: true }), 'none');
});
