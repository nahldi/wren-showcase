                                                                                                                                                                                                                                                   
  
                                                                                                                                                                                                                                                                                                     























import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, ChevronDown, ChevronRight, CircleDashed, Copy, CornerDownRight, Search, Settings2, Star } from 'lucide-react';
import { cx } from './cx';
import { useFloating } from './float';
import { ProviderLogo } from './models';
import { byMaker, describeModel, describeModels, EFFORT_HELP, EFFORT_ORDER, effortWord, isShown, isShownOn, makerOf, MAKERS, pickerKey, priceWords, routeWords, SPEED_WORD, type ModelCard } from '../../shared/providers/catalog';
import type { Effort } from '../../shared/providers/types';

                                                                                     

export type PickerEffort = Effort;

                                                                     
export type ModelChoice = { provider: string; model: string; effort?: PickerEffort };

                                                                                                
                                                                                  
export type ModelPick = { provider: string; model: string; effort: PickerEffort | null };

export type PickerRoute = { id: string; label: string; local?: boolean; free?: boolean; oneShot?: boolean; defaultModel?: string; fastModel?: string };
export type PickerModel = { id: string; label?: string; vision?: boolean; free?: boolean; note?: string; efforts?: string[]; defaultEffort?: string };
export type PickerHealth = { ok: boolean; state?: string; detail?: string };

                                                                                       
export type ModelSource = {
  list(): PickerRoute[] | Promise<PickerRoute[]>;
  models(routeId: string): Promise<PickerModel[]>;
  efforts(routeId: string, model?: string): Promise<{ list: string[]; def?: string }>;
                                               
  cachedHealth?(routeId: string): PickerHealth | null;
                                                                                                     
  health?(routeId: string, force?: boolean): Promise<PickerHealth>;
                                                                                                
                                                                                           
  shown?(): string[] | null;
};

export type ModelPickerProps = {
  source: ModelSource;
  value: ModelChoice | null;
  onChange: (next: ModelPick) => void | Promise<void>;
                                                                                                     
  role?: 'chat' | 'fast' | 'agent' | 'voice' | 'draw';
                                                                                               
                                                                                         
  layout?: 'popover' | 'inline';
                                                                            
  side?: 'down' | 'up';
                                                                                              
  trigger?: 'pill' | 'field';
                                                     
  placeholder?: string;
                                                                   
  emptyHint?: string;
                                                                                                
  onManage?: (routeId?: string) => void;
                                                                                      
  routes?: string[];
                                                                        
  maxHeight?: number;
                                                                                                
  menuWidth?: number | 'anchor';
  disabled?: boolean;
  className?: string;
                                         
  label?: string;
};

                                                                                     

const BILLING_TAG: Record<string, string> = { plan: 'Your plan', key: 'Your key', free: 'Free', local: 'This PC', web: 'Website' };

const STATE_WORD: Record<string, string> = {
  'needs-key': 'Needs a key',
  'keys-unreadable': 'Keys unreadable',
  'not-installed': 'Not installed',
  'not-signed-in': 'Not signed in',
  'no-models': 'No models loaded',
  offline: 'Not running',
  'blocked-local-only': 'Off while local only',
  error: 'Not answering',
};

function stateWord(h: PickerHealth | null | undefined): string {
  if (!h) return '';
  return h.ok ? 'Ready' : (STATE_WORD[h.state ?? ''] ?? 'Not answering');
}

function recentKey(role: string) {
  return `wren.picker.recent.${role}`;
}

function readRecent(role: string): string[] {
  try {
    const raw = window.localStorage.getItem(recentKey(role));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function writeRecent(role: string, key: string) {
  try {
    const next = [key, ...readRecent(role).filter((k) => k !== key)].slice(0, 6);
    window.localStorage.setItem(recentKey(role), JSON.stringify(next));
  } catch {
                                                                                               
  }
}

                                                                                                
                                                                                
const FAV_KEY = 'wren.picker.favourites';
const FAV_MAX = 12;

function readFavs(): string[] {
  try {
    const raw = window.localStorage.getItem(FAV_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, FAV_MAX) : [];
  } catch {
    return [];
  }
}

function writeFavs(next: string[]) {
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify(next.slice(0, FAV_MAX)));
  } catch {
                                                                                  
  }
}

                                                                                                 
function CostMarks({ n, billing }: { n: number; billing: string }) {
  const what = billing === 'plan' ? 'of your plan allowance' : billing === 'key' ? 'on your key' : '';
  const words = ['', 'Uses the least', 'Uses a little more', 'Uses more', 'Uses the most'][n] ?? '';
  return (
    <span className="mp-cost" role="img" aria-label={`${words} ${what}`.trim()} title={`${words} ${what}`.trim()}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cx('mp-cost-mark', i <= n && 'mp-cost-on')} />
      ))}
    </span>
  );
}

