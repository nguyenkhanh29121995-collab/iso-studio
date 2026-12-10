import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { signIn } from '../api';
import { t } from '../i18n';
import { enter } from '../session';
import { useStudio } from '../store';
import { Logo } from './Logo';
import { Bench } from './Workbench';

/** One sign-in for the whole studio: the API engine checks the password, the Diagram engine follows. */
export function SignIn() {
  const firstRun = useStudio((s) => s.firstRun);
  useStudio((s) => s.lang);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) { setError(t('Enter your username and password.')); return; }
    setBusy(true); setError(null);
    const r = await signIn(username.trim(), password);
    if (r.user) { await enter(r.user); return; }
    setBusy(false);
    setError(r.error ? t(r.error) : t('Sign-in failed.'));
  }

  return (
    <div className="signin">
      <div className="signin-card">
        <div className="signin-scene" aria-hidden="true">
          <Bench
            width={404} cell={50}
            blocks={[
              { key: 'api', gx: 0.9, gy: 1.3, size: 1, height: 32, tone: 'api', label: t('API') },
              { key: 'draw', gx: 3.3, gy: 0.5, size: 1, height: 22, tone: 'draw', label: t('Draw') },
              { key: 'db', gx: 3.2, gy: 2.5, size: 0.8, height: 12, tone: 'home' },
            ]}
            links={[{ from: 'api', to: 'draw' }, { from: 'api', to: 'db' }]}
            floor={{ w: 5, h: 3.8 }}
          />
        </div>
        <form className="signin-form" onSubmit={submit} noValidate>
          <div className="signin-brand"><Logo size={30} /><span>Iso Studio</span></div>
          <h1>{t('Sign in to your workbench')}</h1>
          <p className="muted">{t('One account for API requests and diagrams.')}</p>
          <label className="field">
            <span>{t('Username')}</span>
            <input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} />
          </label>
          <label className="field">
            <span>{t('Password')}</span>
            <span className="pw">
              <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
              <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-label={show ? t('Hide password') : t('Show password')}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn primary wide" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin" /> {t('Signing in…')}</> : t('Sign in')}</button>
          {firstRun?.newDatabase && (
            <div className="note">
              <b>{t('First run')}</b>
              <p>{t('Sign in as admin with the password the API engine created.')}{firstRun.passwordFile ? <> {t('It is in')} <code>{firstRun.passwordFile}</code></> : ` ${t('It is printed in the terminal that runs the studio.')}`}</p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
