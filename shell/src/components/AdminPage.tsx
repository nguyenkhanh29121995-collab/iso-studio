import { ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { ADMIN_GROUPS, ADMIN_ITEMS, adminItem, leaveAdmin, showAdmin } from '../admin';
import { t } from '../i18n';
import { go } from '../router';
import { useStudio } from '../store';

/** The menu of the studio's one admin panel. The section itself is the module's frame, placed beside this menu
 *  (App: ModuleFrame `admin`); see admin.ts. */
export function AdminPage() {
  const id = useStudio((s) => s.route.sub[0]);
  const user = useStudio((s) => s.user);
  useStudio((s) => s.lang);
  const isAdmin = user?.role === 'admin';
  const current = adminItem(id);

  useEffect(() => { if (isAdmin) showAdmin(current.id); }, [isAdmin, current.id]);
  useEffect(() => () => leaveAdmin(), []);

  if (!isAdmin) {
    return (
      <div className="page"><div className="page-inner">
        <h1>{t('Admin panel')}</h1>
        <p className="muted">{t('Only administrators can open the admin panel.')}</p>
      </div></div>
    );
  }
  return (
    <nav className="admin-menu" aria-label={t('Admin panel')}>
      <div className="admin-menu-head">
        <ShieldCheck size={18} />
        <div><b>{t('Admin panel')}</b><span>{t('One place for both modules')}</span></div>
      </div>
      <select className="admin-menu-select" aria-label={t('Admin panel')} value={current.id} onChange={(e) => go('admin', [e.target.value])}>
        {ADMIN_GROUPS.map((group) => (
          <optgroup key={group} label={t(group)}>
            {ADMIN_ITEMS.filter((i) => i.group === group).map((i) => <option key={i.id} value={i.id}>{t(i.label)}</option>)}
          </optgroup>
        ))}
      </select>
      {ADMIN_GROUPS.map((group) => (
        <div key={group} className="admin-menu-group">
          <span className="admin-menu-h">{t(group)}</span>
          {ADMIN_ITEMS.filter((i) => i.group === group).map((i) => (
            <button key={i.id} type="button" className={i.id === current.id ? 'on' : ''} aria-current={i.id === current.id ? 'page' : undefined}
              onClick={() => go('admin', [i.id])}>{t(i.label)}</button>
          ))}
        </div>
      ))}
      <p className="admin-menu-note">{t('Accounts are managed here once, for both modules.')}</p>
    </nav>
  );
}
