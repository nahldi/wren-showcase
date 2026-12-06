                                                 
  
                                                                                       
                                                                                          
                                                                                          
                                                                               
import { clearNetAudit, http, isLoopback, isLocalOnly, netAudit, LocalOnlyBlocked } from './net';
import { CATALOG, makeProvider } from '../providers/registry';
import * as store from './store';
import * as voices from './voices';

export type ProofLine = { label: string; ok: boolean; detail: string };
export type Proof = {
  on: boolean;
  passed: boolean;
  lines: ProofLine[];
                                                                 
  attempted: number;
  blocked: number;
};

const CANARIES = [
  'https://api.anthropic.com/v1/models',
  'https://generativelanguage.googleapis.com/v1beta/models',
  'https://api.openai.com/v1/models',
  'https://api.groq.com/openai/v1/models',
  'https://openrouter.ai/api/v1/models',
  'https://huggingface.co/api/models',
];

                                                                                       
export async function proof(): Promise<Proof> {
  const on = isLocalOnly();
  const lines: ProofLine[] = [];

  lines.push({
    label: 'Mode',
    ok: on,
    detail: on ? 'Local-only is on.' : 'Local-only is off, so cloud routes are allowed.',
  });

                                                                        
  let allBlocked = true;
  for (const url of CANARIES) {
    try {
      await http({ url, method: 'GET', timeout_ms: 1500 });
      allBlocked = false;
      lines.push({ label: host(url), ok: !on, detail: on ? 'A request went out. This is a bug.' : 'Reachable (local-only is off).' });
    } catch (e) {
      if (e instanceof LocalOnlyBlocked) {
        lines.push({ label: host(url), ok: true, detail: 'Refused by the guard before any bytes were sent.' });
      } else {
        allBlocked = allBlocked && true;
        lines.push({ label: host(url), ok: !on, detail: on ? `Not sent (${short(e)}).` : `Tried and failed: ${short(e)}.` });
      }
    }
  }

                                                                       
  lines.push({
    label: '127.0.0.1',
    ok: isLoopback('http://127.0.0.1:11434/api/tags'),
    detail: 'Loopback is always allowed, so local model servers keep working.',
  });

                                                                                 
  const chat = store.read<any>('models.chat', {});
  const chatDef = CATALOG.find((d) => d.id === chat?.provider);
  lines.push({
    label: 'Chat model',
    ok: !on || !chatDef || !!chatDef.local,
    detail: chatDef ? `${chatDef.label}${chatDef.local ? ' runs on this PC.' : ' is a cloud route.'}` : 'No chat route chosen yet.',
  });

                                                                                              
                                                                                              
                                                              
  for (const d of CATALOG.filter((x) => x.auth === 'web-session')) {
    let refused = false;
    let detail = '';
    try {
      const prov = makeProvider(d.id);
      const h = await prov?.health();
      refused = h?.state === 'blocked-local-only';
      detail = h?.detail ?? '';
    } catch (e) {
      refused = true;
      detail = short(e);
    }
    lines.push({
      label: d.label,
      ok: on ? refused : true,
      detail: on
        ? refused
          ? 'Refused by name, because its traffic leaves from a browser window rather than through the guard.'
          : `This route is still available, and the guard cannot see its traffic. This is a bug. ${detail}`
        : 'Available. It answers over the internet through your own browser session.',
    });
  }

  const stt = on ? 'whisper-local' : store.read('voice.stt', 'whisper-local');
  lines.push({
    label: 'Speech to text',
    ok: !on || stt === 'whisper-local',
    detail: stt === 'whisper-local' ? 'Whisper runs here, on the GPU when WebGPU is available.' : `Cloud recognition (${stt}).`,
  });

  const voiceId = store.read('voice.voice', '');
  const { engine } = voices.parseVoice(voiceId);
  const voiceLocal = engine === 'kokoro' || engine === 'system';
  lines.push({
    label: 'Voice',
    ok: !on || voiceLocal,
    detail: voiceLocal ? `${engine === 'kokoro' ? 'The local neural voice' : 'A Windows voice'} speaks without the network.` : `${engine} is a cloud voice.`,
  });

  const audit = netAudit();
  const outbound = audit.attempts.filter((a) => !a.loopback);
  const leaked = outbound.filter((a) => a.allowed);
  lines.push({
    label: 'Since this was last cleared',
    ok: !on || leaked.length === 0,
    detail: on
      ? `${outbound.length} outbound attempt${outbound.length === 1 ? '' : 's'}, ${audit.blocked} refused, ${leaked.length} allowed.`
      : `${outbound.length} outbound call${outbound.length === 1 ? '' : 's'} made.`,
  });

  const passed = on ? allBlocked && lines.every((l) => l.ok) : lines.every((l) => l.ok || !on);
  return { on, passed, lines, attempted: outbound.length, blocked: audit.blocked };
}

                                                                           
export async function willChange(): Promise<string[]> {
  const out: string[] = [];
  const chat = store.read<any>('models.chat', {});
  const def = CATALOG.find((d) => d.id === chat?.provider);
  if (def && !def.local) out.push(`Your chat model (${def.label}) will be swapped for a local one.`);
  const stt = store.read('voice.stt', 'whisper-local');
  if (stt !== 'whisper-local') out.push('Speech recognition will switch to local Whisper.');
  const { engine } = voices.parseVoice(store.read('voice.voice', ''));
  if (engine === 'openai' || engine === 'gemini') out.push('Your voice will switch to the local one.');
  const local = CATALOG.filter((d) => d.local);
  out.push(`Local routes available: ${local.map((d) => d.label).join(', ')}.`);
  return out;
}

export { clearNetAudit, netAudit };

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function short(e: unknown) {
  return String((e as any)?.message ?? e).slice(0, 80);
}
