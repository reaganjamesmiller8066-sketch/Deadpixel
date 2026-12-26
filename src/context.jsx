import React,{createContext,useContext,useEffect,useState,useCallback} from 'react';
import {request,setTokenProvider} from './api.js';

const Context=createContext(null);
export const useApp=()=>useContext(Context);
export function AppProvider({children}) {
  const [config,setConfig]=useState(null),[user,setUser]=useState(null),[categories,setCategories]=useState([]),[auth,setAuth]=useState(null);
  const [toast,setToast]=useState(''),[error,setError]=useState('');
  const notify=useCallback(msg=>setToast(msg),[]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);},[toast]);
  const refresh=useCallback(async()=>{const r=await request('/me');setUser(r.user);return r.user;},[]);
  useEffect(()=>{
    let live=true;
    (async()=>{
      try {
        const c=await request('/config');let f=null;
        if(c.mode==='firebase') {const {initFirebase}=await import('./firebase.js');f=initFirebase(c.firebase);await f.ready();setTokenProvider(f.token);}
        const [me,cats]=await Promise.all([request('/me'),request('/categories')]);
        if(live){setConfig(c);setAuth(f);setUser(me.user);setCategories(cats.items);}
      }catch(e){if(live)setError(e.message);}
    })();return()=>{live=false;};
  },[]);
  async function logout(){
    if(auth)await auth.logout();else await request('/auth/logout',{method:'POST'});
    setUser(null);notify('Signed out');
  }
  async function toggleFavorite(id,want){
    if(!user?.verified){notify('Sign in with a verified account to save games.');return false;}
    await request('/favorites/'+id,{method:'PUT',body:{value:want}});notify(want?'Added to favorites':'Removed from favorites');return true;
  }
  return <Context.Provider value={{config,user,categories,auth,refresh,logout,notify,toggleFavorite}}>
    {error?<div className="fatal">Unable to connect. {error} <button onClick={()=>location.reload()}>Retry</button></div>:!config?<div className="boot"><span className="loader"/> Loading DEADPIXEL</div>:children}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </Context.Provider>;
}
