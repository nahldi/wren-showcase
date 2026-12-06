                                                                                                                                                                                                                                                                                                                                         















import { ipc, spawn, http } from '../ipc';
import { jsonFile, newId, line } from './store';

export type ConnectorKind = 'command' | 'url';

export type ToolBrief = { name: string; description?: string };

export type CheckResult = {
  ok: boolean;
  at: number;
  ms: number;
                                                                            
  server?: string;
  tools: ToolBrief[];
  detail: string;
                                                            
  fix?: string;
};

export type Connector = {
  id: string;
  name: string;
  kind: ConnectorKind;
                     
  command?: string;
  args?: string[];
                                                                                               
                                                         
  env?: Record<string, string>;
                                                                                                 
                                                                               
  inheritEnv?: string[];
                 
  url?: string;
                                                                                          
                                         
  headers?: Record<string, string>;
  enabled: boolean;
  createdAt: number;
  lastCheck?: CheckResult;
};

type Data = { v: 1; items: Connector[] };

const file = jsonFile<Data>('features/connectors.json', () => ({ v: 1, items: [] }));

                                                                         
const CHECK_MS = 20_000;
const PROTOCOL = '2025-06-18';

export async function list(): Promise<Connector[]> {
  return (await file.read()).items;
}

export async function get(id: string): Promise<Connector | undefined> {
  return (await list()).find((c) => c.id === id);
}

export type NewConnector = Omit<Connector, 'id' | 'createdAt' | 'enabled' | 'lastCheck'> & { enabled?: boolean };

export async function add(input: NewConnector): Promise<Connector> {
  const c: Connector = {
    ...clean(input),
    id: newId('c'),
    createdAt: Date.now(),
    enabled: input.enabled ?? true,
  };
  await file.update((d) => ({ ...d, items: [...d.items, c] }));
  return c;
}

export async function update(id: string, patch: Partial<Connector>): Promise<void> {
  await file.update((d) => ({ ...d, items: d.items.map((c) => (c.id === id ? { ...c, ...clean({ ...c, ...patch }) } : c)) }));
}

export async function remove(id: string): Promise<void> {
  const c = await get(id);
  await file.update((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));
                                                                                         
  for (const name of secretNames(c)) await ipc.secretSet(name, null).catch(() => {});
}

function clean<T extends Partial<Connector>>(c: T): T {
  const out: any = { ...c };
  out.name = line(c.name, 60) || 'Connector';
  if (c.kind === 'url') {
    out.url = line(c.url, 500);
    out.command = undefined;
    out.args = undefined;
    out.env = undefined;
  } else {
    out.command = line(c.command, 200);
    out.args = (c.args ?? []).map((a) => line(a, 300)).filter(Boolean).slice(0, 40);
    out.headers = undefined;
  }
  return out as T;
}

                                                                                                  
export function secretNames(c?: Connector): string[] {
  if (!c) return [];
  const found: string[] = [];
  for (const v of Object.values(c.headers ?? {})) {
    const m = /^\{\{secret:([^}]+)\}\}$/.exec(v ?? '');
    if (m) found.push(m[1]!);
  }
  return found;
}

                                                                                                
export function secretNameFor(id: string, key: string): string {
  return `connector_${id}_${key.replace(/[^A-Za-z0-9_]/g, '_')}`.slice(0, 80);
}

                                                                               

   
                                                                                    
  
                                                                                          
                                                                                               
                                                                  
   
export async function verify(id: string): Promise<CheckResult> {
  const c = await get(id);
  if (!c) return { ok: false, at: Date.now(), ms: 0, tools: [], detail: 'That connector is gone.' };
  const started = Date.now();
  let result: CheckResult;
  try {
    result = c.kind === 'url' ? await verifyUrl(c) : await verifyCommand(c);
  } catch (e: any) {
    result = { ok: false, at: Date.now(), ms: Date.now() - started, tools: [], detail: String(e?.message ?? e).slice(0, 300) };
  }
  result.ms = Date.now() - started;
  await update(id, { lastCheck: result });
  return result;
}

type Rpc = { jsonrpc: '2.0'; id?: number; method?: string; params?: unknown; result?: any; error?: { code: number; message: string } };

function req(id: number, method: string, params?: unknown): string {
  return `${JSON.stringify({ jsonrpc: '2.0', id, method, params: params ?? {} })}\n`;
}

const CLIENT = { name: 'Wren', version: '0.1.0' };

