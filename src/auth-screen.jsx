import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, CirclePlay, Code2, ListChecks, Repeat2 } from 'lucide-react';
import { Brand } from './brand';
import { authCallbackError, maxNameLength, minPasswordLength, signInWithProvider } from './account';
import googleLogo from './assets/google.svg';
import { PasswordField, PasswordForm, ResetRequest } from './password-form';

const googleEnabled = import.meta.env.VITE_GOOGLE_AUTH_ENABLED === 'true';
const githubEnabled = import.meta.env.VITE_GITHUB_AUTH_ENABLED === 'true';
const callbackMessages = {
  expired: 'This email link has expired or was already used. Select “Forgot password?” to request a new reset link.',
  denied: 'Sign-in was canceled. Try again or use your email.',
  failed: 'We couldn’t finish signing you in. Try again or use your email.',
};

export function AuthScreen({supabase, recoveryUser, onRecovered}) {
  const [name,setName]=useState('');
  const [mode,setMode]=useState('signin');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [updated,setUpdated]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(() => callbackMessages[authCallbackError(window.location)] || '');
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  const redirect=window.location.origin+window.location.pathname;
  function switchMode(next) {
    setMode(next);
    setError('');setNotice('');setPassword('');setPending(false);
  }
  async function cancelRecovery() {
    setError('');
    try {
      const { error } = await supabase.auth.signOut({scope:'local'});
      if (error) throw error;
    } catch { setError('Could not sign out. Please try again.'); }
  }
  async function submit(e) {
    e.preventDefault();
    if(!supabase || busy)return;
    if(mode==='signup' && !name.trim()) { setError('Enter your display name.'); return; }
    setBusy(true);setError('');setNotice('');
    try {
      const result=mode==='signin'
        ?await supabase.auth.signInWithPassword({email:email.trim(),password})
        :await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:redirect,data:{display_name:name.trim()}}});
      if(result.error)throw result.error;
      if(mode==='signup'&&!result.data.session) {setPending(true);setPassword('');}
    } catch(e) {setError(e.message||'Could not sign in. Please try again.');}
    finally {setBusy(false);}
  }
  async function resend() {
    setBusy(true);setError('');setNotice('');
    try {
      const {error}=await supabase.auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:redirect}});
      if(error)throw error;
      setNotice('If confirmation is pending, a new email has been sent.');
    } catch(e) {setError(e.message||'Could not resend the email.');}
    finally {setBusy(false);}
  }
  useEffect(() => {
    // Back from a provider can restore the page with its buttons still disabled.
    function onReturn(event) { if (event.persisted) setBusy(false); }
    window.addEventListener('pageshow', onReturn);
    return () => window.removeEventListener('pageshow', onReturn);
  }, []);
  async function continueWith(provider) {
    if (!supabase || busy) return;
    setBusy(true);setError('');setPassword('');
    try {
      const {error} = await signInWithProvider(supabase.auth, provider);
      if (error) throw error;
    } catch {
      setError('Could not open ' + (provider === 'google' ? 'Google' : 'GitHub') + ' sign-in. Try again or use your email.');
      setBusy(false);
    }
  }
  return <main className="auth-page">
    <section className="auth-story">
      <Brand/>
      <h1>Make progress every day.</h1>
      <p>Plan tasks, build habits and track your courses and coding practice in one place.</p>
      <div className="auth-preview" aria-hidden="true">
        <div className="auth-preview-header"><strong>Today</strong><span>3 of 4 complete</span></div>
        <div className="auth-progress"><span/></div>
        {[[ListChecks, 'Review project notes'], [Repeat2, 'Take a walk'], [CirclePlay, 'Watch a design lesson'], [Code2, 'Solve a coding problem']].map(([Icon, title], index) =>
          <div className="auth-preview-row" key={title}>
            <span className={'check-button' + (index < 3 ? ' checked' : '')}>{index < 3 && <Check size={13} strokeWidth={3}/>}</span>
            <span>{title}</span><Icon size={16}/>
          </div>)}
      </div>
    </section>
    <section className="auth-form-area">
      <div className="auth-mobile-brand"><Brand/></div>
      <div className="auth-form-wrap">
        {!supabase?<><h2>Connect Taskflow</h2><p>Configure Supabase to enable account sign-in. See the project README for setup.</p></>:
        recoveryUser ? updated ? <>
          <div className="auth-status-icon"><CheckCircle2 size={28}/></div>
          <h2>Password updated</h2>
          <p role="status">You can now use your new password to sign in to Taskflow.</p>
          <button className="primary auth-submit" onClick={onRecovered}>Open workspace</button>
        </> : <>
          <h2>Choose a new password</h2>
          <p>Update the password for <strong>{recoveryUser.email}</strong>.</p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <PasswordForm recovery auth={supabase.auth} user={recoveryUser} onSuccess={() => setUpdated(true)} onCancel={cancelRecovery}/>
        </> : mode==='reset' ? <>
          <h2>Reset password</h2>
          <p>Enter your email to get a link to choose a new password.</p>
          <ResetRequest auth={supabase.auth} initialEmail={email} onBack={() => switchMode('signin')}/>
        </> : pending?<>
          <div className="auth-status-icon"><CheckCircle2 size={28}/></div>
          <h2>Check your email</h2>
          <p>We sent a confirmation link to <strong>{email}</strong>. Open it to finish setting up your Taskflow account.</p>
          {error&&<p className="auth-error" role="alert">{error}</p>}
          {notice&&<p className="auth-notice" role="status">{notice}</p>}
          <button className="primary auth-submit" disabled={busy} onClick={resend}>{busy?'Sending…':'Resend confirmation email'}</button>
          <button className="text-button auth-back" onClick={()=>switchMode('signin')} disabled={busy}>Back to sign in</button>
        </>:<>
          <h2>{mode==='signin'?'Welcome back':'Create your account'}</h2>
          <p>{mode==='signin'?'Sign in to open your workspace.':'Start planning your tasks and habits.'}</p>
          {googleEnabled && <button type="button" className="secondary auth-provider google-button"
            disabled={busy} onClick={() => continueWith('google')}>
            <img src={googleLogo} width="20" height="20" alt=""/>Continue with Google
          </button>}
          {githubEnabled && <button type="button" className="secondary auth-provider"
            disabled={busy} onClick={() => continueWith('github')}>Continue with GitHub</button>}
          {(googleEnabled || githubEnabled) && <div className="auth-divider">or use email</div>}
          <form onSubmit={submit}>
            {mode==='signup' && <label>Display name<input value={name} onChange={e=>setName(e.target.value)}
              autoComplete="name" required maxLength={maxNameLength} placeholder="Your name"/></label>}
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label>
            <PasswordField key={mode} label="Password" autoComplete={mode==='signin'?'current-password':'new-password'}
              value={password} onChange={setPassword} disabled={busy} minLength={mode==='signup'?minPasswordLength:undefined}
              placeholder={mode==='signin'?'Enter your password':'At least '+minPasswordLength+' characters'}/>
            {mode==='signin' && <button type="button" className="text-button forgot-password" disabled={busy}
              onClick={()=>switchMode('reset')}>Forgot password?</button>}
            {error&&<p className="auth-error" role="alert">{error}</p>}
            <button className="primary auth-submit" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in':'Create account'}</button>
          </form>
          <div className="auth-switch-line">{mode==='signin'?'New to Taskflow?':'Already have an account?'} <button className="text-button" disabled={busy} onClick={()=>switchMode(mode==='signin'?'signup':'signin')}>{mode==='signin'?'Create an account':'Sign in'}</button></div>
        </>}
      </div>
      <a className="privacy-link" href="./privacy.html" target="_blank" rel="noreferrer">Privacy policy</a>
    </section>
  </main>;
}
