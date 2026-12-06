                                                                                                               






import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window = globalThis;
const { registry, routing } = await loadTogether({ registry: 'shared/providers/registry.ts', routing: 'shared/providers/routing.ts' });

const answering = (text) => ({ def: {}, stream: async (_o, onDelta) => (onDelta(text), { text, usage: {} }) });
const refusing = (message) => ({ def: {}, stream: async () => { throw new Error(message); } });
const choiceOf = (id) => ({ provider: id, model: registry.defById(id).defaultModel, def: registry.defById(id) });
const ask = { model: '', system: 'You are a test.', messages: [{ role: 'user', content: [{ type: 'text', text: 'Hello.' }] }] };

test('a used-up Claude plan moves the request to the ChatGPT plan at once, and stays out until it resets', async () => {
  registry.configure({ models: { chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' } } }, []);
  const moved = [];
  const t0 = Date.now();
  const r = await registry.streamOnPlans(
    choiceOf('claude-plan'),
    refusing("You've hit your limit · resets 3pm (America/Chicago)"),
    ask,
    () => {},
    (to, why) => moved.push([to.provider, why]),
    (id) => (id === 'chatgpt-plan' ? answering('from gpt') : null),
  );
  assert.ok(Date.now() - t0 < 200, 'the move waited on something');
  assert.equal(r.res.text, 'from gpt');
  assert.equal(r.choice.provider, 'chatgpt-plan');
  assert.equal(moved.length, 1);
  const cool = routing.isCooling('claude-plan');
  assert.ok(cool.cooling, 'the used-up plan was not remembered');
  assert.equal(new Date(cool.until).getHours(), 15, 'held until the reset it named');
  assert.equal(registry.pick('chat').provider, 'chatgpt-plan', 'the next request still went to the used-up plan');
  routing.isCooling('claude-plan', cool.until + 1);                                    
  assert.equal(registry.pick('chat').provider, 'claude-plan');
});

test('a used-up ChatGPT plan moves the request to the Claude plan, held for the time it gave', async () => {
  registry.configure({ models: { chat: { provider: 'chatgpt-plan', model: 'gpt-6.1-sol' } } }, []);
  const r = await registry.streamOnPlans(
    choiceOf('chatgpt-plan'),
    refusing("You've hit your usage limit. Upgrade to Pro or try again in 2 hours 5 minutes."),
    ask,
    () => {},
    undefined,
    (id) => (id === 'claude-plan' ? answering('from claude') : null),
  );
  assert.equal(r.res.text, 'from claude');
  assert.equal(r.choice.provider, 'claude-plan');
  const cool = routing.isCooling('chatgpt-plan');
  assert.ok(cool.cooling);
  const mins = (cool.until - Date.now()) / 60_000;
  assert.ok(mins > 120 && mins <= 125.1, `held ${mins} minutes`);
  routing.isCooling('chatgpt-plan', cool.until + 1);
});

test('a signed-out Claude plan moves the request to the ChatGPT plan, and is tried again ten minutes on', async () => {
                                                                         
  const said = 'Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claude auth login` to sign in again, or use `claude setup-token` and set CLAUDE_CODE_OAUTH_TOKEN for unattended jobs';
  assert.equal(routing.signedOut(new Error(said)), true);
  assert.equal(routing.usageLimit(new Error(said)).limited, false, 'a sign-in failure read as a used-up plan would be held for the wrong time');
  registry.configure({ models: { chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' } } }, []);
  const moved = [];
  const r = await registry.streamOnPlans(
    choiceOf('claude-plan'),
    refusing(said),
    ask,
    () => {},
    (to, why) => moved.push([to.provider, why]),
    (id) => (id === 'chatgpt-plan' ? answering('from gpt') : null),
  );
  assert.equal(r.res.text, 'from gpt');
  assert.equal(r.choice.provider, 'chatgpt-plan');
  assert.equal(moved.length, 1);
  assert.match(moved[0][1], / is signed out: Failed to authenticate/);
  const cool = routing.isCooling('claude-plan');
  assert.ok(cool.cooling, 'the signed-out plan was asked again at once');
  assert.equal(cool.why, 'it is signed out');
  const mins = (cool.until - Date.now()) / 60_000;
  assert.ok(mins > 9.9 && mins <= 10.01, `held ${mins} minutes, wanted ten`);
  assert.equal(registry.pick('chat').provider, 'chatgpt-plan');
  routing.isCooling('claude-plan', cool.until + 1);
  assert.equal(registry.pick('chat').provider, 'claude-plan', 'a plan they may have signed in to again was never tried');
});

test('both plans signed out: the error names both, both rest, and the note does not claim an answer', async () => {
  const said = 'Failed to authenticate: this login reached its time limit and cannot be renewed. Run `claude auth login` to sign in again';
  registry.configure({ models: { chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' } } }, []);
  await assert.rejects(
    registry.streamOnPlans(choiceOf('claude-plan'), refusing(said), ask, () => {}, () => {}, (id) => (id === 'chatgpt-plan' ? refusing('Not logged in. Run codex login.') : null)),
    (e) => e.name === 'BothSignedOut' && /are both signed out\. Sign one in again on the Models page\.$/.test(e.message),
  );
  for (const id of ['claude-plan', 'chatgpt-plan']) {
    const cool = routing.isCooling(id);
    assert.ok(cool.cooling && cool.why === 'it is signed out', `${id} was not rested`);
    routing.isCooling(id, cool.until + 1);
  }
                                                                                                   
  await assert.rejects(
    registry.streamOnPlans(choiceOf('claude-plan'), refusing(said), ask, () => {}, () => {}, (id) => (id === 'chatgpt-plan' ? refusing('socket hang up') : null)),
    (e) => e.name !== 'BothSignedOut' && e.message === 'socket hang up',
  );
  assert.equal(routing.isCooling('chatgpt-plan').cooling, false);
  routing.isCooling('claude-plan', routing.isCooling('claude-plan').until + 1);
                                                                                                 
                                                                     
  routing.coolDown('chatgpt-plan', 60_000, 'its plan is used up', 60_000);
  registry.configure({ models: { chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' } } }, ['anthropic_key']);
  const keyTwin = registry.planTwin('claude-plan');
  assert.equal(keyTwin?.provider, 'anthropic-key', 'the test did not reach a key route');
  const refusedKey = Object.assign(new Error('401 invalid x-api-key'), { status: 401 });
  await assert.rejects(
    registry.streamOnPlans(choiceOf('claude-plan'), refusing(said), ask, () => {}, () => {}, (id) => (id === 'anthropic-key' ? { def: {}, stream: async () => { throw refusedKey; } } : null)),
    (e) => e === refusedKey,
  );
  assert.equal(routing.isCooling('anthropic-key').cooling, false, 'a refused key was rested as a signed-out plan');
  for (const id of ['claude-plan', 'chatgpt-plan']) routing.isCooling(id, routing.isCooling(id).until + 1);
  registry.configure({ models: { chat: { provider: 'claude-plan', model: 'claude-sonnet-5-5' } } }, []);
                                                                                         
  const { readFileSync } = await import('node:fs');
  const turn = readFileSync(new URL('../shared/brain/turn.ts', import.meta.url), 'utf8');
  assert.match(turn, /routeNoteNoAnswer = `\$\{from\} is signed out, and \$\{to\.def\.label\} did not answer\.\$\{fix\}`;/);
  assert.match(turn, /if \(moved\?\.reason === 'signed out' && routeNoteNoAnswer\) routeNote = e instanceof BothSignedOut \? msg : routeNoteNoAnswer;/);
});

test('the other wordings of signed out are read, and ordinary failures are not', () => {
  for (const s of ['Your Claude plan is not signed in.', 'Not logged in. Please run /login', 'Your ChatGPT plan is not signed in to codex.', 'credentials expired', '401 Unauthorized']) {
    assert.equal(routing.signedOut(new Error(s)), true, s);
  }
  assert.equal(routing.signedOut({ status: 401, message: 'no' }), true);
  for (const s of ['network unreachable', "You've hit your limit", 'the model wrote nothing', 'spawn ENOENT', '']) {
    assert.equal(routing.signedOut(new Error(s)), false, s);
  }
});

test('a moved request goes at normal speed: Fast was chosen for the route that refused (PANEL 21:59)', async () => {
  registry.configure({ models: { chat: { provider: 'chatgpt-plan', model: 'gpt-6.1-sol' } } }, []);
  let sent = null;
  const recording = { def: {}, stream: async (o, onDelta) => ((sent = o), onDelta('ok'), { text: 'ok', usage: {} }) };
  await registry.streamOnPlans(choiceOf('chatgpt-plan'), refusing("You've hit your usage limit."), { ...ask, speed: 'fast' }, () => {}, undefined, (id) => (id === 'claude-plan' ? recording : null));
  assert.ok(sent, 'the request never moved');
  assert.equal(sent.speed, undefined, 'Fast mode followed the request onto the other plan');
  routing.isCooling('chatgpt-plan', Date.now() + 10 * 3600_000);
});

test('an ordinary failure, or one after words were streamed, does not move', async () => {
  registry.configure({ models: { chat: { provider: 'claude-plan' } } }, []);
  await assert.rejects(
    registry.streamOnPlans(choiceOf('claude-plan'), refusing('The claude CLI stopped before answering.'), ask, () => {}, undefined, () => answering('no')),
    /stopped before answering/,
  );
  const half = { def: {}, stream: async (_o, onDelta) => { onDelta('Half an'); throw new Error("You've hit your limit"); } };
  await assert.rejects(registry.streamOnPlans(choiceOf('claude-plan'), half, ask, () => {}, undefined, () => answering('no')), /hit your limit/);
  routing.isCooling('claude-plan', Date.now() + 10 * 3600_000);
});

test('a paid key is a fallback only when its key is saved', () => {
  registry.configure({ models: { chat: { provider: 'claude-plan' } } }, []);
  routing.coolDown('chatgpt-plan', 60_000);
  assert.equal(registry.planTwin('claude-plan'), null, 'fell back to a key that is not saved');
  registry.configure({ models: { chat: { provider: 'claude-plan' } } }, ['anthropic_key']);
  assert.equal(registry.planTwin('claude-plan')?.provider, 'anthropic-key');
  routing.isCooling('chatgpt-plan', Date.now() + 120_000);
});

test('signing a plan in ends the rest it took for being signed out, and no other rest', () => {
                                                                                      
  routing.coolDown('claude-plan', routing.SIGNED_OUT_MS, routing.SIGNED_OUT_WHY, routing.SIGNED_OUT_MS);
  assert.equal(routing.isCooling('claude-plan').cooling, true);
  assert.equal(routing.endCooling('claude-plan', routing.SIGNED_OUT_WHY), true);
  assert.equal(routing.isCooling('claude-plan').cooling, false);
                                                                                       
  routing.coolDown('claude-plan', 3600_000, 'its allowance is used up', 7 * 24 * 3600_000);
  routing.coolDown('chatgpt-plan', routing.SIGNED_OUT_MS, routing.SIGNED_OUT_WHY, routing.SIGNED_OUT_MS);
  assert.equal(routing.endCooling('claude-plan', routing.SIGNED_OUT_WHY), false);
  assert.equal(routing.isCooling('claude-plan').cooling, true);
  assert.equal(routing.isCooling('chatgpt-plan').cooling, true);
                                     
  assert.equal(routing.endCooling('gemini', routing.SIGNED_OUT_WHY), false);
  routing.isCooling('claude-plan', Date.now() + 2 * 3600_000);
  routing.isCooling('chatgpt-plan', Date.now() + 3600_000);
});

                                                                                                  
test('saving the token reaches the overlay, and the signed-out note is shown and points at Models', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
  const card = read('../src/panel/plansignin.tsx');
  const app = read('../src/overlay/App.tsx');
  const turn = read('../shared/brain/turn.ts');
  assert.match(card, /await emit\('plan:signed-in', \{ provider: 'claude-plan' \}\)/);
  assert.match(app, /listen<\{ provider\?: string \}>\('plan:signed-in', \(e\) => \{[\s\S]*?endCooling\(id, SIGNED_OUT_WHY\);/);
                                                          
  assert.match(app, /if \(r\.moved\?\.reason === 'signed out' && r\.routeNote\) popup\(\{ title: 'A plan is signed out', description: r\.routeNote, tone: 'attention', duration: 0, action: \{ label: 'Open Models'/);
  assert.match(turn, /Sign it in again on Models, under Claude plan\./);
  assert.doesNotMatch(turn, /Run claude auth login in a terminal/);
});
