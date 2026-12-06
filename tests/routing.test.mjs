                                                                   
  
                                       
  
                                                                                                 
                                                                                              
                                                                                        
                                                                                       
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

                                                                                               
                                                                                        
const { routing, cli, registry } = await loadTogether({
  routing: 'shared/providers/routing.ts',
  cli: 'shared/providers/cli.ts',
  registry: 'shared/providers/registry.ts',
});
const { readPlan, rememberUsage } = cli;
const { DEFAULTS, policy, pressure, thresholdFor, shouldMove, resetsIn, noteHealth, confirmedBad, forgetStrikes, coolDown, isCooling, rateLimited, countTurn, todayCount } = routing;

const windows = (five, week) => [
  ...(five == null ? [] : [{ window: '5h', usedPct: five }]),
  ...(week == null ? [] : [{ window: '7d', usedPct: week }]),
];

                                                                                           

   
                                                                            
                                                                   
  
                                                                                      
                                                                                                 
                                                                                        
                                                                                              
                                                                                                 
                                                                                      
   
const LIVE_EVENT = {
  status: 'allowed_warning',
  resetsAt: 1793455200,
  rateLimitType: 'seven_day',
  utilization: 0.8,
  overageStatus: 'rejected',
  overageDisabledReason: 'org_level_disabled',
  isUsingOverage: false,
  surpassedThreshold: 0.75,
  unifiedWindows: {
    five_hour: { utilization: 0.41, resetsAt: 1793342400, status: 'allowed' },
    seven_day: { utilization: 0.8, resetsAt: 1793455200, status: 'allowed_warning', surpassedThreshold: 0.75 },
    seven_day_overage_included: { utilization: 0.85, resetsAt: 1793455200, status: 'allowed_warning', surpassedThreshold: 0.75 },
  },
  overageEnabled: false,
};

test('the real event gives exactly two windows, and the overage one is not either of them', () => {
  const got = readPlan(LIVE_EVENT);
  assert.deepEqual(got, [
    { window: '5h', usedPct: 41, resetsAt: 1793342400000 },
    { window: '7d', usedPct: 80, resetsAt: 1793455200000 },
  ]);
});

test('on the operator\'s real numbers the policy holds the plan for real questions and moves the cheap ones', () => {
                                                                                              
                                                                  
  const usage = readPlan(LIVE_EVENT);
  const at = pressure(usage, DEFAULTS);
  assert.equal(at.score, 90);
  assert.equal(at.worst, '7d');
  assert.equal(shouldMove('fast', usage, DEFAULTS).move, true, 'a one line voice answer goes to the free route');
  assert.equal(shouldMove('vision', usage, DEFAULTS).move, true);
  assert.equal(shouldMove('chat', usage, DEFAULTS).move, false, 'a real question still gets the plan');
  assert.equal(shouldMove('agent', usage, DEFAULTS).move, false);
                                                                                                
                                                                                   
  assert.ok(LIVE_EVENT.unifiedWindows.seven_day.utilization >= LIVE_EVENT.surpassedThreshold);
});

                                                                                              

test('with the real reading in hand, pick saves the plan for chat and moves the cheap roles', () => {
                                                                                                
                                                                               
  registry.configure({
    models: { chat: { provider: 'claude-plan' }, fast: { provider: 'claude-plan' }, vision: { provider: 'claude-plan' } },
    providers: { gemini: { model: 'gemini-2.5-flash' } },
  });
  rememberUsage('claude-plan', readPlan(LIVE_EVENT));
  forgetStrikes();

  const chat = registry.pick('chat');
  assert.equal(chat.provider, 'claude-plan', 'a real question still goes to their own plan');
  assert.equal(chat.moved, undefined, 'and nothing is explained, because nothing changed');

  const fast = registry.pick('fast');
  assert.notEqual(fast.provider, 'claude-plan', 'a one line answer goes elsewhere');
  assert.ok(fast.moved, 'and it says so');
  assert.equal(fast.moved.from, 'claude-plan');
  assert.equal(fast.moved.to, fast.provider);
  assert.match(fast.moved.reason, /80 percent of its seven day allowance is used/);
  assert.match(fast.moved.sentence, /nearly used up/);
  assert.match(fast.moved.sentence, /So this answer is from/);
});

test('when their own plan is being saved, the turn goes to the route with the most headroom', () => {
                                                                                             
                                                                                              
                                                                                                
                                                                                        
  registry.configure({ models: { fast: { provider: 'claude-plan' } }, providers: { gemini: { model: 'gemini-2.5-flash' } } });
  rememberUsage('claude-plan', readPlan(LIVE_EVENT));
  rememberUsage('chatgpt-plan', [{ window: '5h', usedPct: 2 }]);
  forgetStrikes();
  assert.equal(registry.pick('fast').provider, 'gemini', 'the free route beats a fresh subscription');

                                                                                              
                                                                                           
  rememberUsage('gemini', [{ window: '5h', usedPct: 70 }]);
  const ranked = registry.pick('fast');
  const scoreOf = (id) => pressure(cli.lastSeenUsage(id), DEFAULTS).score;
  const others = registry
    .list()
    .map((d) => d.id)
    .filter((id) => id !== 'claude-plan' && id !== ranked.provider);
  for (const id of others) {
    assert.ok(scoreOf(id) >= scoreOf(ranked.provider), `${id} at ${scoreOf(id)} should not beat ${ranked.provider} at ${scoreOf(ranked.provider)}`);
  }
  rememberUsage('gemini', [{ window: '5h', usedPct: 0 }]);
});

