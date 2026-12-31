import {ensureReady} from './login';
import {Loader} from './PullRefresh';
import './theme';
import {PostProvider} from './Visibility';
import PullRefresh from './PullRefresh';
import Messages from "./Messages";
import Access,{safeDestination} from './Access';
import Profile,{AccountMenu} from './Profile';
import {Account} from "./Community";
import Admin from './Admin';
import Citizen,{request} from './Citizen';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Leaf, ShieldCheck, Bell, Camera, Megaphone, X, Plus, TreeDeciduous, ChartNoAxesCombined, UsersRound } from 'lucide-react';
import MapPage,{NaturePage} from './MapPage';
import Pages from './Pages';
import './style.css';
import './dark.css';

const links = {home:'Home',map:'My Air & Water',nature:'Nature Explorer',analytics:'Analytics',community:'Community',admin:'Owner/Admin'};
function AirWater(){
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7"><path d="M2 7h8a2.5 2.5 0 1 0-2.5-2.5M2 11h14a3 3 0 1 0-3-3M2 15h6a2.5 2.5 0 1 1-2.5 2.5M18 13q-7 8 0 9 7-1 0-9Z"/></svg>
}
const icons={map:AirWater,nature:TreeDeciduous,analytics:ChartNoAxesCombined,community:UsersRound};
function Brand(){
  const [flying,fly]=useState(false);
  function release(){
    if(!flying&&!matchMedia('(prefers-reduced-motion: reduce)').matches)fly(true);
  }
  useEffect(()=>{
    if(!flying)return;
    const timer=setTimeout(()=>fly(false),3850);
    return ()=>clearTimeout(timer);
  },[flying]);
  return <><a href="#home" onClick={release} className={'brand'+(flying?' flutter':'')}><i><Leaf size={23}/></i>EcoGuard</a>
    {flying&&<div className="flight" aria-hidden="true">{[0,1].map(i=><svg key={i} width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="#104c3e" strokeWidth="1.2">
      <path d="M12 13C2-9-4 9 6 14C-1 21 10 25 12 15Z"/><path d="M12 13C22-9 28 9 18 14C25 21 14 25 12 15Z"/><path d="M9 6l3 6 3-6M12 12v6" fill="none"/>
    </svg>)}</div>}
  </>
}
function App(){
  const [account,setAccount]=useState(null);
  const channel=useRef(null);
  const revision=useRef(0);
  function refresh(value){
    const current=++revision.current;
    if(value){
      setAccount(value);
      channel.current?.postMessage('account changed');
      return;
    }
    setAccount(null);
    ensureReady().then(()=>revision.current===current?request('auth/me'):null).catch(e=>({error:e.message})).then(user=>{
      if(revision.current===current)setAccount(user);
    });
  }
  useEffect(()=>{
    refresh();
    if(!window.BroadcastChannel)return;
    channel.current=new BroadcastChannel('ecoguard-account');
    channel.current.onmessage=()=>refresh();
    return ()=>channel.current.close();
  },[]);
  const [route,setRoute]=useState(location.hash.slice(1)||'home');
  const [target,query]=route.split('?');
  const gated=safeDestination(target)!=='home'||target==='logout';
  const page=gated&&!account?.email?'checking':target;
  useEffect(()=>{
    if(gated&&account&&!account.email&&!account.error)
      location.replace(target==='logout'?'#home':'#login?next='+safeDestination(target));
  },[gated,account,target]);
  const returnPage=safeDestination(new URLSearchParams(query).get('next'));
  const compact=page==='community'||page==='analytics';
  const [panel,setPanel]=useState(null);
  const [revisionKey,bump]=useState(0);
  const refreshNotices=()=>bump(v=>v+1);
  const [snapshot,store]=useState(null);
  const items=snapshot?.account===account?snapshot?.rows:null;
  useEffect(()=>{
    let active=true;
    if(account?.email)request("notices").then(rows=>{if(active)store({account,rows})}).catch(()=>{if(active)store({account,rows:false})});
    else store(null);
    return ()=>{active=false};
  },[account,revisionKey]);
  useEffect(()=>{
    if(!account?.email)return;
    const check=()=>{if(!document.hidden)refreshNotices()};
    const timer=setInterval(check,20000);
    document.addEventListener('visibilitychange',check);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)};
  },[account]);
  const unread=(items||[]).filter(item=>item.thread&&item.unread);
  const messageCount=unread.reduce((sum,item)=>sum+item.count,0);
  const count=items?items.reduce((n,item)=>n+(item.unread?(item.count||1):0),0):0;
  useEffect(()=>{
    function change(){
      setRoute(location.hash.slice(1)||'home');
      setPanel(null);
      window.scrollTo(0,0);
    }
    window.addEventListener('hashchange',change);
    return ()=>window.removeEventListener('hashchange',change);
  },[]);
  useEffect(()=>{document.title = (page==='messages'?'Messages':page==='verify-email'?'Verify email':page==='register'?'Register':page==='login'?'Log in':page==='profile'?'My Profile':page==='share'?'Share a Contribution':page==='reports'?'My Contributions':page==='community'?'Community':links[page] || page)+' · EcoGuard';},[page]);
  const link = (key,label)=> {const Icon=key==='admin'?ShieldCheck:icons[key];return <a key={key} href={'#'+key} aria-current={page===key?'page':undefined}>{Icon&&<Icon size={key==='admin'?16:24} strokeWidth={1.7} aria-hidden="true"/>}<span>{label}</span></a>};
  if(page==='messages'&&query){
    const params=new URLSearchParams(query);
    if(params.get('thread')||params.get('to'))return <Messages key={route+account.email} query={query}
      refresh={refreshNotices} incoming={unread.find(i=>i.thread===params.get('thread'))?.count}/>;
  }
  return <>
    {['analytics','community','messages'].includes(page)&&<PullRefresh key={route} route={route}/>}
    <header className={compact?"compact-nav":""}>
      <Brand/>
      <nav>{Object.entries(links).filter(([k])=>k!=='admin'||['admin','owner'].includes(account?.role)).map(([k,v])=>link(k,k==='admin'&&account.role==='admin'?'Admin':v))}</nav>
      <button className="updates" aria-label={count?"Notifications, "+count+" unread":"Notifications"} aria-haspopup="dialog" onClick={()=>{if(!account?.email){location.hash='#login';return}setPanel('updates');refreshNotices()}}><Bell size={21}/>{count>0&&<b>{count}</b>}</button>
      {!account?.email&&<a className="header-login" href="#login">Log in</a>}
      {!compact&&<button className="primary" aria-label="Contribute" aria-haspopup="dialog" onClick={()=>account?.email?setPanel('create'):location.hash='#login'}><Plus size={18}/>Contribute</button>}
      {account?.email&&<AccountMenu account={account} unread={messageCount}/>}
    </header>
    <nav className="dock" aria-label="Primary">
      <a href="#home" aria-current={page==='home'?'page':undefined}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10 12 3l9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>
          <path d="M8 18c-1-5 2-7 8-8 0 6-2 8-6 7m-2 1 4-4"/>
        </svg><span>Home</span></a>
      {link('map',links.map)}
      <a href="#community" aria-current={page==='community'?'page':undefined}>
        <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="7" cy="13" r="3"/><circle cx="19" cy="13" r="3"/>
          <path d="M1 23c0-7 12-7 12 0 0-7 12-7 12 0M13 15V9C9 9 7 7 7 4c4 0 6 2 6 5 0-5 2-7 7-7 0 4-2 7-7 7"/>
        </svg><span>Community</span>
      </a>
      {link('nature',links.nature)}{link('analytics',links.analytics)}
    </nav>
    {panel&&<Sheet items={items} refresh={refreshNotices} key={panel+account?.email} create={panel==='create'} signedIn={!!account?.email} close={()=>setPanel(null)}/>}
    {/* Checking and signed-out are the same anonymous identity. Keep a pending form mounted. */}
    <PostProvider page={page} key={page+(account?.email??'')}>
    {page==="messages"?<Messages key={route+account.email} query={query} incoming={messageCount} refresh={refreshNotices}/>:page==="checking"?<main className="page" role="status">{account?.error?<>{account.error} <button onClick={()=>refresh()}>Retry</button></>:<Loader/>}</main>:page==='profile'?<Profile key={account?.email} account={account} refresh={refresh}/>:page==='admin'?<Admin key={route} account={account} safety={query==="safety"}/>:page==='map'||page==='nature'?<Account.Provider value={account}>{page==='nature'?<NaturePage/>:<MapPage/>}</Account.Provider>:['login','register','verify-email'].includes(page)?<Access key={route} {...{page,refresh,returnPage}}/>:['logout','reports','report','share'].includes(page)?<Account.Provider value={account}><Citizen key={page+account?.email} page={page} account={account} refresh={refresh}/></Account.Provider>:<Pages page={page} key={page}/>}
    </PostProvider>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);

