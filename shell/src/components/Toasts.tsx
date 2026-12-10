import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { setState, useStudio } from '../store';
import { t } from '../i18n';

export function Toasts() {
  const toasts = useStudio((s) => s.toasts);
  if (!toasts.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className={'toast ' + (x.tone || 'info')}>
          {x.tone === 'ok' ? <CircleCheck size={17} /> : x.tone === 'error' ? <CircleAlert size={17} /> : <Info size={17} />}
          <span>{x.text}</span>
          {x.action && <button type="button" className="link" onClick={() => { x.action!.run(); setState((s) => ({ toasts: s.toasts.filter((y) => y.id !== x.id) })); }}>{x.action.label}</button>}
          <button type="button" className="icon-btn" aria-label={t('Close')} onClick={() => setState((s) => ({ toasts: s.toasts.filter((y) => y.id !== x.id) }))}><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
