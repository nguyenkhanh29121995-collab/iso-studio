/** Studio state: one small store (subscribe / get / set), read with useStudio(selector). */
import { useSyncExternalStore } from 'react';

export type ModuleId = 'home' | 'api' | 'draw' | 'settings' | 'admin';
export type ThemeChoice = 'paper' | 'ink' | 'system';
export type Lang = 'en' | 'vi';

export interface User { id: string; username: string; displayName: string; role: string; email?: string | null }
export interface Route { module: ModuleId; sub: string[] }

export interface ApiRequest { id: string; name: string; method: string; url: string; folder?: string }
export interface ApiCollection { id: string; name: string; requests: ApiRequest[]; folders: number; variables: Record<string, string> }
export interface ApiEnvironment { id: string; name: string; variables: Record<string, string> }
export interface HistoryItem { id: string; method: string; url: string; status: number | null; ms: number | null; at: string }
export interface DiagramMeta { id: string; name: string; pages: number; updatedAt: number; where: 'local' | 'cloud' | 'both' }
export interface EngineHealth { up: boolean; ms?: number; status?: number; error?: string }
export interface Health { ok: boolean; gateway: { up: boolean; version: string; sso: boolean }; api: EngineHealth; diagram: EngineHealth }
export interface Toast { id: number; text: string; tone?: 'ok' | 'error' | 'info'; action?: { label: string; run: () => void } }

export interface StudioState {
  auth: 'checking' | 'signedOut' | 'signedIn';
  user: User | null;
  diagramAccount: 'pending' | 'ok' | 'off';
  route: Route;
  theme: ThemeChoice;
  resolvedTheme: 'paper' | 'ink';
  lang: Lang;
  /** frames that exist (a module is loaded the first time it is opened, then kept) */
  mounted: { api: boolean; draw: boolean };
  /** frames whose bridge said studio:ready */
  ready: { api: boolean; draw: boolean };
  paletteOpen: boolean;
  dialog: null | 'draw-collection';
  /** collection to preselect when the Draw-a-collection dialog opens */
  drawPick?: string | null;
  toasts: Toast[];
  collections: ApiCollection[] | null;
  environments: ApiEnvironment[];
  activeEnvironment: string | null;
  history: HistoryItem[] | null;
  diagrams: DiagramMeta[] | null;
  openDiagram: { id: string; name: string } | null;
  health: Health | null;
  firstRun: { newDatabase: boolean; passwordFile?: string | null } | null;
  /** signed in, but this account has the Draw module only (no API module) */
  drawOnly: boolean;
}

const THEME_KEY = 'isostudio.theme', LANG_KEY = 'isostudio.lang';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const initialTheme = (): ThemeChoice => { const v = read(THEME_KEY); return v === 'paper' || v === 'ink' || v === 'system' ? v : 'paper'; };
const initialLang = (): Lang => { const v = read(LANG_KEY); return v === 'vi' || v === 'en' ? v : 'en'; };
const systemDark = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
export const resolveTheme = (c: ThemeChoice): 'paper' | 'ink' => (c === 'system' ? (systemDark() ? 'ink' : 'paper') : c);

let state: StudioState = {
  auth: 'checking', user: null, diagramAccount: 'pending',
  route: { module: 'home', sub: [] },
  theme: initialTheme(), resolvedTheme: resolveTheme(initialTheme()), lang: initialLang(),
  mounted: { api: false, draw: false }, ready: { api: false, draw: false },
  paletteOpen: false, dialog: null, toasts: [],
  collections: null, environments: [], activeEnvironment: null, history: null, diagrams: null, openDiagram: null,
  health: null, firstRun: null, drawOnly: false,
};
const listeners = new Set<() => void>();

export const getState = () => state;
export function setState(patch: Partial<StudioState> | ((s: StudioState) => Partial<StudioState>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  if (p.theme) try { localStorage.setItem(THEME_KEY, p.theme); } catch { /* private mode */ }
  if (p.lang) try { localStorage.setItem(LANG_KEY, p.lang); } catch { /* private mode */ }
  for (const fn of [...listeners]) fn();
}
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function useStudio<T>(select: (s: StudioState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

let toastSeq = 0;
export function toast(text: string, opts: Omit<Toast, 'id' | 'text'> & { ms?: number } = {}) {
  const id = ++toastSeq;
  setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone: opts.tone, action: opts.action }] }));
  setTimeout(() => setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), opts.ms ?? 5200);
}
