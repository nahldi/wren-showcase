                                                                                     
                                                                                     
  
                                      
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const P = await import(new URL('../shared/brain/projects.ts', import.meta.url).href);
const { pickProject, projectFolderName, projectKey, plainRoot, resolveProjectsRoot, underRoot, taskModel, fitsRunner, sessionName, TASK_MODELS, TASK_MODEL_DEFAULT, PROJECT_MODEL_DEFAULT } = P;

const ROOT = 'C:\\Users\\someone\\Desktop\\projects';

test('a name finds the folder that is there, however it was said', () => {
  const there = ['DTHelper', 'my-site', 'Budget App', 'notes'];
  for (const said of ['my site', 'My Site', 'mysite', 'MY-SITE', ' my_site ']) {
    assert.deepEqual(pickProject(ROOT, said, there), { ok: true, kind: 'existing', name: 'my-site', path: `${ROOT}\\my-site` }, said);
  }
  assert.deepEqual(pickProject(`${ROOT}\\`, 'budget app', there), { ok: true, kind: 'existing', name: 'Budget App', path: `${ROOT}\\Budget App` });
                                                                          
  assert.equal(pickProject(ROOT, 'site', there).kind, 'new');
});

test('a name nothing there has is a new folder under the root, spelled as given', () => {
  assert.deepEqual(pickProject(ROOT, 'Habit  Tracker', ['notes']), { ok: true, kind: 'new', name: 'Habit Tracker', path: `${ROOT}\\Habit Tracker` });
  assert.deepEqual(pickProject(ROOT, 'wren-2', []), { ok: true, kind: 'new', name: 'wren-2', path: `${ROOT}\\wren-2` });
});

test('two folders one name could mean are not guessed between', () => {
  const r = pickProject(ROOT, 'my site', ['my-site', 'MySite']);
  assert.equal(r.ok, false);
  assert.match(r.why, /more than one/);
  assert.match(r.why, /my-site, MySite/);
});

test('a name that cannot be one plain folder is refused, never bent into a path', () => {
  for (const bad of ['', '   ', '..', '.git', 'a/b', 'a\\b', '..\\up', 'C:\\Windows', 'x:y', 'name.', 'a"b', 'a|b', 'a*b', 'a?b', 'a<b>', 'CON', 'nul.txt', 'COM1', 'lpt9', 'caf\u00e9', 'x'.repeat(61), '\u202Egnp.exe']) {
    assert.equal(projectFolderName(bad), null, JSON.stringify(bad));
    const r = pickProject(ROOT, bad, []);
    assert.equal(r.ok, false, JSON.stringify(bad));
  }
                                                              
  for (const ok of ['site', 'My Site', 'a_b.c', 'Report 2026', 'COM10', 'console']) {
    const r = pickProject(ROOT, ok, []);
    assert.equal(r.ok, true, ok);
    assert.equal(r.path, `${ROOT}\\${r.name}`);
    assert.equal(/[\\/]/.test(r.name), false);
    assert.equal(underRoot(r.path, ROOT), true);
  }
  assert.equal(projectKey('My-Site_2'), 'mysite2');
});

test('with no root, or a root that is not a full local path, nothing is picked', () => {
  for (const root of ['', 'projects', '\\\\server\\share', 'C:', '..\\x']) {
    assert.equal(pickProject(root, 'site', []).ok, false, JSON.stringify(root));
  }
});

test('the projects folder is the saved one or the first usual one that is there, and never a guess', async () => {
  const home = 'C:\\Users\\someone';
  const has = (...paths) => async (p) => paths.includes(p);
  assert.equal(await resolveProjectsRoot('', home, has(`${home}\\Desktop\\projects`, `${home}\\Projects`)), `${home}\\Desktop\\projects`);
  assert.equal(await resolveProjectsRoot('', `${home}\\`, has(`${home}\\Projects`)), `${home}\\Projects`);
  assert.equal(await resolveProjectsRoot('', home, has()), null);
  assert.equal(await resolveProjectsRoot('D:\\work\\', home, has('D:\\work\\')), 'D:\\work');
                                                                                
  assert.equal(await resolveProjectsRoot('D:\\gone', home, has(`${home}\\Desktop\\projects`)), null);
                                                     
  assert.equal(await resolveProjectsRoot('', home, async () => { throw new Error('no'); }), null);
  for (const bad of ['projects', '\\\\server\\share', 'C:\\a\\..\\b', 'C:\\a|b', '']) assert.equal(plainRoot(bad), false, JSON.stringify(bad));
  assert.equal(plainRoot('D:/work'), true);
});

test('a project session runs on the stronger model, a small task on the lighter one, each fitting its runner', () => {
  const none = () => '';
  assert.equal(taskModel('claude', true, none), 'claude-opus-5-5');
  assert.equal(taskModel('claude', false, none), 'claude-sonnet-5-5');
  assert.equal(taskModel('codex', true, none), PROJECT_MODEL_DEFAULT.codex);
  assert.equal(taskModel('codex', false, none), TASK_MODEL_DEFAULT.codex);
                                                        
  const set = (map) => (key) => map[key] ?? '';
  assert.equal(taskModel('claude', true, set({ 'models.project.claude': 'claude-fable-5-2' })), 'claude-fable-5-2');
  assert.equal(taskModel('codex', true, set({ 'models.project.codex': 'gpt-6-astra' })), 'gpt-6-astra');
                                                                                              
  assert.equal(taskModel('codex', false, set({ 'models.agent.model': 'claude-sonnet-5-5' })), 'gpt-6.1-sol');
  assert.equal(taskModel('claude', false, set({ 'models.agent.model': 'gpt-6.1-sol' })), 'claude-sonnet-5-5');
  assert.equal(taskModel('claude', true, set({ 'models.project.claude': 'gpt-6-astra' })), 'claude-opus-5-5');
                                                                           
  for (const bad of ['--dangerously-skip-permissions', 'claude-opus-5-5 --x', ' ', '-m']) assert.equal(fitsRunner('claude', bad), false, bad);
                                                                               
  for (const r of ['claude', 'codex']) {
    for (const m of TASK_MODELS[r]) assert.equal(fitsRunner(r, m.id), true, m.id);
    assert.ok(TASK_MODELS[r].some((m) => m.id === PROJECT_MODEL_DEFAULT[r]));
    assert.ok(TASK_MODELS[r].some((m) => m.id === TASK_MODEL_DEFAULT[r]));
  }
});

