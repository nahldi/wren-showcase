                                                                                                                                                                                                                      
  
                                           






import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window = globalThis;
globalThis.__TAURI_INTERNALS__ ??= { transformCallback: () => 0, unregisterCallback() {}, invoke: async () => null };

const { cli } = await loadTogether({ cli: 'shared/providers/cli.ts' });

test('the self-work line still forbids codex spawning agents with its own tools', () => {
  for (const search of [true, false]) {
    const s = cli.codexSelfWork(search);
    assert.match(s, /Never use a tool of your own to start, spawn or hand work to another agent/);
    assert.match(s, /AGENTS\.md/);
  }
});

test('the self-work line allows Wren directives, the background task by name', () => {
  const s = cli.codexSelfWork(true);
  assert.match(s, /\[ACT:\.\.\.\] directives/);
  assert.match(s, /background task/);
  assert.match(s, /under the user's own permission setting/, '"asks first" is false when Before Wren acts is Never ask');
  for (const search of [true, false]) {
    assert.doesNotMatch(cli.codexSelfWork(search), /Never start, spawn or hand anything/, 'the build 84 wording that stopped [ACT:task]');
  }
});

test('the drawing hand (no search) is told nothing about directives it does not have', () => {
  assert.doesNotMatch(cli.codexSelfWork(false), /\[ACT/);
});

test('search is offered only when the turn has search', () => {
  assert.match(cli.codexSelfWork(true), /web search/);
  assert.doesNotMatch(cli.codexSelfWork(false), /web search/);
});
