/** The composition of the Draw engine: builds the adapters (mail, backup targets, the company directory) from
 *  the config and hands them to createApp, which only sees their ports (application/ports.ts). main.ts starts the
 *  engine with it, and the tests build the same app through it. */
import { createApp, type AppConfig } from './app.js';
import type { AppAdapters } from './application/ports.js';
import { backupTargets } from './backupStore.js';
import type { Cache } from './cache/types.js';
import { ldapDirectory } from './ldap.js';
import { createMailer } from './mail.js';
import type { Store } from './store/types.js';

export { defaultConfig, type AppConfig } from './app.js';

export function adaptersFor(cfg: AppConfig): AppAdapters {
  return {
    mailer: createMailer(cfg.smtpUrl, cfg.mailFrom ?? 'Iso Draw Studio <no-reply@isodraw.local>'),
    backupTarget: backupTargets(cfg.backupDir ?? 'backups'),
    directory: ldapDirectory,
  };
}

type ProjectChanged = Parameters<typeof createApp>[3];

export function createStudioApp(store: Store, cache: Cache, cfg: AppConfig, projectChanged?: ProjectChanged, adapters: AppAdapters = adaptersFor(cfg)) {
  return createApp(store, cache, cfg, projectChanged, adapters);
}
