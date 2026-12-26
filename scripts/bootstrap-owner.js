import { config } from '../server/config.js';
import { store } from '../server/store.js';
import { digest } from '../server/auth.js';
import { randomUUID } from 'node:crypto';
const email=process.argv[2]?.trim().toLowerCase();
if(!email) throw new Error('Usage: npm run bootstrap-owner -- verified-email');
if(await store.count('users',[['role','==','owner']])) throw new Error('An owner already exists. Use the dashboard to manage roles.');
let uid;
if(config.mode==='firebase') {
  const {getAuth}=await import('firebase-admin/auth');
  const user=await getAuth().getUserByEmail(email);
  if(!user.emailVerified) throw new Error('Verify the account email first');
  uid=user.uid;
} else uid=(await store.get('emails',digest(email)))?.uid;
const user=uid&&await store.get('users',uid);
if(!user?.verified) throw new Error('Create and verify the player account first');
await store.atomic(async tx=>{
  const u=await tx.get('users',uid);await tx.set('users',uid,{...u,role:'owner'});
  await tx.set('admin_logs',randomUUID(),{actor:'operator-cli',action:'owner.bootstrap',target:uid,createdAt:Date.now()});
});
await store.close();console.log('Owner access granted to '+user.username);