async function verifyCommand(c: Connector): Promise<CheckResult> {
  const now = () => Date.now();
  const at = now();
  if (!c.command) return { ok: false, at, ms: 0, tools: [], detail: 'This connector has no command to run.' };
  const placeholder = Object.entries(c.env ?? {}).find(([, v]) => /\{\{secret:/.test(v ?? ''));
  if (placeholder) {
    return {
      ok: false,
      at,
      ms: 0,
      tools: [],
      detail: `Wren will not put a stored key into a child process yet, so ${placeholder[0]} cannot be passed.`,
      fix: `Set ${placeholder[0]} as a Windows environment variable instead and clear the field here. A server Wren starts inherits your environment already.`,
    };
  }

  const pending = new Map<number, (r: Rpc) => void>();
  const stderr: string[] = [];
  const handle = spawn(c.command, c.args ?? [], {
    env: c.env,
    stdin: '',
    keepStdin: true,
    onOut: (raw) => {
      for (const part of raw.split('\n')) {
        const text = part.trim();
        if (!text || text[0] !== '{') continue;
        try {
          const msg = JSON.parse(text) as Rpc;
          if (typeof msg.id === 'number' && pending.has(msg.id)) {
            pending.get(msg.id)!(msg);
            pending.delete(msg.id);
          }
        } catch {
                                                                                           
        }
      }
    },
    onErr: (l) => {
      if (l.trim()) stripAndKeep(stderr, l);
    },
  });

  const deadline = now() + CHECK_MS;
  const ask = (id: number, method: string, params?: unknown) =>
    new Promise<Rpc>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} did not answer in time`));
      }, Math.max(1000, deadline - now()));
      pending.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      handle.write(req(id, method, params)).catch((e) => {
        clearTimeout(timer);
        pending.delete(id);
        reject(new Error(String(e)));
      });
    });

  try {
    const init = await ask(1, 'initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT });
    if (init.error) throw new Error(init.error.message);
    await handle.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`).catch(() => {});
    const tools = await ask(2, 'tools/list');
    if (tools.error) throw new Error(tools.error.message);
    return {
      ok: true,
      at: now(),
      ms: 0,
      server: serverName(init.result),
      tools: briefs(tools.result?.tools),
      detail: `${(tools.result?.tools ?? []).length} tools`,
    };
  } catch (e: any) {
    const why = String(e?.message ?? e);
    const missing = /was not found on PATH/i.test(why) || stderr.some((l) => /not recognized|cannot find/i.test(l));
    return {
      ok: false,
      at: now(),
      ms: 0,
      tools: [],
      detail: [why, ...stderr.slice(-3)].filter(Boolean).join(' ').slice(0, 300),
      fix: missing ? `Check that ${c.command} is installed and on your PATH.` : undefined,
    };
  } finally {
                                                                
    try {
      handle.kill();
    } catch {}
  }
}

function stripAndKeep(sink: string[], l: string) {
  sink.push(l.replace(/\s+/g, ' ').trim().slice(0, 200));
  if (sink.length > 10) sink.shift();
}

async function verifyUrl(c: Connector): Promise<CheckResult> {
  const at = Date.now();
  if (!/^https?:\/\//i.test(c.url ?? '')) {
    return { ok: false, at, ms: 0, tools: [], detail: 'The server URL has to start with https://.', fix: 'Paste the full URL, for example https://mcp.example.com/mcp' };
  }
  const base: [string, string][] = [
    ['content-type', 'application/json'],
    ['accept', 'application/json, text/event-stream'],
    ['mcp-protocol-version', PROTOCOL],
  ];
  const headers = () => [...base, ...Object.entries(c.headers ?? {}).filter(([k, v]) => k && v)] as [string, string][];

  const first = await http({
    url: c.url!,
    method: 'POST',
    headers: Object.fromEntries(headers()),
    body: req(1, 'initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT }),
    timeout_ms: CHECK_MS,
  });
  if (first.status === 401 || first.status === 403) {
    return { ok: false, at, ms: 0, tools: [], detail: `The server refused the connection (HTTP ${first.status}).`, fix: 'Add the key or token this server expects under Headers.' };
  }
  if (first.status >= 400) {
    return { ok: false, at, ms: 0, tools: [], detail: `HTTP ${first.status}: ${snippet(first.body)}` };
  }
  const init = rpcFrom(first.body);
  if (!init || init.error) {
    return { ok: false, at, ms: 0, tools: [], detail: init?.error?.message ?? `The server answered something that is not MCP: ${snippet(first.body)}` };
  }
  const session = first.headers.find(([k]) => k.toLowerCase() === 'mcp-session-id')?.[1];
  const withSession = () => {
    const h = Object.fromEntries(headers());
    if (session) h['mcp-session-id'] = session;
    return h;
  };
                                                                                          
  await http({ url: c.url!, method: 'POST', headers: withSession(), body: `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`, timeout_ms: 5000 }).catch(() => undefined);
  const listed = await http({ url: c.url!, method: 'POST', headers: withSession(), body: req(2, 'tools/list'), timeout_ms: CHECK_MS });
  const tools = rpcFrom(listed.body);
  if (listed.status >= 400 || !tools || tools.error) {
    return { ok: false, at, ms: 0, tools: [], detail: tools?.error?.message ?? `HTTP ${listed.status}: ${snippet(listed.body)}` };
  }
  return { ok: true, at, ms: 0, server: serverName(init.result), tools: briefs(tools.result?.tools), detail: `${(tools.result?.tools ?? []).length} tools` };
}

                                                                                               
function rpcFrom(body: string): Rpc | null {
  const text = (body ?? '').trim();
  if (!text) return null;
  if (text[0] === '{') {
    try {
      return JSON.parse(text) as Rpc;
    } catch {
      return null;
    }
  }
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l.startsWith('data:')) continue;
    const payload = l.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const msg = JSON.parse(payload) as Rpc;
      if (msg.result || msg.error) return msg;
    } catch {}
  }
  return null;
}