function sortEfforts(list: string[]): PickerEffort[] {
  return EFFORT_ORDER.filter((e) => list.includes(e));
}

   
                                                                                              
                                                                                            
                                                                                            
                         
   
function revealInScroller(el: HTMLElement) {
  let p = el.parentElement;
  while (p) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) break;
    p = p.parentElement;
  }
  if (!p) return;
  const box = p.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.bottom > box.bottom - 8) p.scrollTop += Math.min(r.bottom - box.bottom + 8, r.top - box.top - 8);
  else if (r.top < box.top + 8) p.scrollTop -= box.top + 8 - r.top;
}

                                                                                         

type RouteState = { status: 'idle' | 'loading' | 'ready' | 'error'; cards: ModelCard[]; raw: Record<string, PickerModel>; error?: string };

type Item =
  | { kind: 'model'; key: string; route: string; card: ModelCard; recent?: boolean; fav?: boolean }
  | { kind: 'older'; key: string; route: string; count: number; open: boolean; noun?: string }
  | { kind: 'custom'; key: string; route: string; id: string }
  | { kind: 'connect'; key: string; route: string; why: string };

type Section = { key: string; route?: string; title: string; sub?: string; tag?: string; status?: 'ok' | 'checking' | 'bad'; items: Item[]; loading?: boolean; error?: string };

                                                                                                
const TYPED_ID_ROUTES = new Set(['ollama', 'lmstudio', 'llamacpp', 'openrouter', 'custom', 'groq']);

                                                                                                 
const OFFLINE = '\u0000offline';

function haystack(card: ModelCard, route: PickerRoute): string {
  const rw = routeWords(route.id, route.label);
  const maker = MAKERS.find((m) => m.id === makerOf(route.id));
  const tags = [card.free ? 'free' : '', route.local ? 'local this pc offline' : '', card.speed ? SPEED_WORD[card.speed] : '', card.older ? 'older' : '', card.vision === false ? 'no screen' : 'screen vision'];
  return [card.name, card.id, rw.name, route.label, maker?.label, maker?.sub, card.blurb, ...tags].join(' ').toLowerCase();
}

