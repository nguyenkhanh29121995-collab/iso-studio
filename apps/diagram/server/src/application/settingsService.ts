/** The admin's settings as each request sees them: the global settings, the feature switches, and one person's
 *  effective switches and limits (their groups' overrides, then their own). Read from the store and kept for
 *  5 s; forget() drops what changed at once (this instance, or another through pub/sub, via app.ts). */
import type { Store } from '../store/types.js';
import { applyAllOverrides, DEFAULT_SETTINGS, flattenFeatures, mergeSettings, resolveLimit, sanitizeUserOverrides, type AppSettings, type UserOverrides } from '../settings.js';

export type LimitKey = 'maxProjects' | 'maxStorageMB' | 'aiPerMonth';
export interface Overrides { personal: UserOverrides | null; groups: UserOverrides[] }

const FRESH_MS = 5000;
const MAX_PEOPLE = 2000;

export function createSettingsService({ store, now }: { store: Pick<Store, 'getSettings' | 'getUserSettings' | 'groupsForUser'>; now: () => number }) {
  let settingsAt = -Infinity;   // never read yet: the first call reads, whatever the clock says
  let cached: AppSettings = DEFAULT_SETTINGS;
  const overrideCache = new Map<string, { at: number; v: Overrides }>();

  let reading: Promise<AppSettings> | null = null;
  /** requests that arrive while the settings are being read wait for that one read */
  const settings = (): Promise<AppSettings> => {
    if (now() - settingsAt <= FRESH_MS) return Promise.resolve(cached);
    return reading ??= (async () => {
      try { cached = mergeSettings(await store.getSettings()); } catch { /* keep last known */ }
      settingsAt = now();
      return cached;
    })().finally(() => { reading = null; });
  };
  /** Effective flat feature map (child AND its group's master switch). */
  const flags = async () => flattenFeatures((await settings()).features);
  /** Personal overrides + every group's overrides for one user, cached a few seconds. */
  const userOverrides = async (userId: string): Promise<Overrides> => {
    const hit = overrideCache.get(userId);
    if (hit && now() - hit.at < FRESH_MS) return hit.v;
    let v: Overrides = { personal: null, groups: [] };
    try {
      const raw = await store.getUserSettings(userId);
      const groups = await store.groupsForUser(userId);
      v = { personal: raw ? sanitizeUserOverrides(raw) : null, groups: groups.map((g) => sanitizeUserOverrides(g.group.data)) };
    } catch { /* inherit */ }
    overrideCache.set(userId, { at: now(), v });
    if (overrideCache.size > MAX_PEOPLE) overrideCache.clear();
    return v;
  };
  /** Effective flags for one signed-in user: global AND their groups AND their own off-list. */
  const flagsFor = async (userId: string | undefined) => {
    const g = await flags();
    if (!userId) return g;
    const o = await userOverrides(userId);
    return applyAllOverrides(g, o.groups, o.personal);
  };
  /** Effective limit: personal > most generous group > global. */
  const limitFor = async (userId: string, key: LimitKey): Promise<number> => {
    const o = await userOverrides(userId);
    const st = await settings();
    const globalValue = key === 'maxProjects' ? st.limits.maxProjectsPerUser : key === 'aiPerMonth' ? st.ai.perMonth : st.limits.maxStorageMBPerUser;
    return resolveLimit(globalValue, o.groups.map((g) => g.limits[key]), o.personal?.limits?.[key]);
  };
  /** Drop what changed: everything (settings, a restore) and read the settings again, or these people only. */
  const forget = (what: { kind: 'all' } | { kind: 'users'; ids: string[] }) => {
    if (what.kind === 'all') { settingsAt = -Infinity; reading = null; overrideCache.clear(); void settings(); }
    else for (const id of what.ids) overrideCache.delete(id);
  };

  /** the settings just saved here: served at once, without reading them back */
  const remember = (s: AppSettings) => { cached = s; settingsAt = now(); };
  /** the last settings read, without waiting (for checks that cannot be async) */
  const current = () => cached;

  return { settings, flags, userOverrides, flagsFor, limitFor, forget, remember, current };
}
export type SettingsService = ReturnType<typeof createSettingsService>;
