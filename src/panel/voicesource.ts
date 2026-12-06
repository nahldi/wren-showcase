                                                                    
  
                                                                                               
                                                                                             
                                                                                                  
                                                                                                
                                                              
import type { VoiceSource } from '../ui';
import type { LocalFetchState } from '../../shared/brain/voices';
import { brain } from './api';
import { listen } from '../../shared/ipc';

const voiceModule = () => import('../../shared/brain/voices');

let last: LocalFetchState = { state: 'idle', mb: 156 };

export const panelVoices: VoiceSource = {
  list: async () => (await brain()).voices.list(),
  automatic: async () => (await brain()).voices.automatic(),
  preview: async (id, line) => (await brain()).voices.preview(id, line),
  fetchState: () => last,
  onFetch: (fn) => {
    const seen = (s: LocalFetchState) => {
      last = s;
      fn(s);
    };
    let offLocal: (() => void) | null = null;
    let offRemote: (() => void) | null = null;
    let gone = false;
    void voiceModule().then((m) => {
      if (gone) return;
      const now = m.localFetchState();
      if (now.state !== 'idle') seen(now);
      offLocal = m.onLocalFetch(seen);
    });
    void listen<LocalFetchState>('voice:local-fetch', (e) => seen(e.payload))
      .then((un) => {
        if (gone) un();
        else offRemote = un;
      })
      .catch(() => {});
    return () => {
      gone = true;
      offLocal?.();
      offRemote?.();
    };
  },
  fetchNow: async () => (await voiceModule()).ensureLocalVoice({ delayMs: 0 }),
};
