                                                               
  
                                                                                             
                                                                                             
                                                                                           
                                              
  
                                                                                                
                                                                                               
import { http as rawHttp, httpStream as rawHttpStream, type HttpReq } from '../ipc';

export type NetAttempt = {
  at: number;
  host: string;
  method: string;
  allowed: boolean;
  loopback: boolean;
  via: 'http' | 'stream';
  blockedBy?: string;
};

const RING = 300;
const attempts: NetAttempt[] = [];
let localOnly = false;
let blockedCount = 0;

export class LocalOnlyBlocked extends Error {
  constructor(public host: string) {
    super(`Local-only mode is on, so Wren did not contact ${host}. Turn local-only off in Settings to use cloud models and voices.`);
    this.name = 'LocalOnlyBlocked';
  }
}

                                                                                    
export function isLoopback(url: string): boolean {
  let h: string;
  try {
    h = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  h = h.replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h === '::1' || h === '0:0:0:0:0:0:0:1') return true;
  if (h === '0.0.0.0') return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m && Number(m[1]) === 127) return true;
  return false;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '(unparseable url)';
  }
}

export function setLocalOnly(on: boolean) {
  localOnly = !!on;
}

export function isLocalOnly() {
  return localOnly;
}

                                                                                          
export function netAudit(): { localOnly: boolean; blocked: number; attempts: NetAttempt[] } {
  return { localOnly, blocked: blockedCount, attempts: attempts.slice() };
}

export function clearNetAudit() {
  attempts.length = 0;
  blockedCount = 0;
}

function gate(url: string, method: string, via: 'http' | 'stream') {
  const loop = isLoopback(url);
  const allowed = loop || !localOnly;
  const rec: NetAttempt = { at: Date.now(), host: hostOf(url), method, allowed, loopback: loop, via };
  if (!allowed) {
    rec.blockedBy = 'local-only';
    blockedCount++;
  }
  attempts.push(rec);
  if (attempts.length > RING) attempts.splice(0, attempts.length - RING);
  if (!allowed) throw new LocalOnlyBlocked(rec.host);
}

export async function http(req: HttpReq) {
  gate(req.url, req.method ?? 'POST', 'http');
  return rawHttp(req);
}

export function httpStream(req: HttpReq, onText: (s: string) => void, signal?: AbortSignal) {
  gate(req.url, req.method ?? 'POST', 'stream');
                                                                                    
                                                                                                
                                                                                              
                                                                                           
                                                                                                 
                                                                                                 
                                                                                                  
                                                               
  const headers = { 'accept-encoding': 'identity', ...req.headers };
  return rawHttpStream({ ...req, headers }, onText, signal);
}

                                                                                               
export function reachable(url: string): boolean {
  return isLoopback(url) || !localOnly;
}

export { HttpError } from '../ipc';
export type { HttpReq };
