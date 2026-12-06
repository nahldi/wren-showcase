                                                                                       
  
                                                                                                
                                                                                                
                                                                                                
                                                                                                 
                                                                                             
  
                                                                 
                                                                                              
                                                                            
                                                                                               
                                                                                          
  
                                        
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SRC = join(ROOT, 'src');
const FAMILY = /(?:pen|sheet)-[a-z0-9]+(?:-[a-z0-9]+)*/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const shown = (p) => relative(ROOT, p).split(sep).join('/');

                                                                                                 
                                                                                              
                                                                                                  
const NAMED_ONLY = new Map([
  ['pen-point', 'a handle on a `<g>` whose circles each carry their own stroke'],
  ['sheet-callout', 'a handle on a card callout\'s `<g>`, whose leader, dot, pill and words each carry their own `sheet-callout-*` or `sheet-leader*` rule'],
]);

                                                                                                 
                                                                    
const blankOut = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
const noCssComments = blankOut;

                                                                                             
                                                                                                  
                                                                                       
function definedIn(css) {
  const body = noCssComments(css);
  const names = new Set();
  let cut = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== '{' && body[i] !== '}') continue;
    if (body[i] === '{') {
      const selector = body.slice(cut, i);
      for (const m of selector.matchAll(FAMILY)) if (body[cut + m.index - 1] === '.') names.add(m[0]);
    }
    cut = i + 1;
  }
  return names;
}

                                                                                               
                                                                                             
                                                              
const noJsComments = (s) => blankOut(s).replace(/(^|[^:/])\/\/[^\n]*/g, '$1');

                                                                                                 
                                                                      
function usedIn(src) {
  const body = noJsComments(src);
  const names = new Map();
  const dynamic = [];
  for (const m of body.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
    const text = m[1] ?? m[2] ?? m[3] ?? '';
    if (/(?:pen|sheet)-[a-z0-9-]*\$\{/.test(text)) dynamic.push(text.slice(0, 60));
    for (const t of text.matchAll(FAMILY)) {
                                                                                                
                                                                          
      if (/[-\w]/.test(text[t.index - 1] ?? '')) continue;
      if (!names.has(t[0])) names.set(t[0], body.slice(0, m.index + t.index).split('\n').length);
    }
  }
  return { names, dynamic };
}

const files = walk(SRC);
const defined = new Set();
for (const f of files.filter((p) => p.endsWith('.css'))) for (const n of definedIn(readFileSync(f, 'utf8'))) defined.add(n);

const used = new Map();
const dynamic = [];
for (const f of files.filter((p) => /\.tsx?$/.test(p))) {
  const r = usedIn(readFileSync(f, 'utf8'));
  for (const [n, line] of r.names) if (!used.has(n)) used.set(n, `${shown(f)}:${line}`);
  for (const d of r.dynamic) dynamic.push(`${shown(f)}: ${d}`);
}

const missing = [...used].filter(([n]) => !defined.has(n) && !NAMED_ONLY.has(n));
const named = [...used].filter(([n]) => !defined.has(n) && NAMED_ONLY.has(n));
const unused = [...defined].filter((n) => !used.has(n)).sort();

console.log(`${used.size} pen classes used, ${defined.size} defined.`);
for (const d of dynamic) console.log(`built at runtime, not checked: ${d}`);
for (const [n, where] of named) console.log(`.${n} has no rule on purpose, ${NAMED_ONLY.get(n)}, at ${where}`);
if (unused.length) console.log(`defined and unused, which is harmless: ${unused.join(' ')}`);
if (!missing.length) {
  console.log('every pen class used in the markup has a rule.');
  process.exit(0);
}
for (const [n, where] of missing) console.log(`no rule for .${n}, used at ${where}: it paints nothing`);
console.log(`${missing.length} invisible ${missing.length === 1 ? 'class' : 'classes'}.`);
process.exit(1);
