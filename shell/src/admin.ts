/** The studio's one admin panel (#/admin/<item>): one menu for both engines. Each item is a section of the admin panel
 *  an engine already has, shown full page in that module's frame (studio:admin {section}); the shell draws the menu.
 *  Accounts live in the Diagram engine (the studio signs in there): Users and Groups are its sections, and they
 *  apply to both modules — the API engine follows the account (name, email, admin role, enabled). */
import { mount, send, type App } from './bridge';

export type AdminGroup = 'Accounts' | 'API module' | 'Draw module';
export interface AdminItem { id: string; app: App; section: string; label: string; group: AdminGroup }

export const ADMIN_ITEMS: AdminItem[] = [
  { id: 'users', app: 'draw', section: 'users', label: 'Users', group: 'Accounts' },
  { id: 'draw-groups', app: 'draw', section: 'groups', label: 'Groups', group: 'Accounts' },
  { id: 'api-features', app: 'api', section: 'features', label: 'Features', group: 'API module' },
  { id: 'api-system', app: 'api', section: 'system', label: 'System & maintenance', group: 'API module' },
  { id: 'draw-overview', app: 'draw', section: 'overview', label: 'Overview', group: 'Draw module' },
  { id: 'draw-broadcast', app: 'draw', section: 'broadcast', label: 'Messages to people', group: 'Draw module' },
  { id: 'draw-projects', app: 'draw', section: 'projects', label: 'Projects & sharing', group: 'Draw module' },
  { id: 'draw-features', app: 'draw', section: 'features', label: 'Features', group: 'Draw module' },
  { id: 'draw-library', app: 'draw', section: 'shapes', label: 'Shapes & templates', group: 'Draw module' },
  { id: 'draw-limits', app: 'draw', section: 'limits', label: 'Limits & AI', group: 'Draw module' },
  { id: 'draw-security', app: 'draw', section: 'security', label: 'Security settings', group: 'Draw module' },
  { id: 'draw-audit', app: 'draw', section: 'audit', label: 'Audit log', group: 'Draw module' },
  { id: 'draw-appearance', app: 'draw', section: 'appearance', label: 'Appearance & banner', group: 'Draw module' },
  { id: 'draw-operations', app: 'draw', section: 'maintenance', label: 'Maintenance & backup', group: 'Draw module' },
];
export const ADMIN_GROUPS: AdminGroup[] = ['Accounts', 'API module', 'Draw module'];

export const adminItem = (id?: string): AdminItem => ADMIN_ITEMS.find((i) => i.id === id) ?? ADMIN_ITEMS[0];

/** the modules whose admin panel is open. Moving to another module's item keeps the first one's panel open behind
 *  its hidden frame: closing it made coming back open it from nothing (settings, accounts and the live stream read
 *  again on every click between the API and Draw items). Leaving the admin page closes them all. */
const opened = new Set<App>();

export function showAdmin(id?: string): AdminItem {
  const item = adminItem(id);
  mount(item.app);
  send(item.app, { type: 'studio:admin', section: item.section });
  opened.add(item.app);
  return item;
}

export function leaveAdmin() {
  for (const app of opened) send(app, { type: 'studio:admin-close' });
  opened.clear();
}
