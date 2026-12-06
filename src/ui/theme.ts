import { useEffect, useState } from 'react';
import { companionInk } from './tokens';

export type ThemePref = 'system' | 'light' | 'dark';

const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

                                                                                          
export function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === 'system') delete root.dataset.theme;
  else root.dataset.theme = pref;
}

                                                                                             
export function useIsDark(): boolean {
  const read = () => {
    const t = document.documentElement.dataset.theme;
    return t ? t === 'dark' : mq().matches;
  };
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const m = mq();
    const on = () => setDark(read());
    m.addEventListener('change', on);
    const obs = new MutationObserver(on);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      m.removeEventListener('change', on);
      obs.disconnect();
    };
  }, []);
  return dark;
}

                                                                             
  
                                                                                              
                                                                                                
                                                                                                
                                                         
export function applyCompanion(hex: string) {
  const root = document.documentElement;
  root.style.setProperty('--companion', hex);
  root.style.setProperty('--companion-ink', companionInk(hex));
}

                                                                                    
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
