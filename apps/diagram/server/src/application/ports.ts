/** What the Draw engine's use cases need from outside, as interfaces. The adapters (mail.ts, backupStore.ts,
 *  ldap.ts) implement them, and the composition (app.ts today, main.ts later) passes them in, so a use case such
 *  as ops.ts can be tested with stand-ins and never imports an adapter. Storage and cache have their own port
 *  files (store/types.ts, cache/types.ts). */
import type { AppSettings } from '../settings.js';

type LdapSettings = AppSettings['ldap'];

/** sends e-mail (SMTP, or the console when no server is set) */
export interface Mailer {
  kind: 'smtp' | 'console';
  send(to: string, subject: string, text: string): Promise<void>;
}

export interface BackupObject { name: string; size: number; at: number }
export interface Written { size: number; sha256: string }
/** one place backups are kept: a folder or an S3 bucket */
export interface BackupTarget {
  readonly where: string;
  /** store a backup from a stream of bytes; it only appears under its name once complete */
  write(name: string, src: AsyncIterable<Buffer>): Promise<Written>;
  read(name: string): Promise<{ stream: AsyncIterable<Buffer>; size: number | null }>;
  list(): Promise<BackupObject[]>;
  remove(name: string): Promise<void>;
}
/** the backup target the admin's settings name */
export type BackupTargets = (settings: AppSettings) => BackupTarget;

/** everything createApp needs from outside besides storage and cache: built by compose.ts */
export interface AppAdapters {
  mailer: Mailer;
  backupTarget: BackupTargets;
  directory: Directory;
}

/** the company directory (LDAP), asked whether accounts still exist */
export interface Directory {
  /** for each entry: still there and enabled ('ok'), gone, or disabled */
  status(c: LdapSettings, dns: string[]): Promise<Map<string, 'ok' | 'gone' | 'disabled'>>;
  /** a directory error in words an admin can act on */
  explain(e: unknown, c: LdapSettings): string;
}
