import express from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { randomUUID, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from './config.js';
import { store } from './store.js';
import { authenticate, requireUser, requireAdmin, registerLocal, loginLocal, setCookie, signOut, requestReset, resendVerification, consumeToken, createProfile, validateCredentials, publicUser } from './auth.js';
import { listGames, homeData, searchTokens } from './catalog.js';
import { storage } from './storage.js';
import { importPackage, validateExternal } from './importer.js';
import { achievementDefs, checkAchievements, startSession, touchSession, favorite, issueChallenge, submitChallenge } from './activity.js';
import { generateSite } from './random-site.js';

export const api=express.Router();
const bad=(res,message,status=400)=>res.status(status).json({error:message});
const safeId=s=>typeof s==='string' && /^[a-zA-Z0-9_-]{1,160}$/.test(s);
const cleanGame=g=>{if(!g)return null;const {searchTokens:_,thumbnailKey, bannerKey, ...rest}=g;return rest;};
async function withSaved(games,uid) {
  if(!uid)return games.map(cleanGame);
  return Promise.all(games.map(async g=>({...cleanGame(g),saved:!!await store.get('favorites',uid+'_'+g.id)})));
}
const authLimit=rateLimit({windowMs:15*60000,limit:40,standardHeaders:'draft-8',legacyHeaders:false});
const eventLimit=rateLimit({windowMs:60000,limit:180,standardHeaders:'draft-8',legacyHeaders:false});
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:config.maxZip,files:1,fields:5,fieldSize:1024}});
api.param('id',(req,res,next,id)=>safeId(id)?next():bad(res,'Invalid identifier'));
api.use((req,res,next)=>{
  for(const [k,v] of Object.entries(req.params)) if(!safeId(v)) return bad(res,'Invalid identifier');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const origin=req.headers.origin;
    if(origin && origin!==new URL(config.appOrigin).origin) return bad(res,'Invalid origin',403);
    if(req.headers['sec-fetch-site']==='cross-site') return bad(res,'Cross-site request denied',403);
  }
  next();
});
api.use(authenticate);
api.get('/config',(req,res)=>res.json({
  mode:config.mode,gameOrigin:config.gameOrigin,
  firebase:config.mode==='firebase'?{
    apiKey:process.env.FIREBASE_WEB_API_KEY,authDomain:process.env.FIREBASE_AUTH_DOMAIN,
    projectId:config.projectId,appId:process.env.FIREBASE_WEB_APP_ID,
    storageBucket:process.env.FIREBASE_WEB_STORAGE_BUCKET,
    messagingSenderId:process.env.FIREBASE_WEB_MESSAGING_SENDER_ID,
    measurementId:process.env.FIREBASE_WEB_MEASUREMENT_ID
  }:null,
  externalHosts:config.externalHosts
}));
api.get('/me',(req,res)=>res.json({user:publicUser(req.user)}));
api.post('/auth/register',authLimit,async(req,res)=>{
  const {email,password,username}=req.body||{};
  if(config.mode==='firebase') {
    if(!req.firebase?.uid) return bad(res,'Firebase sign-in required',401);
    validateCredentials(req.firebase.email,'12345678',username);
    await createProfile(req.firebase.uid,username,req.firebase.email,!!req.firebase.email_verified);
  } else setCookie(res,await registerLocal(email,password,username));
  res.json({ok:true});
});
api.post('/auth/login',authLimit,async(req,res)=>{
  if(config.mode!=='local') return bad(res,'Use Firebase authentication');
  setCookie(res,await loginLocal(req.body.email,req.body.password));res.json({ok:true});
});
api.post('/auth/logout',async(req,res)=>{if(config.mode==='local') await signOut(req,res);res.json({ok:true});});
api.post('/auth/reset',authLimit,async(req,res)=>{
  if(config.mode!=='local') return bad(res,'Use Firebase authentication');
  await requestReset(req.body.email);res.json({ok:true});
});
api.post('/auth/resend',authLimit,async(req,res)=>{if(config.mode!=='local') return bad(res,'Use Firebase authentication');if(!req.uid)return bad(res,'Sign in first',401);await resendVerification(req.uid);res.json({ok:true});});
api.post('/auth/consume',authLimit,async(req,res)=>{
  if(config.mode!=='local'||!['verify','reset'].includes(req.body.type)) return bad(res,'Invalid request');
  await consumeToken(req.body.token,req.body.type,req.body.password);res.json({ok:true});
});
api.get('/home',async(req,res)=>{
  const h=await homeData(req.user?.verified?req.uid:null);
  const sections=await Promise.all(h.sections.map(async s=>({...s,games:await withSaved(s.games,req.user?.verified?req.uid:null)})));
  res.json({featured:cleanGame(h.featured),sections,sectionOrder:h.sectionOrder||[]});
});
api.get('/categories',async(req,res)=>{
  const items=await store.query('categories',{order:'title',dir:'asc',limit:100});
  res.json({items:[...items.filter(c=>c.virtual),...items.filter(c=>!c.virtual)]});
});
api.get('/sites/:id',eventLimit,async(req,res)=>{
  const site=await generateSite(req.params.id);
  if(!site)return bad(res,'Site not found',404);
  res.json({...site,games:site.games.map(cleanGame)});
});
api.get('/games',eventLimit,async(req,res)=>{
  const {q='',category='',tag='',sort='new',cursor='',limit=24}=req.query;
  if([q,category,tag,sort,cursor].some(x=>typeof x!=='string') || (cursor&&!safeId(cursor))) return bad(res,'Invalid filters');
  if(q && q.length>100) return bad(res,'Search is too long');
  if(q && !cursor && /^[a-zA-Z -]{1,80}$/.test(q.trim())) await store.set('search_events',randomUUID(),{term:q.trim().toLowerCase(),createdAt:Date.now()});
  const result=await listGames({q,category,tag,sort,cursor,limit});
  res.json({...result,items:await withSaved(result.items,req.user?.verified?req.uid:null)});
});
api.get('/games/:id',async(req,res)=>{
  const g=await store.get('games',req.params.id);
  if(!g || (g.status!=='published' && !(req.user?.verified && ['owner','administrator'].includes(req.user?.role)))) return bad(res,'Game not found',404);
  const related=(await listGames({category:g.category,limit:5})).items.filter(x=>x.id!==g.id).slice(0,4);
  const saved=req.uid?!!await store.get('favorites',req.uid+'_'+g.id):false;
  const rating=req.uid?await store.get('ratings',req.uid+'_'+g.id):null;
  res.json({game:cleanGame(g),related:related.map(cleanGame),saved,ownRating:rating?.value||0});
});
api.get('/random',async(req,res)=>{
  const excluded=typeof req.query.exclude==='string'?req.query.exclude.split(',').slice(0,100):[];
  // Random pivot on a stable random key avoids reading the complete catalog.
  const pivot=Math.random();
  let rows=await store.query('games',{filters:[['status','==','published'],['randomKey','>=',pivot]],order:'randomKey',dir:'asc',limit:24});
  if(!rows.length) rows=await store.query('games',{filters:[['status','==','published']],order:'randomKey',dir:'asc',limit:24});
  const candidates=rows.filter(g=>!excluded.includes(g.id));
  if(!candidates.length) {
    rows=await store.query('games',{filters:[['status','==','published']],order:'randomKey',dir:'asc',limit:100});
    candidates.push(...rows.filter(g=>!excluded.includes(g.id)));
  }
  if(!candidates.length) return bad(res,'No eligible games found',404);
  res.json({id:candidates[Math.floor(Math.random()*candidates.length)].id});
});
api.get('/collections',async(req,res)=>res.json({items:await store.query('collections',{filters:[['status','==','published']],limit:100})}));
api.get('/collections/:id',async(req,res)=>{
  const home=req.params.id==='editor-picks'?await store.get('site_settings','home'):null;
  const c=home?{id:'editor-picks',title:'Editor’s picks',description:'Games selected by the studio.',gameIds:home.picks,status:'published'}:await store.get('collections',req.params.id);
  if(!c||c.status!=='published') return bad(res,'Collection not found',404);
  const games=(await Promise.all(c.gameIds.map(id=>store.get('games',id)))).filter(g=>g?.status==='published');
  res.json({collection:c,games:games.map(cleanGame)});
});
api.post('/sessions',eventLimit,async(req,res)=>{
  const id=req.body.gameId;if(!safeId(id)) return bad(res,'Invalid game');
  const g=await store.get('games',id);if(!g||g.status!=='published') return bad(res,'Game unavailable',404);
  let visitor=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('offset_visitor='))?.slice(15);
  if(!visitor || !/^[a-f0-9]{32}$/.test(visitor)) {
    visitor=randomBytes(16).toString('hex');res.cookie('offset_visitor',visitor,{httpOnly:true,sameSite:'strict',secure:config.production,maxAge:30*86400000,path:'/'});
  }
  res.json(await startSession(g,req.user?.verified?req.uid:null,visitor));
});
api.post('/sessions/:id',eventLimit,async(req,res)=>{await touchSession(req.params.id,req.body.secret,req.body.ended===true);res.json({ok:true});});
api.get('/library/:kind',requireUser,async(req,res)=>{
  const map={favorites:'favorites',history:'play_sessions',achievements:'user_achievements'};
  const c=map[req.params.kind];if(!c)return bad(res,'Unknown library',404);
  const cursor=typeof req.query.cursor==='string'&&safeId(req.query.cursor)?req.query.cursor:'';
  const rows=await store.query(c,{filters:[['uid','==',req.uid]],limit:25,cursor});
  const page=rows.slice(0,24);
  if(c==='user_achievements') return res.json({items:achievementDefs.map(a=>({...a,earned:page.some(p=>p.achievementId===a.id)})),next:null});
  const ids=[...new Set(page.map(r=>r.gameId))];
  const games=(await Promise.all(ids.map(id=>store.get('games',id)))).filter(g=>g?.status==='published');
  res.json({items:games.map(cleanGame),next:rows.length>24?page.at(-1).id:null});
});
api.put('/favorites/:id',requireUser,async(req,res)=>{
  if(typeof req.body.value!=='boolean') return bad(res,'Invalid favorite');
  await favorite(req.uid,req.params.id,req.body.value);await checkAchievements(req.uid);res.json({ok:true});
});
api.put('/ratings/:id',requireUser,async(req,res)=>{
  const value=req.body.value;if(!Number.isInteger(value)||value<1||value>5)return bad(res,'Choose a rating from 1 to 5');
  await store.atomic(async tx=>{
    const g=await tx.get('games',req.params.id),key=req.uid+'_'+req.params.id,old=await tx.get('ratings',key);
    if(g?.status!=='published')throw new Error('Game unavailable');
    const count=(g.ratingCount||0)+(old?0:1),sum=(g.ratingSum||0)-(old?.value||0)+value;
    await tx.set('ratings',key,{uid:req.uid,gameId:g.id,value,createdAt:Date.now()});
    await tx.set('games',g.id,{...g,ratingSum:sum,ratingCount:count,rating:sum/count});
  });res.json({ok:true});
});
api.delete('/history',requireUser,async(req,res)=>{
  // Remove history visibility while retaining anonymous aggregate session analytics.
  let rows;
  do {rows=await store.query('play_sessions',{filters:[['uid','==',req.uid]],limit:100});for(const s of rows) await store.set('play_sessions',s.id,{...s,uid:'',historyCleared:true});} while(rows.length===100);
  res.json({ok:true});
});
api.get('/profiles/:id',async(req,res)=>{
  const name=await store.get('usernames',req.params.id.toLowerCase());const u=name&&await store.get('users',name.uid);
  if(!u || (u.visibility!=='public'&&u.id!==req.uid)) return bad(res,'Profile not available',404);
  const [played,favorites,achievements,scores,saved,earned]=await Promise.all([
    store.count('played_games',[['uid','==',u.id]]),store.count('favorites',[['uid','==',u.id]]),
    store.count('user_achievements',[['uid','==',u.id]]),
    store.query('score_submissions',{filters:[['uid','==',u.id],['verified','==',true]],order:'score',limit:10}),
    store.query('favorites',{filters:[['uid','==',u.id]],limit:8}),
    store.query('user_achievements',{filters:[['uid','==',u.id]],limit:10})
  ]);
  const games=(await Promise.all(saved.map(s=>store.get('games',s.gameId)))).filter(g=>g?.status==='published').map(cleanGame);
  res.json({user:{uid:u.id,username:u.username,avatar:u.avatar,description:u.description,createdAt:u.createdAt},stats:{played,favorites,achievements,playtime:u.totalPlaytime||0},scores:scores.map(s=>({gameId:s.gameId,score:s.score,createdAt:s.createdAt})),games,
    achievements:achievementDefs.filter(a=>earned.some(e=>e.achievementId===a.id))});
});
api.put('/settings',requireUser,async(req,res)=>{
  const body=z.object({description:z.string().max(240),visibility:z.enum(['public','private'])}).parse(req.body);
  await store.set('users',req.uid,{...req.user,...body});res.json({ok:true});
});
api.post('/media',requireUser,upload.single('file'),async(req,res)=>{
  const type=validateImage(req.file);const key='avatars/'+req.uid+'/'+randomUUID()+'.'+type.ext;
  await storage.put(key,req.file.buffer,type.mime);
  await store.set('users',req.uid,{...req.user,avatar:storage.url(key),avatarKey:key});
  if(req.user.avatarKey)await storage.delete(req.user.avatarKey);
  res.json({url:storage.url(key)});
});
export function validateImage(file) {
  if(!file || file.size>5*1024*1024) throw new Error('Image must be under 5 MB');
  const b=file.buffer;
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return {ext:'png',mime:'image/png'};
  if(b[0]===255&&b[1]===216&&b[2]===255) return {ext:'jpg',mime:'image/jpeg'};
  if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP') return {ext:'webp',mime:'image/webp'};
  throw new Error('Use a PNG, JPEG or WebP image');
}
api.get('/leaderboards',async(req,res)=>{
  const period=['weekly','monthly','all'].includes(req.query.period)?req.query.period:'weekly';
  const gameId=typeof req.query.gameId==='string'?req.query.gameId:'';
  if(gameId&&!safeId(gameId)) return bad(res,'Invalid game');
  const filters=[['verified','==',true]];
  if(period!=='all') {const season=await store.get('site_settings','season');filters.push(['seasonId','==',season?.seasonId||'initial']);}
  if(period==='weekly') {const d=new Date();d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));filters.push(['weekKey','==',d.toISOString().slice(0,10)]);}
  if(period==='monthly') filters.push(['monthKey','==',new Date().toISOString().slice(0,7)]);
  if(gameId)filters.push(['gameId','==',gameId]);
  const scores=await store.query('score_submissions',{filters,order:'score',limit:50});
  const rows=[];
  for(const s of scores) {const u=await store.get('users',s.uid);if(u?.visibility==='public'&&!u.suspended) rows.push({username:u.username,gameId:s.gameId,score:s.score,createdAt:s.createdAt});}
  const games=(await listGames({sort:'played',limit:10})).items;
  res.json({scores:rows,games:games.map(cleanGame)});
});
api.post('/scores/challenge',requireUser,eventLimit,async(req,res)=>res.json(await issueChallenge(req.uid,req.body?.sessionId,req.body?.sessionSecret)));
api.post('/scores/submit',requireUser,eventLimit,async(req,res)=>res.json(await submitChallenge(req.uid,req.body.id,req.body.answers)));
api.post('/reports',eventLimit,async(req,res)=>{
  if(req.body.username) {
    const b=z.object({username:z.string().regex(/^[a-zA-Z0-9_]{3,24}$/),reason:z.string().trim().min(5).max(1000)}).parse(req.body);
    const name=await store.get('usernames',b.username.toLowerCase()),u=name&&await store.get('users',name.uid);
    if(!u||u.visibility!=='public'||u.id===req.uid)return bad(res,'Player unavailable',404);
    await store.set('reports',randomUUID(),{targetType:'user',targetId:u.id,targetName:u.username,reason:b.reason,uid:req.uid||'',status:'open',notes:'',createdAt:Date.now()});
    return res.json({ok:true});
  }
  const b=z.object({gameId:z.string().regex(/^[a-zA-Z0-9_-]+$/).max(160),reason:z.string().trim().min(5).max(1000)}).parse(req.body);
  if(!await store.get('games',b.gameId)) return bad(res,'Game not found',404);
  await store.set('reports',randomUUID(),{...b,targetType:'game',targetId:b.gameId,uid:req.uid||'',status:'open',notes:'',createdAt:Date.now()});res.json({ok:true});
});