function matches(hay: string, q: string): boolean {
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

                                                                                      

export function ModelPicker({
  source,
  value,
  onChange,
  role = 'chat',
  layout = 'popover',
  side = 'down',
  trigger = 'pill',
  placeholder = 'Choose a model',
  emptyHint,
  onManage,
  routes: only,
  maxHeight = 320,
  menuWidth = 360,
  disabled,
  className,
  label,
}: ModelPickerProps) {
                                                                                                  
                                                                                                
                                                             
  const src = useRef(source);
  src.current = source;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const uid = useId();
  const listId = `${uid}-list`;
  const root = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const effortRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [routeList, setRouteList] = useState<PickerRoute[]>([]);
  const [health, setHealth] = useState<Record<string, PickerHealth | null | 'checking'>>({});
  const [lists, setLists] = useState<Record<string, RouteState>>({});
  const [olderOpen, setOlderOpen] = useState<Record<string, boolean>>({});
  const [activeRaw, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
                                                                                                 
  const [shown, setShown] = useState<string[] | null>(null);
                                                                                  
  const [efforts, setEfforts] = useState<{ key: string; list: PickerEffort[]; def?: PickerEffort } | null>(null);
  const [copied, setCopied] = useState(false);

  const valueKey = value?.provider && value.model ? `${value.provider}|${value.model}` : '';

                                                                                              
                                                                                                
  useEffect(() => {
    if (!value?.provider || !value.model) {
      setEfforts(null);
      return;
    }
    let alive = true;
    const key = `${value.provider}|${value.model}`;
    src.current
      .efforts(value.provider, value.model)
      .then((r) => alive && setEfforts({ key, list: sortEfforts(r?.list ?? []), def: (r?.def as PickerEffort | undefined) ?? undefined }))
      .catch(() => alive && setEfforts({ key, list: [] }));
    return () => {
      alive = false;
    };
  }, [value?.provider, value?.model]);

  const effortList = efforts && efforts.key === valueKey ? efforts.list : [];
  const effortNow: PickerEffort | undefined = value?.effort && effortList.includes(value.effort) ? value.effort : efforts?.key === valueKey ? efforts.def : undefined;

                                                                                                  
                                                                                    
  const loadModels = useCallback((id: string) => {
    setLists((l) => ({ ...l, [id]: { status: 'loading', cards: l[id]?.cards ?? [], raw: l[id]?.raw ?? {} } }));
    src.current.models(id).then(
      (ms) => {
        const raw: Record<string, PickerModel> = {};
        for (const m of ms ?? []) if (m?.id) raw[m.id] = m;
        setLists((l) => ({ ...l, [id]: { status: 'ready', cards: describeModels(id, ms ?? []), raw } }));
      },
      (e) => setLists((l) => ({ ...l, [id]: { status: 'error', cards: [], raw: {}, error: String((e as Error)?.message ?? e).slice(0, 160) } })),
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setRecent(readRecent(role));
    setFavs(readFavs());
    (async () => {
      let all: PickerRoute[] = [];
      try {
        all = byMaker(await src.current.list());
        setShown(src.current.shown?.() ?? null);
      } catch {
        all = [];
      }
      if (!alive) return;
      const wanted = only ? all.filter((r) => only.includes(r.id)) : all;
      setRouteList(wanted);
      const known: Record<string, PickerHealth | null | 'checking'> = {};
      const probe: string[] = [];
      for (const r of wanted) {
        const c = src.current.cachedHealth?.(r.id) ?? null;
        known[r.id] = c;
        if (!c && src.current.health) probe.push(r.id);
      }
      setHealth(known);
      for (const r of wanted) {
        const h = known[r.id];
                                                                                                  
        if (h === null && !src.current.health) loadModels(r.id);
        else if (h && typeof h === 'object' && h.ok) loadModels(r.id);
        else if (r.id === value?.provider) loadModels(r.id);
      }
                                                                                 
      for (let i = 0; i < probe.length && alive; i += 3) {
        const batch = probe.slice(i, i + 3);
        setHealth((h) => ({ ...h, ...Object.fromEntries(batch.map((id) => [id, 'checking' as const])) }));
        await Promise.all(
          batch.map(async (id) => {
            let h: PickerHealth | null = null;
            try {
              h = (await src.current.health!(id)) ?? null;
            } catch (e) {
              h = { ok: false, state: 'error', detail: String((e as Error)?.message ?? e) };
            }
            if (!alive) return;
            setHealth((m) => ({ ...m, [id]: h }));
            if (h?.ok && id !== value?.provider) loadModels(id);
          }),
        );
      }
    })();
    return () => {
      alive = false;
    };
                                                             
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

                                                                                                   
  const sections = useMemo<Section[]>(() => {
    const q = query.trim();
    const out: Section[] = [];
    const byId = new Map(routeList.map((r) => [r.id, r]));
    const cardFor = (route: string, id: string): ModelCard => lists[route]?.cards.find((c) => c.id === id) ?? describeModel(route, id, lists[route]?.raw[id]);

    const canAnswer = (id: string) => {
      const h = health[id];
      if (h === 'checking') return id === value?.provider;
      if (h === null || h === undefined) return true;                               
      return h.ok || id === value?.provider;
    };

                                                                                                 
                                                                                   
    if (!q && favs.length) {
      const items: Item[] = [];
      for (const k of favs) {
        const [route, ...rest] = k.split('|');
        const id = rest.join('|');
        if (!byId.get(route) || !canAnswer(route) || !id) continue;
        items.push({ kind: 'model', key: `fav:${k}`, route, card: cardFor(route, id), fav: true });
      }
      if (items.length) out.push({ key: 'favs', title: 'Favourites', items });
    }

    if (!q && recent.length) {
      const items: Item[] = [];
      for (const k of recent) {
        if (k === valueKey || favs.includes(k)) continue;
        const [route, ...rest] = k.split('|');
        const id = rest.join('|');
        const r = byId.get(route);
        if (!r || !canAnswer(route)) continue;
        items.push({ kind: 'model', key: `recent:${k}`, route, card: cardFor(route, id), recent: true });
        if (items.length >= 3) break;
      }
      if (items.length) out.push({ key: 'recent', title: 'Recent', items });
    }

    const offline: Item[] = [];
    for (const r of routeList) {
      const h = health[r.id];
      const rw = routeWords(r.id, r.label);
      if (!canAnswer(r.id)) {
        if (!q && h && typeof h === 'object') offline.push({ kind: 'connect', key: `connect:${r.id}`, route: r.id, why: stateWord(h) });
        continue;
      }
      const st = lists[r.id];
      let cards = st?.cards ?? [];
                                                                                                 
      if (value?.provider === r.id && value.model && !cards.some((c) => c.id === value.model)) cards = [cardFor(r.id, value.model), ...cards];
      const items: Item[] = [];
      if (q) {
        for (const c of cards) if (matches(haystack(c, r), q)) items.push({ kind: 'model', key: `${r.id}|${c.id}`, route: r.id, card: c });
        const typed = q.replace(/\s+/g, '');
        if (TYPED_ID_ROUTES.has(r.id) && typed.length > 1 && !cards.some((c) => c.id === typed) && (h === null || h === undefined || (typeof h === 'object' && h.ok))) {
          items.push({ kind: 'custom', key: `custom:${r.id}`, route: r.id, id: typed });
        }
        if (!items.length) continue;
      } else {
                                                                                                   
                                                                                               
                                                                                                     
        const chosenHere = (c: ModelCard) => value?.provider === r.id && value.model === c.id;
                                                                                                   
                                                                                                   
                                                                                   
        const firstParty = makerOf(r.id) === 'claude' || makerOf(r.id) === 'openai';
        const leads = (c: ModelCard) => chosenHere(c) || (firstParty ? isShownOn(r.id, c.id, shown) : pickerKey(c.id) ? isShown(c.id, shown) : !c.older);
        const current = cards.filter(leads);
        const older = cards.filter((c) => !leads(c));
        for (const c of current) items.push({ kind: 'model', key: `${r.id}|${c.id}`, route: r.id, card: c });
        if (older.length) {
          const isOpen = !!olderOpen[r.id];
          items.push({ kind: 'older', key: `older:${r.id}`, route: r.id, count: older.length, open: isOpen });
          if (isOpen) for (const c of older) items.push({ kind: 'model', key: `${r.id}|${c.id}`, route: r.id, card: c });
        }
      }
      out.push({
        key: r.id,
        route: r.id,
        title: rw.name,
        sub: rw.how,
        tag: BILLING_TAG[rw.billing],
        status: h === 'checking' ? 'checking' : h && typeof h === 'object' ? (h.ok ? 'ok' : 'bad') : undefined,
        items,
        loading: !q && (!st || st.status === 'loading') && items.length === 0,
        error: st?.status === 'error' ? st.error : undefined,
      });
    }
                                                                                       
                                                                                                
    if (offline.length > 2 && !olderOpen[OFFLINE]) out.push({ key: 'offline', title: 'Not connected', items: [{ kind: 'older', key: 'older:offline', route: OFFLINE, count: offline.length, open: false, noun: 'route' }] });
    else if (offline.length) out.push({ key: 'offline', title: 'Not connected', items: offline.length > 2 ? [...offline, { kind: 'older', key: 'older:offline', route: OFFLINE, count: offline.length, open: true, noun: 'route' }] : offline });
    return out;
  }, [query, routeList, lists, health, recent, favs, olderOpen, shown, value?.provider, value?.model, valueKey]);

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

                                                                                                
                                                                                  
  const touched = useRef(false);
  const selectedIndex = flat.findIndex((it) => it.kind === 'model' && !it.recent && !it.fav && `${it.route}|${it.card.id}` === valueKey);
  useLayoutEffect(() => {
    if (!open) {
      touched.current = false;
      return;
    }
    if (query) {
      setActive(0);
      return;
    }
    if (!touched.current) setActive(selectedIndex >= 0 ? selectedIndex : 0);
  }, [open, query, selectedIndex]);
                                                                                                 
                                                                                         
  const active = Math.max(0, Math.min(activeRaw, flat.length - 1));
  const moveTo = (i: number) => {
    touched.current = true;
    setActive(i);
  };

                                                                                               
                                                       
  useEffect(() => {
    const box = listRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!box || !el) return;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
                                                                                              
                                                                                
    if (!touched.current) box.scrollTop = Math.max(0, top - box.clientHeight / 2 + el.offsetHeight / 2);
    else if (top < box.scrollTop + 28) box.scrollTop = Math.max(0, top - 28);
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 4;
  }, [active, open, flat.length]);

                        
                                                                                           
                                                                                     
  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery('');
    if (searchRef.current) searchRef.current.value = '';
    if (refocus) requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
  }, [disabled]);

                                                                                           
                                                                                                 
                                                            
  const menuRef = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  useEffect(() => {
    if (open) openedAt.current = performance.now();
  }, [open]);
  useEffect(() => {
    if (!open || layout !== 'inline' || performance.now() - openedAt.current > 1000) return;
    const id = requestAnimationFrame(() => menuRef.current && revealInScroller(menuRef.current));
    return () => cancelAnimationFrame(id);
  }, [open, layout, flat.length, effortList.length]);

                                                                                                
                                                                                               
                                                                                               
                                                                                               
                                                                                                 
                                                                                                
                                          
  useFloating(open && layout === 'popover', triggerRef, menuRef, {
    prefer: side,
    width: menuWidth === 'anchor' ? 'anchor' : menuWidth,
    listRef,
    listMax: maxHeight,
    minList: 140,
    onScrollAway: () => close(false),
  });

                                                                                                
                                                                              
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open, close]);

                  
  const choose = useCallback(
    async (route: string, model: string) => {
                                                                                                 
                                                                                    
      let list: PickerEffort[] = [];
      let def: PickerEffort | undefined;
      try {
        const r = await src.current.efforts(route, model);
        list = sortEfforts(r?.list ?? []);
        def = r?.def as PickerEffort | undefined;
      } catch {}
      const keep = value?.effort && list.includes(value.effort) ? value.effort : null;
      setEfforts({ key: `${route}|${model}`, list, def });
      writeRecent(role, `${route}|${model}`);
                                                                                             
                                                                                     
      if (list.length) focusEffortFor.current = `${route}|${model}`;
      await onChangeRef.current({ provider: route, model, effort: keep });
      if (!list.length) close();
    },
    [close, role, value?.effort],
  );
  const focusEffortFor = useRef('');
  useEffect(() => {
    if (!open || !focusEffortFor.current || focusEffortFor.current !== valueKey || !effortList.length) return;
    focusEffortFor.current = '';
    effortRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [open, valueKey, effortList.length, effortNow]);

  const pickEffort = useCallback(
    async (e: PickerEffort) => {
      if (!value?.provider || !value.model) return;
      await onChangeRef.current({ provider: value.provider, model: value.model, effort: e });
    },
    [value?.provider, value?.model],
  );

  const activate = useCallback(
    (it: Item | undefined) => {
      if (!it) return;
      if (it.kind === 'model') void choose(it.route, it.card.id);
      else if (it.kind === 'custom') void choose(it.route, it.id);
      else if (it.kind === 'older') setOlderOpen((o) => ({ ...o, [it.route]: !o[it.route] }));
      else if (it.kind === 'connect') {
        close(false);
        onManage?.(it.route);
      }
    },
    [choose, close, onManage],
  );

                                                                                               
                                                                                      
  const keepKey = useRef('');
  const toggleFav = (it: Item | undefined) => {
    if (!it || it.kind !== 'model') return;
    const k = `${it.route}|${it.card.id}`;
    const next = favs.includes(k) ? favs.filter((x) => x !== k) : [k, ...favs].slice(0, FAV_MAX);
    writeFavs(next);
    keepKey.current = it.key;
    setFavs(next);
  };
  useLayoutEffect(() => {
    if (!keepKey.current) return;
    const i = flat.findIndex((x) => x.key === keepKey.current);
    keepKey.current = '';
    if (i >= 0) moveTo(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat]);

                  
  const step = (from: number, dir: 1 | -1, n = 1) => {
    if (!flat.length) return 0;
    let i = from;
    for (let k = 0; k < n; k++) i = Math.min(flat.length - 1, Math.max(0, i + dir));
    return i;
  };

  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveTo(step(active, 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        moveTo(step(active, -1));
        return;
      case 'PageDown':
        e.preventDefault();
        moveTo(step(active, 1, 6));
        return;
      case 'PageUp':
        e.preventDefault();
        moveTo(step(active, -1, 6));
        return;
      case 'Enter':
        e.preventDefault();
        activate(flat[active]);
        return;
      case 'd':
      case 'D':
                                                                                           
                                                                   
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          toggleFav(flat[active]);
        }
        return;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        if (searchRef.current?.value) {
          searchRef.current.value = '';
          setQuery('');
        } else close();
        return;
      case 'Tab':
        if (!e.shiftKey && effortList.length) {
          e.preventDefault();
          effortRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
        } else close(false);
        return;
    }
  };

  const onEffortKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const i = effortNow ? effortList.indexOf(effortNow) : -1;
    const move = (to: number) => {
      const next = effortList[Math.min(effortList.length - 1, Math.max(0, to))];
      if (!next) return;
      void pickEffort(next);
      requestAnimationFrame(() => effortRef.current?.querySelector<HTMLElement>(`[data-effort="${next}"]`)?.focus({ preventScroll: true }));
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      move(i + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(i - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      move(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      move(effortList.length - 1);
    } else if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      searchRef.current?.focus({ preventScroll: true });
    }
  };

  const onTriggerKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };

                               
  const chosen = value?.provider && value.model ? describeModel(value.provider, value.model, lists[value.provider]?.raw[value.model]) : null;
  const chosenRoute = value?.provider ? routeWords(value.provider, routeList.find((r) => r.id === value.provider)?.label) : null;
  const effortText = effortList.length && effortNow ? effortWord(effortNow) : '';
  const activeItem = flat[active];
  const activeId = activeItem ? `${uid}-o${active}` : undefined;

  const copyId = async () => {
    if (!value?.model) return;
    try {
      await navigator.clipboard.writeText(value.model);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {}
  };

  const triggerEl =
    trigger === 'field' ? (
      <button
        ref={triggerRef}
        type="button"
        className={cx('mp-field', open && 'mp-field-open')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label ? `${label}: ${chosen ? `${chosen.name}, ${chosenRoute?.name}${effortText ? `, ${effortText} effort` : ''}` : placeholder}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onTriggerKey}
        title={value?.model ? `${value.provider} / ${value.model}` : undefined}
      >
        {value?.provider ? <ProviderLogo id={value.provider} size={16} className="text-ink-2" /> : role === 'fast' || role === 'voice' || role === 'draw' ? <CornerDownRight size={16} className="text-ink-3 flex-none" aria-hidden /> : <CircleDashed size={16} className="text-ink-3 flex-none" aria-hidden />}
        <span className="mp-field-text">
          <span className={cx('mp-field-name', !chosen && 'text-ink-2')}>{chosen ? chosen.name : placeholder}</span>
          <span className="mp-field-sub">{chosen ? [chosenRoute?.name, effortText && `${effortText} effort`].filter(Boolean).join(' · ') : (emptyHint ?? '')}</span>
        </span>
        <ChevronDown size={15} className={cx('mp-chev', open && 'mp-chev-open')} aria-hidden />
      </button>
    ) : (
      <button
        ref={triggerRef}
        type="button"
        className={cx('mp-pill', open && 'mp-pill-open')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${label ?? 'Model'}: ${chosen ? `${chosen.name}${effortText ? `, ${effortText} effort` : ''}` : placeholder}`}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onTriggerKey}
        title={value?.model ? `${chosenRoute?.name ?? value.provider}: ${value.model}` : undefined}
      >
        <ProviderLogo id={value?.provider ?? ''} size={13} className="text-ink-2" />
        <span className="mp-pill-name">{chosen ? chosen.name : placeholder}</span>
        {effortText && <span className="mp-pill-effort">{effortText}</span>}
        <ChevronDown size={13} className={cx('mp-chev', open && 'mp-chev-open')} aria-hidden />
      </button>
    );

  const menu = open && (
    <div
      ref={menuRef}
      className={cx('mp-menu', layout === 'popover' ? 'mp-pop' : 'mp-inline', layout === 'inline' && side === 'up' && 'mp-inline-up')}
    >
      <div className="mp-search">
        <Search size={14} className="mp-search-icon" aria-hidden />
        <input
          ref={searchRef}
          name={`${uid}-q`}
          autoComplete="off"
          spellCheck={false}
          className="mp-search-input"
          placeholder="Search models, makers or speed"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-label="Search models"
                                                                                                
                                                                                                
          defaultValue=""
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          onKeyDown={onSearchKey}
        />
      </div>

      <div ref={listRef} id={listId} role="listbox" aria-label={label ?? 'Models'} className="mp-list" style={layout === 'popover' ? undefined : { maxHeight }}>
        {sections.length === 0 && (
          <div className="mp-empty">{routeList.length ? (query ? 'Nothing matches. Try a maker, a model, or a word like quick or free.' : 'Checking your models') : 'Loading'}</div>
        )}
        {sections.map((s) => (
          <div key={s.key} role="group" aria-labelledby={`${uid}-g-${s.key}`} className="mp-group">
            <div id={`${uid}-g-${s.key}`} className="mp-group-head" title={s.sub}>
              {s.route && <ProviderLogo id={s.route} size={13} className="text-ink-3" />}
              <span className="mp-group-title">{s.title}</span>
              {s.status === 'checking' && <span className="mp-group-note">checking</span>}
              {s.status === 'bad' && <span className="mp-group-note mp-group-bad">not answering</span>}
              <span className="flex-1" />
              {s.tag && <span className="mp-group-tag">{s.tag}</span>}
            </div>
            {s.loading && (
              <div className="mp-loading" aria-hidden>
                <span className="skeleton mp-skel" />
                <span className="skeleton mp-skel mp-skel-short" />
              </div>
            )}
            {s.error && <div className="mp-empty mp-error">{s.error}</div>}
            {s.items.map((it) => {
              const index = flat.indexOf(it);
              const isActive = index === active;
              if (it.kind === 'older')
                return (
                  <div key={it.key} id={`${uid}-o${index}`} data-index={index} role="option" aria-selected={false} aria-expanded={it.open} className={cx('mp-more', isActive && 'mp-active')} onMouseMove={() => !isActive && moveTo(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => activate(it)}>
                    <ChevronRight size={13} className={cx('mp-more-chev', it.open && 'mp-more-chev-open')} aria-hidden />
                    {it.open ? 'Show fewer' : it.noun === 'route' ? `${it.count} routes to set up` : `${it.count} more model${it.count === 1 ? '' : 's'}`}
                  </div>
                );
              if (it.kind === 'connect')
                return (
                  <div key={it.key} id={`${uid}-o${index}`} data-index={index} role="option" aria-selected={false} aria-disabled={!onManage || undefined} className={cx('mp-row mp-row-off', isActive && 'mp-active')} onMouseMove={() => !isActive && moveTo(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => activate(it)}>
                    <ProviderLogo id={it.route} size={14} className="text-ink-3 mp-row-lead" />
                    <span className="mp-row-main">
                      <span className="mp-row-name">{routeWords(it.route, routeList.find((r) => r.id === it.route)?.label).name}</span>
                      <span className="mp-row-blurb">{it.why}{onManage ? '. Set it up in Models.' : '.'}</span>
                    </span>
                  </div>
                );
              if (it.kind === 'custom')
                return (
                  <div key={it.key} id={`${uid}-o${index}`} data-index={index} role="option" aria-selected={false} className={cx('mp-row', isActive && 'mp-active')} onMouseMove={() => !isActive && moveTo(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => activate(it)}>
                    <span className="mp-row-lead mp-check" aria-hidden />
                    <span className="mp-row-main">
                      <span className="mp-row-name">
                        Use <span className="t-mono">{it.id}</span>
                      </span>
                      <span className="mp-row-blurb">The exact id, on {routeWords(it.route).name}. For a model the list does not show.</span>
                    </span>
                  </div>
                );
              const selected = !it.recent && !it.fav && `${it.route}|${it.card.id}` === valueKey;
              const starred = favs.includes(`${it.route}|${it.card.id}`);
              const rw = routeWords(it.route, routeList.find((r) => r.id === it.route)?.label);
              const c = it.card;
              return (
                <div
                  key={it.key}
                  id={`${uid}-o${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={selected}
                  className={cx('mp-row', isActive && 'mp-active', selected && 'mp-selected')}
                  title={`${c.name} on ${rw.name}\n${c.id}${c.price && rw.billing === 'key' ? `\n${priceWords(c.price)}` : ''}`}
                  onMouseMove={() => !isActive && moveTo(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activate(it)}
                >
                  <span className="mp-row-lead mp-check">{selected && <Check size={14} />}</span>
                  <span className="mp-row-main">
                    <span className="mp-row-name">
                      {c.name}
                      {(it.recent || it.fav) && <span className="mp-row-route"> · {rw.name}</span>}
                      {c.vision === false && <span className="mp-chip mp-chip-warn">no screen</span>}
                      {c.free && rw.billing !== 'local' && rw.billing !== 'free' && <span className="mp-chip">free</span>}
                    </span>
                    {c.blurb && <span className="mp-row-blurb">{c.blurb}</span>}
                  </span>
                  <span className="mp-row-meta">
                    {c.speed && <span className="mp-speed">{SPEED_WORD[c.speed]}</span>}
                    {rw.billing === 'key' && c.price ? (
                      <span className="mp-price tnum">
                        ${c.price.input < 1 ? c.price.input.toFixed(2) : c.price.input} / ${c.price.output < 1 ? c.price.output.toFixed(2) : c.price.output}
                      </span>
                    ) : c.cost && rw.billing === 'plan' ? (
                      <CostMarks n={c.cost} billing={rw.billing} />
                    ) : null}
                  </span>
                  {                                                                         
                                                                            }
                  <button
                    type="button"
                    tabIndex={-1}
                    className={cx('mp-fav', starred && 'mp-fav-on')}
                    aria-pressed={starred}
                    aria-label={starred ? `Remove ${c.name} from favourites` : `Add ${c.name} to favourites`}
                    title={starred ? 'Remove from favourites (Ctrl+D)' : 'Add to favourites (Ctrl+D)'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFav(it);
                    }}
                  >
                    <Star size={13} fill={starred ? 'currentColor' : 'none'} aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mp-foot">
        {chosen && effortList.length > 0 ? (
          <div className="mp-effort">
            <div className="mp-effort-head">
              <span id={`${uid}-eff`} className="mp-effort-label" title={EFFORT_HELP}>
                Effort for {chosen.name}
              </span>
              <button type="button" className="btn btn-sm btn-ghost mp-done" onClick={() => close()}>
                Done
              </button>
            </div>
            <div ref={effortRef} role="radiogroup" aria-labelledby={`${uid}-eff`} className="tabs mp-effort-tabs" onKeyDown={onEffortKey}>
              {effortList.map((e) => {
                const on = e === effortNow;
                return (
                  <button key={e} type="button" role="radio" aria-checked={on} data-effort={e} tabIndex={on ? 0 : -1} className="tab" onClick={() => void pickEffort(e)}>
                    {effortWord(e)}
                  </button>
                );
              })}
            </div>
            <p className="mp-effort-help">
              {EFFORT_HELP}
              {efforts?.def && effortList.includes(efforts.def) ? ` ${effortWord(efforts.def)} unless you choose.` : ''}
            </p>
          </div>
        ) : null}
        <div className="mp-foot-row">
          {onManage && (
            <button type="button" className="mp-link" onClick={() => (close(false), onManage())}>
              <Settings2 size={12} aria-hidden />
              Connect more models
            </button>
          )}
          <span className="flex-1" />
          {value?.model && (
            <button type="button" className="mp-link mp-id" onClick={copyId} title="Copy the exact model id">
              <Copy size={12} aria-hidden />
              <span className="t-mono truncate">{copied ? 'Copied' : value.model}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div ref={root} className={cx('mp', trigger === 'field' ? 'mp-block' : 'mp-inline-block', layout === 'popover' && 'mp-anchor', className)} data-open={open || undefined}>
      {layout === 'inline' && side === 'up' && menu}
      {triggerEl}
      {(layout === 'popover' || side === 'down') && menu}
    </div>
  );
}

                                                                                      
export function choiceWords(value: ModelChoice | null, effortList?: string[]): string {
  if (!value?.provider || !value.model) return '';
  const card = describeModel(value.provider, value.model);
  const rw = routeWords(value.provider);
  const e = value.effort && (!effortList || effortList.includes(value.effort)) ? `, ${effortWord(value.effort)} effort` : '';
  return `${card.name} on ${rw.name}${e}`;
}

export type { ModelCard };
