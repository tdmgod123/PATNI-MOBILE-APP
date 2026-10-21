import React,{useEffect,useState} from 'react';
import {Smartphone,ShieldCheck,Mail,KeyRound,ArrowRight,Loader2} from 'lucide-react';

export function loginError(error){
  if(error?.code==='over_email_send_rate_limit'||error?.status===429)
    return 'Email limit reached. Wait before requesting another code. The project administrator may need to configure SMTP email delivery.';
  if(error?.code==='email_address_not_authorized')
    return 'Supabase email delivery is limited to project team addresses. Configure SMTP in Supabase to deliver login codes to the owner.';
  if(error?.code==='otp_expired')return 'This code is invalid or expired. Request a new code and use the latest email.';
  return error?.message||'Sign-in failed. Check the connection and try again.';
}
function savedEmail(){try{return sessionStorage.getItem('patni-login-email')||''}catch{return ''}}

export function OwnerLogin({auth,notice}){
  const [email,setEmail]=useState(savedEmail),[sentEmail,setSentEmail]=useState(''),
    [code,setCode]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState(''),
    [remaining,setRemaining]=useState(0);
  useEffect(()=>{if(!remaining)return;const timer=setTimeout(()=>setRemaining(n=>n-1),1000);return()=>clearTimeout(timer)},[remaining]);
  const send=async e=>{
    e?.preventDefault();if(busy||remaining)return;
    const address=email.trim().toLowerCase();
    if(!address){setError('Enter your authorized owner email.');return}
    setBusy('send');setError('');
    try{
      const {error}=await auth.signInWithOtp({email:address,options:{shouldCreateUser:true}});
      if(error)throw error;
      setSentEmail(address);setCode('');setRemaining(60);
      try{sessionStorage.setItem('patni-login-email',address)}catch{}
    }catch(e){setError(loginError(e))}finally{setBusy('')}
  };
  const verify=async e=>{
    e.preventDefault();if(busy)return;
    const token=code.replace(/\s/g,'');
    if(!/^\d{6,8}$/.test(token)){setError('Enter the login code from your latest email.');return}
    setBusy('verify');setError('');
    try{
      const {data,error}=await auth.verifyOtp({email:sentEmail,token,type:'email'});
      if(error)throw error;
      if(!data?.session)throw Error('The sign-in server did not confirm a session. Please retry.');
      setCode(''); // The parent opens the workspace only after the server authorizes its snapshot.
    }catch(e){setError(loginError(e))}finally{setBusy('')}
  };
  const google=async()=>{
    if(busy)return;setBusy('google');setError('');
    try{
      const {error}=await auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/',queryParams:{prompt:'select_account'}}});
      if(error)throw error;
    }catch(e){setError(loginError(e))}finally{setBusy('')}
  };
  return <div className="auth"><section className="auth-card owner-login">
    <div className="brand-icon"><Smartphone/></div><span className="eyebrow">YOUR SHOP. ALL TOGETHER.</span>
    <h1>PATNI MOBILE ZONE</h1><p>Inventory • IMEI • Sales • Accounts</p>
    <div className="auth-note"><ShieldCheck/><span>Sign in with your owner email. Confirmed shop records are saved in your cloud database and available on every device.</span></div>
    {!sentEmail?<form onSubmit={send}>
      <label className="field"><span>Owner email</span><input aria-label="Owner email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Your authorized email address" disabled={!!busy}/></label>
      <button className="primary" disabled={!!busy||remaining>0} type="submit">{busy==='send'?<Loader2 className="spin" size={18}/>:<Mail size={18}/>} {busy==='send'?'Requesting code…':remaining?`Request another code in ${remaining}s`:'Send login code'}</button>
    </form>:<form onSubmit={verify}>
      <p role="status">Code requested for <strong>{sentEmail}</strong>. Check your inbox and spam folder.</p>
      <label className="field"><span>Email login code</span><input aria-label="Email login code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} disabled={!!busy}/></label>
      <button className="primary" disabled={!!busy} type="submit">{busy==='verify'?<Loader2 className="spin" size={18}/>:<KeyRound size={18}/>} {busy==='verify'?'Checking code…':'Verify code and sign in'}</button>
      <div className="login-options"><button className="text-button" type="button" disabled={!!busy||remaining>0} onClick={send}>{remaining?`Resend in ${remaining}s`:'Resend code'}</button><button className="text-button" type="button" disabled={!!busy} onClick={()=>{setSentEmail('');setCode('');setError('')}}>Change email</button></div>
    </form>}
    {(error||notice?.message)&&<p role="alert" className="error-text">{error||notice.message}</p>}
    <div className="login-separator">or</div>
    <button type="button" className="secondary" disabled={!!busy} onClick={google}>{busy==='google'?'Opening Google…':'Continue with Google'} <ArrowRight size={17}/></button>
    <p><a href="/EMAIL-LOGIN.md" target="_blank" rel="noreferrer">Email login setup & help</a> · <a href="/DEVICE-ACCESS.md" target="_blank" rel="noreferrer">Use another device</a></p>
  </section></div>
}
