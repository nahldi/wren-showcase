import { useState } from 'react';
import { Check } from 'lucide-react';
import { companionColors, companionHex, cx, Slider, Tabs, Toggle, useIsDark } from '../../ui';
import { Page, Group, More, Row } from '../shell';
import { useSettings } from '../api';
import { CompanionNotchRows, NotchRows } from '../companion';

const STATES = ['idle', 'listening', 'thinking', 'speaking'] as const;

export default function Appearance() {
  const { s, patch } = useSettings();
  const dark = useIsDark();
  const [demo, setDemo] = useState<(typeof STATES)[number]>('idle');


  const hex = companionHex(s.companion.color, dark);
  const size = 14 * s.companion.size;

  return (
    <Page title="Appearance" lede="How Wren and its companion look">
      <Group label="Theme">
        <Row title="Colour mode" sub="System follows Windows">
          <Tabs aria-label="Theme" tabs={[{ id: 'system', label: 'System' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} value={s.appearance.theme} onChange={(v) => patch({ appearance: { theme: v as 'system' | 'light' | 'dark' } })} />
        </Row>
      </Group>

      <Group label="Companion">
        <div className="p-4 flex flex-col sm:flex-row gap-4 items-stretch border-b border-line">
          <div className="flex-1 min-h-[120px] rounded-md bg-[repeating-linear-gradient(45deg,var(--surface-2)_0_8px,var(--surface)_8px_16px)] relative overflow-hidden hairline" aria-label="Companion preview">
            <svg className="absolute left-[38%] top-[38%] text-ink" width="18" height="22" viewBox="0 0 18 22" aria-hidden>
              <path d="M2 2 L2 17 L6 13 L9 20 L12 18.5 L9 12 L15 12 Z" fill="currentColor" stroke="var(--bg)" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <span
              className={cx('beacon absolute', s.companion.style === 'dot' && '!rounded-full', s.companion.style === 'ring' && '!bg-transparent !shadow-none ring-2')}
              data-state={demo === 'thinking' ? 'thinking' : undefined}
              style={{ left: 'calc(38% + 30px)', top: 'calc(38% + 22px)', width: size, height: size, borderRadius: s.companion.style === 'dot' ? 999 : size * 0.36, ['--companion' as string]: hex, ['--tw-ring-color' as string]: hex }}
            >
              {demo === 'listening' && <span className="absolute -inset-1.5 rounded-full border-2 border-listen animate-ping opacity-60" />}
              {demo === 'speaking' && <span className="absolute -inset-1.5 rounded-full border-2 border-speak border-t-transparent animate-spin" />}
            </span>
          </div>
          <div className="flex flex-col gap-3 sm:w-[288px]">
            <div>
              <div className="t-xs text-ink-2 mb-1.5">Colour</div>
              <div className="flex gap-2 flex-wrap">
                {companionColors.map((c) => {
                  const h = dark ? c.dark : c.light;
                  const on = companionHex(s.companion.color, dark) === h;
                  return (
                    <button key={c.id} type="button" aria-label={c.name} aria-pressed={on} title={c.name} className={cx('w-7 h-7 rounded-full grid place-items-center transition-[box-shadow,opacity] hover:opacity-85', on && 'ring-2 ring-offset-2 ring-line-strong ring-offset-surface')} style={{ background: h }} onClick={() => patch({ companion: { color: c.id } })}>
                      {on && <Check size={14} strokeWidth={2} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="t-xs text-ink-2 mb-1.5">Shape</div>
              <Tabs aria-label="Companion shape" tabs={[{ id: 'orb', label: 'Soft' }, { id: 'dot', label: 'Round' }, { id: 'ring', label: 'Ring' }]} value={s.companion.style} onChange={(v) => patch({ companion: { style: v as 'orb' | 'dot' | 'ring' } })} />
            </div>
            <div>
              <div className="t-xs text-ink-2 mb-1.5">Preview a state</div>
              <Tabs aria-label="Preview state" tabs={STATES.map((x) => ({ id: x, label: x[0].toUpperCase() + x.slice(1) }))} value={demo} onChange={(v) => setDemo(v as typeof demo)} />
            </div>
          </div>
        </div>
        <Row title="Size" stack>
          <Slider value={s.companion.size} min={0.75} max={1.5} step={0.05} onChange={(v) => patch({ companion: { size: v } })} format={(v) => `${Math.round(v * 100)}%`} className="w-full" />
        </Row>
        <Row title="Follow the cursor" sub="Off, it waits in the corner until it has something to show">
          <Toggle checked={s.companion.followCursor} onChange={(v) => patch({ companion: { followCursor: v } })} />
        </Row>
        {                                                                                           
                                                                                      
                                                                             }
        <CompanionNotchRows />
        <Row title="Hide in full-screen apps" sub="Games and videos stay clean; the hotkeys still work">
          <Toggle checked={s.companion.hideInFullscreen} onChange={(v) => patch({ companion: { hideInFullscreen: v } })} />
        </Row>
      </Group>

      <More id="appearance">
        {                                                                                     
                                                              }
        <Group label="Notch and drawing">
          <NotchRows />
        </Group>
      </More>
    </Page>
  );
}
