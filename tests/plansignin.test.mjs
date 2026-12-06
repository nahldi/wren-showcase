                                                                                     
                          
  
                                        
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { withPlanSignIn, isClaudeProgram, cleanToken, CLAUDE_TOKEN_ENV, CLAUDE_TOKEN_SECRET } = await import(new URL('../shared/plansignin.ts', import.meta.url).href);

const PLACE = `{{secret:${CLAUDE_TOKEN_SECRET}}}`;

test('every start of the Claude CLI carries the placeholder, and nothing else does', () => {
  for (const p of ['claude', 'CLAUDE', 'claude.exe', 'claude.cmd', 'C:\\Users\\someone\\AppData\\Roaming\\npm\\claude.cmd', '/usr/local/bin/claude']) {
    assert.equal(isClaudeProgram(p), true, p);
    assert.deepEqual(withPlanSignIn(p, undefined), { [CLAUDE_TOKEN_ENV]: PLACE }, p);
  }
  for (const p of ['codex', 'node', 'claude-helper', 'notclaude', 'claudex.exe', 'C:\\claude\\codex.cmd', '']) {
    assert.equal(isClaudeProgram(p), false, p);
    assert.deepEqual(withPlanSignIn(p, { A: '1' }), { A: '1' }, p);
  }
});

test("the caller's own environment is kept, and a caller that set the variable itself is left alone", () => {
  assert.deepEqual(withPlanSignIn('claude', { FOO: 'bar', GONE: null }), { FOO: 'bar', GONE: null, [CLAUDE_TOKEN_ENV]: PLACE });
  assert.deepEqual(withPlanSignIn('claude', { [CLAUDE_TOKEN_ENV]: null }), { [CLAUDE_TOKEN_ENV]: null }, 'a caller that took the variable away got it back');
  assert.deepEqual(withPlanSignIn('claude', { [CLAUDE_TOKEN_ENV]: 'x' }), { [CLAUDE_TOKEN_ENV]: 'x' });
                                                                                                   
  assert.match(withPlanSignIn('claude')[CLAUDE_TOKEN_ENV], /^\{\{secret:[a-z_]+\}\}$/);
});

test('a token wrapped over lines by a terminal is joined, and quotes round it go', () => {
  const body = 'A'.repeat(40) + '_-' + 'b'.repeat(40);
  const t = `sk-ant-oat01-${body}`;
  assert.deepEqual(cleanToken(`  sk-ant-oat01-${body.slice(0, 30)}\r\n   ${body.slice(30)}\n`), { ok: true, token: t });
  assert.deepEqual(cleanToken(`"${t}"`), { ok: true, token: t });
  assert.deepEqual(cleanToken(t), { ok: true, token: t });
});

test('what is not the token is refused with a reason, and an API key by name', () => {
  assert.equal(cleanToken('').ok, false);
  assert.equal(cleanToken('   \n ').ok, false);
  const api = cleanToken(`sk-ant-api03-${'x'.repeat(80)}`);
  assert.equal(api.ok, false);
  assert.match(api.why, /API key/);
  assert.match(api.why, /billed/);
  for (const bad of ['hello', 'sk-ant-oat01-short', `sk-proj-${'x'.repeat(60)}`, `sk-ant-oat01-${'x'.repeat(40)} and some words`, `export CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat01-${'x'.repeat(60)}`]) {
    const r = cleanToken(bad);
    assert.equal(r.ok, false, bad);
    assert.ok(r.why.length > 20);
  }
});

                                                                        
const ipcSrc = readFileSync(new URL('../shared/ipc.ts', import.meta.url), 'utf8');
const procs = readFileSync(new URL('../src-tauri/src/procs.rs', import.meta.url), 'utf8');
const lib = readFileSync(new URL('../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const card = readFileSync(new URL('../src/panel/providers.tsx', import.meta.url), 'utf8');

test('the one place children are started adds it, the core fills it in, and the card offers it', () => {
  assert.match(ipcSrc, /env: Object\.entries\(withPlanSignIn\(program, opts\.env\)\)/);
  assert.match(procs, /Some\(val\) => match secret_env_name\(val\) \{/);
  assert.match(procs, /Some\(secret\) if !secret\.trim\(\)\.is_empty\(\) => \{\s*given\.push\(secret\.trim\(\)\.to_string\(\)\);\s*cmd\.env\(k, secret\.trim\(\)\)\s*\}/);
                                                                              
  assert.match(procs, /ProcEvt::Out \{ line: scrub_secrets\(line, &given_out\) \}/);
  assert.match(procs, /ProcEvt::Err \{ line: scrub_secrets\(line, &given\) \}/);
  assert.equal((procs.match(/ch_(out|err)\.send\(/g) ?? []).length, 2, 'a child line reaches the page by another road');
                                                                   
                                                                                          
  assert.match(procs, /Some\(name\) if env_secret_goes\(to_claude, k, name\) => match crate::secrets::get\(name\) \{/);
  assert.match(procs, /let to_claude = is_the_claude_cli\(&req\.program\);/);
  assert.match(procs, /program_is_claude && var == "CLAUDE_CODE_OAUTH_TOKEN" && secret == "claude_plan_token"/);
  assert.equal((procs.match(/crate::secrets::get\(/g) ?? []).length, 1, 'the vault is read in more than one place in procs.rs');
  assert.match(lib, /fn open_signin\(which: String\)/);
  assert.match(lib, /\n\s+open_signin,\n/);
  assert.match(card, /\{claude && health\?\.state !== 'not-installed' && <ClaudeOwnSignIn onChanged=\{onChanged\} \/>\}/);
});

test('the core never writes a spawned value to the log', () => {
                                                                                                 
                                                                
  const logs = procs.match(/crate::log::(info|warn|error)\([\s\S]*?\);/g) ?? [];
  assert.ok(logs.length > 0);
  for (const l of logs) assert.doesNotMatch(l, /\bsecret\b|\bval\b|req\.env/, `a log call mentions an environment value: ${l.slice(0, 120)}`);
});
