import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { changePassword, minPasswordLength, requestPasswordReset, validatePassword } from './account';
import { verifyCurrentPassword } from './data';

export function PasswordField({ label, value, onChange, autoComplete, disabled, placeholder, minLength }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return <div className="password-control">
    <label htmlFor={id}>{label}</label>
    <span className="password-field">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        required autoComplete={autoComplete} minLength={minLength} placeholder={placeholder} disabled={disabled}/>
      <button type="button" aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}
        aria-controls={id} onClick={() => setShow(!show)}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
    </span>
  </div>;
}

export function ResetRequest({ auth, initialEmail, signedIn = false, onBack }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await requestPasswordReset(auth, email);
      if (result.error) throw result.error;
      setSent(true);
    } catch (e) {
      setError(e.status === 429 ? 'Please wait before requesting another link.' : 'Could not send the reset link. Please try again.');
    } finally { setBusy(false); }
  }
  return <>
    {sent ? <p role="status" className="auth-notice">If an account exists for <strong>{email.trim()}</strong>, check your inbox for a password reset link.</p> :
      <form onSubmit={submit}>
        <label>Email address<input type="email" autoComplete="email" required value={email} readOnly={signedIn}
          disabled={busy} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="primary auth-submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>}
    <button className="text-button auth-back" disabled={busy} onClick={onBack}>{signedIn ? 'Back to profile' : 'Back to sign in'}</button>
  </>;
}

export function PasswordForm({ auth, user, recovery = false, onSuccess, onCancel, onForgot }) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const message = validatePassword(password, confirm, current);
    if (message) { setError(message); return; }
    setBusy(true);
    setError('');
    try {
      if (recovery) {
        const result = await auth.updateUser({ password });
        if (result.error) throw result.error;
      } else {
        await changePassword(auth, user, current, password, verifyCurrentPassword);
      }
      onSuccess();
    } catch (e) {
      setError(e.message || 'Could not update your password. Please try again.');
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    {!recovery && <>
      <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} disabled={busy}/>
      <button type="button" className="text-button forgot-password" onClick={onForgot} disabled={busy}>Forgot password?</button>
    </>}
    <PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword}
      placeholder={'At least ' + minPasswordLength + ' characters'} minLength={minPasswordLength} disabled={busy}/>
    <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} disabled={busy}/>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <input type="hidden" autoComplete="username" value={user.email || ''}/>
    <div className="modal-actions">
      <button type="button" className="secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
    </div>
  </form>;
}