function serverName(result: any): string | undefined {
  const info = result?.serverInfo;
  if (!info?.name) return undefined;
  return `${info.name}${info.version ? ` ${info.version}` : ''}`.slice(0, 80);
}

function briefs(tools: any): ToolBrief[] {
  if (!Array.isArray(tools)) return [];
  return tools.slice(0, 60).map((t: any) => ({ name: String(t?.name ?? '').slice(0, 80), description: t?.description ? String(t.description).replace(/\s+/g, ' ').slice(0, 140) : undefined }));
}

function snippet(body: string): string {
  return (body ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
}

                                                                               

export type McpConfig = { mcpServers: Record<string, unknown> };

                                                                                                
                                                                                             
export async function configFor(ids: string[]): Promise<{ config: McpConfig; needsEnv: string[] }> {
  const all = await list();
  const chosen = all.filter((c) => c.enabled && ids.includes(c.id));
  const servers: Record<string, unknown> = {};
  const needsEnv = new Set<string>();
  for (const c of chosen) {
    const key = c.name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || c.id;
    if (c.kind === 'url') {
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.headers ?? {})) {
        const m = /^\{\{secret:(.+)\}\}$/.exec(v ?? '');
        if (m) {
                                                                                           
                                                                                     
          const envName = `WREN_${k.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`;
          headers[k] = `\${${envName}}`;
          needsEnv.add(envName);
        } else if (v) headers[k] = v;
      }
      servers[key] = { type: 'http', url: c.url, ...(Object.keys(headers).length ? { headers } : {}) };
    } else {
      for (const name of c.inheritEnv ?? []) needsEnv.add(name);
      servers[key] = { command: c.command, args: c.args ?? [], ...(c.env && Object.keys(c.env).length ? { env: c.env } : {}) };
    }
  }
  return { config: { mcpServers: servers }, needsEnv: [...needsEnv] };
}

                                                                                              
export async function writeConfig(rel: string, ids: string[]): Promise<{ needsEnv: string[]; servers: number }> {
  const { config, needsEnv } = await configFor(ids);
  const count = Object.keys(config.mcpServers).length;
  if (count === 0) {
    await ipc.fsRemove(`${rel}/.mcp.json`).catch(() => {});
    return { needsEnv, servers: 0 };
  }
  await ipc.fsWrite(`${rel}/.mcp.json`, JSON.stringify(config, null, 2));
  return { needsEnv, servers: count };
}

                                                                                               
                                                    
export const suggestions: { name: string; what: string; command: string; args: string[]; note?: string }[] = [
  { name: 'Filesystem', what: 'Read and write files in folders you name', command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', 'C:\\Users\\you\\Documents'] },
  { name: 'Git', what: 'Read a repository: log, diff, blame', command: 'npx', args: ['-y', '@modelcontextprotocol/server-git'] },
  { name: 'Fetch', what: 'Fetch a web page as text', command: 'npx', args: ['-y', '@modelcontextprotocol/server-fetch'] },
  { name: 'Playwright', what: 'Drive a browser: open pages, click, read', command: 'npx', args: ['-y', '@playwright/mcp@latest'], note: 'This is the supported way to let an agent work in a browser.' },
  { name: 'Obsidian', what: 'Read and write notes in your vault', command: 'npx', args: ['-y', 'obsidian-mcp', 'C:\\path\\to\\vault'] },
];
