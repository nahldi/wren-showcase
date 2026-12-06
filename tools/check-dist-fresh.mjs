                                                                                                                                                                                                     










import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const SOURCE_DIRS = ['src', 'shared'];
const SOURCE_EXT = ['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json', '.svg', '.png'];
const SKIP = new Set(['node_modules', 'dist', 'target', '.git', '.agent']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (SOURCE_EXT.some((e) => name.endsWith(e))) out.push({ path: p, mtime: st.mtimeMs });
  }
  return out;
}

const sources = SOURCE_DIRS.filter((d) => existsSync(join(root, d))).flatMap((d) => walk(join(root, d)));
if (sources.length === 0) {
  console.error('no source files found, so nothing can be checked');
  process.exit(2);
}
sources.sort((a, b) => b.mtime - a.mtime);
const newestSource = sources[0];

const distDir = join(root, 'dist');
if (!existsSync(distDir)) {
  console.error('dist does not exist. Run `npx vite build` first.');
  process.exit(1);
}
const dist = walk(distDir);
dist.sort((a, b) => a.mtime - b.mtime);
const oldestDist = dist[0];

const when = (ms) => new Date(ms).toTimeString().slice(0, 8);
let bad = 0;

                                                                                            
                                                                                        
                                                                                            
                                                                                              
                                                                                                
                                                          
const exeMode = process.argv.includes('--exe');

                                                                                                                                                                                                                           










if (!exeMode && process.platform === 'win32') {
  try {
    const { execSync } = await import('node:child_process');
    const out = execSync(
      'powershell -NoProfile -Command "@(Get-Process cargo,rustc -ErrorAction SilentlyContinue).Count"',
      { encoding: 'utf8', timeout: 20000 },
    ).trim();
    const running = Number.parseInt(out, 10);
    if (Number.isFinite(running) && running > 0) {
      console.error(
        `another build is already running (${running} cargo or rustc process(es)). Two builds sharing one target directory is the likeliest cause of a build that fails once and never again, so this one is refused rather than raced.`,
      );
      process.exit(3);
    }
  } catch {
                                                              
  }
}

if (oldestDist.mtime < newestSource.mtime) {
  const stale = sources.filter((s) => s.mtime > oldestDist.mtime);
  const say = exeMode ? console.log : console.error;
  say(
    exeMode
      ? `note: ${stale.length} source file(s) have changed since this bundle was built, so the tree has moved on. That does not affect whether the exe carries this bundle.`
      : `dist is older than ${stale.length} source file(s). Run \`npx vite build\` again.`,
  );
  say(`  oldest dist file : ${when(oldestDist.mtime)}  ${relative(root, oldestDist.path)}`);
  for (const s of stale.slice(0, 8)) say(`  newer source     : ${when(s.mtime)}  ${relative(root, s.path)}`);
  if (stale.length > 8) say(`  ...and ${stale.length - 8} more`);
  if (!exeMode) bad++;
} else {
  console.log(`dist is current: every source file is older than the oldest dist file (${when(oldestDist.mtime)}).`);
  console.log(`  newest source  : ${when(newestSource.mtime)}  ${relative(root, newestSource.path)}`);
}

if (exeMode) {
  const exe = join(root, 'src-tauri', 'target', 'release', 'wren.exe');
  if (!existsSync(exe)) {
    console.error('no release exe on disk to check.');
    bad++;
  } else {
    const exeTime = statSync(exe).mtimeMs;
    const newestDist = [...dist].sort((a, b) => b.mtime - a.mtime)[0];
    if (exeTime < newestDist.mtime) {
      console.error(`the exe (${when(exeTime)}) is older than dist (${when(newestDist.mtime)}), so it does not carry this frontend.`);
      bad++;
    } else {
      console.log(`the exe (${when(exeTime)}) is newer than every dist file, so it carries this frontend.`);
    }
  }
}

process.exit(bad);
