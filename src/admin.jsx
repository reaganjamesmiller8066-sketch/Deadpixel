import React,{useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {Shield,Plus,Upload,Eye,Pencil,Trash2,ArrowUp,ArrowDown,Save,RefreshCw,ChartNoAxesCombined} from 'lucide-react';
import {useApp} from './context.jsx';
import {request,uploadFile} from './api.js';
import {PageHead,Loading,Empty,ErrorBox,SectionHead} from './components.jsx';
import {useResource} from './pages.jsx';

const tabs=['Overview','Games','Imports','Homepage','Collections','Users','Reports','Analytics','Rankings'];
const emptyGame={slug:'',title:'',short:'',description:'',category:'arcade',tags:[],developer:'',releaseDate:'',source:'html5',launchUrl:'',controls:'',instructions:'',requirements:'',screenSizes:['desktop','tablet','mobile'],inputMethods:['keyboard','touch'],multiplayer:false};
function useAdminData(path){const [version,setVersion]=useState(0);const r=useResource(path+(path.includes('?')?'&':'?')+'v='+version);return {...r,reload:()=>setVersion(v=>v+1)};}
export default function Admin(){
  const {user}=useApp(),[params,setParams]=useSearchParams();
  const allowed=['owner','administrator','moderator'].includes(user?.role);
  const visible=user?.role==='moderator'?['Overview','Reports','Analytics']:tabs;
  const tab=visible.includes(params.get('tab'))?params.get('tab'):'Overview';
  if(!user?.verified||!allowed)return <><PageHead title="Admin dashboard"/><Empty title="Administrator access required"><Link className="button primary" to="/login">Sign in</Link></Empty></>;
  return <><PageHead eyebrow="CONTROL / PRIVATE" title="Admin dashboard" description="Manage the arcade, its catalog and player reports."/>
    <div className="admin-tabs" role="tablist">{visible.map(t=><button key={t} role="tab" aria-selected={t===tab} className={t===tab?'selected':''} onClick={()=>setParams({tab:t})}>{t}</button>)}</div>
    <div className="admin-content" key={tab}>{tab==='Overview'?<Overview/>:tab==='Games'?<Games/>:tab==='Imports'?<Imports/>:tab==='Homepage'?<HomeEditor/>:tab==='Collections'?<CollectionEditor/>:tab==='Users'?<Users/>:tab==='Reports'?<Reports/>:tab==='Rankings'?<Rankings/>:<Analytics/>}</div>
  </>;
}
function DataState({data,error,retry,children}) {return error?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:children;}
function Overview(){
  const r=useAdminData('/admin/overview'),d=r.data;
  return <DataState {...r}>{d&&<><div className="stat-grid">{[['Total games',d.total],['Published',d.published],['Drafts',d.drafts],['Players',d.players],['Launches',d.launches],['Storage',Math.round(d.storageBytes/1048576)+' MB'+(d.storageSample?'+':'')]].map(([a,b])=><div key={a}><small>{a}</small><strong>{b}</strong></div>)}</div>
    <SectionHead title="Recently added"/><div className="admin-list">{d.recent.map(g=><div key={g.id}><Link to={'/games/'+g.id}>{g.title}</Link><span>{g.status}</span></div>)}</div>
    <SectionHead title="Most played"/><div className="admin-list">{d.popular.map(g=><div key={g.id}><Link to={'/games/'+g.id}>{g.title}</Link><span>{g.playCount} launches</span></div>)}</div>
    <SectionHead title="Open reports"/><div className="admin-list">{d.reports.length?d.reports.map(x=><div key={x.id}><strong>{x.targetName||x.gameId}</strong><span>{x.reason}</span></div>):<p>No open reports.</p>}</div>
  </>}</DataState>;
}
function Games(){
  const r=useAdminData('/admin/games'),{notify}=useApp();
  const [edit,setEdit]=useState(null),[extra,setExtra]=useState([]),[next,setNext]=useState(null),[busy,setBusy]=useState(false);
  const [bulk,setBulk]=useState(false);
  useEffect(()=>{setExtra([]);setNext(r.data?.next||null);},[r.data]);
  async function action(id,type,status){
    if(type==='delete'&&!confirm('Permanently delete this game and its imported assets?'))return;
    if(status==='archived'&&!confirm('Archive this game? It will disappear from public discovery.'))return;
    try{await request('/admin/games/'+id+(type==='status'?'/status':type==='feature'?'/feature':''),{method:type==='delete'?'DELETE':'POST',body:type==='status'?{status}:undefined});notify('Game updated');r.reload();}catch(e){notify(e.message);}
  }
  async function more(){setBusy(true);try{const d=await request('/admin/games?cursor='+next);setExtra(v=>[...v,...d.items]);setNext(d.next);}catch(e){notify(e.message);}finally{setBusy(false);}}
  return <><div className="admin-heading"><h2>Game management</h2><div className="form-actions">
    <button className="button secondary" onClick={()=>setBulk(true)}><Upload size={17}/> Bulk import</button>
    <button className="button primary" onClick={()=>setEdit('new')}><Plus size={17}/> Add game</button></div></div>
    <DataState {...r}>{r.data&&<div className="admin-list">{[...r.data.items,...extra].map(g=><div className="admin-game-row" key={g.id}>
      <img src={g.thumbnail} alt=""/><div className="row-name"><strong>{g.title}</strong><span>{g.id} · {g.status}{g.featured?' · Featured':''}</span></div>
      <div className="row-actions"><Link className="mini" to={'/games/'+g.id+'?preview=1'} title="Preview"><Eye size={16}/></Link>
        <button className="mini" title="Edit" onClick={()=>setEdit(g.id)}><Pencil size={16}/></button>
        <button className="mini" onClick={()=>action(g.id,'status',g.status==='published'?'draft':'published')}>{g.status==='published'?'Unpublish':'Publish'}</button>
        {g.status==='published'&&<button className="mini" onClick={()=>action(g.id,'feature')}>Feature</button>}
        <button className="mini" onClick={()=>action(g.id,'status','archived')}>Archive</button>
        <button className="mini danger-text" title="Delete" onClick={()=>action(g.id,'delete')}><Trash2 size={16}/></button></div>
    </div>)}</div>}</DataState>
    {next&&<button className="button secondary" disabled={busy} onClick={more}>Load more</button>}
    {edit&&<GameEditor id={edit} close={()=>setEdit(null)} saved={id=>{setEdit(id);r.reload();}}/>}
    {bulk&&<BulkImport close={()=>{setBulk(false);r.reload();}}/>}
  </>;
}
function BulkImport({close}){
  const {categories}=useApp();
  const [rows,setRows]=useState([]),[category,setCategory]=useState('arcade'),[developer,setDeveloper]=useState('Unknown');
  const [publish,setPublish]=useState(false),[busy,setBusy]=useState(false);
  const slugify=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,75);
  function select(files){
    setRows([...files].map(file=>{
      const title=file.name.replace(/\.zip$/i,'').replace(/[_-]+/g,' ').trim().slice(0,80);
      return {file,title,slug:slugify(title),state:'pending'};
    }));
  }
  function update(index,patch){setRows(old=>old.map((row,i)=>i===index?{...row,...patch}:row));}
  async function run(){
    setBusy(true);
    for(const [i,row] of rows.entries()){
      if(row.state==='done')continue;
      let id=row.id,uploaded=row.uploaded;
      try{
        if(row.title.trim().length<2||!row.slug)throw new Error('Enter a title and URL slug');
        update(i,{state:'working',error:''});
        if(!id){
          const short=(row.title.trim()+' browser game.').slice(0,160);
          const result=await request('/admin/games',{method:'POST',body:{...emptyGame,slug:row.slug,title:row.title,
            category,developer:developer.trim()||'Unknown',short,description:short.padEnd(10,'.')}});
          id=result.id;update(i,{id});
        }
        if(!uploaded){
          const form=new FormData();form.append('kind','html5');form.append('file',row.file);
          await uploadFile('/admin/games/'+id+'/import',form);uploaded=true;update(i,{uploaded});
        }
        if(publish)await request('/admin/games/'+id+'/status',{method:'POST',body:{status:'published'}});
        update(i,{state:'done',id,uploaded});
      }catch(e){update(i,{state:'failed',id,uploaded,error:e.message});}
    }
    setBusy(false);
  }
  return <div className="modal-backdrop"><div className="admin-dialog" role="dialog" aria-modal="true" aria-label="Bulk import">
    <div className="admin-heading"><h2>Bulk import</h2><button className="button secondary" disabled={busy} onClick={close}>Close</button></div>
    <div className="form-stack">
      <label>HTML5 ZIP files<input type="file" accept=".zip,application/zip" multiple disabled={busy||rows.some(r=>r.id)} onChange={e=>select(e.target.files)}/></label>
      <label>Category<select value={category} disabled={busy} onChange={e=>setCategory(e.target.value)}>{categories.filter(c=>!c.virtual).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label>Developer<input value={developer} disabled={busy} onChange={e=>setDeveloper(e.target.value)}/></label>
      <label className="check-label"><input type="checkbox" checked={publish} disabled={busy} onChange={e=>setPublish(e.target.checked)}/> Publish after import</label>
      {rows.map((row,i)=><div className="bulk-row" key={i}>
        <label>Title<input value={row.title} disabled={busy||!!row.id} onChange={e=>update(i,{title:e.target.value,slug:slugify(e.target.value)})}/></label>
        <label>URL slug<input value={row.slug} disabled={busy||!!row.id} onChange={e=>update(i,{slug:e.target.value})}/></label>
        <span>{row.file.name} · {row.state==='done'?'Imported':row.state}{row.error?' · '+row.error:''}</span>
      </div>)}
      <button className="button primary" disabled={busy||!rows.length||rows.every(r=>r.state==='done')} onClick={run}>
        <Upload size={16}/> {busy?'Importing…':'Import games'}
      </button>
    </div>
  </div></div>;
}
function GameEditor({id,close,saved}){
  const {categories,notify}=useApp(),isNew=id==='new';
  const r=useResource(isNew?null:'/admin/games/'+id);
  const [form,setForm]=useState(isNew?emptyGame:null),[tags,setTags]=useState(''),[busy,setBusy]=useState(false),[file,setFile]=useState(null),[progress,setProgress]=useState(null);
  const [code,setCode]=useState(''),[codeFormat,setCodeFormat]=useState('html');
  useEffect(()=>{if(r.data?.game){setForm(r.data.game);setTags(r.data.game.tags.join(', '));}},[r.data]);
  const change=(k,v)=>setForm(f=>({...f,[k]:v}));
  async function sendCode(gameId){
    const data=new FormData();
    data.append('kind','html5');data.append('format',codeFormat);
    data.append('file',new Blob([code],{type:'text/plain'}),codeFormat==='html'?'index.html':'game.js');
    await uploadFile('/admin/games/'+gameId+'/import',data,setProgress);
    setCode('');setProgress(null);
  }
  async function importCode(){
    setBusy(true);
    try{await sendCode(id);notify('Game code imported');r.retry();saved(id);}
    catch(e){notify(e.message);}finally{setBusy(false);setProgress(null);}
  }
  async function checkEmbed(){setBusy(true);try{const r=await request('/admin/embed-check',{method:'POST',body:{url:form.launchUrl}});notify(r.status+': '+r.message);}catch(e){notify(e.message);}finally{setBusy(false);}}
  async function save(e){
    e.preventDefault();setBusy(true);
    try{const body={...form,tags:tags.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean)};
      const result=await request('/admin/games'+(isNew?'':'/'+id),{method:isNew?'POST':'PUT',body});
      const gameId=isNew?result.id:id;
      if(isNew&&form.source==='html5'&&code.trim()){
        try{await sendCode(gameId);notify('Game and code saved');}
        catch(e){notify('Draft saved. Code import failed: '+e.message);}
      }else notify('Game saved');
      saved(gameId);
    }catch(err){notify(err.message);}finally{setBusy(false);}
  }
  async function upload(kind,field){
    if(!file)return;setBusy(true);setProgress(0);
    const f=new FormData();f.append('file',file);f.append(field?'field':'kind',field||kind);
    try{await uploadFile('/admin/games/'+id+(field?'/image':'/import'),f,setProgress);notify('Upload completed');r.retry();setFile(null);saved(id);}
    catch(e){notify(e.message);}finally{setBusy(false);setProgress(null);}
  }
  return <div className="modal-backdrop"><div className="admin-dialog" role="dialog" aria-modal="true" aria-label="Game editor">
    <div className="admin-heading"><h2>{isNew?'Add game':'Edit game'}</h2><button className="button secondary" onClick={close}>Close</button></div>
    {!form?<DataState {...r}/>:<><form className="form-stack" onSubmit={save}>
      <div className="form-grid">
        <label>Title<input required maxLength={80} value={form.title} onChange={e=>change('title',e.target.value)}/></label>
        <label>URL slug<input required disabled={!isNew} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={e=>change('slug',e.target.value)}/></label>
        <label>Category<select value={form.category} onChange={e=>change('category',e.target.value)}>{categories.filter(c=>!c.virtual).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label>Developer<input required value={form.developer} onChange={e=>change('developer',e.target.value)}/></label>
        <label>Tags, comma separated<input value={tags} onChange={e=>setTags(e.target.value)}/></label>
        <label>Release date<input type="date" value={form.releaseDate} onChange={e=>change('releaseDate',e.target.value)}/></label>
        <label>Source<select value={form.source} onChange={e=>change('source',e.target.value)}>{form.source==='builtin'&&<option value="builtin">Built-in</option>}<option value="html5">HTML5 game</option><option value="webgl">WebGL ZIP</option><option value="external">External URL</option></select></label>
        {form.source==='external'&&<label>HTTPS launch URL<input type="url" value={form.launchUrl} onChange={e=>change('launchUrl',e.target.value)} placeholder="https://allowed-host/game"/></label>}
      </div>
      {form.source==='html5'&&<fieldset className="form-stack"><legend>Paste game code</legend>
        <p>Paste a self-contained HTML game with its CSS and JavaScript, or choose JavaScript for a standalone script. Maximum 5 MB.</p>
        <label>Code format<select value={codeFormat} onChange={e=>setCodeFormat(e.target.value)}><option value="html">HTML</option><option value="javascript">JavaScript</option></select></label>
        <label>Game code<textarea rows={10} spellCheck={false} value={code} onChange={e=>setCode(e.target.value)} placeholder={codeFormat==='html'?'<!doctype html> ...':'// Paste JavaScript here'}/></label>
        {!isNew&&<button type="button" className="button secondary" disabled={busy||!code.trim()||form.status==='published'} onClick={importCode}>Import pasted code</button>}
        {form.status==='published'&&<p>Unpublish the game before replacing its code.</p>}
      </fieldset>}
      {['short','description','instructions','controls','requirements'].map(k=><label key={k}>{k[0].toUpperCase()+k.slice(1)}{['description','instructions'].includes(k)?<textarea required={k==='description'} value={form[k]} onChange={e=>change(k,e.target.value)}/>:<input required={k==='short'} value={form[k]} onChange={e=>change(k,e.target.value)}/>}</label>)}
      <fieldset><legend>Supported screens</legend>{['desktop','tablet','mobile'].map(v=><label className="check-label" key={v}><input type="checkbox" checked={form.screenSizes.includes(v)} onChange={e=>change('screenSizes',e.target.checked?[...form.screenSizes,v]:form.screenSizes.filter(x=>x!==v))}/>{v}</label>)}</fieldset>
      <fieldset><legend>Input methods</legend>{['keyboard','touch','mouse','gamepad'].map(v=><label className="check-label" key={v}><input type="checkbox" checked={form.inputMethods.includes(v)} onChange={e=>change('inputMethods',e.target.checked?[...form.inputMethods,v]:form.inputMethods.filter(x=>x!==v))}/>{v}</label>)}</fieldset>
      <label className="check-label"><input type="checkbox" checked={form.multiplayer} onChange={e=>change('multiplayer',e.target.checked)}/> Multiplayer</label>
      <fieldset><legend>Optional sandbox permissions</legend>{['pointer-lock','forms'].map(v=><label className="check-label" key={v}><input type="checkbox" checked={(form.sandboxPermissions||['pointer-lock']).includes(v)} onChange={e=>{const a=form.sandboxPermissions||['pointer-lock'];change('sandboxPermissions',e.target.checked?[...a,v]:a.filter(x=>x!==v));}}/>{v}</label>)}</fieldset>
      <button className="button primary" disabled={busy}><Save size={16}/> {isNew?'Create draft':'Save metadata'}</button>
      {form.source==='external'&&<button type="button" className="button secondary" disabled={busy||!form.launchUrl} onClick={checkEmbed}>Check embedding headers</button>}
    </form>
    {!isNew&&<div className="upload-panel"><h3>Package and artwork</h3><p>Save metadata before uploading. Unpublish before replacing a package.</p>
      <label>Choose a ZIP or image<input type="file" onChange={e=>setFile(e.target.files[0]||null)}/></label>
      <div className="form-actions"><button className="button secondary" disabled={!file||busy} onClick={()=>upload(form.source==='webgl'?'webgl':'html5')}><Upload size={16}/> Upload ZIP</button>
        {['thumbnail','banner'].map(field=><button key={field} className="button secondary" disabled={!file||busy} onClick={()=>upload(null,field)}>Upload {field}</button>)}</div>
      {progress!==null&&<p role="status">Upload {progress}% {progress===100?'· Validating and storing…':''}</p>}
      <Link className="text-link" to={'/games/'+id+'?preview=1'}>Preview game</Link>
    </div>}</>}
  </div></div>;
}
function Imports(){
  const r=useAdminData('/admin/imports'),{notify}=useApp();
  async function act(id,retry){
    if(!retry&&!confirm('Delete this import and its stored files?'))return;
    try{await request('/admin/imports/'+id+(retry?'/retry':''),{method:retry?'POST':'DELETE'});notify(retry?'Import retried':'Import deleted');r.reload();}catch(e){notify(e.message);}
  }
  return <><div className="admin-heading"><h2>Import history</h2></div><DataState {...r}>{r.data&&<div className="admin-list">{r.data.items.map(i=><div key={i.id}><div className="row-name"><strong>{i.filename}</strong><span>{i.gameId} · {i.status} · {Math.round(i.size/1024)} KB · {new Date(i.createdAt).toLocaleDateString()}</span><span>{i.errors?.join(', ')||i.validation}</span></div>
    <div className="row-actions"><button className="mini" onClick={()=>act(i.id,true)}><RefreshCw size={15}/> Retry</button><button className="mini danger-text" onClick={()=>act(i.id,false)}><Trash2 size={15}/> Delete</button></div></div>)}</div>}</DataState></>;
}
function HomeEditor(){
  const r=useAdminData('/admin/home'),{notify}=useApp();const [form,setForm]=useState(null),[picks,setPicks]=useState('');
  useEffect(()=>{if(r.data){setForm(r.data.settings);setPicks(r.data.settings.picks.join(', '));}},[r.data]);
  function move(i,d){const s=[...form.sections];[s[i],s[i+d]]=[s[i+d],s[i]];setForm({...form,sections:s});}
  async function save(e){e.preventDefault();try{await request('/admin/home',{method:'PUT',body:{featuredId:form.featuredId,sections:form.sections,picks:picks.split(',').map(x=>x.trim()).filter(Boolean)}});notify('Homepage updated');r.reload();}catch(err){notify(err.message);}}
  return <><div className="admin-heading"><h2>Homepage settings</h2></div><DataState {...r}>{form&&<form className="form-stack admin-form" onSubmit={save}>
    <label>Featured game ID<input required value={form.featuredId} onChange={e=>setForm({...form,featuredId:e.target.value})}/></label>
    <label>Editor’s picks, ordered game IDs<input value={picks} onChange={e=>setPicks(e.target.value)}/></label>
    <h3>Discovery sections</h3><div className="admin-list">{form.sections.map((s,i)=><div key={s.type}><label className="check-label"><input type="checkbox" checked={s.enabled} onChange={e=>setForm({...form,sections:form.sections.map((x,j)=>j===i?{...x,enabled:e.target.checked}:x)})}/>{s.type}</label>
      <div className="row-actions"><button type="button" className="mini" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button><button type="button" className="mini" disabled={i===form.sections.length-1} onClick={()=>move(i,1)}><ArrowDown size={15}/></button></div></div>)}</div>
    <button className="button primary">Save homepage</button>
  </form>}</DataState></>;
}
function CollectionEditor(){
  const r=useAdminData('/admin/collections'),{notify}=useApp();
  const [form,setForm]=useState(null),[ids,setIds]=useState('');
  function edit(c){setForm(c);setIds(c.gameIds.join(', '));}
  async function save(e){e.preventDefault();try{await request('/admin/collections/'+form.id,{method:'PUT',body:{...form,gameIds:ids.split(',').map(s=>s.trim()).filter(Boolean)}});setForm(null);r.reload();notify('Collection saved');}catch(err){notify(err.message);}}
  async function remove(id){if(!confirm('Delete this collection?'))return;try{await request('/admin/collections/'+id,{method:'DELETE'});r.reload();notify('Collection deleted');}catch(e){notify(e.message);}}
  return <><div className="admin-heading"><h2>Collections</h2><button className="button primary" onClick={()=>edit({id:'collection-'+crypto.randomUUID(),title:'',description:'',gameIds:[],status:'draft'})}><Plus size={16}/> New collection</button></div>
    <DataState {...r}>{r.data&&<div className="admin-list">{r.data.items.map(c=><div key={c.id}><div className="row-name"><strong>{c.title}</strong><span>{c.status}</span></div><div className="row-actions"><button className="mini" onClick={()=>edit(c)}>Edit</button><button className="mini danger-text" onClick={()=>remove(c.id)}>Delete</button></div></div>)}</div>}</DataState>
    {form&&<div className="modal-backdrop"><form className="dialog form-stack" onSubmit={save}><h2>Edit collection</h2>
      <label>Title<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label>Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <label>Ordered game IDs<input value={ids} onChange={e=>setIds(e.target.value)}/></label>
      <label>Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="draft">Draft</option><option value="published">Published</option></select></label>
      <div className="form-actions"><button className="button primary">Save</button><button type="button" className="button secondary" onClick={()=>setForm(null)}>Cancel</button></div></form></div>}
  </>;
}
function Users(){
  const [q,setQ]=useState(''),r=useAdminData('/admin/users?q='+encodeURIComponent(q)),{user,notify}=useApp();
  async function update(id,body){if(!confirm('Apply this account change?'))return;try{await request('/admin/users/'+id,{method:'POST',body});notify('Account updated');r.reload();}catch(e){notify(e.message);}}
  return <><div className="admin-heading"><h2>Player management</h2><input placeholder="Search username prefix" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <DataState {...r}>{r.data&&<div className="admin-list">{r.data.items.map(u=><div key={u.uid}><div className="row-name"><Link to={'/profile/'+u.username}>{u.username}</Link><span>{u.role} · {u.suspended?'Suspended':'Active'}</span></div>
      <div className="row-actions">{user.role==='owner'&&<select aria-label={'Role for '+u.username} value={u.role} onChange={e=>update(u.uid,{role:e.target.value})}>{['player','moderator','administrator','owner'].map(x=><option key={x}>{x}</option>)}</select>}
        {u.role!=='owner'&&<button className="mini" onClick={()=>update(u.uid,{suspended:!u.suspended})}>{u.suspended?'Restore':'Suspend'}</button>}</div></div>)}</div>}</DataState></>;
}
function Reports(){
  const r=useAdminData('/admin/reports'),{notify}=useApp(),[edit,setEdit]=useState(null);
  async function save(e){e.preventDefault();try{await request('/admin/reports/'+edit.id,{method:'POST',body:edit});setEdit(null);r.reload();notify('Report updated');}catch(err){notify(err.message);}}
  return <><div className="admin-heading"><h2>Content reports</h2></div><DataState {...r}>{r.data&&<div className="admin-list">{r.data.items.length?r.data.items.map(x=><div key={x.id}><div className="row-name"><Link to={x.targetType==='user'?'/profile/'+x.targetName:'/games/'+x.gameId}>{x.targetName||x.gameId}</Link><span>{x.reason}</span><span>{x.status} · {new Date(x.createdAt).toLocaleDateString()}</span></div><button className="mini" onClick={()=>setEdit(x)}>Review</button></div>):<p>No reports.</p>}</div>}</DataState>
    {edit&&<div className="modal-backdrop"><form className="dialog form-stack" onSubmit={save}><h2>Review report</h2><p>{edit.reason}</p><label>Status<select value={edit.status} onChange={e=>setEdit({...edit,status:e.target.value})}>{['open','reviewing','resolved','dismissed'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Admin notes<textarea value={edit.notes} onChange={e=>setEdit({...edit,notes:e.target.value})}/></label><div className="form-actions"><button className="button primary">Save</button><button type="button" className="button secondary" onClick={()=>setEdit(null)}>Cancel</button></div></form></div>}
  </>;
}
function Analytics(){
  const r=useAdminData('/admin/analytics'),d=r.data;
  return <><div className="admin-heading"><h2>Analytics</h2><ChartNoAxesCombined size={20}/></div><DataState {...r}>{d&&<>
    <p className="muted">Session, search and player breakdowns use up to {d.sampleLimit} recent records.</p>
    <div className="stat-grid">{[['Launches',d.launches],['Sample visitors',d.uniqueVisitors],['Returning players',d.returningPlayers],['Registrations sampled',d.registrations],['Average session',Math.round(d.averageDuration/1000)+' s']].map(([a,b])=><div key={a}><small>{a}</small><strong>{b}</strong></div>)}</div>
    {[[ 'Categories',d.categories],['Searches',d.searches],['Favorites',d.favorites]].map(([label,values])=><section key={label}><SectionHead title={label}/><div className="admin-list">{Object.entries(values).sort((a,b)=>b[1]-a[1]).slice(0,20).map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div></section>)}
  </>}</DataState></>;
}
function Rankings(){
  const r=useAdminData('/admin/season'),{notify}=useApp();
  async function reset(){if(!confirm('Start a new season? Weekly and monthly rankings will reset. All-time scores remain.'))return;
    try{await request('/admin/season/reset',{method:'POST'});r.reload();notify('New season started');}catch(e){notify(e.message);}}
  return <><div className="admin-heading"><h2>Seasonal rankings</h2></div><DataState {...r}>{r.data&&<div className="settings-panel">
    <p>Current season started {r.data.season?new Date(r.data.season.createdAt).toLocaleDateString():'with the initial catalog'}.</p>
    <button className="button danger" onClick={reset}>Start new season</button>
  </div>}</DataState></>;
}
