import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { store } from './store.js';
import { digest } from './auth.js';

export const achievementDefs=[
  {id:'first-game',title:'First Game',description:'Launch your first game.',icon:'play'},
  {id:'explorer',title:'Explorer',description:'Play 10 different games.',icon:'compass'},
  {id:'dedicated',title:'Dedicated',description:'Launch 50 games.',icon:'bolt'},
  {id:'collector',title:'Collector',description:'Save 10 favorites.',icon:'heart'},
  {id:'regular',title:'Regular',description:'Play on 3 different days.',icon:'calendar'},
  {id:'developer',title:'Developer',description:'Awarded to DEADPIXEL developers.',icon:'code',manual:true}
];
export async function checkAchievements(uid) {
  if(!uid) return;
  const [user,distinct,favorites,days]=await Promise.all([
    store.get('users',uid),store.count('played_games',[['uid','==',uid]]),
    store.count('favorites',[['uid','==',uid]]),store.count('play_days',[['uid','==',uid]])
  ]);
  const launches=user?.launchCount||0;
  const met=[launches>=1,distinct>=10,launches>=50,favorites>=10,days>=3];
  for(const [i,ok] of met.entries()) if(ok) {
    const a=achievementDefs[i], key=uid+'_'+a.id;
    await store.atomic(async tx=>{const old=await tx.get('user_achievements',key);if(!old) await tx.set('user_achievements',key,{uid,achievementId:a.id,createdAt:Date.now()});});
  }
}
export async function startSession(game,uid,visitor) {
  const secret=randomBytes(32).toString('base64url'), id=randomUUID(), now=Date.now(), day=new Date(now).toISOString().slice(0,10);
  await store.atomic(async tx=>{
    const g=await tx.get('games',game.id);
    const played=uid?await tx.get('played_games',uid+'_'+game.id):null;
    const playedDay=uid?await tx.get('play_days',uid+'_'+day):null;
    const user=uid?await tx.get('users',uid):null;
    if(!g||g.status!=='published') throw new Error('Game unavailable');
    await tx.set('games',g.id,{...g,playCount:(g.playCount||0)+1,sessionCount:(g.sessionCount||0)+1});
    await tx.set('play_sessions',id,{gameId:g.id,uid:uid||'',visitor:visitor||'',secretHash:digest(secret),createdAt:now,lastAt:now,duration:0,ended:false});
    if(uid&&!played) await tx.set('played_games',uid+'_'+g.id,{uid,gameId:g.id,createdAt:now});
    if(uid&&!playedDay) await tx.set('play_days',uid+'_'+day,{uid,createdAt:now});
    if(user) await tx.set('users',uid,{...user,launchCount:(user.launchCount||0)+1});
  });
  if(uid) await checkAchievements(uid);
  return {id,secret};
}
export async function touchSession(id,secret,ended=false) {
  if(typeof secret!=='string'||secret.length>100) throw new Error('Invalid session');
  await store.atomic(async tx=>{
    const s=await tx.get('play_sessions',id);
    if(!s||s.secretHash!==digest(secret)||s.ended) throw new Error('Invalid session');
    const g=await tx.get('games',s.gameId);
    const user=s.uid?await tx.get('users',s.uid):null;
    const now=Date.now(), duration=Math.min(4*3600000,Math.max(0,Math.min(now-s.createdAt,s.duration+Math.min(90000,now-s.lastAt))));
    await tx.set('play_sessions',id,{...s,lastAt:now,duration,ended:ended||duration>=4*3600000});
    if(g) await tx.set('games',g.id,{...g,totalDuration:(g.totalDuration||0)+duration-s.duration});
    if(user) await tx.set('users',user.id,{...user,totalPlaytime:(user.totalPlaytime||0)+duration-s.duration});
  });
}
export async function favorite(uid,gameId,want) {
  return store.atomic(async tx=>{
    const g=await tx.get('games',gameId), key=uid+'_'+gameId, old=await tx.get('favorites',key);
    if(!g||g.status!=='published') throw new Error('Game unavailable');
    if(want && !old) {await tx.set('favorites',key,{uid,gameId,createdAt:Date.now()});await tx.set('games',gameId,{...g,favoriteCount:(g.favoriteCount||0)+1});}
    if(!want && old) {await tx.del('favorites',key);await tx.set('games',gameId,{...g,favoriteCount:Math.max(0,(g.favoriteCount||0)-1)});}
  });
}
export async function issueChallenge(uid,sessionId,sessionSecret) {
  const id=randomUUID(), questions=Array.from({length:10},()=>{
    const a=randomInt(2,30),b=randomInt(2,20),op=randomInt(0,3);
    return op===0?{text:a+' + '+b,answer:a+b}:op===1?{text:a+' × '+b,answer:a*b}:{text:(a+b)+' − '+b,answer:a};
  });
  const season=await store.get('site_settings','season');
  let linkedSession='';
  if(typeof sessionId==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(sessionId)&&typeof sessionSecret==='string') {
    const s=await store.get('play_sessions',sessionId);
    if(s?.uid===uid&&s.gameId==='cipher-sprint'&&!s.ended&&s.secretHash===digest(sessionSecret))linkedSession=s.id;
  }
  await store.set('score_challenges',id,{uid,gameId:'cipher-sprint',seasonId:season?.seasonId||'initial',sessionId:linkedSession,questions,createdAt:Date.now(),used:false});
  return {id,questions:questions.map(q=>q.text)};
}
export async function submitChallenge(uid,id,answers) {
  if(typeof id!=='string'||!Array.isArray(answers)||answers.length!==10||answers.some(a=>!Number.isInteger(a)||Math.abs(a)>10000)) throw new Error('Invalid answers');
  return store.atomic(async tx=>{
    const c=await tx.get('score_challenges',id), now=Date.now();
    if(!c||c.uid!==uid||c.used||now-c.createdAt<2000||now-c.createdAt>600000) throw new Error('Challenge expired or invalid');
    const session=c.sessionId?await tx.get('play_sessions',c.sessionId):null;
    const correct=c.questions.filter((q,i)=>q.answer===answers[i]).length;
    const score=Math.max(0,correct*1000-Math.floor((now-c.createdAt)/1000));
    await tx.set('score_challenges',id,{...c,used:true});
    if(session?.uid===uid&&!session.ended) await tx.set('play_sessions',session.id,{...session,completedAt:now});
    const date=new Date(now), day=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));
    day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));
    await tx.set('score_submissions',id,{uid,gameId:c.gameId,seasonId:c.seasonId,score,correct,verified:true,createdAt:now,weekKey:day.toISOString().slice(0,10),monthKey:date.toISOString().slice(0,7)});
    return {score,correct};
  });
}
