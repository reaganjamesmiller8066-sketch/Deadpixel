import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipFixture } from './zip-fixture.js';
mkdirSync('work',{recursive:true});
process.env.DATA_DIR=mkdtempSync('work/test-data-');
process.env.DATA_MODE='local';process.env.STORAGE_MODE='local';
process.env.EXTERNAL_GAME_HOSTS='games.example.org';
const {store}=await import('../server/store.js');
const {seed}=await import('../server/catalog.js');
const {api}=await import('../server/api.js');
const {admin}=await import('../server/admin.js');
const {inspectZip,validateExternal}=await import('../server/importer.js');
const {codePackage}=await import('../server/code-package.js');
const {digest}=await import('../server/auth.js');
const express=(await import('express')).default;

test('persistent platform workflow',async t=>{
  await seed();api.use('/admin',admin);
  const app=express();app.use(express.json());app.use('/api',api);
  app.use((e,req,res,next)=>res.status(400).json({error:e.message}));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port+'/api';
  async function call(path,{method='GET',body,cookie}={}) {
    const headers={};if(cookie)headers.cookie=cookie;
    if(body && !(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body);}
    const r=await fetch(base+path,{method,headers,body});
    return {status:r.status,body:await r.json(),cookie:r.headers.getSetCookie().find(c=>c.startsWith('offset_session='))?.split(';')[0]};
  }
  let cookie,uid;
  try {
    await t.test('catalog, search, categories and random',async()=>{
      const home=await call('/home');assert.equal(home.body.featured.id,'chrome-drift');
      assert.ok(home.body.sections.every(s=>s.games.length));
      const search=await call('/games?q=chrome%20dr');assert.equal(search.body.items[0].id,'chrome-drift');
      const cat=await call('/games?category=puzzle&sort=az&limit=2');
      assert.equal(cat.body.items.length,2);assert.ok(cat.body.next);
      const all=await call('/games?category=all-games&limit=48');
      assert.equal(all.body.items.length,8);
      assert.equal((await call('/categories')).body.items[0].id,'all-games');
      const next=await call('/games?category=puzzle&sort=az&limit=2&cursor='+cat.body.next);
      assert.notEqual(next.body.items[0].id,cat.body.items[0].id);
      assert.ok((await call('/random?exclude=chrome-drift')).body.id!=='chrome-drift');
    });
    await t.test('registration, verification and access control',async()=>{
      const reg=await call('/auth/register',{method:'POST',body:{email:'test@example.org',password:'test-password-123',username:'test_player'}});
      assert.equal(reg.status,200);cookie=reg.cookie;assert.ok(cookie);
      assert.equal((await call('/admin/overview',{cookie})).status,403);
      const out=join(process.env.DATA_DIR,'outbox'),mail=JSON.parse(readFileSync(join(out,readdirSync(out)[0]),'utf8'));
      const token=new URL(mail.link).searchParams.get('token');
      assert.equal((await call('/auth/consume',{method:'POST',body:{type:'verify',token}})).status,200);
      const me=await call('/me',{cookie});assert.equal(me.body.user.verified,true);uid=me.body.user.uid;
      assert.equal((await call('/admin/overview',{cookie})).status,403);
    });
    await t.test('favorites, history, achievements and sessions persist',async()=>{
      assert.equal((await call('/favorites/prism-stack',{method:'PUT',cookie,body:{value:true}})).status,200);
      assert.equal((await call('/favorites/prism-stack',{method:'PUT',cookie,body:{value:true}})).status,200);
      assert.equal((await call('/library/favorites',{cookie})).body.items.length,1);
      const s=await call('/sessions',{method:'POST',cookie,body:{gameId:'prism-stack'}});assert.equal(s.status,200);
      assert.equal((await call('/sessions/'+s.body.id,{method:'POST',body:{secret:s.body.secret,ended:true}})).status,200);
      assert.equal((await call('/library/history',{cookie})).body.items[0].id,'prism-stack');
      assert.equal((await call('/library/achievements',{cookie})).body.items.find(a=>a.id==='first-game').earned,true);
      assert.equal((await call('/history',{method:'DELETE',cookie})).status,200);
      assert.equal((await call('/library/history',{cookie})).body.items.length,0);
    });
    await t.test('archive validation and external URL restrictions',async()=>{
      assert.equal((await inspectZip(zipFixture([['outputs/Krillion.html','<!doctype html><title>Krillion</title>']]))).entry,'outputs/Krillion.html');
      await assert.rejects(inspectZip(zipFixture([['one.html','one'],['two.html','two']])));
      await assert.rejects(inspectZip(zipFixture([['../index.html','bad']])));
      await assert.rejects(inspectZip(zipFixture([['index.html','ok'],['evil.exe','bad']])));
      await assert.rejects(inspectZip(zipFixture([['index.html','ok'],['index.html','again']])));
      await assert.rejects(inspectZip(zipFixture([['index.html','ok']]),true));
      assert.throws(()=>validateExternal('https://127.0.0.1/game'));
      assert.throws(()=>validateExternal('http://games.example.org/game'));
      assert.equal(validateExternal('https://games.example.org/game'),'https://games.example.org/game');
    });
    await t.test('admin import, publish and unpublish',async()=>{
      const u=await store.get('users',uid);await store.set('users',uid,{...u,role:'owner'});
      const metadata={slug:'test-import',title:'Test Import',short:'A test game package',description:'A complete test game package.',
        category:'arcade',tags:['test'],developer:'Test Studio',source:'html5',launchUrl:'',controls:'',instructions:'',requirements:''};
      assert.equal((await call('/admin/games',{method:'POST',cookie,body:metadata})).status,200);
      assert.equal((await call('/games/test-import')).status,404);
      const form=new FormData();form.append('kind','html5');form.append('file',new Blob([zipFixture([['index.html','<!doctype html><h1>Game</h1>']])]),'game.zip');
      const imp=await call('/admin/games/test-import/import',{method:'POST',cookie,body:form});assert.equal(imp.status,200);
      const html='<!doctype html><h1>Code game</h1><script>document.body.dataset.ready="yes"</script>';
      assert.equal((await inspectZip(codePackage(Buffer.from(html)))).files[0].body.toString(),html);
      assert.match((await inspectZip(codePackage(Buffer.from('console.log(1)'), 'javascript'))).files[0].body.toString(),/<script>console/);
      assert.throws(()=>codePackage(Buffer.from('   ')));
      const pasted=new FormData();pasted.append('kind','html5');pasted.append('format','html');
      pasted.append('file',new Blob([html]),'index.html');
      assert.equal((await call('/admin/games/test-import/import',{method:'POST',cookie,body:pasted})).status,200);
      assert.equal((await call('/admin/games/test-import/status',{method:'POST',cookie,body:{status:'published'}})).status,200);
      assert.equal((await call('/games?q=test%20import')).body.items[0].id,'test-import');
      assert.equal((await call('/admin/games/test-import/status',{method:'POST',cookie,body:{status:'draft'}})).status,200);
      assert.equal((await call('/games/test-import')).status,404);
      assert.equal((await call('/admin/games/test-import',{method:'DELETE',cookie})).status,200);
    });
    await t.test('server validates and consumes score challenges',async()=>{
      const {issueChallenge,submitChallenge}=await import('../server/activity.js');
      const c=await issueChallenge(uid);await assert.rejects(submitChallenge(uid,c.id,Array(10).fill(1)));
      const stored=await store.get('score_challenges',c.id);
      await store.set('score_challenges',c.id,{...stored,createdAt:Date.now()-3000});
      const answers=stored.questions.map(q=>q.answer);
      const result=await submitChallenge(uid,c.id,answers);assert.equal(result.correct,10);
      await assert.rejects(submitChallenge(uid,c.id,answers));
      assert.equal((await call('/leaderboards?period=weekly')).body.scores[0].score,result.score);
    });
    await t.test('logout and login',async()=>{
      assert.equal((await call('/auth/logout',{method:'POST',cookie})).status,200);
      assert.equal((await call('/me',{cookie})).body.user,null);
      assert.equal((await call('/auth/login',{method:'POST',body:{email:'test@example.org',password:'test-password-123'}})).status,200);
    });
  } finally {await new Promise(r=>server.close(r));await store.close();}
});
