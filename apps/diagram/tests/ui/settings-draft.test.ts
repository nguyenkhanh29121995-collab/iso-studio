/** The admin settings draft: an edit copies only what it touches, and a comparison sees content, not identity. */
import { expect, test } from 'vitest';
import { changedSections, editDraft, serializer } from '../../src/ui/admin/settingsDraft';

const saved = () => ({ features: { ai: true, sim: { on: false } }, limits: { maxPages: 50 }, branding: { name: 'Iso' }, version: 3 });

test('an edit copies the sections it reads and keeps the others as they are', () => {
  const a = saved();
  const b = editDraft(a, (d) => { d.limits.maxPages = 80; });
  expect(b.limits.maxPages).toBe(80);
  expect(a.limits.maxPages).toBe(50);          // the original is never changed
  expect(b.features).toBe(a.features);         // untouched sections keep their identity
  expect(b.branding).toBe(a.branding);
  expect(b.limits).not.toBe(a.limits);
});

test('nested edits and replaced sections work', () => {
  const a = saved();
  const b = editDraft(a, (d) => { d.features.sim.on = true; d.branding = { name: 'New' }; d.version = 4; });
  expect(b.features.sim.on).toBe(true);
  expect(a.features.sim.on).toBe(false);
  expect(b.branding.name).toBe('New');
  expect(b.version).toBe(4);
});

test('changed sections: by content, so an edit undone by hand is not a change', () => {
  const s = saved(), ser = serializer();
  const edited = editDraft(s, (d) => { d.limits.maxPages = 80; });
  expect(changedSections(edited, s, ser)).toEqual(['limits']);
  const undone = editDraft(edited, (d) => { d.limits.maxPages = 50; });
  expect(changedSections(undone, s, ser)).toEqual([]);
  expect(changedSections(structuredClone(s), s, ser)).toEqual([]);   // a fresh copy of the saved settings
  expect(changedSections(null, s, ser)).toEqual([]);
});

test('the serializer reuses its answer for the same object', () => {
  const ser = serializer();
  const o = { a: 1 };
  expect(ser(o)).toBe('{"a":1}');
  o.a = 2;                                   // drafts are never mutated in place; the cache relies on it
  expect(ser(o)).toBe('{"a":1}');
  expect(ser(5)).toBe('5');
});
