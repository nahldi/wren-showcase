                                                        
  
                                                                                                 
                                                                                           
                                                                                        
  
                                                                                              
                                                                                                  
                                                                                                
                                                                                                
                                                                                                
                                                            
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

   
                                                                              
  
                                                                                
   
export async function loadTogether(modules) {
  const names = Object.keys(modules);
  const entry = names.map((n, i) => `import * as m${i} from ${JSON.stringify(path.join(root, modules[n]).replace(/\\/g, '/'))};\nexport { m${i} as ${n} };`).join('\n');
  const built = await esbuild.build({
    stdin: { contents: entry, resolveDir: root, loader: 'ts', sourcefile: 'tests/subject.ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'error',
                                                                                                 
                                                                                                
                                                                                                
                                                                          
      
                                                                                                 
                                                                                               
                                                         
    external: ['kokoro-js', 'onnxruntime-node', '@huggingface/transformers'],
  });
  const code = built.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

                                                                                                
                                                                      
export function stream(DirectiveStream, text, chunk = 5) {
  const dirs = [];
  let shown = '';
  const ds = new DirectiveStream((s) => {
    if (s.type === 'dir') dirs.push(s.dir);
    else shown += s.text;
  });
  for (const piece of text.match(new RegExp(`.{1,${chunk}}`, 'gs')) ?? []) ds.push(piece);
  ds.end();
  return { dirs, shown };
}
