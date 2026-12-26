import React,{lazy,Suspense,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,Link,useLocation} from 'react-router-dom';
import {AppProvider} from './context.jsx';
import {Header,Footer,Loading,Empty} from './components.jsx';
import {Home,Library,RandomPage,GamePage,Collections,CollectionPage,PersonalLibrary,Leaderboards,Profile} from './pages.jsx';
import {AuthPage,SettingsPage} from './account.jsx';
import {RandomSite} from './random-site.jsx';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import './style.css';
import './editorial.css';
import './print-system.css';
import './theme.css';
import './random-site.css';
const Admin=lazy(()=>import('./admin.jsx'));
function Scroll(){const {pathname}=useLocation();useEffect(()=>{window.scrollTo(0,0);},[pathname]);return null;}
class Boundary extends React.Component {
  state={error:false};
  static getDerivedStateFromError(){return {error:true};}
  render(){return this.state.error?<Empty title="Something went wrong"><button className="button primary" onClick={()=>location.reload()}>Reload page</button></Empty>:this.props.children;}
}
function App(){
  return <BrowserRouter><AppProvider><Scroll/><Header/><main className="main"><Boundary><Suspense fallback={<Loading/>}><Routes>
    <Route path="/" element={<Home/>}/><Route path="/games" element={<Library/>}/><Route path="/games/:slug" element={<GamePage/>}/>
    <Route path="/sites/:id" element={<RandomSite/>}/>
    <Route path="/category/:slug" element={<Library mode="category"/>}/><Route path="/collections" element={<Collections/>}/><Route path="/collections/:id" element={<CollectionPage/>}/>
    <Route path="/trending" element={<Library mode="trending"/>}/><Route path="/new" element={<Library mode="new"/>}/><Route path="/search" element={<Library mode="search"/>}/><Route path="/random" element={<RandomPage/>}/>
    <Route path="/profile/:username" element={<Profile/>}/><Route path="/favorites" element={<PersonalLibrary kind="favorites"/>}/><Route path="/history" element={<PersonalLibrary kind="history"/>}/>
    <Route path="/achievements" element={<PersonalLibrary kind="achievements"/>}/><Route path="/leaderboards" element={<Leaderboards/>}/><Route path="/settings" element={<SettingsPage/>}/>
    {['login','register','forgot','verify','reset'].map(m=><Route key={m} path={'/'+m} element={<AuthPage key={m} mode={m}/>}/>)}
    <Route path="/admin" element={<Admin/>}/><Route path="*" element={<Empty title="Page not found"><Link className="button primary" to="/">Back to discover</Link></Empty>}/>
  </Routes></Suspense></Boundary></main><Footer/></AppProvider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<App/>);