test('a rate limited route is stepped over, and comes back when its own delay is up', () => {
  registry.configure({ models: { fast: { provider: 'gemini' } }, providers: { gemini: { model: 'gemini-2.5-flash' } } });
  forgetStrikes();
  assert.equal(registry.pick('fast').provider, 'gemini');
                                                                                     
  assert.equal(registry.noteRateLimit('gemini', new Error('429 RESOURCE_EXHAUSTED "retryDelay": "2s"')), true);
  assert.notEqual(registry.pick('fast').provider, 'gemini', 'held while it asked to be left alone');
  isCooling('gemini', Date.now() + 3000);                                   
  assert.equal(registry.pick('fast').provider, 'gemini', 'and it is used again afterwards');
});

test('a policy with nothing to fall back to never stops a turn', () => {
                                                                                               
                                                                                                 
  registry.configure({ models: { fast: { provider: 'claude-plan' }, chat: { provider: 'claude-plan' } }, localOnly: false });
  rememberUsage('claude-plan', [{ window: '5h', usedPct: 99 }]);
  rememberUsage('chatgpt-plan', [{ window: '5h', usedPct: 99 }]);
  forgetStrikes();
  const got = registry.pick('fast');
  assert.ok(got, 'a held route is still a route');
  assert.ok(['claude-plan', 'chatgpt-plan', 'gemini', 'groq'].includes(got.provider));
});

                                                                                    

test('pressure is one number, and the week counts for more than the hour', () => {
                                                                                               
                                                                                            
  assert.equal(pressure(windows(90, 10)).score, 90);
  assert.equal(pressure(windows(10, 90)).score, 100);
  assert.equal(pressure(windows(85, 70)).worst, '5h');
  assert.equal(pressure(windows(70, 85)).worst, '7d');
                                            
  assert.equal(pressure(windows(0, 100)).score, 100);
                                                                                              
  assert.deepEqual(pressure(null), { score: 0, worst: null });
  assert.deepEqual(pressure([]), { score: 0, worst: null });
});

test('the roles do not move together', () => {
                                                                                              
                                                                    
  assert.equal(thresholdFor('fast', DEFAULTS), 80);
  assert.equal(thresholdFor('vision', DEFAULTS), 80);
  assert.equal(thresholdFor('chat', DEFAULTS), 95);
  assert.equal(thresholdFor('agent', DEFAULTS), 95);
});

test('a short question moves early and a real one holds on', () => {
  const at82 = windows(82, 0);
  assert.equal(shouldMove('fast', at82, DEFAULTS).move, true);
  assert.equal(shouldMove('chat', at82, DEFAULTS).move, false);
  assert.equal(shouldMove('chat', windows(96, 0), DEFAULTS).move, true);
                                                                     
  assert.equal(shouldMove('chat', windows(95, 0), DEFAULTS).move, true);
  assert.equal(shouldMove('chat', windows(94, 0), DEFAULTS).move, false);
});

test('the sentence says which window and how full, in words', () => {
  const m = shouldMove('chat', windows(96, 20), DEFAULTS);
  assert.equal(m.why, '96 percent of its five hour allowance is used');
  const w = shouldMove('chat', windows(10, 97), DEFAULTS);
  assert.equal(w.why, '97 percent of its seven day allowance is used');
});

test('coming back needs a real recovery, not a rounding', () => {
                                                                                            
                                                                           
  const p = DEFAULTS;
  assert.equal(shouldMove('chat', windows(93, 0), p, true).move, true, 'already moved: the bar to return is lower');
  assert.equal(shouldMove('chat', windows(93, 0), p, false).move, false, 'not moved yet: 93 is under the bar');
  assert.equal(shouldMove('chat', windows(89, 0), p, true).move, false, 'recovered by more than the margin');
});

test('the policy can be turned off and its numbers can be moved', () => {
  assert.equal(shouldMove('chat', windows(99, 99), policy({ routing: { on: false } })).move, false);
  const strict = policy({ routing: { soft: 50, hard: 60 } });
  assert.equal(shouldMove('fast', windows(55, 0), strict).move, true);
  assert.equal(shouldMove('chat', windows(55, 0), strict).move, false);
                                                                 
  const p = policy({ routing: { soft: 'eighty', hard: 400, back: -1 } });
  assert.deepEqual([p.soft, p.hard, p.back], [DEFAULTS.soft, DEFAULTS.hard, DEFAULTS.back]);
});

