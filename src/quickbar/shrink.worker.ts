                                                                                              
  
                                                                                                   
                                                                                                
                                                                                          

type Ask = { file: Blob; resize: { resizeWidth?: number; resizeHeight?: number }; quality: number };

                                                                                                  
                                                                                            
self.postMessage({ ready: true });

self.onmessage = async (e: MessageEvent<Ask>) => {
  const { file, resize, quality } = e.data;
  try {
    const bmp = await createImageBitmap(file, { ...resize, resizeQuality: 'high' });
    try {
      const c = new OffscreenCanvas(Math.max(1, bmp.width), Math.max(1, bmp.height));
      const g = c.getContext('2d');
      if (!g) throw new Error('no 2d context in the worker');
      g.drawImage(bmp, 0, 0);
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality });
      self.postMessage({ blob, w: bmp.width, h: bmp.height });
    } finally {
      bmp.close();
    }
  } catch (err) {
    self.postMessage({ error: String((err as Error)?.message ?? err) });
  }
};
