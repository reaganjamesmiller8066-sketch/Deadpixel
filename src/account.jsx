import React,{useState} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {ArrowRight,Mail,Upload,UserRound,RefreshCw} from 'lucide-react';
import {useApp} from './context.jsx';
import {request} from './api.js';
import {PageHead,Empty} from './components.jsx';

export function AuthPage({mode}) {
  const {auth,refresh,notify}=useApp(),navigate=useNavigate(),[params]=useSearchParams();
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[username,setUsername]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  const titles={login:'Sign in',register:'Create an account',forgot:'Reset password',verify:'Verify email',reset:'Choose a password'};
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try {
      if(mode==='register') {
        if(auth) {await auth.register(email,password);await request('/auth/register',{method:'POST',body:{username}});}
        else await request('/auth/register',{method:'POST',body:{email,password,username}});
        await refresh();notify('Account created. Check your email to verify.');navigate('/settings');
      } else if(mode==='login') {
        if(auth)await auth.login(email,password);else await request('/auth/login',{method:'POST',body:{email,password}});
        const u=await refresh();if(!u){setError('Complete your profile to continue.');navigate('/register');}else navigate('/');
      } else if(mode==='forgot') {
        if(auth)await auth.reset(email);else await request('/auth/reset',{method:'POST',body:{email}});
        setDone(true);
      } else {
        await request('/auth/consume',{method:'POST',body:{type:mode,token:params.get('token'),password}});setDone(true);
        if(mode==='verify')await refresh();
      }
    } catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <div className="auth-wrap"><div className="auth-card"><div className="eyebrow"><span className="blue-square"/> PLAYER ACCESS</div><h1>{titles[mode]}</h1>
    {done?<div className="success-box">{mode==='forgot'?'If the account exists, a reset link has been sent.':mode==='verify'?'Email verified.':'Password updated.'}<p><Link className="text-link" to="/login">Go to sign in <ArrowRight size={16}/></Link></p></div>:
    <form className="form-stack" onSubmit={submit}>
      {['login','register','forgot'].includes(mode)&&<label>Email address<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      {mode==='register'&&<label>Username<input autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required value={username} onChange={e=>setUsername(e.target.value)}/><small>3–24 letters, numbers or underscores.</small></label>}
      {['login','register','reset'].includes(mode)&&<label>Password<input type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={8} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
      {mode==='verify'&&<p>Confirm your email address to activate your account.</p>}
      {error&&<div className="error-box" role="alert">{error}</div>}
      <button className="button primary" disabled={busy}>{busy?'Working…':titles[mode]} <ArrowRight size={17}/></button>
    </form>}
    <div className="auth-links">{mode==='login'?<><Link to="/register">Create an account</Link><Link to="/forgot">Forgot password?</Link></>:<Link to="/login">Back to sign in</Link>}</div>
  </div></div>;
}
export function SettingsPage(){
  const {user,auth,refresh,notify,logout}=useApp(),[description,setDescription]=useState(user?.description||''),[visibility,setVisibility]=useState(user?.visibility||'public'),[busy,setBusy]=useState(false);
  async function save(e){e.preventDefault();setBusy(true);try{await request('/settings',{method:'PUT',body:{description,visibility}});await refresh();notify('Settings saved');}catch(err){notify(err.message);}finally{setBusy(false);}}
  async function resend(){try{if(auth)await auth.resend();else await request('/auth/resend',{method:'POST'});notify('Verification email sent');}catch(e){notify(e.message);}}
  async function check(){try{if(auth)await auth.refresh();const u=await refresh();notify(u?.verified?'Email verified':'Email is not verified yet');}catch(e){notify(e.message);}}
  async function avatar(e){const file=e.target.files?.[0];if(!file)return;const form=new FormData();form.append('file',file);try{await request('/media',{method:'POST',body:form});await refresh();notify('Avatar updated');}catch(err){notify(err.message);}e.target.value='';}
  return <><PageHead eyebrow="PLAYER / SETTINGS" title="Settings" description="Manage your profile and account."/>
    {!user?<Empty title="Sign in to manage settings"><Link className="button primary" to="/login">Sign in</Link></Empty>:
    <div className="settings-panel">
      {!user.verified&&<div className="notice"><Mail size={20}/><div><strong>Verify your email</strong><p>Verify your address to save games and use player features.</p><button className="button secondary" onClick={resend}>Resend email</button> <button className="button secondary" onClick={check}><RefreshCw size={15}/> Check status</button></div></div>}
      <div className="profile-panel">{user.avatar?<img src={user.avatar} alt="Avatar"/>:<div className="avatar-placeholder"><UserRound size={26}/></div>}<div><h2>{user.username}</h2><label className="upload-label"><Upload size={15}/> Change avatar<input type="file" accept="image/png,image/jpeg,image/webp" onChange={avatar} disabled={!user.verified}/></label></div></div>
      <form className="form-stack" onSubmit={save}><label>Profile description<textarea maxLength={240} value={description} onChange={e=>setDescription(e.target.value)} placeholder="A short description"/></label>
        <label>Profile visibility<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="public">Public</option><option value="private">Private</option></select></label>
        <button className="button primary" disabled={busy||!user.verified}>Save settings</button>
      </form><button className="button secondary signout" onClick={()=>logout().catch(e=>notify(e.message))}>Sign out</button>
    </div>}
  </>;
}
