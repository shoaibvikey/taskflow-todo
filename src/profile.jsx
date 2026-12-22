import React, { useState } from 'react';
import { ChevronRight, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { Modal } from './ui';
import { maxNameLength, profileDetails } from './account';
import { PasswordForm, ResetRequest } from './password-form';
import { MfaSettings } from './mfa';

export function Profile({ user, auth, onClose, onSignOut }) {
  const { name, label, initials } = profileDetails(user);
  const [draft, setDraft] = useState(name);
  const [page, setPage] = useState('profile');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const providers = user.app_metadata?.providers || [user.app_metadata?.provider || 'email'];
  const emailLogin = providers.includes('email');
  function show(next, message = '') {
    setPage(next);
    setNotice(message);
    setError('');
  }
  async function save(event) {
    event.preventDefault();
    const displayName = draft.trim();
    if (!displayName || displayName === name || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { error } = await auth.updateUser({ data: { display_name: displayName } });
      if (error) throw error;
      setDraft(displayName);
      setNotice('Your display name was saved.');
    } catch (e) {
      setError(e.message || 'Could not save your name. Please try again.');
    } finally { setBusy(false); }
  }
  if (page === 'mfa') return <MfaSettings auth={auth} onBack={()=>show('profile')}/>;
  if (page === 'password') return <Modal key="password" title="Change password" className="profile-modal"
    subtitle={user.email} onClose={onClose}>
    <PasswordForm auth={auth} user={user} onCancel={() => show('profile')} onForgot={() => show('reset')}
      onSuccess={() => show('profile', 'Your password was updated.')}/>
  </Modal>;
  if (page === 'reset') return <Modal key="reset" title={emailLogin ? 'Reset password' : 'Set a password'} className="profile-modal"
    subtitle="We’ll email you a link to choose a new Taskflow password." onClose={onClose}>
    <ResetRequest auth={auth} signedIn initialEmail={user.email} onBack={() => show('profile')}/>
  </Modal>;
  return <Modal key="profile" title="My profile" className="profile-modal" onClose={onClose}>
    <div className="profile-summary">
      <span className="account-avatar" aria-hidden="true">{initials}</span>
      <div><strong>{label}</strong><span>{user.email}</span></div>
    </div>
    <form onSubmit={save}>
      <label htmlFor="profile-name">Display name</label>
      <div className="profile-edit">
        <input id="profile-name" value={draft} required autoComplete="name" maxLength={maxNameLength}
          disabled={busy} placeholder="Enter your name" onChange={e => {setDraft(e.target.value); setError(''); setNotice('');}}/>
        <button className="primary" disabled={busy || !draft.trim() || draft.trim() === name}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {notice && <p role="status" className="auth-notice">{notice}</p>}
    <div className="profile-actions">
      {user.email && <button disabled={busy} onClick={() => show(emailLogin ? 'password' : 'reset')}>
        <KeyRound size={18}/>{emailLogin ? 'Change password' : 'Set a password by email'}<ChevronRight size={17}/>
      </button>}
      <button disabled={busy} onClick={()=>show('mfa')}><ShieldCheck size={18}/>Two-factor authentication<ChevronRight size={17}/></button>
      <button disabled={busy} onClick={onSignOut}><LogOut size={18}/>Sign out</button>
    </div>
    <a className="privacy-link" href="./privacy.html" target="_blank" rel="noreferrer">Privacy policy</a>
  </Modal>;
}
