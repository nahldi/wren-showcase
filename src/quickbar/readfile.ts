                                                                                       
                                                                                             
import { IMAGE_EDGE, IMAGE_MAX_BYTES, IMAGE_MAX_PIXELS, IMAGE_SCALE_MAX_BYTES, isSendableImage, isTextFile, looksBinary, textShare, type Attachment } from '@shared/brain/attachtext';

export type FileKind = 'text' | 'image' | 'file';

const dataUrl = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result ?? ''));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

                                                                                              
                                                                                              
function imageSize(file: Blob): Promise<{ w: number; h: number }> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const done = () => URL.revokeObjectURL(url);
    img.onload = () => {
      done();
      res({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      done();
      rej(new Error('not an image this page can read'));
    };
    img.src = url;
  });
}

const JPEG_QUALITY = 0.85;
                                                                                                
                                                                                               
                                                                                                 
             
const SHRINK_TIMEOUT_MS = 5_000;

                                                                                             
                                                                           
export const shrinkWorker = {
  make: (): Worker => new Worker(new URL('./shrink.worker.ts', import.meta.url), { type: 'module' }),
};

   
                                                                                                  
                                                                                                
                                                                                                
                                                                                                  
                                                                                                
                                                                                                  
                                                 
   
function shrinkOffThread(w: Worker, file: Blob, resize: { resizeWidth?: number; resizeHeight?: number }): Promise<Blob | 'unstarted' | 'gave-up'> {
  return new Promise((res, rej) => {
    let started = false;
    const end = (fn: () => void) => {
      clearTimeout(timer);
      w.terminate();
      fn();
    };
    const failed = () => end(() => res(started ? 'gave-up' : 'unstarted'));
                                                                                               
                                                                                         
    let timer = setTimeout(failed, SHRINK_TIMEOUT_MS);
    w.onmessage = (e: MessageEvent<{ ready?: boolean; blob?: Blob; error?: string }>) => {
      if (e.data?.ready) {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(failed, SHRINK_TIMEOUT_MS);
        return;
      }
      end(() => (e.data?.blob ? res(e.data.blob) : rej(new Error(e.data?.error ?? 'no image back'))));
    };
    w.onerror = (e) => {
      e.preventDefault();
      failed();
    };
    w.onmessageerror = failed;
    w.postMessage({ file, resize, quality: JPEG_QUALITY });
  });
}

                                                                                   
async function shrinkHere(file: Blob, resize: { resizeWidth?: number; resizeHeight?: number }): Promise<Blob | null> {
  const bmp = await createImageBitmap(file, { ...resize, resizeQuality: 'high' });
  try {
                                                                                          
    const c = document.createElement('canvas');
    c.width = Math.max(1, bmp.width);
    c.height = Math.max(1, bmp.height);
    c.getContext('2d')?.drawImage(bmp, 0, 0);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', JPEG_QUALITY));
    c.width = c.height = 0;
    return blob;
  } finally {
    bmp.close();
  }
}

                                                                                                  
                                                                                                  
                                                                                             
                                                                                               
                                                                                                
                                                                                                 
                                                                                      
async function scaled(file: File): Promise<Blob | null | 'pixels' | 'gave-up'> {
  const { w, h } = await imageSize(file);
  if (!(w > 0 && h > 0)) return null;
                                                                                                
                                                                                          
  if (w * h > IMAGE_MAX_PIXELS) return 'pixels';
  const k = Math.min(1, IMAGE_EDGE / Math.max(w, h));
                                                                              
  const resize = k < 1 ? (w >= h ? { resizeWidth: Math.round(w * k) } : { resizeHeight: Math.round(h * k) }) : {};
                                                                                                  
                                                                                                   
                                                                                                  
                           
  let worker: Worker | null = null;
  try {
    worker = shrinkWorker.make();
  } catch {
    worker = null;
  }
  const off = worker ? await shrinkOffThread(worker, file, resize) : 'unstarted';
  if (off === 'gave-up') return 'gave-up';
  const blob = off === 'unstarted' ? await shrinkHere(file, resize) : off;
  return blob && blob.size <= IMAGE_MAX_BYTES ? blob : null;
}

                                                                                                  
                                                                                                  
                         
export async function readFile(file: File, budget: number): Promise<{ kind: FileKind; att: Attachment; note?: string }> {
  const base = { name: file.name || 'pasted file', mime: file.type || '', size: file.size };
  if (isSendableImage(file.type) && file.size <= IMAGE_MAX_BYTES) {
    const url = await dataUrl(file);
    return { kind: 'image', att: { ...base, b64: url.slice(url.indexOf(',') + 1) } };
  }
                                                                                                 
                                                                                                   
                                                         
  if (isSendableImage(file.type) && file.size <= IMAGE_SCALE_MAX_BYTES) {
    try {
      const blob = await scaled(file);
      if (blob === 'pixels') return { kind: 'file', att: { ...base, b64: '' }, note: 'too many pixels to draw, name only' };
      if (blob === 'gave-up') return { kind: 'file', att: { ...base, b64: '' }, note: 'could not be drawn smaller, name only' };
      if (blob) {
        const url = await dataUrl(blob);
        return { kind: 'image', att: { ...base, mime: 'image/jpeg', b64: url.slice(url.indexOf(',') + 1) } };
      }
    } catch {
                                         
    }
  }
                                                                                              
                    
  const take = textShare(budget);
  if (isTextFile(base.name, file.type) && take > 0) {
    const text = await file.slice(0, take).text();
    if (!looksBinary(text)) return { kind: 'text', att: { ...base, b64: '', text, truncated: file.size > take } };
  }
  return { kind: 'file', att: { ...base, b64: '' } };
}
