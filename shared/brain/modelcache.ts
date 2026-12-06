                                                                             
  
                                                                                               
                                                                                              
                                                                                              
                                                                                          
                        

                                                                               
const CACHE_NAMES = ['transformers-cache', 'onnx-cache'];

export type DownloadProgress = {
                                                                                    
  status: string;
  file?: string;
  loaded?: number;
  total?: number;
                                                                                             
                                             
  pct?: number;
  progress?: number;
};

export type CacheInfo = {
                                                                           
  where: string;
  bytes?: number;
  files?: number;
                                                     
  present: boolean;
};

async function caches_(): Promise<CacheStorage | null> {
  try {
    return typeof caches === 'undefined' ? null : caches;
  } catch {
    return null;
  }
}

export const CACHE_WHERE = "Wren's own browser storage, inside its app data folder";

                                                                                       
export async function cacheInfo(): Promise<CacheInfo> {
  const cs = await caches_();
  if (!cs) return { where: CACHE_WHERE, present: false };
  let bytes = 0;
  let files = 0;
  try {
    const names = await cs.keys();
    for (const name of names) {
      if (!CACHE_NAMES.some((n) => name.includes(n))) continue;
      const cache = await cs.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        if (!res) continue;
        files++;
        const len = Number(res.headers.get('content-length') ?? 0);
        if (len > 0) bytes += len;
        else {
          try {
            bytes += (await res.clone().blob()).size;
          } catch {}
        }
      }
    }
  } catch {
                                                                            
  }
  if (!files) {
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.usage) return { where: CACHE_WHERE, bytes: est.usage, present: est.usage > 5_000_000 };
    } catch {}
  }
  return { where: CACHE_WHERE, bytes: bytes || undefined, files: files || undefined, present: files > 0 };
}

                                                                                               
export async function clearCache(): Promise<void> {
  const cs = await caches_();
  if (!cs) return;
  const names = await cs.keys();
  for (const name of names) {
    if (CACHE_NAMES.some((n) => name.includes(n))) await cs.delete(name).catch(() => {});
  }
}

export function bytesWords(bytes?: number): string {
  if (!bytes) return 'nothing yet';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

                                                              
export function progressHub() {
  const listeners = new Set<(p: DownloadProgress) => void>();
  return {
    on(fn: (p: DownloadProgress) => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit(raw: any) {
      const loaded = typeof raw?.loaded === 'number' ? raw.loaded : undefined;
      const total = typeof raw?.total === 'number' ? raw.total : undefined;
                                                                                                
      const pct =
        typeof raw?.progress === 'number'
          ? Math.max(0, Math.min(100, raw.progress))
          : loaded != null && total ? Math.max(0, Math.min(100, (loaded / total) * 100)) : undefined;
      const p: DownloadProgress = {
        status: String(raw?.status ?? 'progress'),
        file: raw?.file ?? raw?.name,
        loaded,
        total,
        pct,
        progress: pct,
      };
      for (const fn of listeners) {
        try {
          fn(p);
        } catch {}
      }
    },
    get size() {
      return listeners.size;
    },
  };
}
