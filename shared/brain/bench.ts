                                                                                                                                                                                                                                                                                                                        














import { ipc, type Shot, type SmartContext } from '../ipc';
import { DirectiveStream, type Directive } from './directives';
import { buildRefs, type RefItem } from './prompt';
import { pointToPhysical, refToPhysical } from './coords';
import { makeProvider, defById } from '../providers/registry';
import type { Effort } from '../providers/types';

export type RouteScore = {
  id: string;
  label: string;
  model: string;
                                                                     
  firstTokenMs?: number;
  totalMs: number;
                                                                                                 
  pointed: boolean;
                                                                
  hit?: boolean;
                                                                              
  offBy?: number;
                                                                        
  target?: string;
  error?: string;
};

                                                                                                
const SLACK = 8;

   
                                  
  
                                                                                         
                                                                                              
                                                                  
   
function chooseTarget(refs: RefItem[], shot: Shot): RefItem | null {
  const cx = shot.width / 2;
  const cy = shot.height / 2;
  const named = refs.filter((r) => r.kind !== 'text' && (r.label ?? '').trim().length >= 3 && r.w > 8 && r.h > 8);
  if (!named.length) return null;
  return named.sort((a, b) => Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) - Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy))[0];
}

function refsBlock(refs: RefItem[]): string {
  return refs
    .slice(0, 120)
    .map((r) => `${r.id}. ${r.kind} "${(r.label ?? '').slice(0, 70)}" at ${r.x},${r.y} ${r.w}x${r.h}`)
    .join('\n');
}

   
                                                       
  
                                                                                                  
                                                                                           
   
export async function measureRoute(id: string, model?: string, effort?: Effort, opts?: { blind?: boolean }): Promise<RouteScore> {
  const def = defById(id);
  const label = def?.label ?? id;
  const prov = makeProvider(id);
  const t0 = performance.now();
  if (!prov || !def) return { id, label, model: model ?? '', totalMs: 0, pointed: false, error: 'No such route.' };

  const chosen = model || def.defaultModel || def.suggested[0]?.id || '';
  if (!chosen) return { id, label, model: '', totalMs: 0, pointed: false, error: 'No model to ask for.' };

  const [shots, smart] = await Promise.all([
    ipc.captureNow(false, 1600).catch(() => [] as Shot[]),
    ipc.smartContext().catch(() => null as SmartContext),
  ]);
  if (!shots.length) return { id, label, model: chosen, totalMs: 0, pointed: false, error: 'No screenshot to measure against.' };

  const coords = def.coords ?? 'pixels';
  const refs = buildRefs(shots, smart, coords, { cursor: smart?.cursor ?? null });
  const shotIdx = Math.max(0, shots.findIndex((sh: Shot) => sh.monitor.id === smart?.monitor?.id));
  const shot = shots[shotIdx];
  const target = chooseTarget(refs, shot);
  if (!target || !smart) return { id, label, model: chosen, totalMs: 0, pointed: false, error: 'Nothing nameable on screen to point at.' };

  const system = [
    'You point at things on a Windows screen. Answer with one directive and nothing else.',
    coords === 'norm1000'
      ? 'Coordinates are normalized: x and y each run from 0 to 1000 across the screenshot.'
      : 'Coordinates are pixels in the screenshot image, origin top-left.',
    'Write exactly [POINT:x,y:label] and no other words.',
                                                                                                                                           


    ...(opts?.blind ? [] : ['', 'Numbered items found on the screen:', refsBlock(refs)]),
  ].join('\n');

  const dirs: Directive[] = [];
  const ds = new DirectiveStream((s) => {
    if (s.type === 'dir') dirs.push(s.dir);
  });
  let firstTokenMs: number | undefined;
  const asked = performance.now();
  try {
    await prov.stream(
      {
        model: chosen,
        system,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', data: shot.jpeg_b64, mime: 'image/jpeg' },
              { type: 'text', text: `Point at the ${target.kind} labelled "${target.label}".` },
            ],
          },
        ],
        effort: effort ?? def.defaultEffort,
        maxTokens: 120,
      },
      (chunk: string) => {
        firstTokenMs ??= Math.round(performance.now() - asked);
        ds.push(chunk);
      },
    );
  } catch (e: any) {
    return { id, label, model: chosen, totalMs: Math.round(performance.now() - t0), pointed: false, target: target.label, error: String(e?.message ?? e).slice(0, 160) };
  }
  ds.end();

  const totalMs = Math.round(performance.now() - t0);
  const point = dirs.find((d) => d.type === 'point' || d.type === 'box') as Extract<Directive, { type: 'point' | 'box' }> | undefined;
  if (!point) return { id, label, model: chosen, firstTokenMs, totalMs, pointed: false, target: target.label };

                                                                                                 
                       
  const want = refToPhysical(target.id, refs, shots, coords);
  const t = point.target as any;
  const got =
    t.kind === 'ref'
      ? refToPhysical(t.ref, refs, shots, coords)
      : t.kind === 'rect'
        ? refToPhysical('', [], shots, coords)                                                    
        : null;
  const at = got
    ? { x: got.x + got.w / 2, y: got.y + got.h / 2 }
    : t.kind === 'xy'
      ? pointToPhysical(t.x, t.y, shots[Math.max(0, (t.screen ?? shotIdx + 1) - 1)] ?? shot, coords)
      : null;
  if (!want || !at) return { id, label, model: chosen, firstTokenMs, totalMs, pointed: true, target: target.label, error: 'The point could not be placed.' };

  const hit = at.x >= want.x - SLACK && at.x <= want.x + want.w + SLACK && at.y >= want.y - SLACK && at.y <= want.y + want.h + SLACK;
  const offBy = Math.round(Math.hypot(at.x - (want.x + want.w / 2), at.y - (want.y + want.h / 2)));
  return { id, label, model: chosen, firstTokenMs, totalMs, pointed: true, hit, offBy, target: target.label };
}

                                                                                                                                 





export async function compareRoutes(ids: string[], opts?: { blind?: boolean }): Promise<RouteScore[]> {
  const out: RouteScore[] = [];
  for (const id of ids) out.push(await measureRoute(id, undefined, undefined, opts));
  return out;
}

                                                        
export function scoreLine(s: RouteScore): string {
  if (s.error) return `${s.label}: ${s.error}`;
  const first = s.firstTokenMs == null ? 'no first token' : `first token ${s.firstTokenMs} ms`;
  if (!s.pointed) return `${s.label} (${s.model}): ${first}, total ${s.totalMs} ms, wrote no point`;
  return `${s.label} (${s.model}): ${first}, total ${s.totalMs} ms, point ${s.hit ? 'hit' : 'missed'} "${s.target}" by ${s.offBy} px`;
}
