                                                                                                                                                                                                                                                                                                                                                   



























export type DType = 'fp32' | 'fp16' | 'q4f16' | 'q8' | 'q4';
export type Attempt = { device: 'webgpu' | 'wasm'; dtype: DType };

export const DTYPES: DType[] = ['fp32', 'fp16', 'q4f16', 'q8', 'q4'];

                                                                             
export const WEIGHTS_FILE: Record<DType, string> = {
  fp32: 'model.onnx',
  fp16: 'model_fp16.onnx',
  q4f16: 'model_q4f16.onnx',
  q8: 'model_quantized.onnx',
  q4: 'model_q4.onnx',
};

export const keyOf = (a: { device: string; dtype: string }) => `${a.device}/${a.dtype}`;

const asDType = (dtype: string): DType => ((DTYPES as string[]).includes(dtype) ? (dtype as DType) : 'fp16');

   
                                                                                                                                                                                                                                                                          
   




export function plan(dtype: string, gpu: boolean, have: Iterable<string> = []): Attempt[] {
  const chosen = asDType(dtype);
  const here = new Set<string>(have);
  const out: Attempt[] = [];
  const add = (d: DType) => {
    if (gpu && d !== 'q8') out.push({ device: 'webgpu', dtype: d });
    out.push({ device: 'wasm', dtype: d });
  };
  if (here.has('fp32')) add('fp32');
  if (chosen !== 'fp32' && here.has(chosen)) add(chosen);
  if (chosen !== 'q8' && here.has('q8')) add('q8');
  if (!out.length) add(chosen);
  return out;
}

   
                                                                                              
                                                                                                 
                                
   
export function planDead(unsound: Iterable<string>, dtype: string, gpu: boolean, have: Iterable<string> = []): boolean {
  const bad = new Set<string>(unsound);
  const all = plan(dtype, gpu, have);
  return all.length > 0 && all.every((a) => bad.has(keyOf(a)));
}

                                                                                          
export function cachedDTypes(urls: Iterable<string>, model: string): DType[] {
  const want = `/${model.toLowerCase()}/`;
  const found = new Set<DType>();
  for (const url of urls) {
    let path = '';
    try {
      path = new URL(url).pathname.toLowerCase();
    } catch {
      continue;
    }
    if (!path.includes(want)) continue;
    for (const d of DTYPES) if (path.endsWith(`/onnx/${WEIGHTS_FILE[d]}`)) found.add(d);
  }
  return DTYPES.filter((d) => found.has(d));
}
