import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { changePassword, signIn, signIn2fa, signOut, type SignInResult } from '../api';
import { t } from '../i18n';
import { enter } from '../session';
import { setState, useStudio } from '../store';
import { Logo } from './Logo';
import { Bench } from './Workbench';

type Step = { k: 'password' } | { k: 'code'; ticket: string } | { k: 'newPassword'; current: string };

/** One sign-in for the whole studio. The Diagram engine keeps the accounts (user name or email, password,
 *  two-factor code, a new password when an administrator gave a temporary one); the API engine follows. */
export function SignIn() {
  const firstRun = useStudio((s) => s.firstRun);
  const drawOnly = useStudio((s) => s.drawOnly);
  useStudio((s) => s.lang);
  const [step, setStep] = useState<Step>({ k: 'password' });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [next, setNext] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function done(r: SignInResult, current = password) {
    if (r.user) { await enter(r.user); return; }
    setBusy(false);
    if (r.twoFactor) { setStep({ k: 'code', ticket: r.twoFactor }); setCode(''); return; }
    if (r.mustChangePassword) { setStep({ k: 'newPassword', current }); setNext(''); return; }
    if (r.drawOnly) { setState({ drawOnly: true }); return; }
    setError(r.error ? t(r.error) : t('Sign-in failed.'));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (step.k === 'password') {
      if (!username.trim() || !password) { setError(t('Enter your username and password.')); return; }
      setBusy(true);
      return done(await signIn(username.trim(), password));
    }
    if (step.k === 'code') {
      if (!/^\d{6}$/.test(code.trim())) { setError(t('Enter the 6-digit code from your authenticator app.')); return; }
      setBusy(true);
      return done(await signIn2fa(step.ticket, code.trim()));
    }
    if (!next) { setError(t('Choose a new password.')); return; }
    setBusy(true);
    return done(await changePassword(step.current, next), step.current);
  }

  async function leave() {
    await signOut();
    setState({ drawOnly: false });
    setStep({ k: 'password' }); setPassword('');
  }

  const pwField = (value: string, set: (v: string) => void, auto: string) => (
    <span className="pw">
      <input type={show ? 'text' : 'password'} autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} disabled={busy} autoFocus={auto === 'new-password'} />
      <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-label={show ? t('Hide password') : t('Show password')}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </span>
  );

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
        {drawOnly ? (
          <div className="signin-form">
            <div className="signin-brand"><Logo size={30} /><span>Iso Studio</span></div>
            <h1>{t('This account has the Draw module only')}</h1>
            <p className="muted">{t('Ask an administrator for access to the whole studio. Meanwhile you can open the diagrams shared with you.')}</p>
            <a className="btn primary wide" href="/diagram/">{t('Open the Draw module')}</a>
            <button type="button" className="btn wide" onClick={() => void leave()}>{t('Sign out')}</button>
          </div>
        ) : (
          <form className="signin-form" onSubmit={submit} noValidate>
            <div className="signin-brand"><Logo size={30} /><span>Iso Studio</span></div>
            <h1>{step.k === 'newPassword' ? t('Choose your own password') : t('Sign in to your workbench')}</h1>
            <p className="muted">{step.k === 'code' ? t('Enter the code from your authenticator app.')
              : step.k === 'newPassword' ? t('An administrator gave you a temporary password. Choose your own to go on.')
              : t('One account for API requests and diagrams.')}</p>
            {step.k === 'password' && <>
              <label className="field">
                <span>{t('Username or email')}</span>
                <input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} />
              </label>
              <label className="field">
                <span>{t('Password')}</span>
                {pwField(password, setPassword, 'current-password')}
              </label>
            </>}
            {step.k === 'code' && (
              <label className="field">
                <span>{t('Two-factor code')}</span>
                <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} disabled={busy} />
              </label>
            )}
            {step.k === 'newPassword' && (
              <label className="field">
                <span>{t('New password')}</span>
                {pwField(next, setNext, 'new-password')}
              </label>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn primary wide" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="spin" /> {t('Signing in…')}</> : step.k === 'password' ? t('Sign in') : t('Continue')}</button>
            {step.k !== 'password' && <button type="button" className="btn wide" disabled={busy} onClick={() => { setStep({ k: 'password' }); setError(null); }}>{t('Back')}</button>}
            {step.k === 'password' && firstRun?.newDatabase && (
              <div className="note">
                <b>{t('First run')}</b>
                <p>{t('Sign in as admin with the password the API engine created.')}{firstRun.passwordFile ? <> {t('It is in')} <code>{firstRun.passwordFile}</code></> : ` ${t('It is printed in the terminal that runs the studio.')}`}</p>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
