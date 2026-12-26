import assert from 'node:assert/strict';
process.env.DATA_MODE='firebase';process.env.STORAGE_MODE='local';process.env.FIREBASE_PROJECT_ID='demo-offset';
const {store}=await import('../server/store.js');
const {seed}=await import('../server/catalog.js');
const {api}=await import('../server/api.js');
const {admin}=await import('../server/admin.js');
const {getAuth}=await import('firebase-admin/auth');
const express=(await import('express')).default;
await seed();api.use('/admin',admin);
const app=express();app.use(express.json());app.use('/api',api);
app.use((e,req,res,next)=>res.status(400).json({error:e.message}));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port+'/api';
const authHost='http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/';
const email='integration@example.org',password='test-password-123';
async function authCall(action){
  const r=await fetch(authHost+action+'?key=emulator-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));return b;
}
async function call(path,token,method='GET',body){
  const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  return {status:r.status,body:await r.json()};
}
try {
  const created=await authCall('accounts:signUp');
  assert.equal((await call('/auth/register',created.idToken,'POST',{username:'firebase_player'})).status,200);
  assert.equal((await call('/favorites/prism-stack',created.idToken,'PUT',{value:true})).status,401);
  await getAuth().updateUser(created.localId,{emailVerified:true});
  const signed=await authCall('accounts:signInWithPassword');
  assert.equal((await call('/me',signed.idToken)).body.user.verified,true);
  assert.equal((await call('/favorites/prism-stack',signed.idToken,'PUT',{value:true})).status,200);
  assert.equal((await call('/library/favorites',signed.idToken)).body.items[0].id,'prism-stack');
  assert.equal((await call('/admin/overview',signed.idToken)).status,403);
  console.log('Firebase authentication and Firestore workflow passed.');
} finally {await new Promise(r=>server.close(r));await store.close();}