test('the reset is said in the unit a person would use', () => {
  const now = Date.now();
  assert.match(resetsIn({ resetsAt: now + 40 * 60_000 }, now), /40 minutes/);
  assert.match(resetsIn({ resetsAt: now + 3 * 3600_000 }, now), /3 hours/);
  assert.match(resetsIn({ resetsAt: now + 3 * 86400_000 }, now), /3 days/);
  assert.equal(resetsIn({}, now), '', 'a route that did not say gets no invented time');
  assert.equal(resetsIn({ resetsAt: now - 1000 }, now), '');
});

                                                                                              

test('a configuration failure counts at once, a transient one needs saying twice', () => {
  forgetStrikes();
                                                                        
  assert.equal(confirmedBad('claude-plan', 'not-installed'), true);
  assert.equal(confirmedBad('gemini', 'needs-key'), true);

                                                                                           
  assert.equal(confirmedBad('claude-plan', 'error'), false);
  noteHealth('claude-plan', 'error', false);
  assert.equal(confirmedBad('claude-plan', 'error'), false, 'one strike is not enough');
  noteHealth('claude-plan', 'error', false);
  assert.equal(confirmedBad('claude-plan', 'error'), true, 'twice in a row is');

                                                                             
  noteHealth('claude-plan', 'ready', true);
  assert.equal(confirmedBad('claude-plan', 'error'), false);

                                                           
  noteHealth('claude-plan', 'error', false);
  noteHealth('claude-plan', 'offline', false);
  assert.equal(confirmedBad('claude-plan', 'offline'), false);
});

                                                                                              

test('a rate limit is read out of what the route actually said', () => {
  assert.equal(rateLimited(new Error('nothing wrong here')).limited, false);
  const g = rateLimited(new Error('429 RESOURCE_EXHAUSTED ... "retryDelay": "31s"'));
  assert.equal(g.limited, true);
  assert.equal(g.retryMs, 31000);
  const ms = rateLimited(new Error('rate limit, retry-after: 500ms'));
  assert.equal(ms.retryMs, 500);
  const o = rateLimited({ status: 429, message: 'Too Many Requests' });
  assert.equal(o.limited, true);
                                                                                               
  const d = rateLimited(new Error('Quota exceeded for metric: generate_content_free_tier_requests, limit: 50 per day'));
  assert.equal(d.daily, true);
  assert.ok(d.retryMs >= 60_000);
});

test('a route that asked us to wait is rested for as long as it asked', () => {
  const now = Date.now();
  coolDown('gemini', 2000, 'it is rate limited');
  const c = isCooling('gemini', now);
  assert.equal(c.cooling, true);
  assert.match(c.why, /rate limited/);
  assert.equal(isCooling('gemini', now + 3000).cooling, false, 'and then it is used again');
                                                                                
  coolDown('gemini', 99 * 3600_000);
  assert.ok(isCooling('gemini').until - Date.now() <= 6 * 3600_000 + 1000);
});

test('requests to a free route are counted so the quota is spent knowingly', () => {
  const day = new Date('2026-10-29T12:00:00-05:00');
  assert.equal(todayCount('gemini', day), 0);
  countTurn('gemini', day);
  countTurn('gemini', day);
  assert.equal(todayCount('gemini', day), 2);
                                                                                          
  const next = new Date('2026-10-30T12:00:00-05:00');
  assert.equal(todayCount('gemini', next), 0);
});

                                                                                                       

test('the core refusing an argv, or a prompt too long for one, is what sends the prompt on stdin', () => {
  const { argvRefused, systemFitsArgv } = cli;
                                                                                               
                                                                     
  const refusal =
    'codex resolves to a cmd script, which Windows runs through cmd.exe, and an argument contains a character cmd.exe would act on: developer_instructions="You are Wren. Send that text on stdin instead of in an argument.';
  assert.equal(argvRefused(-1, refusal), true);
  assert.equal(argvRefused(0, refusal), false, 'a process that ran was not refused');
  assert.equal(argvRefused(-1, 'Error: not logged in'), false, 'another launch failure is reported, never retried');
  assert.equal(argvRefused(-1, ''), false);
                                                                                              
                                                                                      
  assert.equal(systemFitsArgv('x'.repeat(15_862)), true, "today's prompt fits");
  assert.equal(systemFitsArgv('x'.repeat(30_000)), false);
  assert.equal(systemFitsArgv('"'.repeat(14_990)), false, 'a quote is two characters once escaped');
});

test('the faster tier is asked for only when requested and only where the account advertises it', () => {
  const { tierArgs } = cli;
                                              
  const live = { tiers: new Map([['gpt-6.1-terra', ['priority']], ['gpt-daybreak-blue-latest', []]]) };
  assert.deepEqual(tierArgs('fast', 'gpt-6.1-terra', live), ['-c', 'service_tier="priority"']);
  assert.deepEqual(tierArgs(undefined, 'gpt-6.1-terra', live), [], 'the answer turn never asks');
  assert.deepEqual(tierArgs('fast', 'gpt-daybreak-blue-latest', live), [], 'a model with no tier gets none');
  assert.deepEqual(tierArgs('fast', 'gpt-6.1-terra', null), [], 'nothing is sent before the list has been fetched');
  assert.deepEqual(tierArgs('fast', 'gpt-6.1-sol', live), [], 'a model the list has not seen gets none');
});
