import React,{useState,useEffect,useRef} from 'react';
import {Link,NavLink,useLocation,useNavigate} from 'react-router-dom';
import {Search,ChevronDown,Menu,X,ArrowUpRight,ArrowRight,Bookmark,Play,Shuffle,UserRound,LogOut,Settings,Clock,Trophy,Shield,Compass,Sun,Moon} from 'lucide-react';
import {useApp} from './context.jsx';
import {request} from './api.js';
import InteractiveSticker from './InteractiveSticker.jsx';

export function Brand() {
  return <Link className="brand" to="/" aria-label="DEADPIXEL home">
    <picture><source media="(prefers-reduced-motion: reduce)" srcSet="/deadpixel-white.png"/><img src="/deadpixel-white.gif" alt="" width="65" height="48"/></picture>
    <span>DEADPIXEL</span>
  </Link>;
}
function ThemeSwitch(){
  const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==='dark');
  function toggle(){
    const next=!dark,theme=next?'dark':'light';
    document.documentElement.dataset.theme=theme;
    try{localStorage.setItem('deadpixel-theme',theme);}catch{}
    setDark(next);
  }
  return <button type="button" className="theme-switch" onClick={toggle} aria-label="Dark mode" aria-pressed={dark} title={dark?'Switch to light mode':'Switch to dark mode'}>
    {dark?<Moon size={19}/>:<Sun size={19}/>}
  </button>;
}
export function Header() {
  const {user,categories,logout,notify}=useApp(),navigate=useNavigate(),location=useLocation();
  const [menu,setMenu]=useState(''),[term,setTerm]=useState('');const ref=useRef(null);
  useEffect(()=>{setMenu('');},[location.pathname,location.search]);
  useEffect(()=>{
    const click=e=>{if(ref.current&&!ref.current.contains(e.target))setMenu('');};
    const key=e=>{if(e.key==='Escape')setMenu('');};
    document.addEventListener('pointerdown',click);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',click);document.removeEventListener('keydown',key);};
  },[]);
  function search(e){e.preventDefault();if(term.trim()){navigate('/search?q='+encodeURIComponent(term.trim()));setMenu('');}}
  async function signOut(){try{await logout();navigate('/');}catch(e){notify(e.message);}}
  return <header className="site-header" ref={ref}>
    <div className="header-inner">
      <ThemeSwitch/>
      <Brand/>
      <nav className="desktop-nav" aria-label="Main navigation">
        <NavLink to="/" end>Discover</NavLink><NavLink to="/games">Games</NavLink>
        <div className="menu-wrap"><button className={'nav-button '+(location.pathname.startsWith('/category')?'active':'')} onClick={()=>setMenu(menu==='categories'?'':'categories')} aria-expanded={menu==='categories'}>Categories <ChevronDown size={14}/></button>
          {menu==='categories'&&<div className="popover"><span className="popover-label">Browse categories</span>{categories.map(c=><Link key={c.id} to={'/category/'+c.id}>{c.title}<ArrowUpRight size={15}/></Link>)}</div>}
        </div>
        <NavLink to="/collections">Collections</NavLink>
      </nav>
      <div className="header-actions">
        <form className="header-search" onSubmit={search} role="search"><Search size={18}/><input aria-label="Search games" placeholder="Search games" value={term} onChange={e=>setTerm(e.target.value)}/><button aria-label="Submit search"><ArrowRight size={16}/></button></form>
        {user?<div className="menu-wrap"><button className="account-button" onClick={()=>setMenu(menu==='account'?'':'account')} aria-expanded={menu==='account'}><UserRound size={17}/><span>{user.username}</span><ChevronDown size={14}/></button>
          {menu==='account'&&<div className="popover right"><Link to={'/profile/'+user.username}><UserRound size={16}/> Profile</Link><Link to="/favorites"><Bookmark size={16}/> Favorites</Link><Link to="/history"><Clock size={16}/> History</Link><Link to="/achievements"><Trophy size={16}/> Achievements</Link><Link to="/settings"><Settings size={16}/> Settings</Link>{['owner','administrator','moderator'].includes(user.role)&&<Link to="/admin"><Shield size={16}/> Admin</Link>}<button onClick={signOut}><LogOut size={16}/> Sign out</button></div>}
        </div>:<Link className="sign-in" to="/login"><UserRound size={17}/> <span>Sign in</span></Link>}
        <button className="mobile-toggle icon-button" onClick={()=>setMenu(menu==='mobile'?'':'mobile')} aria-label="Toggle navigation" aria-expanded={menu==='mobile'}>{menu==='mobile'?<X size={22}/>:<Menu size={22}/>}</button>
      </div>
    </div>
    {menu==='mobile'&&<div className="mobile-menu"><form className="header-search" onSubmit={search}><Search size={18}/><input placeholder="Search games" value={term} onChange={e=>setTerm(e.target.value)}/><button aria-label="Search"><ArrowRight size={16}/></button></form>
      <Link to="/">Discover</Link><Link to="/games">Games</Link><Link to="/collections">Collections</Link><Link to="/trending">Trending</Link><Link to="/new">Recently added</Link>{categories.map(c=><Link key={c.id} to={'/category/'+c.id}>{c.title}</Link>)}<Link to="/random">Random game</Link>
    </div>}
  </header>;
}
export function Footer() {
  return <footer className="site-footer"><div><Brand/><span className="footer-note">An independent browser arcade.</span></div><nav aria-label="Footer"><Link to="/games">Library</Link><Link to="/trending">Trending</Link><Link to="/new">New games</Link><Link to="/leaderboards">Leaderboards</Link><Link to="/random">Random</Link></nav><InteractiveSticker kind="orbit" label="Spin the footer orbit"/><small>DEADPIXEL / ARCADE</small></footer>;
}
export function Card({game}) {
  const {user,toggleFavorite,notify}=useApp();const [saved,setSaved]=useState(!!game.saved),[busy,setBusy]=useState(false);
  useEffect(()=>{setSaved(!!game.saved);},[game.id,game.saved]);
  async function favorite(){
    if(busy)return;setBusy(true);
    try {let current=saved;
      if(user?.verified && game.saved===undefined) {const r=await request('/games/'+game.id);current=r.saved;}
      if(await toggleFavorite(game.id,!current))setSaved(!current);
    }catch(e){notify(e.message);}finally{setBusy(false);}
  }
  return <article className="game-card">
    <Link className="card-art" to={'/games/'+game.id} aria-label={'Play '+game.title}>
      <img src={game.thumbnail} alt="" loading="lazy" decoding="async"/>
      <span className="card-play"><Play size={18} fill="currentColor"/></span>
    </Link>
    <div className="card-info"><div><Link className="card-title" to={'/games/'+game.id}>{game.title}</Link><span className="card-category">{game.category}</span></div>
      <button className={'bookmark '+(saved?'is-saved':'')} aria-label={(saved?'Remove from':'Add to')+' favorites'} aria-pressed={saved} onClick={favorite} disabled={busy}><Bookmark size={19} fill={saved?'currentColor':'none'}/></button>
    </div>
  </article>;
}
export function Cards({games}) {return <div className="card-grid">{games.map(g=><Card key={g.id} game={g}/>)}</div>;}
export function SectionHead({index,title,link,linkText='View all',children}) {
  return <div className="section-head"><div className="section-title">{index&&<span className="section-index">{index}</span>}<h2>{title}</h2></div>
    {link?<Link className="text-link" to={link}>{linkText} <ArrowUpRight size={16}/></Link>:children}</div>;
}
export function PageHead({eyebrow,title,description,children}) {
  return <div className="page-head"><div><div className="eyebrow"><span className="blue-square"/>{eyebrow||'DEADPIXEL'}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div><div className="page-head-actions">{children}<InteractiveSticker kind="star" label="Sparkle the page star"/></div></div>;
}
export function Loading(){return <div className="loading" role="status"><span className="loader"/> Loading</div>;}
export function CardSkeleton(){return <div className="card-grid skeleton-grid" role="status" aria-label="Loading games">{[0,1,2,3].map(i=><div className="game-card skeleton-card" key={i}><div/><span/><small/></div>)}</div>;}
export function Empty({title='Nothing here yet',children}){return <div className="empty"><Compass size={28}/><h2>{title}</h2>{children}</div>;}
export function ErrorBox({error,retry}){return <div className="error-box" role="alert">{error}{retry&&<button className="button secondary" onClick={retry}>Retry</button>}</div>;}
export function RandomButton(){return <Link className="button secondary" to="/random"><Shuffle size={17}/> Random game</Link>;}
export function GenerateSiteButton(){
  const navigate=useNavigate();
  function generate(){
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2,12).padEnd(10,'0');
    navigate('/sites/'+id);
  }
  return <button className="button primary" onClick={generate}><Shuffle size={17}/> Generate a random site <ArrowUpRight size={16}/></button>;
}
