import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import assert from 'node:assert/strict';
const env=await initializeTestEnvironment({
  projectId:'demo-offset',
  firestore:{rules:readFileSync('firestore.rules','utf8')}
});
try {
  await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'games','sample'),{title:'Sample'});});
  for(const ctx of [env.unauthenticatedContext(),env.authenticatedContext('player'),env.authenticatedContext('owner',{role:'owner'})]) {
    await assertFails(getDoc(doc(ctx.firestore(),'games','sample')));
    await assertFails(setDoc(doc(ctx.firestore(),'users','player'),{role:'owner'}));
  }
  process.env.DATA_MODE='firebase';process.env.FIREBASE_PROJECT_ID='demo-offset';
  const {store}=await import('../server/store.js');
  await store.set('games','server-test',{title:'Server',createdAt:1,status:'published'});
  assert.equal((await store.get('games','server-test')).title,'Server');
  assert.equal((await store.query('games',{filters:[['status','==','published']]})).length,1);
  await store.del('games','server-test');await store.close();
  console.log('Firestore rules and server adapter passed.');
} finally {await env.cleanup();}
