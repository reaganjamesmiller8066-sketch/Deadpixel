import { seeds, categories } from '../shared/catalog.js';
import { store } from './store.js';
import { config } from './config.js';

export function searchTokens(title,tags,category,developer='') {
  const text=[title,...tags,category,developer].join(' ').toLowerCase();
  const words=text.match(/[a-z0-9]+/g)||[], result=new Set();
  for(const word of words) for(let i=0;i<word.length;i++) for(let n=1;n<=Math.min(24,word.length-i);n++) result.add(word.slice(i,i+n));
  const full=title.toLowerCase();
  for(let i=0;i<full.length;i++) for(let n=1;n<=Math.min(24,full.length-i);n++) result.add(full.slice(i,i+n));
  result.add(title.toLowerCase()); return [...result];
}
export async function seed() {
  const now=Date.now();
  for(const c of categories) if(!await store.get('categories',c.slug)) await store.set('categories',c.slug,{...c,createdAt:now});
  for(const [i,g] of seeds.entries()) {
    if(await store.get('games',g.slug)) continue;
    const art='/art/'+g.slug+'.svg';
    await store.set('games',g.slug,{
      title:g.title,slug:g.slug,sortTitle:g.title.toLowerCase(),randomKey:Math.random(),description:g.description,short:g.short,
      category:g.category,tags:g.tags,developer:'Deadpixel Studio',releaseDate:new Date(now).toISOString().slice(0,10),
      createdAt:now-i*60000,source:'builtin',launchUrl:config.gameOrigin+'/builtin/index.html?game='+g.slug,
      thumbnail:art,banner:i===0?'/art/featured.svg':art,controls:g.controls,
      instructions:g.description,screenSizes:['desktop','tablet','mobile'],inputMethods:['keyboard','touch'],
      requirements:'A modern browser with JavaScript enabled.',featured:i===0,status:'published',playCount:0,favoriteCount:0,
      sandboxPermissions:g.mode==='cipher'?['forms']:['pointer-lock'],
      rating:0,ratingCount:0,totalDuration:0,sessionCount:0,multiplayer:false,
      searchTokens:searchTokens(g.title,g.tags,g.category,'Deadpixel Studio')
    });
  }
  if(!await store.get('collections','studio-selection')) await store.set('collections','studio-selection',{
    title:'Studio selection',description:'A hand-picked set of original arcade and puzzle games.',gameIds:['prism-stack','circuit-trace','mono-puzzle','vector-vault'],status:'published',createdAt:now
  });
  if(!await store.get('site_settings','home')) await store.set('site_settings','home',{
    featuredId:'chrome-drift',sections:[{type:'trending',enabled:true},{type:'new',enabled:true},{type:'picks',enabled:true},{type:'continue',enabled:true},{type:'recommended',enabled:true},{type:'multiplayer',enabled:true},{type:'random',enabled:true},{type:'most',enabled:false}],
    picks:['prism-stack','circuit-trace','mono-puzzle','vector-vault'],createdAt:now
  });
}
export async function listGames(params={}) {
  const {q='',category='',tag='',sort='new',limit=24,cursor='',status='published'}=params;
  const count=Math.max(1,Math.min(48,Number(limit)||24));
  const orders={new:['createdAt','desc'],played:['playCount','desc'],rated:['rating','desc'],az:['sortTitle','asc']};
  const [order,dir]=orders[sort]||orders.new;
  const filters=[['status','==',status]];
  if(category && category!=='all-games') filters.push(['category','==',category]);
  const term=String(q).trim().toLowerCase().slice(0,24);
  if(term) filters.push(['searchTokens','array-contains',term]);
  else if(tag) filters.push(['tags','array-contains',tag]);
  let after=cursor, rows=[], exhausted=false, batches=0;
  // Search and tag both use arrays. Firestore permits only one array-contains per query.
  while(rows.length<count+1 && !exhausted && batches++<10) {
    const batch=await store.query('games',{filters,order,dir,limit:Math.min(100,count+1),cursor:after});
    if(!batch.length) break;
    for(const g of batch) if(!term||!tag||g.tags.includes(tag)) rows.push(g);
    after=batch.at(-1).id; exhausted=batch.length<Math.min(100,count+1);
  }
  return {items:rows.slice(0,count),next:rows.length>count?rows[count-1].id:!exhausted&&batches>=10?after:null};
}
export async function homeData(uid) {
  const settings=await store.get('site_settings','home');
  if(!settings) return {featured:null,sections:[]};
  const featured=await store.get('games',settings.featuredId);
  const sections=[];
  for(const sec of settings.sections||[]) {
    if(!sec.enabled) continue;
    let games=[];
    if(sec.type==='trending'||sec.type==='most') {
      games=await store.query('games',{filters:[['status','==','published']],order:'playCount',limit:12});
      // With no activity yet, show the most recently added games.
      if(!games.some(g=>g.playCount && g.id!==featured?.id)) games=(await listGames({limit:12})).items;
    } else if(sec.type==='new') games=(await listGames({limit:10})).items;
    else if(sec.type==='picks') games=(await Promise.all((settings.picks||[]).map(id=>store.get('games',id)))).filter(Boolean);
    else if(sec.type==='continue' && uid) {
      const sessions=await store.query('play_sessions',{filters:[['uid','==',uid]],limit:8});
      games=(await Promise.all([...new Set(sessions.map(s=>s.gameId))].map(id=>store.get('games',id)))).filter(Boolean);
    } else if(sec.type==='recommended' && uid) {
      const sessions=await store.query('play_sessions',{filters:[['uid','==',uid]],limit:12});
      const first=sessions[0] && await store.get('games',sessions[0].gameId);
      if(first) games=(await listGames({category:first.category,limit:8})).items.filter(g=>g.id!==first.id);
    } else if(sec.type==='multiplayer') games=(await store.query('games',{filters:[['status','==','published'],['multiplayer','==',true]],limit:8}));
    else if(sec.type==='random') games=(await listGames({sort:'az',limit:24})).items.sort(()=>Math.random()-.5).slice(0,6);
    games=games.filter(g=>g.status==='published' && (sec.type!=='trending'||g.id!==featured?.id)).slice(0,8);
    if(games.length) sections.push({type:sec.type,games});
  }
  return {featured:featured?.status==='published'?featured:null,sections,sectionOrder:(settings.sections||[]).filter(s=>s.enabled).map(s=>s.type)};
}
