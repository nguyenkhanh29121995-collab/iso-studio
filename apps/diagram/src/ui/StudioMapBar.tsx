import { useSyncExternalStore } from 'react';
import { t } from '../i18n';
import { mapCollectionOf, mapRun, onMapRun, requestMapAction } from '../state/studio';
import { currentPage, useEditor } from '../state/store';
import { Icon } from './Icon';

/** Iso Studio: on a page drawn from an API collection, a small bar to redraw it from the collection, run
 *  every call and paint the results on the map, or go back to the collection in the API workspace. */
export function StudioMapBar() {
  const page = useEditor((s) => currentPage(s));
  const run = useSyncExternalStore(onMapRun, () => mapRun);
  const col = mapCollectionOf(page);
  if (!col) return null;
  const busy = run?.collectionId === col.id && !run.finished;
  const summary = run?.collectionId === col.id && run.total
    ? (busy ? t('Running {done} of {total}…', { done: run.done, total: run.total }) : t('{ok} of {total} calls OK', { ok: run.ok, total: run.total }))
    : '';
  return (
    <div className="studio-mapbar" role="toolbar" aria-label={t('API map')}>
      <span className="smb-name" title={col.name}><Icon name="link" size={14} /> {col.name || t('API map')}</span>
      {summary && <span className={'smb-run' + (!busy && run && run.ok < run.total ? ' bad' : '')} role="status">{summary}</span>}
      <button type="button" className="btn sm" disabled={busy} onClick={() => requestMapAction('refresh', col.id)} title={t('Redraw this map from the collection as it is now')}><Icon name="replay" size={14} /> {t('Update')}</button>
      <button type="button" className="btn sm primary" disabled={busy} onClick={() => requestMapAction('run', col.id)} title={t('Send every request once and show the results on the map')}><Icon name="play" size={14} /> {busy ? t('Running…') : t('Run all')}</button>
      <button type="button" className="btn sm" onClick={() => requestMapAction('open', col.id)} title={t('Open the collection in the API workspace')}>{t('Open in API')}</button>
    </div>
  );
}
