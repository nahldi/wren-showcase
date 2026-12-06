                                                                                  
  
                                         
  
                                                                                          
                                                                                         
                                                                                                
                                                                                                
                                                                                        
  
                                                                                  
  
                                                                                                
                                                                                             
                                                                                  
                                                                                             
                                                                          
  
                                                                                                 
                                                                                             
                                                                                     
                                                                                              
                                                                       
  
                                                                                                  
  
                                                                                                 
                                                                                                 
                                                                                 
                                                                                          
                                                                                              
                                                                                
  
                                                                                               
                                                                                            
                                                                                                  
                                                                                              
                                                                                                  
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rustDir = path.join(root, 'src-tauri', 'src');
const tsFiles = ['shared/ipc.ts', 'shared/providers/chatgptweb.ts'];

   
                                                                                       
  
                                                                                               
                                                                                                
                                                                                                
                                                                            
  
                                               
                                                                              
                                                                              
                                                                                       
                                                   
                                                                               
  
                                                               
                                                                                             
                                                                                                 
                                                                                               
                                                                                                 
                                            
                                                                                       
   
const UNMODELLED_SERDE = /\b(rename|rename_all|flatten|skip|skip_serializing|skip_serializing_if|serialize_with)\b/;

                                                                                              
const INJECTED_PARAM_TYPE = /\b(AppHandle|WebviewWindow|Window|State\s*<|tauri::|Request<|Response<)/;

const snakeToCamel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

                                                                         
function balanced(text, from, open, close) {
  let depth = 0;
  for (let i = from; i < text.length; i += 1) {
    if (text[i] === open) depth += 1;
    else if (text[i] === close) {
      depth -= 1;
      if (depth === 0) return { body: text.slice(from + 1, i), end: i };
    }
  }
  return null;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

                                                                                                
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + m.slice(p.length).replace(/[^\n]/g, ' '));
}

