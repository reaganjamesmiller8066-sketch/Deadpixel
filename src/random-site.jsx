import React,{useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {Link as LinkIcon} from 'lucide-react';
import {Cards,PageHead,Loading,Empty,ErrorBox,GenerateSiteButton} from './components.jsx';
import {useResource} from './pages.jsx';

export function RandomSite(){
  const {id}=useParams(),{data,error,retry}=useResource('/sites/'+encodeURIComponent(id));
  const [copied,setCopied]=useState(false);
  async function copy(){
    try{await navigator.clipboard.writeText(window.location.href);setCopied(true);setTimeout(()=>setCopied(false),2200);}
    catch{setCopied(false);}
  }
  if(error)return <ErrorBox error={error} retry={retry}/>;
  if(!data)return <Loading/>;
  return <div className="random-site" style={{'--site-accent':data.color}}>
    <div className="random-site-banner">
      <div className="random-site-art" aria-hidden="true"><span>✦</span><i/><i/></div>
      <PageHead eyebrow="DEADPIXEL / GENERATED SITE" title={data.title} description={data.description}/>
    </div>
    <div className="random-site-actions"><GenerateSiteButton/>
      <button className="button secondary" onClick={copy}><LinkIcon size={16}/> {copied?'Link copied':'Copy site link'}</button>
      <Link className="button secondary" to="/">Home</Link>
    </div>
    {data.games.length?<Cards games={data.games}/>:<Empty title="No published games yet"><Link to="/games">Browse library</Link></Empty>}
  </div>;
}
