import { expect, test, type FrameLocator, type Page } from '@playwright/test';

/** The studio as a person uses it: one sign-in, Home, both modules, the API map in both directions,
 *  the language switch, the gateway's protections, the phone layout. */
const api = (page: Page): FrameLocator => page.frameLocator('.module iframe[src*="/app/"]');
const draw = (page: Page): FrameLocator => page.frameLocator('.module iframe[src*="/diagram/"]');
// the diagram app exposes its store to tests only when asked (localStorage isodraw.e2e)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem('isodraw.e2e', '1'); } catch { /* */ } }); });

/** Open a saved request in the API module by its name (any collection, any folder); true once it is the
 *  active tab (asked again until then: the module may still be settling its own tabs). */
async function openRequest(frame: FrameLocator, name: RegExp | null) {
  await expect.poll(() => frame.locator('body').evaluate((_body, src) => {
    type Item = { id: string; name: string; items?: Item[] };
    const a = (window as unknown as { __AEW?: { state: { collections: { items: Item[] }[] }; openRequest(id: string): boolean; T(): { savedId?: string } | null } }).__AEW;
    if (!a) return false;
    const all = a.state.collections.flatMap((c) => { const walk = (l: Item[]): Item[] => l.flatMap((i) => (i.items ? walk(i.items) : [i])); return walk(c.items); });
    const re = src ? new RegExp(src, 'i') : null;
    const hit = all.find((i) => !re || re.test(i.name));
    if (!hit) return false;
    if (a.T()?.savedId === hit.id) return true;
    a.openRequest(hit.id);
    return false;
  }, name ? name.source : null), { timeout: 30_000, intervals: [300, 600, 1000] }).toBe(true);
}
const toast = (page: Page, text: RegExp) => expect(page.locator('.toast').filter({ hasText: text }).first()).toBeVisible({ timeout: 90_000 });

test('Home shows the workbench, both engines and the demo collections', async ({ page }) => {
  await page.goto('/#/home');
  await expect(page.locator('.bench-card')).toBeVisible();
  await expect(page.locator('.bench-card')).toContainText(/3 collections/);
  await expect(page.locator('.home')).toContainText(/API engine/);
  await expect(page.locator('.home')).toContainText(/Diagram engine/);
});

test('search across both modules finds requests by name', async ({ page }) => {
  await page.goto('/#/home');
  await page.locator('.search-field').click();
  await page.locator('.palette input').fill('prod');
  const rows = page.locator('.palette [role="option"]');
  await expect(rows.first()).toContainText(/Product/i);
  // scattered letters ("p…r…o…d" in "Playground") are not matches
  await expect(page.locator('.palette')).not.toContainText('HTTP Playground');
});

test('draw a collection, update it, run it, and go from a request to its table', async ({ page }) => {
  await page.goto('/#/home');
  await page.getByRole('button', { name: /Draw a collection/ }).first().click();
  await page.locator('.pick', { hasText: 'Customer Portal API' }).click();
  await page.locator('.dialog footer .btn.primary').click();
  await toast(page, /Drew Customer Portal API|Map updated/);
  const bar = draw(page).locator('.studio-mapbar');
  await expect(bar).toContainText('Customer Portal API');

  await bar.getByRole('button', { name: /Update/ }).click();
  await toast(page, /Map updated/);

  await bar.getByRole('button', { name: /Run all/ }).click();
  await expect(bar.locator('.smb-run')).toContainText(/of 10 calls OK/, { timeout: 90_000 });

  // API → map: the request bar's Map button selects the table that lists the request
  await page.goto('/#/api');
  const frame = api(page);
  await openRequest(frame, /^Products \/ Product$/);
  await expect(frame.locator('#url')).toHaveValue(/\/products\/1/);
  const mapBtn = frame.locator('#studioMapBtn');
  await expect(mapBtn).toBeVisible();
  await mapBtn.click();
  await expect(page).toHaveURL(/#\/draw/);
  await expect.poll(async () => draw(page).locator('body').evaluate(() => {
    const w = window as unknown as { __isodraw?: { store: { getState(): { selection: Set<string>; doc: { pages: { nodes: { id: string; text: { title: string } }[] }[] } } } } };
    const s = w.__isodraw?.store.getState(); if (!s) return '';
    const id = [...s.selection][0];
    return s.doc.pages.flatMap((p) => p.nodes).find((n) => n.id === id)?.text.title ?? '';
  }), { timeout: 20_000 }).toBe('/products');
});

test('one language switch reaches the shell, the API module and Draw', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'Tiếng Việt' }).click();
  await page.goto('/#/api');
  await expect(api(page).locator('#send')).toContainText('Gửi');
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.goto('/#/api');
  await expect(api(page).locator('#send')).toContainText('Send');
});

test('the gateway adds its protections', async ({ request, playwright, baseURL }) => {
  const r = await request.get('/');
  expect(r.headers()['content-security-policy']).toMatch(/script-src 'self' 'sha256-/);
  expect(r.headers()['x-frame-options']).toBe('SAMEORIGIN');
  expect(r.headers()['x-content-type-options']).toBe('nosniff');
  // without a session, a browser cannot vouch for a person itself: the gateway drops X-Studio-* headers
  const stranger = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const who = Buffer.from(JSON.stringify({ id: 'x', username: 'admin', role: 'admin' })).toString('base64url');
  const spoof = await stranger.post('/diagram/api/auth/studio', { headers: { 'X-Studio-User': who, 'X-Studio-Secret': 'guess' } });
  expect(spoof.status()).toBe(401);
  await stranger.dispose();
});

test('phone: bottom bar and a readable response @phone', async ({ page }) => {
  await page.goto('/#/home');
  await expect(page.locator('.spine')).toBeVisible();
  await page.goto('/#/api');
  const frame = api(page);
  await openRequest(frame, null);   // the phone layout has no collection tree on screen
  await frame.locator('#send').click();
  await expect(frame.locator('.request-workspace > .pane-res')).toBeInViewport({ ratio: 0.3, timeout: 20_000 });
});