test('a session name is one short line and never reads as a flag', () => {
  assert.equal(sessionName('Habit tracker'), 'Habit tracker');
  assert.equal(sessionName('  --resume  x\n y '), 'resume x y');
  assert.equal(sessionName('-'), 'Wren task');
  assert.equal(sessionName(''), 'Wren task');
  assert.equal(sessionName('x'.repeat(200)).length, 60);
});

                                                                        
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const actions = read('../shared/brain/actions.ts');
const tasks = read('../shared/brain/tasks.ts');
const prompt = read('../shared/brain/prompt.ts');
const ipcSrc = read('../shared/ipc.ts');
const lib = read('../src-tauri/src/lib.rs');
const system = read('../src-tauri/src/system.rs');
const tasksPage = read('../src/panel/pages/Tasks.tsx');
const modelsPage = read('../src/panel/pages/Models.tsx');
const rows = read('../src/panel/projectbuilds.tsx');

test('the model is told about projects, and the action resolves the name before the card', () => {
  assert.match(prompt, /add "project":"the project's name" with no path/);
  assert.match(actions, /const pick = pickProject\(root, cleanText\(String\(a\.project\)\)\.text, there\);/);
  assert.match(actions, /const cwd = project \? project\.path : asked && notAProject\(/);
                                                                                      
  assert.match(actions, /That is a new folder I will make in your projects folder\./);
                                                                                             
  assert.match(actions, /It will work on its own in \$\{folder\}\.\$\{where\} It runs on \$\{modelName\}\. It has full tools there:/);
});

test('a new folder is made only after a person said yes, by the core, one level under the root', () => {
  const yes = actions.indexOf("if (!yes) return no('task', 'I did not start it.');");
  const make = actions.indexOf('await ipc.projectMake(project.root, project.name);');
  const start = actions.indexOf('const r = await tasks.start({ title, brief: shown, runner, cwd, id');
  assert.ok(yes > 0 && make > yes && start > make, 'the folder is not made between the yes and the start');
                                                                                                   
                                                                                                
                                                                                            
  assert.match(actions, /\}, project \? \{ person: true \} : \{\}\);\s*if \(!yes\) return no\('task', 'I did not start it\.'\);\s*if \(project && !byPerson\) return no\('task', /);
  const refuse = actions.indexOf("if (project && !byPerson) return no('task', ");
  assert.ok(refuse > yes && refuse < make, 'the refusal is not before the folder is made');
  assert.equal((actions.match(/ipc\.projectMake\(/g) ?? []).length, 1);
  assert.match(ipcSrc, /projectMake: \(root: string, name: string\) => invoke<string>\('project_make', \{ root, name \}\),/);
  assert.match(lib, /fn project_make\(root: String, name: String\)/);
  assert.match(lib, /\n\s+projects_list,\n\s+project_make,\n\s+open_in_claude_app,\n/);
                                                                             
  assert.match(system, /if !project_name_ok\(name\) \{/);
  assert.match(system, /std::fs::create_dir\(&path\)/);
  assert.doesNotMatch(system.slice(system.indexOf('pub fn project_make'), system.indexOf('pub fn claude_app_args')), /create_dir_all/);
});

test('a task in a folder starts on the project model, named, and keeps its session id', () => {
  assert.match(tasks, /const model = taskModel\(spec\.runner, !!givenCwd, \(key\) => store\.read<string>\(key, ''\)\);/);
  assert.match(tasks, /'--model', model,/);
  assert.match(tasks, /'-m', model,/);
  assert.doesNotMatch(tasks, /store\.read\('models\.agent\.model'/);
  assert.match(tasks, /\.\.\.\(givenCwd \? \['--name', sessionName\(t\.title\)\] : \[\]\),/);
  assert.match(tasks, /t\.sessionId = j\.session_id\.toLowerCase\(\);/);
  assert.match(tasks, /sessionId: t\.sessionId, project: t\.project \};/);
});

test('a finished Claude task can be opened in the Claude app, by a press, with only its id', () => {
  assert.match(tasksPage, /!live && task\.status !== 'needs-you' && task\.runner === 'claude' && task\.sessionId && task\.cwd &&/);
  assert.match(tasksPage, /ipc\.openInClaudeApp\(task\.cwd!, task\.sessionId!\)/);
  assert.match(tasksPage, /Open in the Claude app/);
                                                              
  assert.doesNotMatch(actions, /openInClaudeApp/);
  assert.match(system, /Ok\(vec!\["--desktop"\.into\(\), "--resume"\.into\(\), s\.to_ascii_lowercase\(\)\]\)/);
});

test('both settings have a control on the Models page', () => {
  assert.match(modelsPage, /<ProjectBuildRows s=\{s\} patch=\{patch\} \/>/);
  assert.match(rows, /patch\(\{ models: \{ project: \{ \[runner\]: v \} \} \}\)/);
  assert.match(rows, /patch\(\{ tasks: \{ projectsRoot: next \} \}\);/);
  assert.match(rows, /if \(kind !== 'folder'\) return setError\(/);
});
