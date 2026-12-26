import { randomBytes, createHash, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from './config.js';
import { store } from './store.js';

const scrypt=promisify(scryptCb);
const token=()=>randomBytes(32).toString('base64url');
export const digest=s=>createHash('sha256').update(s).digest('hex');
export const publicUser=u=>u?{uid:u.id,username:u.username,avatar:u.avatar||'',description:u.description||'',visibility:u.visibility||'public',createdAt:u.createdAt,role:u.role||'player',verified:!!u.verified,suspended:!!u.suspended}:null;
export async function hashPassword(password,salt=token()) {return salt+':'+(await scrypt(password,salt,64)).toString('hex');}
async function matches(password,stored) {
  if(!stored) return false;
  const [salt,hex]=stored.split(':'); const actual=await scrypt(password,salt,64); const expected=Buffer.from(hex,'hex');
  return expected.length===actual.length && timingSafeEqual(actual,expected);
}
export function validateCredentials(email,password,username) {
  if(typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
  if(typeof password!=='string'||password.length<8||password.length>128) throw new Error('Password must contain 8–128 characters');
  if(username!==undefined && !/^[a-zA-Z0-9_]{3,24}$/.test(username)) throw new Error('Username must be 3–24 letters, numbers or underscores');
}
async function mail(email,type,uid) {
  const secret=token();
  await store.set('auth_tokens',digest(secret),{uid,type,createdAt:Date.now(),expiresAt:Date.now()+3600000});
  const dir=join(config.dataDir,'outbox'); await mkdir(dir,{recursive:true});
  await writeFile(join(dir,Date.now()+'-'+type+'-'+randomBytes(4).toString('hex')+'.json'),JSON.stringify({to:email,type,link:config.appOrigin+'/' + (type==='verify'?'verify':'reset')+'?token='+secret},null,2),{mode:0o600});
}
export async function createProfile(uid,username,email='',verified=false,extra={}) {
  if(!/^[a-zA-Z0-9_]{3,24}$/.test(username)) throw new Error('Invalid username');
  const key=username.toLowerCase();
  await store.atomic(async tx=>{
    const existing=await tx.get('users',uid); const name=await tx.get('usernames',key);
    if(existing) throw new Error('Profile already exists');
    if(name) throw new Error('Username is taken');
    await tx.set('users',uid,{username,usernameLower:key,email,verified,role:'player',visibility:'public',description:'',avatar:'',createdAt:Date.now(),suspended:false,...extra});
    await tx.set('usernames',key,{uid,createdAt:Date.now()});
  });
}
export async function registerLocal(email,password,username) {
  validateCredentials(email,password,username); email=email.trim().toLowerCase();
  const uid=token(), passwordHash=await hashPassword(password), key=digest(email);
  await store.atomic(async tx=>{
    const e=await tx.get('emails',key), n=await tx.get('usernames',username.toLowerCase());
    if(e||n) throw new Error('Email or username is already registered');
    await tx.set('users',uid,{username,usernameLower:username.toLowerCase(),email,passwordHash,verified:false,role:'player',visibility:'public',description:'',avatar:'',createdAt:Date.now(),suspended:false});
    await tx.set('emails',key,{uid,createdAt:Date.now()});
    await tx.set('usernames',username.toLowerCase(),{uid,createdAt:Date.now()});
  });
  await mail(email,'verify',uid); return makeSession(uid);
}
async function makeSession(uid) {
  const secret=token();
  await store.set('auth_sessions',digest(secret),{uid,createdAt:Date.now(),expiresAt:Date.now()+30*86400000});
  return secret;
}
export async function loginLocal(email,password) {
  if(typeof email!=='string'||typeof password!=='string'||password.length>128) throw new Error('Invalid email or password');
  const e=await store.get('emails',digest(email.trim().toLowerCase())); const u=e && await store.get('users',e.uid);
  if(!u || !(await matches(password,u.passwordHash)) || u.suspended) throw new Error('Invalid email or password');
  return makeSession(u.id);
}
export async function requestReset(email) {
  if(typeof email!=='string'||email.length>254) return;
  const e=await store.get('emails',digest(email.trim().toLowerCase()));
  if(e) {const u=await store.get('users',e.uid);if(u) await mail(u.email,'reset',u.id);}
}
export async function resendVerification(uid) {
  const u=await store.get('users',uid); if(u&&!u.verified) await mail(u.email,'verify',uid);
}
export async function consumeToken(secret,type,password) {
  if(typeof secret!=='string'||secret.length>100) throw new Error('Invalid or expired link');
  if(type==='reset') validateCredentials('reset@example.invalid',password);
  const hash=type==='reset'?await hashPassword(password):null;
  await store.atomic(async tx=>{
    const t=await tx.get('auth_tokens',digest(secret));
    if(!t||t.type!==type||t.expiresAt<Date.now()) throw new Error('Invalid or expired link');
    const u=await tx.get('users',t.uid); if(!u) throw new Error('Account unavailable');
    await tx.set('users',u.id,{...u,...(type==='verify'?{verified:true}:{passwordHash:hash})});
    await tx.del('auth_tokens',digest(secret));
    if(type==='reset') await tx.set('session_revocations',u.id,{at:Date.now()});
  });
}
export function setCookie(res,secret) {
  res.cookie('offset_session',secret,{httpOnly:true,sameSite:'strict',secure:config.production,maxAge:30*86400000,path:'/'});
}
export async function signOut(req,res) {
  const cookie=getCookie(req); if(cookie) await store.del('auth_sessions',digest(cookie));
  res.clearCookie('offset_session',{path:'/'});
}
function getCookie(req) {return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('offset_session='))?.slice(15)||'';}
let firebaseAuth;
export async function authenticate(req,res,next) {
  try {
    let uid;
    if(config.mode==='firebase') {
      const bearer=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      if(bearer) {
        if(!firebaseAuth) {const {getAuth}=await import('firebase-admin/auth'); firebaseAuth=getAuth();}
        const decoded=await firebaseAuth.verifyIdToken(bearer,true); uid=decoded.uid; req.firebase=decoded;
      }
    } else {
      const cookie=getCookie(req);
      if(cookie) {
        const s=await store.get('auth_sessions',digest(cookie));
        if(s && s.expiresAt>Date.now()) {
          const rev=await store.get('session_revocations',s.uid);
          if(!rev||rev.at<s.createdAt) uid=s.uid;
        }
      }
    }
    req.uid=uid; req.user=uid?await store.get('users',uid):null;
    if(req.user && req.firebase && !!req.firebase.email_verified!==!!req.user.verified) {
      req.user={...req.user,verified:!!req.firebase.email_verified}; await store.set('users',uid,req.user);
    }
    if(req.user?.suspended) {req.user=null;req.uid=null;}
    next();
  } catch {res.status(401).json({error:'Session expired. Please sign in again.'});}
}
export const requireUser=(req,res,next)=>req.user?.verified?next():res.status(401).json({error:'Sign in with a verified account to continue.'});
export const requireAdmin=(roles=['owner','administrator'])=>(req,res,next)=>req.user?.verified && roles.includes(req.user.role)?next():res.status(403).json({error:'Administrator access required.'});
