                                                                                                      
                                                                                      
export const dur = { fast: 0.12, base: 0.18, slow: 0.24, panel: 0.32 } as const;

export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
  in: [0.4, 0, 1, 1] as const,
};

export const spring = {
  settle: { type: 'spring', stiffness: 520, damping: 42, mass: 1 } as const,
  gentle: { type: 'spring', stiffness: 260, damping: 30, mass: 1 } as const,
                                                                                   



  lively: { type: 'spring', stiffness: 900, damping: 57, mass: 0.9 } as const,

                                                                                                                

















  arrival: { type: 'spring', stiffness: 460, damping: 43, mass: 1 } as const,

     
                                                                                                                                                                                                  
     







  follow: { type: 'spring', stiffness: 1300, damping: 60, mass: 1 } as const,
};

                                                                                                     


















export const NOTCH_MODULE = 64;

                                                                                         
                                                           
export const wren = {
  notch: { w: 126, h: 22 },
  peek: { w: 384, h: 520 },
  handleH: 28,
  rowH: 36,
  rowH2: 56,
  controlH: 32,
  controlHSm: 24,
  icon: 16,
  fieldMark: 8,
  radius: { r4: 4, r6: 6, r8: 8, r12: 12, r16: 16, tab: 11 },
  duration: { press: 120, pop: 160, open: 240, grow: 380, close: 140, arm: 600 },
  ease: {
    out: [0.23, 1, 0.32, 1] as const,
    inOut: [0.77, 0, 0.175, 1] as const,
    hung: [0.32, 0.72, 0, 1] as const,
  },
                                                                                                
  thinking: { w: 28, h: 2, passMs: 1200 },
} as const;

export const notchScale = {
                                                                                                           
  sliver: { w: wren.notch.w, h: wren.notch.h },
                                                                                               
                                                                                                   
  strip: { w: wren.notch.w, h: wren.notch.h },
                                                                    
  peek: { w: NOTCH_MODULE * 6 },
                                                                           
  panel: { w: NOTCH_MODULE * 10 },
} as const;

                                                                                     
  
                                                                                               
                                                                                                
                                                                                                             
                                                                                   
export function notchRadius(height: number): number {
  return Math.min(wren.radius.r16, Math.max(2, height / 2));
}

                                                                                                 
















export const PEEK_H = { most: 520, least: 440, share: 0.56 } as const;
export function peekHeight(screenH: number): number {
  return Math.max(PEEK_H.least, Math.min(PEEK_H.most, Math.round(screenH * PEEK_H.share)));
}

   
                                                                                                                                                                                                                                                                            
   







export const companionColors = [
  { id: 'sky', name: 'Sky', light: '#5b7cf5', dark: '#7c9cff', ink: '#3a4fd8' },
  { id: 'pine', name: 'Pine', light: '#2f8f6e', dark: '#7fc4a6', ink: '#16694d' },
  { id: 'clay', name: 'Clay', light: '#d0624a', dark: '#f09a84', ink: '#b23a22' },
  { id: 'amber', name: 'Amber', light: '#d08b1e', dark: '#f0b45c', ink: '#9a6207' },
  { id: 'plum', name: 'Plum', light: '#8a5fc4', dark: '#c6a3e8', ink: '#6b3fae' },
  { id: 'graphite', name: 'Graphite', light: '#5b5e66', dark: '#c9c7bf', ink: '#33363d' },
] as const;

export type CompanionColorId = (typeof companionColors)[number]['id'];

                                                                                    
export function companionHex(value: string | undefined, dark: boolean): string {
  const v = (value ?? '').toLowerCase();
  const byId = companionColors.find((c) => c.id === v);
  if (byId) return dark ? byId.dark : byId.light;
  const byHex = companionColors.find((c) => c.light === v || c.dark === v);
  if (byHex) return dark ? byHex.dark : byHex.light;
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : dark ? '#7c9cff' : '#5b7cf5';
}

                                                                                          
  
                                                                                               
                                                                                                
                                       
export function companionInk(value: string | undefined): string {
  const v = (value ?? '').toLowerCase();
  const found = companionColors.find((c) => c.id === v || c.light === v || c.dark === v || c.ink === v);
  if (found) return found.ink;
  if (value && /^#[0-9a-f]{6}$/i.test(value)) return darken(value, 0.42);
  return '#3a4fd8';
}

                                                                                                 
                                                                             
function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c * (1 - amount));
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
