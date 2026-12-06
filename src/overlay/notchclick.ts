                                                                                                                                                                                               














export type NotchClick = 'none' | 'open-latched' | 'latch' | 'undock';

export function notchClick(s: { open: boolean; latched: boolean; dragged: boolean; docked: boolean; inBody: boolean }): NotchClick {
                                                         
  if (s.dragged) return 'none';
  if (s.open) return !s.latched && !s.inBody ? 'latch' : 'none';
  return s.docked ? 'undock' : 'open-latched';
}
