// Verbindung zum Flutlicht-Server (Benutzerkonto, Cloud-Spielstände, Online-Ligen, Datenquellen).
import { lsGet, lsSet } from './storage';

export interface User { id: string; name: string }
export interface Session { token: string; user: User; server: string }

export function defaultServer(): string {
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && !/claude|claudeusercontent|anthropic/.test(location.host)) return location.origin;
  return '';
}
export function getSession(): Session | null { return lsGet<Session | null>('session', null); }
export function setSession(s: Session | null): void { lsSet('session', s); }
export function serverUrl(): string { return lsGet<string>('server', '') || defaultServer(); }
export function setServerUrl(u: string): void { lsSet('server', u.replace(/\/+$/, '')); }

export class ApiError extends Error {
  constructor(msg: string, public status: number, public data?: any) { super(msg); }
}

export async function api<T = any>(path: string, opt: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const base = serverUrl();
  if (!base) throw new ApiError('Kein Server eingestellt. Online-Funktionen brauchen den Flutlicht-Server (siehe Einstellungen).', 0);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('Keine Internetverbindung.', 0);
  const s = getSession();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (opt.auth !== false && s?.token) headers.authorization = `Bearer ${s.token}`;
  let res: Response;
  try {
    res = await fetch(base + path, { method: opt.method ?? (opt.body ? 'POST' : 'GET'), headers, body: opt.body ? JSON.stringify(opt.body) : undefined });
  } catch {
    throw new ApiError('Der Server ist nicht erreichbar. Prüfen Sie Internetverbindung und Serveradresse.', 0);
  }
  let data: any = null;
  try { data = await res.json(); } catch { /* leer */ }
  if (!res.ok) {
    if (res.status === 401) setSession(null);
    throw new ApiError(data?.error ?? `Serverfehler (${res.status})`, res.status, data);
  }
  return data as T;
}

export async function login(name: string, password: string, register: boolean): Promise<Session> {
  const r = await api<{ token: string; user: User }>(register ? '/api/auth/register' : '/api/auth/login', { body: { name, password }, auth: false });
  const s = { token: r.token, user: r.user, server: serverUrl() };
  setSession(s);
  return s;
}

export function deviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad/.test(ua)) return 'iPhone oder iPad';
  if (/Android/.test(ua)) return 'Android-Gerät';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows-PC';
  return 'Browser';
}

/** Server-Sent Events mit automatischer Wiederverbindung. */
export function subscribe(leagueId: string, onEvent: (type: string, data: any) => void, onState: (connected: boolean) => void): () => void {
  const s = getSession();
  if (!s) return () => {};
  let es: EventSource | null = null;
  let closed = false;
  let retry = 1000;
  const connect = () => {
    if (closed) return;
    es = new EventSource(`${serverUrl()}/api/leagues/${leagueId}/events?token=${encodeURIComponent(s.token)}`);
    es.onopen = () => { retry = 1000; onState(true); };
    es.onerror = () => {
      onState(false);
      es?.close();
      if (!closed) setTimeout(connect, retry);
      retry = Math.min(15000, retry * 2);
    };
    for (const t of ['state', 'live', 'chat', 'hello']) es.addEventListener(t, (ev) => { try { onEvent(t, JSON.parse((ev as MessageEvent).data)); } catch { /* ignorieren */ } });
  };
  connect();
  return () => { closed = true; es?.close(); };
}
