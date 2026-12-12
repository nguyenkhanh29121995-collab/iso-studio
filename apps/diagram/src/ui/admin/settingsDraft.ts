/** The admin settings form as a draft over the saved settings — pure functions, no React.
 *
 * The form used to be deep-copied whole on every keystroke (structuredClone of all the settings) and compared with
 * the saved settings by serialising both whole, twice per render. Here an edit copies only the top-level sections
 * it touches (the rest keep their identity), and a comparison serialises a section only when its identity
 * changed since it was last looked at. */

type Draft = Record<string, unknown>;

/** Apply `edit` to a copy of `draft`. Only the top-level sections the edit reads are deep-copied (copy on first
 *  access), so the others stay the very same objects — and their cached serialisation stays valid. */
export function editDraft<T extends object>(draft: T, edit: (d: T) => void): T {
  const next = { ...draft } as Draft;
  const copied = new Set<PropertyKey>();
  const view = new Proxy(next, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      if (typeof key !== 'string' || copied.has(key) || value === null || typeof value !== 'object') return value;
      const own = structuredClone(value);
      target[key] = own;
      copied.add(key);
      return own;
    },
  });
  edit(view as T);
  return next as T;
}

/** Serialises values once per object identity (a WeakMap: sections nobody holds any more are forgotten). */
export function serializer() {
  const memo = new WeakMap<object, string>();
  return (value: unknown): string => {
    if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined';
    let s = memo.get(value);
    if (s === undefined) { s = JSON.stringify(value); memo.set(value, s); }
    return s;
  };
}

/** The top-level sections whose content differs between the draft and the saved settings. */
export function changedSections<T extends object>(draft: T | null, saved: T | null, serialize: (v: unknown) => string): string[] {
  if (!draft || !saved) return [];
  const a = draft as Draft, b = saved as Draft;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k] && serialize(a[k]) !== serialize(b[k]));
}