function readRust() {
  const commands = [];
  const structs = new Map();
  const refusals = [];

  for (const file of fs.readdirSync(rustDir).filter((f) => f.endsWith('.rs'))) {
    const raw = fs.readFileSync(path.join(rustDir, file), 'utf8');
    const src = stripComments(raw);

                    
    const cmdRe = /#\[tauri::command[^\]]*\]/g;
    let m;
    while ((m = cmdRe.exec(src))) {
      const after = src.slice(m.index);
      const fn = /\bfn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(after);
      if (!fn) continue;
      const parenAt = m.index + fn.index + fn[0].length - 1;
      const span = balanced(src, parenAt, '(', ')');
      if (!span) continue;
      const retMatch = /^\s*->\s*([^{;]+)/.exec(src.slice(span.end + 1));
      const params = [];
                                                                                            
      let depth = 0;
      let cur = '';
      for (const ch of span.body) {
        if ('<([{'.includes(ch)) depth += 1;
        if ('>)]}'.includes(ch)) depth -= 1;
        if (ch === ',' && depth === 0) { params.push(cur); cur = ''; } else cur += ch;
      }
      if (cur.trim()) params.push(cur);
      commands.push({
        name: fn[1],
        file,
        line: lineOf(src, m.index),
        params: params
          .map((p) => /^\s*(?:mut\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([\s\S]+)$/.exec(p))
          .filter((pm) => pm && !INJECTED_PARAM_TYPE.test(pm[2]))
          .map((pm) => pm[1]),
        ret: (retMatch ? retMatch[1] : 'void').trim(),
      });
    }

                             
    const derRe = /#\[derive\(([^)]*)\)\]/g;
    while ((m = derRe.exec(src))) {
      if (!/\bSerialize\b/.test(m[1])) continue;
      const after = src.slice(m.index, m.index + 1200);
      const st = /\bstruct\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/.exec(after);
      if (!st) continue;
                                                                                               
                                               
      const between = after.slice(m[0].length, st.index);
      if (/[^\s#\[\]()=",:\w./-]/.test(between.replace(/#\[[^\]]*\]/g, ''))) continue;
      const containerAttrs = between.match(/#\[serde\(([^\]]*)\)\]/g) ?? [];
      const braceAt = m.index + st.index + st[0].length - 1;
      const span = balanced(src, braceAt, '{', '}');
      if (!span) continue;

      for (const attr of containerAttrs) {
        if (UNMODELLED_SERDE.test(attr)) {
          refusals.push(`${file}:${lineOf(src, m.index)} struct ${st[1]} carries ${attr.trim()}`);
        }
      }

      const fields = [];
      const fieldRe = /((?:\s*#\[[^\]]*\]\s*)*)\s*pub\s+([A-Za-z_][A-Za-z0-9_]*)\s*:/g;
      let f;
      while ((f = fieldRe.exec(span.body))) {
        const attrs = f[1] ?? '';
        if (/#\[serde\(/.test(attrs)) {
          const inner = attrs.match(/#\[serde\(([^\]]*)\)\]/g) ?? [];
          for (const a of inner) {
            if (UNMODELLED_SERDE.test(a)) {
              refusals.push(
                `${file}:${lineOf(src, braceAt + f.index)} field ${st[1]}.${f[2]} carries ${a.trim()}`,
              );
            }
          }
        }
        fields.push(f[2]);
      }
      structs.set(st[1], { file, line: lineOf(src, m.index), fields });
    }
  }
  return { commands, structs, refusals };
}

   
                                                                                             
                                                        
  
                                                                                                
                                                                                               
                              
  
                                                                                               
                                                                        
   
function readTsTypes() {
  const types = new Map();
  for (const rel of tsFiles) {
    const src = stripComments(fs.readFileSync(path.join(root, rel), 'utf8'));
    const re = /(?:export\s+)?(?:type\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*|interface\s+([A-Za-z_][A-Za-z0-9_]*)\s*)/g;
    let m;
    while ((m = re.exec(src))) {
      const name = m[1] ?? m[2];
      const rest = src.slice(m.index + m[0].length);
      const brace = rest.indexOf('{');
      if (brace < 0) continue;
                                                                                               
      if (rest.slice(0, brace).trim() !== '') continue;
      const span = balanced(rest, brace, '{', '}');
      if (!span) continue;
                                                                                                
                                                                                            
                                                      
      const trailer = rest.slice(span.end + 1, span.end + 40);
      if (/^\s*[|&]/.test(trailer) && !/^\s*\|\s*(null|undefined)\s*[;\n]/.test(trailer)) continue;
      const fields = [];
      let depth = 0;
      let cur = '';
      const parts = [];
      for (const ch of span.body) {
        if ('([{<'.includes(ch)) depth += 1;
        if (')]}>'.includes(ch)) depth -= 1;
        if ((ch === ';' || ch === ',') && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
      }
      if (cur.trim()) parts.push(cur);
      for (const p of parts) {
        const f = /^\s*(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\??\s*:/.exec(p.trim());
        if (f) fields.push(f[1]);
      }
      if (fields.length) types.set(name, { file: rel, line: lineOf(src, m.index), fields });
    }
  }
  return types;
}

   
                                                                           
  
                                                                                                 
                                                                                              
                                                                                                  
                                                                                              
          
   
function readRustInjectedInvokes() {
  const found = [];
  for (const file of fs.readdirSync(rustDir).filter((f) => f.endsWith('.rs'))) {
    const src = fs.readFileSync(path.join(rustDir, file), 'utf8');
    const re = /invoke\s*\(\s*['"]([A-Za-z0-9_]+)['"]/g;
    let m;
    while ((m = re.exec(src))) found.push({ cmd: m[1], file: `src-tauri/src/${file}`, line: lineOf(src, m.index) });
  }
  return found;
}

function readTs() {
  const invokes = [];
  for (const rel of tsFiles) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    const src = stripComments(raw);
    const re = /invoke\s*(<)?/g;
    let m;
    while ((m = re.exec(src))) {
      let i = m.index + m[0].length - (m[1] ? 1 : 0);
      let typeText = null;
      if (m[1]) {
        const span = balanced(src, i, '<', '>');
        if (!span) continue;
        typeText = span.body;
        i = span.end + 1;
      }
      const call = /^\s*\(/.exec(src.slice(i));
      if (!call) continue;
      const argSpan = balanced(src, i + call[0].length - 1, '(', ')');
      if (!argSpan) continue;
      const nameM = /^\s*['"`]([A-Za-z0-9_]+)['"`]/.exec(argSpan.body);
      if (!nameM) continue;
                                                
      const rest = argSpan.body.slice(nameM[0].length);
      let argKeys = null;
      const objAt = rest.indexOf('{');
      if (objAt >= 0) {
        const obj = balanced(rest, objAt, '{', '}');
        if (obj) {
          argKeys = [];
          let depth = 0;
          let cur = '';
          for (const ch of obj.body) {
            if ('<([{'.includes(ch)) depth += 1;
            if ('>)]}'.includes(ch)) depth -= 1;
            if (ch === ',' && depth === 0) { argKeys.push(cur); cur = ''; } else cur += ch;
          }
          if (cur.trim()) argKeys.push(cur);
          argKeys = argKeys
            .map((p) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?::|$)/.exec(p.trim()))
            .filter(Boolean)
            .map((x) => x[1]);
        }
      }
                                                                                           
      let typeFields = null;
      if (typeText) {
        const t = typeText.trim();
        if (t.startsWith('{') ) {
          const obj = balanced(t, 0, '{', '}');
          if (obj && obj.end === t.length - 1) {
            typeFields = [];
            let depth = 0;
            let cur = '';
            for (const ch of obj.body) {
              if ('([{'.includes(ch)) depth += 1;
              if (')]}'.includes(ch)) depth -= 1;
              if (ch === ';' && depth === 0) { typeFields.push(cur); cur = ''; } else cur += ch;
            }
            if (cur.trim()) typeFields.push(cur);
            typeFields = typeFields
              .map((p) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*\??\s*:/.exec(p.trim()))
              .filter(Boolean)
              .map((x) => x[1]);
          }
        }
      }
      invokes.push({ cmd: nameM[1], file: rel, line: lineOf(src, m.index), argKeys, typeText, typeFields });
    }
  }
  return invokes;
}

                                                                       
function bareReturn(ret) {
  let t = ret.trim();
  for (let i = 0; i < 4; i += 1) {
    const m = /^(Result|Option)\s*<([\s\S]*)>$/.exec(t);
    if (!m) break;
    let depth = 0;
    let first = m[2];
    for (let j = 0; j < m[2].length; j += 1) {
      const ch = m[2][j];
      if ('<([{'.includes(ch)) depth += 1;
      if ('>)]}'.includes(ch)) depth -= 1;
      if (ch === ',' && depth === 0) { first = m[2].slice(0, j); break; }
    }
    t = first.trim();
  }
  return t;
}

const rust = readRust();
const ts = readTs();
const tsTypes = readTsTypes();
const injected = readRustInjectedInvokes();
const byCmd = new Map(rust.commands.map((c) => [c.name, c]));

   
                                                                                                
                                                                                       
   
function tsReturnFields(inv) {
  if (inv.typeFields) return { fields: inv.typeFields, where: `${inv.file}:${inv.line}` };
  if (!inv.typeText) return null;
                                                                                            
  const t0 = inv.typeText.trim().replace(/\s*\|\s*(null|undefined)\s*$/, '');
  const named = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(\[\])?\s*$/.exec(t0);
  if (!named) return null;
  const t = tsTypes.get(named[1]);
  return t ? { fields: t.fields, where: `${t.file}:${t.line} (type ${named[1]})` } : null;
}

   
                                                                                               
               
  
                                                                                      
                                                                                                 
                                                             
   
function rustReturnStruct(cmd) {
  let bare = bareReturn(cmd.ret);
  const vec = /^Vec\s*<([\s\S]*)>$/.exec(bare);
  if (vec) bare = bareReturn(vec[1].trim());
  bare = bare.split('::').pop().trim();
  return { name: bare, struct: rust.structs.get(bare) };
}

                                                                                                   
const NO_SHAPE = /^\s*(void|boolean|string|number|any|unknown|string\[\]|number\[\]|Record<)/;

test('the checker refuses to guess at a serde attribute it does not model', () => {
  assert.deepEqual(
    rust.refusals,
    [],
    'A serde attribute that changes a wire name or a field\'s presence appeared in a struct this ' +
      'file compares. This check models plain serde only, so it would now be giving a confidently ' +
      'wrong answer. Teach it the attribute, then delete this message from your reasoning:\n  ' +
      rust.refusals.join('\n  '),
  );
});

test('the parser found both sides, so a pass cannot mean it parsed nothing', () => {
                                                                                                
                                                              
  assert.ok(rust.commands.length >= 80, `found ${rust.commands.length} #[tauri::command] functions`);
  assert.ok(rust.structs.size >= 20, `found ${rust.structs.size} Serialize structs`);
  assert.ok(ts.length >= 80, `found ${ts.length} invoke() calls`);
});

test('every command TypeScript invokes exists in Rust', () => {
  const missing = ts.filter((i) => !byCmd.has(i.cmd)).map((i) => `${i.file}:${i.line} invokes '${i.cmd}', which no #[tauri::command] defines`);
  assert.deepEqual(missing, [], missing.join('\n'));
});

test('argument names agree, remembering that Tauri renames them to camelCase', () => {
  const bad = [];
  for (const inv of ts) {
    const cmd = byCmd.get(inv.cmd);
    if (!cmd || inv.argKeys === null) continue;
    const expected = cmd.params.map(snakeToCamel);
    for (const key of inv.argKeys) {
      if (!expected.includes(key)) {
        bad.push(
          `${inv.file}:${inv.line} passes '${key}' to '${inv.cmd}', which takes ` +
            `[${cmd.params.join(', ')}] at src-tauri/src/${cmd.file}:${cmd.line}` +
            ` (expected one of [${expected.join(', ')}])`,
        );
      }
    }
    for (const want of expected) {
      if (!inv.argKeys.includes(want)) {
        bad.push(
          `src-tauri/src/${cmd.file}:${cmd.line} '${cmd.name}' takes '${snakeToCamel(want) === want ? want : want}' ` +
            `but ${inv.file}:${inv.line} never passes it (passes [${inv.argKeys.join(', ')}])`,
        );
      }
    }
  }
  assert.deepEqual(bad, [], `\n${bad.join('\n')}\n`);
});

test('returned field names agree exactly, because serde does not rename them', () => {
  const bad = [];
  let compared = 0;
  for (const inv of ts) {
    const cmd = byCmd.get(inv.cmd);
    if (!cmd) continue;
    const tsSide = tsReturnFields(inv);
    const { name, struct } = rustReturnStruct(cmd);
    if (!tsSide || !struct) continue;
    compared += 1;
    for (const f of tsSide.fields) {
      if (!struct.fields.includes(f)) {
        bad.push(
          `TypeScript only: ${tsSide.where} declares '${f}' on the result of '${inv.cmd}', but ` +
            `src-tauri/src/${struct.file}:${struct.line} ${name} never sends it. ` +
            `Rust sends [${struct.fields.join(', ')}]. It will read undefined at runtime.`,
        );
      }
    }
    for (const f of struct.fields) {
      if (!tsSide.fields.includes(f)) {
        bad.push(
          `Rust only: src-tauri/src/${struct.file}:${struct.line} ${name} sends '${f}' from ` +
            `'${inv.cmd}', but ${tsSide.where} does not declare it. TypeScript cannot see a ` +
            `field that is already on the wire.`,
        );
      }
    }
  }
  assert.ok(compared >= 20, `only ${compared} return shapes were comparable`);
  assert.deepEqual([...new Set(bad)], [], `\n${[...new Set(bad)].join('\n')}\n`);
});

test('every Rust command is reached by some TypeScript', () => {
                                                                                                 
                                                                                                  
                                                                                            
    
                                                                                                 
                                         
  const allowed = new Map([
    [
      'log_dir',
      'Found by this check on the day it was written: registered at src-tauri/src/lib.rs:2123, ' +
        'defined at src-tauri/src/log.rs:290, and nothing in the app has ever called it. Left ' +
        'registered rather than deleted because that is the reading lane removing another lane\'s ' +
        'command on its own authority. Delete it or wire it, then delete this line.',
    ],
  ]);
                                                                                           
                                                                           
  const invoked = new Set([...ts.map((i) => i.cmd), ...injected.map((i) => i.cmd)]);
  const unreached = rust.commands
    .filter((c) => !invoked.has(c.name) && !allowed.has(c.name))
    .map((c) => `src-tauri/src/${c.file}:${c.line} '${c.name}' is registered as a command and nothing invokes it`);
  assert.deepEqual(unreached, [], `\n${unreached.join('\n')}\n`);
});

test('coverage report, so a pass says what it actually compared', () => {
                                                                                            
                                                                         
  const invoked = new Set([...ts.map((i) => i.cmd), ...injected.map((i) => i.cmd)]);
  const withArgs = ts.filter((i) => i.argKeys !== null).length;
                                                                                              
                                                                                                
                                                                                           
  let retComparable = 0;
  const nothingToCompare = [];
  const couldNotCompare = [];
  for (const i of ts) {
    const c = byCmd.get(i.cmd);
    if (!c) continue;
    const tsSide = tsReturnFields(i);
    const { name, struct } = rustReturnStruct(c);
    if (tsSide && struct) { retComparable += 1; continue; }
    const tt = (i.typeText ?? 'void').trim();
    if (!i.typeText || NO_SHAPE.test(tt)) { nothingToCompare.push(`${i.cmd}: returns ${tt.slice(0, 30)}`); continue; }
    const why = !tsSide
      ? `TypeScript side unresolved (${tt.slice(0, 40)})`
      : `Rust returns ${name}, not one of our Serialize structs`;
    couldNotCompare.push(`${i.cmd}: ${why}`);
  }

  const lines = [
    `rust commands            ${rust.commands.length}`,
    `rust Serialize structs   ${rust.structs.size}`,
    `typescript named types   ${tsTypes.size}`,
    `typescript invokes       ${ts.length}, covering ${invoked.size} distinct commands`,
    `invokes inside Rust      ${injected.length}`,
    `argument lists compared  ${withArgs}`,
    `return shapes compared   ${retComparable}`,
    `nothing to compare       ${nothingToCompare.length}  (void or a scalar: covered, no shape)`,
    `COULD NOT compare        ${couldNotCompare.length}  (the real gap in this check)`,
    `serde attributes refused ${rust.refusals.length}`,
  ];
  console.log(`\n${lines.join('\n')}\n`);
                                                                                                 
                                                 
  console.log('could not compare, every one listed so none hides in a count:');
  for (const r of couldNotCompare) console.log(`  ${r}`);
  console.log('');
  assert.ok(retComparable >= 20, `only ${retComparable} return shapes were genuinely compared`);
                                                                                               
                                                                                     
  assert.ok(
    couldNotCompare.length <= 12,
    `${couldNotCompare.length} return shapes could not be compared; the list above says which, ` +
      'and this ceiling exists so the gap cannot widen without somebody deciding to widen it',
  );
});
