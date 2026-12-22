import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Modal } from './ui';
import { validTotp, requiredMfaLevel } from './mfa-policy';

export function useMfaGate(auth, user, assurance) {
  const [result,setResult] = useState(null);
  const [attempt,setAttempt] = useState(0);
  const userId = user?.id;
  useEffect(()=>{
    let active=true;
    if (!auth || !userId) { setResult(null); return; }
    (async()=>{
      try {
        const session=await auth.getSession();
        if(session.error || !session.data.session) throw new Error('Session unavailable');
        const {data,error}=await auth.mfa.getAuthenticatorAssuranceLevel(session.data.session.access_token);
        if(error || !data)throw new Error('Verification unavailable');
        if(active)setResult({userId,assurance,attempt,required:requiredMfaLevel(data)});
      } catch { if(active)setResult({userId,assurance,attempt,error:true}); }
    })();
    return ()=>{active=false;};
  },[auth,userId,assurance,attempt]);
  return {
    status: !userId || !auth ? 'ready' : result?.userId!==userId || result?.assurance!==assurance || result?.attempt!==attempt ? 'loading' :
      result.error ? 'error' : result.required ? 'challenge' : 'ready',
    retry:()=>setAttempt(n=>n+1)
  };
}

export function MfaChallenge({auth,onVerified,onSignOut}) {
  const [factors,setFactors]=useState(null), [factorId,setFactorId]=useState('');
  const [code,setCode]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  async function load() {
    setError('');
    try {
      const {data,error}=await auth.mfa.listFactors();
      if(error)throw error;
      const list=(data.all||[]).filter(f=>f.status==='verified'&&f.factor_type==='totp');
      setFactors(list);setFactorId(list[0]?.id||'');
      if(!list.length)setError('No supported authenticator was found. Contact support for account recovery.');
    }catch{setError('Could not load your authenticator. Please retry.');}
  }
  useEffect(()=>{load();},[auth]);
  async function submit(e) {
    e.preventDefault();
    if(!factorId||!validTotp(code)||busy)return;
    setBusy(true);setError('');
    try {
      const {error}=await auth.mfa.challengeAndVerify({factorId,code});
      if(error)throw error;
      onVerified();
    }catch{setError('Could not verify that code. Try a new code.');}
    finally{setBusy(false);}
  }
  return <main className="mfa-screen"><section className="tool-card mfa-card">
    <ShieldCheck size={28}/><h1>Verify your sign-in</h1>
    <p>Enter the six-digit code from your authenticator app.</p>
    <form onSubmit={submit}>
      {factors?.length>1&&<label>Authenticator<select value={factorId} onChange={e=>setFactorId(e.target.value)}>
        {factors.map(f=><option key={f.id} value={f.id}>{f.friendly_name||'Authenticator'}</option>)}
      </select></label>}
      <label>Authentication code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
        value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} required autoFocus/></label>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="primary" disabled={busy||!factorId||!validTotp(code)}>Verify</button>
    </form>
    {!factors&&<button className="secondary" onClick={load}>Retry</button>}
    <button className="text-button" onClick={onSignOut}>Sign out</button>
  </section></main>;
}

export function MfaSettings({auth,onBack}) {
  const [factors,setFactors]=useState([]), [enrollment,setEnrollment]=useState(null);
  const [code,setCode]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [confirm,setConfirm]=useState('');
  async function load() {
    const {data,error}=await auth.mfa.listFactors();
    if(error)throw error;
    setFactors((data.all||[]).filter(f=>f.status==='verified'&&f.factor_type==='totp'));
  }
  useEffect(()=>{load().catch(()=>setError('Could not load authenticators.'));},[auth]);
  async function enroll() {
    setBusy(true);setError('');
    try {
      const {data,error}=await auth.mfa.enroll({factorType:'totp',issuer:'Taskflow'});
      if(error)throw error;
      setEnrollment(data);setCode('');
    }catch{setError('Could not start authenticator setup.');}
    finally{setBusy(false);}
  }
  async function cancel() {
    if(busy)return;
    if(enrollment) {
      setBusy(true);
      try {
        const {error}=await auth.mfa.unenroll({factorId:enrollment.id});
        if(error)throw error;
        setEnrollment(null);setCode('');setError('');
      }catch{setError('Could not remove the unfinished setup. Please retry.');}
      finally{setBusy(false);}
    } else onBack();
  }
  async function verify(e) {
    e.preventDefault();
    if(!validTotp(code)||busy)return;
    setBusy(true);setError('');
    try {
      const {error}=await auth.mfa.challengeAndVerify({factorId:enrollment.id,code});
      if(error)throw error;
      setEnrollment(null);setCode('');await load();
    }catch{setError('Could not verify setup. Try a new code.');}
    finally{setBusy(false);}
  }
  async function remove(id) {
    setBusy(true);setError('');
    try {
      const {error}=await auth.mfa.unenroll({factorId:id});
      if(error)throw error;
      setConfirm('');await load();
    }catch{setError('Could not remove the authenticator.');}
    finally{setBusy(false);}
  }
  return <Modal title="Two-factor authentication" onClose={cancel} className="profile-modal">
    {enrollment ? <form onSubmit={verify}>
      <p>Scan this code with your authenticator app. Keep the setup key private.</p>
      <img className="mfa-qr" src={enrollment.totp.qr_code} alt="Authenticator setup QR code"/>
      <details><summary>Show setup key</summary><code className="mfa-secret">{enrollment.totp.secret}</code></details>
      <label>Authentication code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
        value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} required/></label>
      <button className="primary" disabled={busy||!validTotp(code)}>Verify and enable</button>
    </form> : <>
      <p>Add an authenticator app to protect your account. Keep a backup authenticator available.</p>
      {factors.map(f=><div className="mfa-factor" key={f.id}>
        <span>{f.friendly_name||'Authenticator'}</span>
        {confirm===f.id ? <><button className="secondary" disabled={busy} onClick={()=>setConfirm('')}>Cancel</button>
          <button className="danger" disabled={busy} onClick={()=>remove(f.id)}>Confirm removal</button></> :
          <button className="secondary" disabled={busy} onClick={()=>setConfirm(f.id)}>Remove</button>}
      </div>)}
      <button className="primary" disabled={busy} onClick={enroll}>Add authenticator</button>
    </>}
    {error&&<p role="alert" className="auth-error">{error}</p>}
    <div className="modal-actions"><button className="secondary" disabled={busy} onClick={cancel}>{enrollment?'Cancel setup':'Back to profile'}</button></div>
  </Modal>;
}

export function MfaUnavailable({retry,onSignOut}) {
  return <main className="mfa-screen"><section className="tool-card mfa-card">
    <h1>Could not verify your session</h1><p>Please retry or sign out.</p>
    <button className="primary" onClick={retry}>Retry</button>
    <button className="secondary" onClick={onSignOut}>Sign out</button>
  </section></main>;
}
