import { useEffect, useRef, useState } from 'react';
import { captureKeys, frameSignedOut, moduleUrl, noteFrameLoad, registerFrame, send, type App } from '../bridge';
import { t } from '../i18n';
import { runShortcut } from '../shortcuts';
import { signOutEverywhere } from '../session';
import { useStudio } from '../store';
import { IsoCube } from './IsoCube';

/** A module in its frame. Created the first time the module is opened and kept afterwards (switching back is
 *  instant and nothing typed is lost); hidden frames keep their size so their layouts stay right. */
export function ModuleFrame({ app, active, admin = false }: { app: App; active: boolean; admin?: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const ready = useStudio((s) => s.ready[app]);
  useStudio((s) => s.lang);
  const [src] = useState(() => moduleUrl(app));
  useEffect(() => { registerFrame(app, ref.current); return () => registerFrame(app, null); }, [app]);
  useEffect(() => { if (active && ready) ref.current?.focus(); }, [active, ready]);
  // a module out of sight stops its drawing loop (the diagram editor's 3D view), and starts it again on return
  useEffect(() => { if (ready) send(app, { type: 'studio:visibility', visible: active }); }, [app, active, ready]);

  const onLoad = () => {
    const el = ref.current;
    if (!el) return;
    captureKeys(el.contentWindow, runShortcut);
    // the API engine answers a page load without a session with its own sign-in page: the session ended
    if (app === 'api' && frameSignedOut(el)) { void signOutEverywhere(); return; }
    // a module that reloaded itself must say ready again before messages go to it
    noteFrameLoad(app, el);
  };

  return (
    <div className={'module' + (active ? ' on' : '') + (admin ? ' in-admin' : '')} aria-hidden={!active}>
      {!ready && (
        <div className="module-loading" role="status">
          <span className="assemble"><IsoCube tone={app === 'api' ? 'api' : 'draw'} size={64} /></span>
          <span>{app === 'api' ? t('Opening the API workspace…') : t('Opening the diagram editor…')}</span>
        </div>
      )}
      <iframe ref={ref} src={src} title={app === 'api' ? t('API workspace') : t('Diagram editor')} onLoad={onLoad} allow="clipboard-read; clipboard-write; fullscreen" />
    </div>
  );
}