function Sheet({items,refresh,create,signedIn,close}){
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal()},[]);
  return <dialog className="quick-sheet" ref={dialog} aria-labelledby="sheet-title" onClose={close}
    onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();dialog.current.close()}}}
    onClick={event=>{if(event.target.closest('a')||event.target===dialog.current)dialog.current.close()}}>
    <div>
      <button aria-label="Close" onClick={()=>dialog.current.close()}><X/></button>
      <h2 id="sheet-title">{create?'Create':'Notifications'}</h2>
      {create?<><a href="#report"><Megaphone/>Report an Issue</a>
        <a href="#share"><Camera/>Share a Contribution</a></>:signedIn?<Updates items={items} refresh={refresh}/>:<a href="#login">Log in to see your updates</a>}
    </div>
  </dialog>
}

function Updates({items,refresh}){
  const [legacy,set]=useState(false);
  useEffect(()=>{request('auth/verification').then(r=>set(r.legacy)).catch(()=>{})},[]);
  if(!items)return <p role="status">{items===null?'Checking updates…':'Updates unavailable. Please try again.'}</p>;
  return <>
    {legacy&&<a href="#profile">Verify your email</a>}
    {!legacy&&!items.length&&<p>No updates yet.</p>}
    {items.map(item=>item.type==='Safety'?<a href="#admin?safety" key="safety" onClick={()=>request('safety/seen',{at:item.at}).then(refresh).catch(refresh)}>Safety &amp; Users · {item.count} recent flags →</a>:item.thread?
      <a key={item.thread} href={'#messages?thread='+item.thread}>{item.type} · {item.count} unread</a>:
      <a key={item.type+item.id} href="#reports" onClick={()=>{
        if(item.unread)request('notices/read',{id:item.id,status:item.status,type:item.type}).then(refresh).catch(refresh);
      }}>{item.unread?'New · ':''}{item.type} · {item.title} — {item.status}</a>)}
  </>;
}
