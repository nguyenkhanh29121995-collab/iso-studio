/* V110 — admin feature flags for the React studios (the state itself lives in frontend/public/feature-flags.js). */
import { useEffect, useState } from 'react';

type FeatureApi = {
  isOn(key: string): boolean;
  viewOn(view: string): boolean;
  engAllowed(id: string): boolean;
  featureOfView(view: string): string | null;
  guard(key: string | null, quiet?: boolean): boolean;
};
const api = (): FeatureApi | undefined => (window as unknown as { AEWFeatures?: FeatureApi }).AEWFeatures;

/** Engineering Center feature (its `features[].id`) is on. */
export const engOn = (id: string) => { const F = api(); return !F || F.engAllowed(id); };
/** The Engineering Center as a whole is on. */
export const engCenterOn = () => { const F = api(); return !F || F.isOn('eng'); };
/** Show the "turned off by an administrator" notice for an Engineering Center feature (or the whole center). */
export const engNotice = (id?: string) => {
  const F = api(); if (!F) return;
  F.guard(id ? F.featureOfView(`eng:${id}`) || 'eng' : 'eng');
};
/** Re-render whenever an administrator changes the flags; the number changes on every change. */
export function useFeatureFlags(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener('aew:features', bump);
    return () => window.removeEventListener('aew:features', bump);
  }, []);
  return version;
}
