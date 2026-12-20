import React, { useState } from 'react';
import { Check, CheckCircle2, CirclePlay, Code2, Eye, EyeOff, ListChecks, Repeat2 } from 'lucide-react';
import { Brand } from './brand';

export function AuthScreen({supabase}) {
  const [mode,setMode]=useState('signin');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  const redirect=window.location.origin+window.location.pathname;
  function switchMode() {
    setMode(mode==='signin'?'signup':'signin');
    setError('');setNotice('');setPassword('');setShowPassword(false);
  }
  async function submit(e) {
    e.preventDefault();
    if(!supabase)return;
    setBusy(true);setError('');setNotice('');
    try {
      const result=mode==='signin'
        ?await supabase.auth.signInWithPassword({email:email.trim(),password})
        :await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:redirect}});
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
  async function github() {
    setBusy(true);setError('');
    try {
      const {error}=await supabase.auth.signInWithOAuth({provider:'github',options:{redirectTo:redirect}});
      if(error)throw error;
    } catch(e) {setError(e.message||'Could not sign in with GitHub.');setBusy(false);}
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
        pending?<>
          <div className="auth-status-icon"><CheckCircle2 size={28}/></div>
          <h2>Check your email</h2>
          <p>We sent a confirmation link to <strong>{email}</strong>. Open it to finish setting up your Taskflow account.</p>
          {error&&<p className="auth-error" role="alert">{error}</p>}
          {notice&&<p className="auth-notice" role="status">{notice}</p>}
          <button className="primary auth-submit" disabled={busy} onClick={resend}>{busy?'Sending…':'Resend confirmation email'}</button>
          <button className="text-button auth-back" onClick={()=>{setPending(false);setMode('signin');setError('');setNotice('');}}>Back to sign in</button>
        </>:<>
          <h2>{mode==='signin'?'Welcome back':'Create your account'}</h2>
          <p>{mode==='signin'?'Sign in to open your workspace.':'Start planning your tasks and habits.'}</p>
          {import.meta.env.VITE_GITHUB_AUTH_ENABLED==='true'&&<>
            <button className="secondary github-button" disabled={busy} onClick={github}>Continue with GitHub</button>
            <div className="auth-divider">or use email</div>
          </>}
          <form onSubmit={submit}>
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label>
            <label>Password<span className="password-field"><input type={showPassword?'text':'password'} autoComplete={mode==='signin'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters"/>
              <button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
            {error&&<p className="auth-error" role="alert">{error}</p>}
            <button className="primary auth-submit" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in':'Create account'}</button>
          </form>
          <div className="auth-switch-line">{mode==='signin'?'New to Taskflow?':'Already have an account?'} <button className="text-button" onClick={switchMode}>{mode==='signin'?'Create an account':'Sign in'}</button></div>
        </>}
      </div>
    </section>
  </main>;
}
