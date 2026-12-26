import React,{useEffect,useState,useRef} from 'react';
import {Link,Navigate,useLocation,useNavigate,useParams, useSearchParams} from 'react-router-dom';
import {Play,Bookmark,Shuffle,ArrowUpRight,ArrowRight,Search,SlidersHorizontal,Maximize,RotateCw,Flag,ExternalLink,Volume2,Clock,Layers,Trophy,Gamepad2,Check,Upload,Trash2,UserRound,LogOut} from 'lucide-react';
import {useApp} from './context.jsx';
import {request,readRecent,sessionGames,addRecent} from './api.js';
import {Cards,CardSkeleton,SectionHead,PageHead,Loading,Empty,ErrorBox,RandomButton,GenerateSiteButton} from './components.jsx';
import EditorialCollage from './EditorialCollage.jsx';
import InteractiveSticker from './InteractiveSticker.jsx';

export function useResource(path) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[version,setVersion]=useState(0);
  useEffect(()=>{
    if(!path)return;let live=true;setData(null);setError('');
    request(path).then(r=>{if(live)setData(r);}).catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[path,version]);
  return {data,error,retry:()=>setVersion(v=>v+1)};
}
const labels={trending:'Trending now',new:'Recently added',picks:"Editor’s picks",continue:'Continue playing',recommended:'Recommended for you',multiplayer:'Popular multiplayer',random:'Random discoveries',most:'Most played'};
export function Home() {
  const {data,error,retry}=useResource('/home');
  const {user,toggleFavorite,notify,categories}=useApp();const [saved,setSaved]=useState(false);
  const [guestGames,setGuestGames]=useState([]);
  useEffect(()=>{let live=true;if(!user?.verified)Promise.all(readRecent().slice(0,4).map(id=>request('/games/'+id).then(r=>r.game).catch(()=>null))).then(g=>{if(live)setGuestGames(g.filter(Boolean));});return()=>{live=false;};},[user?.verified]);
  const f=data?.featured;
  useEffect(()=>{let live=true;if(f&&user?.verified)request('/games/'+f.id).then(r=>{if(live)setSaved(r.saved);}).catch(()=>{});return()=>{live=false;};},[f?.id,user?.uid]);
  async function save(){try{if(await toggleFavorite(f.id,!saved))setSaved(!saved);}catch(e){notify(e.message);}}
  if(error)return <ErrorBox error={error} retry={retry}/>;if(!data)return <><div className="feed-heading"><div className="eyebrow"><span className="blue-square"/> DISCOVERY FEED</div></div><div className="hero skeleton-hero"/><section className="discovery-section"><CardSkeleton/></section></>;
  let index=0;
  return <div className="home">
    <div className="feed-heading"><div className="eyebrow"><span className="blue-square"/> DISCOVERY FEED</div><Link to="/random" className="feed-random"><Shuffle size={15}/> Surprise me <ArrowUpRight size={14}/></Link></div>
    {f&&<section className="hero has-collage" aria-label="Featured game">
      <EditorialCollage art={f.banner==='/art/featured.svg'?null:(f.banner||f.thumbnail)}/>
      <div className="hero-shade"/>
      <div className="hero-content">
        <div className="featured-label"><span className="feature-diamond"/> FEATURED GAME</div>
        <h1 className={f.title.length>16?'long-feature-title':undefined}>{f.title}</h1>
        <p>{f.short}</p>
        <div className="hero-actions"><Link className="button primary-light" to={'/games/'+f.id}><Play size={17} fill="currentColor"/> Play game <ArrowUpRight size={17}/></Link>
          <button className={'button hero-save '+(saved?'is-saved':'')} onClick={save} aria-pressed={saved}><Bookmark size={18} fill={saved?'currentColor':'none'}/> {saved?'Saved':'Save'}</button></div>
      </div>
      <div className="hero-print-note" aria-hidden="true"><span>DP / DISCOVERY</span><i/> <span>ARCADE ARCHIVE</span></div>
    </section>}
    <section className="site-generator">
      <div className="site-generator-mark" aria-hidden="true">✦</div>
      <div><div className="eyebrow"><span className="blue-square"/> SITE GENERATOR</div>
        <h2>Make a random arcade site</h2><p>Explore a themed page of games and share its link.</p></div>
      <GenerateSiteButton/>
    </section>
    <section className="arcade-index" aria-label="Browse game categories">
      <div className="index-cover"><InteractiveSticker kind="star" label="Sparkle the index star"/><small aria-hidden="true">DP / INDEX</small></div>
      <div className="index-content"><div className="index-heading"><span>CATALOG / 01</span><h2>Browse by category</h2></div>
        <div className="index-links">{categories.map(c=><Link key={c.id} to={'/category/'+c.id}>{c.title}<ArrowUpRight size={14}/></Link>)}</div>
      </div>
    </section>
    {[...data.sections,...(!user?.verified&&guestGames.length&&data.sectionOrder?.includes('continue')?[{type:'continue',games:guestGames}]:[])].sort((a,b)=>data.sectionOrder.indexOf(a.type)-data.sectionOrder.indexOf(b.type)).map(s=>{
      index++; const id=String(index).padStart(2,'0');
      const link=s.type==='trending'||s.type==='most'?'/trending':s.type==='new'?'/new':s.type==='picks'?'/collections/editor-picks':s.type==='continue'?'/history':'/games';
      return <section className="discovery-section" key={s.type}>
        <SectionHead index={id} title={labels[s.type]} link={link}/>
        <Cards games={s.games.slice(0,4)}/>
      </section>;
    })}
    <div className="home-explore"><div><div className="eyebrow">EXPLORE / LIBRARY</div><h2>Find your next game.</h2></div><div><Link className="button primary" to="/games">Browse all games <ArrowRight size={17}/></Link><RandomButton/></div></div>
  </div>;
}
export function Library({mode='games'}) {
  const {categories}=useApp(),params=useParams(),[searchParams,setSearchParams]=useSearchParams();
  const category=mode==='category'?params.slug:searchParams.get('category')||'';
  const initialQ=searchParams.get('q')||'';
  const [q,setQ]=useState(initialQ),[debounced,setDebounced]=useState(initialQ),[sort,setSort]=useState(mode==='trending'?'played':'new'),[tag,setTag]=useState(searchParams.get('tag')||'');
  const [items,setItems]=useState([]),[next,setNext]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const path=useLocation().pathname;
  useEffect(()=>{setQ(initialQ);setDebounced(initialQ);setSort(mode==='trending'?'played':'new');setTag(searchParams.get('tag')||'');},[path,initialQ,mode,searchParams.get('tag')]);
  useEffect(()=>{const t=setTimeout(()=>setDebounced(q.trim()),280);return()=>clearTimeout(t);},[q]);
  function url(cursor=''){
    const p=new URLSearchParams({q:debounced,category,tag,sort,limit:'12'});if(cursor)p.set('cursor',cursor);return '/games?'+p;
  }
  useEffect(()=>{
    let live=true;setLoading(true);setError('');setItems([]);setNext(null);
    request(url()).then(r=>{if(live){setItems(r.items);setNext(r.next);}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[debounced,category,sort,tag,retry]);
  async function more(){setLoading(true);try{const r=await request(url(next));setItems(v=>[...v,...r.items]);setNext(r.next);}catch(e){setError(e.message);}finally{setLoading(false);}}
  const title=mode==='category'?categories.find(c=>c.id===category)?.title||'Category':mode==='trending'?'Trending games':mode==='new'?'Recently added':mode==='search'?'Search results':'Game library';
  const descriptions={games:'Browse the complete collection of browser games.',category:categories.find(c=>c.id===category)?.description,trending:'The games getting the most plays across the arcade.',new:'The latest additions to the arcade.',search:'Find games by title, tag or developer.'};
  return <><PageHead eyebrow="DISCOVERY / LIBRARY" title={title} description={descriptions[mode]}><RandomButton/></PageHead>
    <div className="filter-bar"><label className="filter-search"><Search size={18}/><input placeholder="Search the library" value={q} onChange={e=>setQ(e.target.value)}/></label>
      {mode!=='category'&&<select aria-label="Category" value={category} onChange={e=>{const p=new URLSearchParams(searchParams);e.target.value?p.set('category',e.target.value):p.delete('category');setSearchParams(p);}}>
        <option value="">All categories</option>{categories.filter(c=>!c.virtual).map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select>}
      <input className="tag-filter" placeholder="Filter by tag" aria-label="Filter by tag" value={tag} onChange={e=>setTag(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,''))}/>
      <label className="sort-select"><SlidersHorizontal size={16}/><select aria-label="Sort games" value={sort} onChange={e=>setSort(e.target.value)}><option value="new">Recently added</option><option value="played">Most played</option><option value="rated">Highest rated</option><option value="az">A–Z</option></select></label>
    </div>
    {error&&<ErrorBox error={error} retry={()=>setRetry(v=>v+1)}/>}
    {loading&&!items.length?<CardSkeleton/>:items.length?<Cards games={items}/>:!error&&<Empty title="No games found"><p>Try a different search or filter.</p></Empty>}
    {next&&<div className="load-more"><button className="button secondary" disabled={loading} onClick={more}>{loading?'Loading…':'Load more'} <ArrowRight size={16}/></button></div>}
  </>;
}
export function RandomPage() {
  const navigate=useNavigate();const [error,setError]=useState('');
  const {search}=useLocation();
  useEffect(()=>{let live=true;const exclude=new URLSearchParams(search).has('include')?[]:sessionGames();
    request('/random?exclude='+encodeURIComponent(exclude.join(','))).then(r=>{if(live)navigate('/games/'+r.id,{replace:true});}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[navigate,search]);
  return error?<Empty title="No games available"><p>{error}</p><Link className="button primary" to="/random?include=1">Include played games</Link><Link className="button secondary" to="/games">Back to library</Link></Empty>:<Loading/>;
}
export function GamePage() {
  const {slug}=useParams(),{data,error,retry}=useResource('/games/'+slug);
  if(error)return <ErrorBox error={error} retry={retry}/>;
  if(!data)return <Loading/>;
  return <Player key={slug} data={data}/>;
}
function Player({data}) {
  const {game:g,related}=data,{user,notify,toggleFavorite,config}=useApp();
  const [saved,setSaved]=useState(data.saved),[status,setStatus]=useState('loading'),[reload,setReload]=useState(0),[report,setReport]=useState(false),[reason,setReason]=useState('');
  const [rating,setRating]=useState(data.ownRating||0);
  const [ready,setReady]=useState(false);
  useEffect(()=>{setReady(true);},[]);
  const frame=useRef(null),viewport=useRef(null),session=useRef(null);
  useEffect(()=>{
    if(g.status!=='published')return;
    let live=true;
    request('/sessions',{method:'POST',body:{gameId:g.id}}).then(s=>{if(live)session.current=s;}).catch(e=>notify(e.message));
    addRecent(g.id);
    return()=>{live=false;const s=session.current;if(s){request('/sessions/'+s.id,{method:'POST',body:{secret:s.secret,ended:true},keepalive:true}).catch(()=>{});session.current=null;}};
  },[g.id]);
  useEffect(()=>{
    const interval=setInterval(()=>{const s=session.current;if(s)request('/sessions/'+s.id,{method:'POST',body:{secret:s.secret}}).catch(()=>{});},30000);
    const end=()=>{const s=session.current;if(s)navigator.sendBeacon('/api/sessions/'+s.id,new Blob([JSON.stringify({secret:s.secret,ended:true})],{type:'application/json'}));};
    window.addEventListener('pagehide',end);
    return()=>{clearInterval(interval);window.removeEventListener('pagehide',end);};
  },[]);
  useEffect(()=>{setStatus('loading');const t=setTimeout(()=>setStatus(s=>s==='loading'?'timeout':s),15000);return()=>clearTimeout(t);},[reload]);
  useEffect(()=>{
    async function onMessage(e) {
      if(g.source!=='builtin'||g.id!=='cipher-sprint'||e.source!==frame.current?.contentWindow||e.origin!==config.gameOrigin) return;
      const d=e.data;if(!d||typeof d.requestId!=='string'||!['offset:challenge','offset:submit'].includes(d.type))return;
      let result=null;
      try {if(user?.verified) result=await request(d.type==='offset:challenge'?'/scores/challenge':'/scores/submit',{method:'POST',body:{...d,sessionId:session.current?.id,sessionSecret:session.current?.secret}});}catch(err){notify(err.message);}
      e.source?.postMessage({type:'offset:response',requestId:d.requestId,result},e.origin);
    }
    window.addEventListener('message',onMessage);return()=>window.removeEventListener('message',onMessage);
  },[g.id,g.source,user,config]);
  async function save(){try{if(await toggleFavorite(g.id,!saved))setSaved(!saved);}catch(e){notify(e.message);}}
  async function rate(value){if(!user?.verified){notify('Sign in with a verified account to rate games.');return;}
    try{await request('/ratings/'+g.id,{method:'PUT',body:{value}});setRating(value);notify('Rating saved');}catch(e){notify(e.message);}}
  async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await viewport.current.requestFullscreen();}catch{notify('Fullscreen is unavailable in this browser.');}}
  async function sendReport(e){e.preventDefault();try{await request('/reports',{method:'POST',body:{gameId:g.id,reason}});setReport(false);setReason('');notify('Report submitted');}catch(err){notify(err.message);}}
  const allowed=g.source==='external'?(()=>{try{return config.externalHosts.includes(new URL(g.launchUrl).hostname);}catch{return false;}})():true;
  return <>
    <div className="breadcrumbs"><Link to="/games">Games</Link><span>/</span><Link to={'/category/'+g.category}>{g.category}</Link><span>/</span><span>{g.title}</span></div>
    <PageHead eyebrow="GAME PLAYER" title={g.title} description={g.short}/>
    {g.source==='external'&&<div className="external-notice"><span>External hosts may block embedding. If the game is blank, open it directly.</span><a className="text-link" href={g.launchUrl} target="_blank" rel="noopener noreferrer">Open externally <ExternalLink size={15}/></a></div>}
    <div className="player-shell"><div className="player-toolbar"><span><span className="live-dot"/> GAME VIEWPORT</span><div>
      <button className="button secondary" disabled={!ready} onClick={save}><Bookmark size={17} fill={saved?'currentColor':'none'}/> {saved?'Saved':'Save game'}</button>
      <button className="button secondary" onClick={()=>setReport(true)}><Flag size={16}/> Report</button>
      <button className="icon-button" aria-label="Reload game" title="Reload game" onClick={()=>setReload(v=>v+1)}><RotateCw size={18}/></button>
      <button className="icon-button" aria-label="Fullscreen game" title="Fullscreen" onClick={full}><Maximize size={18}/></button>
    </div></div>
      <div className="viewport" ref={viewport}>
        {allowed&&g.launchUrl&&<iframe ref={frame} key={reload} src={g.launchUrl} title={g.title+' game'} referrerPolicy="strict-origin-when-cross-origin" sandbox={['allow-scripts','allow-same-origin',...(g.sandboxPermissions||(g.id==='cipher-sprint'&&g.source==='builtin'?['forms']:['pointer-lock'])).map(p=>'allow-'+p)].join(' ')} allow="fullscreen; autoplay" onLoad={()=>setStatus('loaded')} onError={()=>setStatus('timeout')}/>}
        {status==='loading'&&<div className="viewport-overlay"><Loading/></div>}
        {(status==='timeout'||!allowed||!g.launchUrl)&&<div className="viewport-overlay"><Empty title="Game could not load"><p>Try again or return to the library.</p><button className="button primary" onClick={()=>setReload(v=>v+1)}>Retry</button> <Link className="button secondary" to="/games">Library</Link></Empty></div>}
      </div>
    </div>
    <div className="game-details"><div><div className="eyebrow"><span className="blue-square"/> HOW TO PLAY</div><h2>Instructions</h2><p>{g.instructions}</p><h3>Controls</h3><p>{g.controls}</p>
      {g.status==='published'&&<><h3>Rate this game</h3><div className="rating-buttons">{[1,2,3,4,5].map(n=><button key={n} className={'mini '+(rating===n?'selected-rating':'')} onClick={()=>rate(n)} aria-label={'Rate '+n+' out of 5'} aria-pressed={rating===n}>{n}</button>)}</div></>}
    </div>
      <aside><span>Category</span><Link to={'/category/'+g.category}>{g.category}</Link><span>Developer</span><strong>{g.developer}</strong><span>Tags</span><div className="tags">{g.tags.map(t=><Link to={'/games?tag='+t} key={t}>{t}</Link>)}</div></aside></div>
    {!!related.length&&<section className="discovery-section"><SectionHead title="Related games" link={'/category/'+g.category}/><Cards games={related}/></section>}
    {report&&<div className="modal-backdrop"><form className="dialog" role="dialog" aria-modal="true" aria-label="Report game" onSubmit={sendReport}><h2>Report game</h2><label>What happened?<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="form-actions"><button className="button primary">Submit report</button><button type="button" className="button secondary" onClick={()=>setReport(false)}>Cancel</button></div></form></div>}
  </>;
}
export function Collections() {
  const {data,error,retry}=useResource('/collections');if(error)return <ErrorBox error={error} retry={retry}/>;if(!data)return <Loading/>;
  return <><PageHead eyebrow="CURATED / LIBRARY" title="Collections" description="Hand-picked groups of games from the studio."/>
    {data.items.length?<div className="collection-grid">{data.items.map(c=><Link className="collection-card" to={'/collections/'+c.id} key={c.id}><div className="collection-mark"><Layers size={34}/></div><h2>{c.title}</h2><p>{c.description}</p><span>{c.gameIds.length} games <ArrowUpRight size={16}/></span></Link>)}</div>:<Empty/>}</>;
}
export function CollectionPage(){const {id}=useParams(),{data,error,retry}=useResource('/collections/'+id);return error?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:<><PageHead eyebrow="CURATED / COLLECTION" title={data.collection.title} description={data.collection.description}/><Cards games={data.games}/></>;}
export function PersonalLibrary({kind}) {
  const {user,notify}=useApp(),{data,error,retry}=useResource(user?.verified?'/library/'+kind:null);
  const [extra,setExtra]=useState([]),[next,setNext]=useState(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
  const [guest,setGuest]=useState(null);
  useEffect(()=>{let live=true;if(kind==='history'&&!user?.verified)Promise.all(readRecent().map(id=>request('/games/'+id).then(r=>r.game).catch(()=>null))).then(g=>{if(live)setGuest(g.filter(Boolean));});return()=>{live=false;};},[kind,user?.verified]);
  useEffect(()=>{setExtra([]);setNext(data?.next||null);},[data,kind]);
  const title={favorites:'Favorites',history:'Recently played',achievements:'Achievements'}[kind];
  async function more(){setBusy(true);try{const r=await request('/library/'+kind+'?cursor='+next);setExtra(v=>[...v,...r.items]);setNext(r.next);}catch(e){notify(e.message);}finally{setBusy(false);}}
  async function clear(){try{if(user?.verified){await request('/history',{method:'DELETE'});retry();}else{localStorage.removeItem('offset_recent');setGuest([]);}setConfirm(false);notify('History cleared');}catch(e){notify(e.message);}}
  return <><PageHead eyebrow="PLAYER / LIBRARY" title={title}>{kind==='history'&&(user?.verified||guest?.length>0)&&<button className="button secondary" onClick={()=>setConfirm(true)}><Trash2 size={16}/> Clear history</button>}</PageHead>
    {!user?.verified&&kind==='history'?(guest===null?<Loading/>:guest.length?<Cards games={guest}/>:<Empty title="No recently played games"><Link className="button secondary" to="/games">Browse games</Link></Empty>):!user?.verified?<Empty title="Sign in to continue"><Link className="button primary" to="/login">Sign in</Link></Empty>:error?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:
      kind==='achievements'?<div className="achievement-grid">{data.items.map(a=><div className={'achievement '+(a.earned?'earned':'')} key={a.id}><Trophy size={28}/><h2>{a.title}</h2><p>{a.description}</p><span>{a.earned?'Earned':'Locked'}</span></div>)}</div>:
      [...data.items,...extra].length?<Cards games={[...data.items,...extra]}/>:<Empty title="No games here yet"><Link className="button secondary" to="/games">Browse games</Link></Empty>}
    {next&&<div className="load-more"><button className="button secondary" disabled={busy} onClick={more}>Load more</button></div>}
    {confirm&&<div className="modal-backdrop"><div className="dialog" role="dialog" aria-modal="true"><h2>Clear history?</h2><p>Your recently played list will be cleared.</p><div className="form-actions"><button className="button danger" onClick={clear}>Clear history</button><button className="button secondary" onClick={()=>setConfirm(false)}>Cancel</button></div></div></div>}
  </>;
}
export function Leaderboards(){
  const [period,setPeriod]=useState('weekly'),[game,setGame]=useState('');
  const {data,error,retry}=useResource('/leaderboards?period='+period+'&gameId='+game);
  return <><PageHead eyebrow="RANKINGS / ARCADE" title="Leaderboards" description="Verified scores and the most played games."/>
    <div className="filter-bar"><select value={period} aria-label="Ranking period" onChange={e=>setPeriod(e.target.value)}><option value="weekly">This week</option><option value="monthly">This month</option><option value="all">All time</option></select>
      <select value={game} aria-label="Game leaderboard" onChange={e=>setGame(e.target.value)}><option value="">All games</option><option value="cipher-sprint">Cipher Sprint</option></select></div>
    {error?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:<><SectionHead title="Verified scores"/>
      {data.scores.length?<div className="ranking">{data.scores.map((s,i)=><div key={i}><b>{String(i+1).padStart(2,'0')}</b><Link to={'/profile/'+s.username}>{s.username}</Link><span>{s.gameId}</span><strong>{s.score}</strong></div>)}</div>:<Empty title="No verified scores yet"><Link className="button secondary" to="/games/cipher-sprint">Play Cipher Sprint</Link></Empty>}
      <section className="discovery-section"><SectionHead title="Most played games" link="/trending"/><Cards games={data.games.slice(0,4)}/></section></>}
  </>;
}
export function Profile(){
  const {username}=useParams(),{data,error,retry}=useResource('/profiles/'+username);
  const {notify,user}=useApp(),[report,setReport]=useState(false),[reason,setReason]=useState('');
  async function submit(e){e.preventDefault();try{await request('/reports',{method:'POST',body:{username,reason}});setReport(false);setReason('');notify('Player report submitted');}catch(err){notify(err.message);}}
  return error?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:<><PageHead eyebrow="PLAYER / PROFILE" title={data.user.username} description={data.user.description||'DEADPIXEL player'}/>
    <div className="profile-panel">{data.user.avatar?<img src={data.user.avatar} alt="Player avatar"/>:<div className="avatar-placeholder"><UserRound size={32}/></div>}
      <div><span>Joined {new Date(data.user.createdAt).toLocaleDateString()}</span><h2>{data.user.username}</h2></div></div>
    <div className="stat-grid">{[['Games played',data.stats.played],['Favorites',data.stats.favorites],['Achievements',data.stats.achievements],['Playtime',Math.round(data.stats.playtime/60000)+' min']].map(([a,b])=><div key={a}><small>{a}</small><strong>{b}</strong></div>)}</div>
    {!!data.games.length&&<section className="discovery-section"><SectionHead title="Favorite games"/><Cards games={data.games}/></section>}
    {!!data.achievements.length&&<section className="discovery-section"><SectionHead title="Achievements"/><div className="achievement-grid">{data.achievements.map(a=><div className="achievement earned" key={a.id}><Trophy size={24}/><h2>{a.title}</h2><p>{a.description}</p></div>)}</div></section>}
    {!!data.scores.length&&<><SectionHead title="Public scores"/><div className="ranking">{data.scores.map((s,i)=><div key={i}><span>{s.gameId}</span><strong>{s.score}</strong></div>)}</div></>}
    {user?.username!==data.user.username&&<button className="button secondary" onClick={()=>setReport(true)}><Flag size={16}/> Report player</button>}
    {report&&<div className="modal-backdrop"><form className="dialog form-stack" onSubmit={submit} role="dialog" aria-modal="true" aria-label="Report player"><h2>Report player</h2>
      <label>Reason<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <div className="form-actions"><button className="button primary">Submit report</button><button type="button" className="button secondary" onClick={()=>setReport(false)}>Cancel</button></div></form></div>}
  </>;
}
