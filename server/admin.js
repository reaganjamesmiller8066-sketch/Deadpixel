import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { store } from './store.js';
import { requireAdmin, publicUser } from './auth.js';
import { config } from './config.js';
import { searchTokens } from './catalog.js';
import { importPackage, validateExternal } from './importer.js';
import { codePackage } from './code-package.js';
import { storage } from './storage.js';
import { validateImage } from './api.js';
import { checkEmbed } from './embed-check.js';

export const admin=express.Router();
const bad=(res,error,status=400)=>res.status(status).json({error});
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(s);
admin.param('id',(req,res,next,id)=>safeId(id)?next():bad(res,'Invalid identifier'));
const manage=requireAdmin(), moderate=requireAdmin(['owner','administrator','moderator']);
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:config.maxZip,files:1,fields:3,fieldSize:1024}});
async function log(req,action,target) {
  await store.set('admin_logs',randomUUID(),{actor:req.uid,action,target,createdAt:Date.now()});
}
function externalImport(gameId,url,actor) {
  return {gameId,kind:'external',url,actor,createdAt:Date.now(),size:0,status:'ready',publication:'draft',
    errors:[],validation:'HTTPS and host allowlist validated',filename:new URL(url).hostname};
}
admin.post('/embed-check',manage,async(req,res)=>res.json(await checkEmbed(req.body.url)));
const metadata=z.object({
  title:z.string().trim().min(2).max(80),description:z.string().trim().min(10).max(5000),short:z.string().trim().min(5).max(160),
  category:z.string().regex(/^[a-z0-9-]{1,50}$/),tags:z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,32}$/)).max(12),
  developer:z.string().trim().min(1).max(80),releaseDate:z.string().max(10).default(''),
  controls:z.string().max(500).default(''),instructions:z.string().max(3000).default(''),
  requirements:z.string().max(500).default(''),screenSizes:z.array(z.enum(['desktop','tablet','mobile'])).default(['desktop']),
  inputMethods:z.array(z.enum(['keyboard','touch','mouse','gamepad'])).default(['keyboard']),
  sandboxPermissions:z.array(z.enum(['pointer-lock','forms'])).max(2).default(['pointer-lock']),
  source:z.enum(['external','html5','webgl','builtin']),launchUrl:z.string().max(2048).default(''),multiplayer:z.boolean().default(false)
});
async function validateMeta(body,existing) {
  const data=metadata.parse(body);
  const category=await store.get('categories',data.category);
  if(!category || category.virtual) throw new Error('Choose a game genre');
  if(data.source==='builtin' && existing?.source!=='builtin') throw new Error('Built-in source is reserved');
  if(data.source==='external' && data.launchUrl) data.launchUrl=validateExternal(data.launchUrl);
  if(data.source==='html5'||data.source==='webgl') data.launchUrl=existing?.source===data.source?existing.launchUrl:'';
  if(data.source==='builtin') data.launchUrl=existing.launchUrl;
  return {...data,sortTitle:data.title.toLowerCase(),searchTokens:searchTokens(data.title,data.tags,data.category,data.developer)};
}
admin.get('/overview',moderate,async(req,res)=>{
  const [total,published,drafts,players,launches,reports,recent,popular,imports]=await Promise.all([
    store.count('games'),store.count('games',[['status','==','published']]),store.count('games',[['status','==','draft']]),
    store.count('users'),store.count('play_sessions'),store.query('reports',{filters:[['status','==','open']],limit:8}),
    store.query('games',{limit:8}),store.query('games',{order:'playCount',limit:5}),store.query('imports',{limit:500})
  ]);
  res.json({total,published,drafts,players,launches,reports,recent:recent.map(strip),popular:popular.map(strip),
    storageBytes:imports.reduce((n,i)=>n+(i.extractedSize||0),0),storageSample:imports.length===500});
});
function strip(g) {const {searchTokens:_,...rest}=g;return rest;}
admin.get('/games',manage,async(req,res)=>{
  const cursor=safeId(req.query.cursor)?req.query.cursor:'';
  const rows=await store.query('games',{limit:51,cursor});
  res.json({items:rows.slice(0,50).map(strip),next:rows.length>50?rows[49].id:null});
});
admin.get('/games/:id',manage,async(req,res)=>{const g=await store.get('games',req.params.id);if(!g)return bad(res,'Game not found',404);res.json({game:strip(g)});});
admin.post('/games',manage,async(req,res)=>{
  const id=req.body.slug;
  if(typeof id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||id.length>80) return bad(res,'Use a lowercase URL slug');
  const data=await validateMeta(req.body);
  const importId=data.source==='external'&&data.launchUrl?randomUUID():'';
  await store.atomic(async tx=>{
    if(await tx.get('games',id)) throw new Error('Slug already exists');
    await tx.set('games',id,{...data,slug:id,createdAt:Date.now(),randomKey:Math.random(),status:'draft',featured:false,
      thumbnail:'/art/prism-stack.svg',banner:'/art/prism-stack.svg',playCount:0,favoriteCount:0,rating:0,ratingCount:0,totalDuration:0,sessionCount:0,importId});
    if(importId) await tx.set('imports',importId,externalImport(id,data.launchUrl,req.uid));
  });
  await log(req,'game.create',id);res.json({id});
});
admin.put('/games/:id',manage,async(req,res)=>{
  const old=await store.get('games',req.params.id);if(!old)return bad(res,'Game not found',404);
  const data=await validateMeta(req.body,old);
  if(old.status==='published' && (data.source!==old.source||data.launchUrl!==old.launchUrl)) return bad(res,'Unpublish before changing the launch source');
  if(old.status==='published'&&!data.launchUrl) return bad(res,'Unpublish before changing the game source');
  const changed=data.source!==old.source||data.launchUrl!==old.launchUrl;
  const importId=changed?(data.source==='external'&&data.launchUrl?randomUUID():''):old.importId||'';
  await store.atomic(async tx=>{
    await tx.set('games',old.id,{...old,...data,importId});
    if(changed&&importId)await tx.set('imports',importId,externalImport(old.id,data.launchUrl,req.uid));
  });
  await log(req,'game.edit',old.id);res.json({ok:true});
});
admin.post('/games/:id/status',manage,async(req,res)=>{
  const status=req.body.status;if(!['draft','published','archived'].includes(status)) return bad(res,'Invalid status');
  await store.atomic(async tx=>{
    const g=await tx.get('games',req.params.id);if(!g)throw new Error('Game not found');
    const imp=g.importId?await tx.get('imports',g.importId):null;
    if(status==='published') {
      if(!g.launchUrl) throw new Error('Add a playable source before publishing');
      if(g.source==='external') validateExternal(g.launchUrl);
    }
    await tx.set('games',g.id,{...g,status});
    if(imp) await tx.set('imports',imp.id,{...imp,publication:status});
  });
  await log(req,'game.'+status,req.params.id);res.json({ok:true});
});
admin.post('/games/:id/feature',manage,async(req,res)=>{
  await store.atomic(async tx=>{
    const g=await tx.get('games',req.params.id), home=await tx.get('site_settings','home');
    if(!g||g.status!=='published'||!home) throw new Error('Select a published game');
    const previous=home.featuredId?await tx.get('games',home.featuredId):null;
    if(previous && previous.id!==g.id) await tx.set('games',previous.id,{...previous,featured:false});
    await tx.set('games',g.id,{...g,featured:true});await tx.set('site_settings','home',{...home,featuredId:g.id});
  });
  await log(req,'game.feature',req.params.id);res.json({ok:true});
});
admin.delete('/games/:id',manage,async(req,res)=>{
  const g=await store.get('games',req.params.id);if(!g)return bad(res,'Game not found',404);
  let cursor='';
  do {
    const rows=await store.query('imports',{filters:[['gameId','==',g.id]],limit:100,cursor});
    for(const i of rows) {if(i.prefix)await storage.deletePrefix(i.prefix);await storage.delete('imports/'+i.id+'.zip',true);await store.del('imports',i.id);}
    cursor=rows.length===100?rows.at(-1).id:'';
  } while(cursor);
  for(const key of [g.thumbnailKey,g.bannerKey].filter(Boolean)) await storage.delete(key);
  await store.del('games',g.id);await log(req,'game.delete',g.id);res.json({ok:true});
});
admin.post('/games/:id/import',manage,upload.single('file'),async(req,res)=>{
  const g=await store.get('games',req.params.id), kind=req.body.kind;
  if(!g || !['html5','webgl'].includes(kind) || !req.file) return bad(res,'Select a game, package and format');
  if(g.status==='published') return bad(res,'Unpublish before replacing a package');
  const fromCode=req.body.format!==undefined;
  if(fromCode&&kind!=='html5')return bad(res,'Pasted code requires HTML5');
  const buffer=fromCode?codePackage(req.file.buffer,req.body.format):req.file.buffer;
  const result=await importPackage({buffer,gameId:g.id,kind,actor:req.uid,filename:fromCode?'Pasted game code':req.file.originalname});
  await store.set('games',g.id,{...g,source:kind,launchUrl:result.launchUrl,importId:result.id});
  await log(req,'game.import',g.id);res.json(result);
});
admin.post('/games/:id/image',manage,upload.single('file'),async(req,res)=>{
  const g=await store.get('games',req.params.id), field=req.body.field;
  if(!g||!['thumbnail','banner'].includes(field))return bad(res,'Invalid image target');
  const type=validateImage(req.file),key='media/'+g.id+'/'+randomUUID()+'.'+type.ext;
  await storage.put(key,req.file.buffer,type.mime);
  await store.set('games',g.id,{...g,[field]:storage.url(key),[field+'Key']:key});
  if(g[field+'Key'])await storage.delete(g[field+'Key']);
  await log(req,'game.image',g.id);res.json({url:storage.url(key)});
});
admin.get('/imports',manage,async(req,res)=>res.json({items:await store.query('imports',{limit:100})}));
admin.post('/imports/:id/retry',manage,async(req,res)=>{
  const i=await store.get('imports',req.params.id),g=i&&await store.get('games',i.gameId);
  if(!i||!g||g.status==='published') return bad(res,'Import or draft game unavailable');
  if(i.kind==='external') {
    const result=await checkEmbed(i.url);
    await store.set('imports',i.id,{...i,validation:result.message,embedStatus:result.status});
    await log(req,'import.check',i.id);return res.json(result);
  }
  const buffer=await storage.get('imports/'+i.id+'.zip',true);
  const result=await importPackage({buffer,gameId:g.id,kind:i.kind,actor:req.uid,filename:i.filename});
  await store.set('games',g.id,{...g,source:i.kind,launchUrl:result.launchUrl,importId:result.id});
  await log(req,'import.retry',i.id);res.json(result);
});
admin.delete('/imports/:id',manage,async(req,res)=>{
  const i=await store.get('imports',req.params.id);if(!i)return bad(res,'Import not found',404);
  const g=await store.get('games',i.gameId);
  if(g?.importId===i.id) return bad(res,'This import is attached to a game');
  if(i.prefix)await storage.deletePrefix(i.prefix);
  if(i.kind!=='external')await storage.delete('imports/'+i.id+'.zip',true);await store.del('imports',i.id);
  await log(req,'import.delete',i.id);res.json({ok:true});
});
admin.get('/users',manage,async(req,res)=>{
  const q=typeof req.query.q==='string'?req.query.q.toLowerCase().slice(0,24):'';
  const filters=q?[['usernameLower','>=',q],['usernameLower','<=',q+'\uf8ff']]:[];
  const rows=await store.query('users',{filters,order:'usernameLower',dir:'asc',limit:50});
  res.json({items:rows.map(publicUser)});
});
admin.post('/users/:id',manage,async(req,res)=>{
  const {role,suspended}=req.body;
  await store.atomic(async tx=>{
    const u=await tx.get('users',req.params.id);if(!u)throw new Error('User not found');
    if(u.role==='owner' && req.user.role!=='owner') throw new Error('Owner permission required');
    if(u.id===req.uid && role!==undefined && role!==u.role) throw new Error('You cannot change your own role');
    if(role!==undefined && (!['player','moderator','administrator','owner'].includes(role) || req.user.role!=='owner')) throw new Error('Only the owner can manage roles');
    if(suspended!==undefined && (typeof suspended!=='boolean'||u.id===req.uid||u.role==='owner')) throw new Error('Cannot change this suspension');
    await tx.set('users',u.id,{...u,...(role!==undefined?{role}:{}),...(suspended!==undefined?{suspended}:{})});
  });
  await log(req,'user.update',req.params.id);res.json({ok:true});
});
admin.get('/reports',moderate,async(req,res)=>res.json({items:await store.query('reports',{limit:100})}));
admin.post('/reports/:id',moderate,async(req,res)=>{
  const b=z.object({status:z.enum(['open','reviewing','resolved','dismissed']),notes:z.string().max(2000)}).parse(req.body);
  const r=await store.get('reports',req.params.id);if(!r)return bad(res,'Report not found',404);
  await store.set('reports',r.id,{...r,...b});await log(req,'report.review',r.id);res.json({ok:true});
});
admin.get('/home',manage,async(req,res)=>res.json({settings:await store.get('site_settings','home')}));
admin.put('/home',manage,async(req,res)=>{
  const b=z.object({
    featuredId:z.string().regex(/^[a-zA-Z0-9_-]+$/),
    sections:z.array(z.object({type:z.enum(['trending','new','picks','continue','recommended','multiplayer','random','most']),enabled:z.boolean()})).max(8),
    picks:z.array(z.string().regex(/^[a-zA-Z0-9_-]+$/)).max(20)
  }).parse(req.body);
  if(new Set(b.sections.map(s=>s.type)).size!==b.sections.length) return bad(res,'Duplicate sections');
  const g=await store.get('games',b.featuredId);if(g?.status!=='published')return bad(res,'Featured game must be published');
  for(const id of b.picks) if((await store.get('games',id))?.status!=='published') return bad(res,'Picks must be published');
  const old=await store.get('site_settings','home');const prev=old&&await store.get('games',old.featuredId);
  if(prev&&prev.id!==g.id)await store.set('games',prev.id,{...prev,featured:false});
  await store.set('games',g.id,{...g,featured:true});await store.set('site_settings','home',{...old,...b});
  await log(req,'home.update','home');res.json({ok:true});
});
admin.get('/collections',manage,async(req,res)=>res.json({items:await store.query('collections',{limit:100})}));
admin.put('/collections/:id',manage,async(req,res)=>{
  const b=z.object({title:z.string().min(2).max(80),description:z.string().max(500),gameIds:z.array(z.string().regex(/^[a-zA-Z0-9_-]+$/)).max(40),status:z.enum(['draft','published'])}).parse(req.body);
  for(const id of b.gameIds) if(!await store.get('games',id))return bad(res,'Unknown game: '+id);
  const old=await store.get('collections',req.params.id);
  await store.set('collections',req.params.id,{...b,createdAt:old?.createdAt||Date.now()});
  await log(req,'collection.update',req.params.id);res.json({ok:true});
});
admin.delete('/collections/:id',manage,async(req,res)=>{await store.del('collections',req.params.id);await log(req,'collection.delete',req.params.id);res.json({ok:true});});
admin.get('/analytics',moderate,async(req,res)=>{
  const [sessions,searches,users,favorites]=await Promise.all([
    store.query('play_sessions',{limit:500}),store.query('search_events',{limit:500}),
    store.query('users',{limit:500}),store.query('favorites',{limit:500})
  ]);
  const games=await Promise.all([...new Set(sessions.map(s=>s.gameId))].map(id=>store.get('games',id)));
  const category=Object.fromEntries(games.filter(Boolean).map(g=>[g.id,g.category])),cats={},terms={},fav={};
  for(const s of sessions) cats[category[s.gameId]||'unknown']=(cats[category[s.gameId]||'unknown']||0)+1;
  for(const s of searches) terms[s.term]=(terms[s.term]||0)+1;
  for(const f of favorites) fav[f.gameId]=(fav[f.gameId]||0)+1;
  res.json({sample:sessions.length,launches:await store.count('play_sessions'),uniqueVisitors:new Set(sessions.map(s=>s.visitor).filter(Boolean)).size,
    returningPlayers:new Set(sessions.filter(s=>s.uid).map(s=>s.uid).filter(id=>sessions.filter(t=>t.uid===id).length>1)).size,
    registrations:users.length,averageDuration:sessions.length?Math.round(sessions.reduce((n,s)=>n+s.duration,0)/sessions.length):0,
    categories:cats,searches:terms,favorites:fav,sampleLimit:500});
});
admin.get('/season',manage,async(req,res)=>res.json({season:await store.get('site_settings','season')}));
admin.post('/season/reset',manage,async(req,res)=>{
  const season={seasonId:randomUUID(),createdAt:Date.now()};
  await store.set('site_settings','season',season);await log(req,'season.reset',season.seasonId);res.json({season});
});
