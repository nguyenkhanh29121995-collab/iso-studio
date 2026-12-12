/** A new release under an open studio. The shell keeps its module frames alive (switching back is instant and
 *  nothing typed is lost), so after a deploy they would run the old code until a full reload. The pages of the
 *  shell and of both modules name their built bundles (hashed file names): when those names change, a new
 *  release is live — say so once and offer the reload (never reload on our own: a form may be half filled). */
import { t } from './i18n';
import { toast } from './store';

const PAGES = ['/', '/diagram/', '/app/?studio=1'];
const EVERY_MS = 10 * 60_000;
// a script or stylesheet with a content hash: in its name (/assets/index-AbC123xY.js) or its query (/x.js?v=03b9dfaae9)
const BUNDLE = /(?:src|href)="([^"]*?(?:-[\w-]{8,}\.(?:js|css)|\.(?:js|css)\?v=[\w-]{6,}))"/g;

/** The hashed bundle names a page loads, joined: changes exactly when that page was rebuilt. */
async function signature(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'text/html' } });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('text/html')) return null;
    return [...(await r.text()).matchAll(BUNDLE)].map((m) => m[1]).sort().join('|') || null;
  } catch { return null; }
}

export function installUpdateCheck() {
  const known = new Map<string, string>();
  let told = false, busy = false;
  const check = async () => {
    if (told || busy || document.visibilityState !== 'visible') return;
    busy = true;
    try {
      for (const page of PAGES) {
        const sig = await signature(page);
        if (!sig) continue;                       // signed out, offline, a module not built: nothing to compare
        const was = known.get(page);
        known.set(page, sig);
        if (was && was !== sig) {
          told = true;
          toast(t('A new version of Iso Studio is ready.'), { ms: 24 * 3600_000, action: { label: t('Reload'), run: () => location.reload() } });
          return;
        }
      }
    } finally { busy = false; }
  };
  void check();
  setInterval(() => void check(), EVERY_MS);
  document.addEventListener('visibilitychange', () => void check());
}
