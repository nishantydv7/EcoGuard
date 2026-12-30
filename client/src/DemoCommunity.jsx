import {Loader} from './PullRefresh';
import {registerPull,singleFlight} from './PullRefresh';
import CityHeader from './CityHeader';
import {ranked} from './priority';
import {ProfileInfo} from './ProfileInfo';
import {ChatLink} from "./Messages";
import ActivityArt from './ActivityArt';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {PostMenu,usePosts} from './Visibility';
import {X,Truck,UserRound,Trash2,TriangleAlert,Flame,Waves,TreePine} from 'lucide-react';
import {request} from './request';
import './demo.css';

function Portrait({person}){
  if(!person.demo)return person.avatar?<img loading="lazy" decoding="async" className="demo-face" src={person.avatar} alt=""/>:
    <span className="demo-face" aria-hidden="true">{person.name?.[0]||<UserRound size={18}/>}</span>;
  if(person.index===24)return <span className="demo-face" aria-hidden="true">P</span>;
  const {index}=person,extra=index>=20;
  const col=extra?2:4,rows=extra?2:5,i=index%20;
  return <span className="demo-face" aria-hidden="true" style={{
    backgroundImage:extra?'url(/community-extra.jpg)':'url(/community-demo.jpg)',
    backgroundSize:col*100+'% '+rows*100+'%',
    backgroundPosition:(i%col)*100/(col-1)+'% '+Math.floor(i/col)*100/(rows-1)+'%'
  }}/>;
}

function Badge(){return <span className="sim-badge">Demo</span>}
function Story({row}){
  return <>
    {row.demo&&row.title&&<><h3>{row.title}</h3><ActivityArt row={row} expanded/></>}
    <small>{row.demo?'Demo / simulated · ':''}{[row.type,row.date,row.area].filter(Boolean).join(' · ')}</small>
    <p>{row.text}</p>
    {row.demo&&row.detail&&<><p>{row.detail}</p><strong>Simulated status · {row.status}</strong></>}
    {!row.title&&row.image!==undefined&&<figure className="example-image">
      <div style={{backgroundPosition:(row.image%2)*100+'% '+Math.floor(row.image/2)*100+'%'}}/>
      <figcaption>AI illustration · simulated activity, not evidence</figcaption>
    </figure>}
    {row.images?.map(src=><img key={src} loading="lazy" src={src} alt="Approved contribution"/>)}
  </>;
}

function PublicCover({src}){
  const [state,set]=useState('loading');
  if(!src)return <div className="profile-sky"/>;
  return <div className="profile-sky" aria-busy={state==='loading'}>
    {state!=='ready'&&<small role="status">{state==='loading'?'Loading cover…':'Cover unavailable'}</small>}
    <img src={src} alt="" hidden={state!=='ready'} onLoad={()=>set('ready')} onError={()=>set('error')}/>
  </div>;
}

export function PublicProfile({person,close}){
  const {examples,version}=usePosts();
  const ref=useRef(null);
  const [profile,set]=useState(null);
  useEffect(()=>{
    if(!ref.current.open)ref.current.showModal();
    let active=true;
    if(person.demo)set({...person,activities:examples.filter(row=>row.author.index===person.index)});
    else request('auth/community/'+person.slug).then(data=>{if(active)set(data)}).catch(()=>{if(active)set(false)});
    return ()=>{active=false};
  },[person,examples,version]);
  return createPortal(<dialog ref={ref} className="public-preview" aria-label="Community profile" onClose={close}
    onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.close()}}>
    <button className="preview-close" aria-label="Close" onClick={()=>ref.current.close()}><X size={18}/></button>
    {!profile?<p role="status">{profile===false?'Profile no longer available.':<Loader/>}</p>:<>
      <PublicCover key={profile.cover} src={profile.cover}/>
      <Portrait person={profile}/><h2>{profile.name||'Name not set'} {profile.demo&&<Badge/>}</h2>
      <ProfileInfo bio={profile.bio} interests={profile.interests} joined={profile.joined}
        counts={profile.demo?null:{reports:profile.activities.filter(a=>a.type==='Issue').length,contributions:profile.activities.filter(a=>a.type==='Contribution').length,reviews:profile.activities.filter(a=>a.type==='Visitor review').length}}/>
      {!profile.demo&&profile.slug&&<ChatLink slug={profile.slug}/>}
      <small>{profile.city||'City not shared'} · {profile.demo?(profile.index===24?'Demo / simulated':'Demo / simulated · AI portrait'):'Public profile'}</small>
      {['Contribution','Visitor review','Issue'].map((type,i)=>{
        const rows=profile.activities.filter(row=>row.type===type);
        return <section key={type}><h3>{['Contributions','Visitor reviews','Reports'][i]}</h3>
          {!rows.length&&<p>No public entries.</p>}
          {rows.map((row,n)=><article key={n}><PostMenu id={row.postId} owned={row.mine}/><Story row={row}/></article>)}
        </section>;
      })}
    </>}
  </dialog>,document.body);
}

export function Author({person}){
  const [open,set]=useState(false);
  if(!person)return null;
  return <>
    <button className="author-link" aria-haspopup="dialog" onClick={()=>set(true)}>
      <Portrait person={person}/><span>{person.name||'Name not set'}</span>{person.demo&&<Badge/>}
    </button>
    {open&&<PublicProfile person={person} close={()=>set(false)}/>}
  </>;
}

function ActivityCard({row}){
  const IssueIcon=({Sunita:Flame,Dev:TriangleAlert,Manoj:TriangleAlert,Arun:Truck,Ajay:Truck,Ravi:Truck,Geetha:Truck,
    Pragati:Waves,Latha:Waves,Meera:Waves,Ananya:Waves,Sneha:TreePine,Prakash:TreePine})[row.author.name]||Trash2;
  const [open,setOpen]=useState(false);

  return <article className="action-card">
    <div className="post-heading"><Author person={row.author}/><PostMenu id={row.postId} owned={row.mine}/></div>
    {row.video&&<ActivityArt row={row}/>}
    <button className="open-story" onClick={()=>setOpen(true)} aria-haspopup="dialog">
      {!row.video&&<ActivityArt row={row}/>}
      <small>{row.type==="Issue"&&<IssueIcon size={17}/>} {row.area}, {row.author.city} · {row.date}</small>
      <strong>{row.title}</strong>
      <span>{row.text}</span><span>{row.detail}</span>
      <b>{row.status} · View details →</b>
    </button>
    {open&&<StoryDialog row={row} close={()=>setOpen(false)}/>}
  </article>;
}

export function StoryDialog({row,close}){
  const ref=useRef(null);
  useEffect(()=>{ref.current.showModal()},[]);
  return createPortal(<dialog onClose={close} className="public-preview story-detail" ref={ref} aria-label={row.title}
      onKeyDown={e=>{if(e.key==='Escape')ref.current.close()}}>
      <button className="preview-close" aria-label="Close" onClick={()=>ref.current.close()}><X size={18}/></button>
      <Author person={row.author}/>
      <small>{row.author.city} · Simulated example</small>
      <Story row={row}/>
    </dialog>,document.body);
}

export function Examples({place,type,city,sort="Latest",featured,term=""}){
  const {examples}=usePosts();
  return ranked(examples.filter(row=>matches(row,term)&&(featured===undefined||!!row.video===featured)&&row.type===type&&(place?row.resourceId===place:(city==="all"||row.author.city===city)))
    ,sort,true)
    .map(row=>row.title?<ActivityCard key={row.title} row={row}/>:<article className="example-card" key={row.author.index}>
      <Author person={row.author}/><Story row={row}/>
    </article>);
}

function matches(row,term){
  return !term||[row.title,row.caption,row.text,row.detail,row.author?.name,...Object.keys(row.counts||{})]
    .some(value=>value?.toLowerCase().includes(term));
}

export default function Directory(){
  const {demoPeople,examples,error,version}=usePosts();
  const city='all';
  const [type,filter]=useState('Contribution');
  const [members,set]=useState(null);
  const [search,change]=useState(''),[directory,show]=useState(false);
  const term=search.trim().toLowerCase();
  const nearby=directory||!!term;
  const people=[...(members||[]),...demoPeople].filter(p=>!term||p.name?.toLowerCase().includes(term));
  const sort='Priority';
  const hasClip=examples.some(r=>r.video&&r.type===type);
  const intro=useRef(null);
  useEffect(()=>{
    function fade(){
      const el=intro.current;
      const top=el.getBoundingClientRect().top+window.scrollY;
      const progress=Math.min(1,window.scrollY/Math.max(1,top+el.offsetHeight));
      el.style.setProperty('--intro',1-progress);
    }
    fade();
    window.addEventListener('scroll',fade,{passive:true});
    return ()=>window.removeEventListener('scroll',fade);
  },[]);
  useEffect(()=>{
    let active=true;
    if(!nearby)return;
    set(null);
    const load=()=>request('auth/community?city='+city).then(data=>{if(active)set(data)});
    const refresh=singleFlight(load);
    const remove=registerPull(refresh);
    refresh().catch(()=>{if(active)set(false)});
    return ()=>{active=false;remove()};
  },[city,nearby]);
  return <main className="page directory-page">
    <CityHeader title="Community"/>
    <p className="intro-copy" ref={intro}><span>Meet people who choose to share their public activity. Demo profiles and their stories are fictional.</span></p>
    <div className="community-find">
      <input type="search" aria-label="Search posts and public profiles" placeholder="Search posts or people" value={search} onChange={e=>change(e.target.value)}/>
      <button onClick={()=>{show(!directory);change('')}}>{directory?'Back to posts':'All Profiles'}</button>
    </div>
    {nearby&&<section><h2>Public profiles</h2>
      {members===null?<Loader/>:members===false?<p>Member directory unavailable.</p>:!people.length&&<p>No matching profiles.</p>}
      <div className="people">{people.map(p=><Author key={p.slug||'demo'+p.index} person={p}/>)}</div>
      {directory&&<a href="#profile">Manage your visibility in My Profile</a>}
    </section>}
    {!directory&&term&&['Contribution','Issue'].map(kind=><section key={kind}>
      <h2>{kind==='Issue'?'Issue reports':'Contribution posts'}</h2>
      <PublicActivity city={city} type={kind} sort={sort} term={term} demos={examples.some(row=>row.type===kind&&matches(row,term))}/>
      <div className="action-grid"><Examples type={kind} city={city} sort={sort} term={term}/></div>
    </section>)}
    {!nearby&&<>
      <div className="story-filters" role="group" aria-label="Community activity">
        {['Contribution','Issue'].map(t=><button key={t} aria-pressed={type===t} onClick={()=>filter(t)}>{t==='Contribution'?'Conservation contributions':'Issue reports'}</button>)}
      </div>
      {hasClip&&<div className="action-grid" aria-label="Featured simulation">
        <Examples featured type={type} city={city} sort={sort}/>
      </div>}
      {error&&<p role="alert">Simulated posts unavailable. Refresh to retry.</p>}
      <PublicActivity key={city+type+version} city={city} type={type} sort={sort}/>
      <p className="demo-disclosure"><Badge/> Simulations in Delhi and Bengaluru · Videos are featured for illustration, not evidence.</p>
      <div className="action-grid"><Examples featured={false} type={type} city={city} sort={sort}/></div>
    </>}
  </main>;
}

function PublicActivity({city,type,sort,term="",demos}){
  const [rows,set]=useState(null);
  const issues=type==='Issue';
  useEffect(()=>{
    let active=true;
    const load=()=>request(issues?'reports/public?mine=1':'contributions/community?city='+city)
      .then(data=>{if(active)set(data)});
    const refresh=singleFlight(load);
    const remove=registerPull(refresh);
    refresh().catch(()=>{if(active)set(false)});
    return ()=>{active=false;remove()};
  },[city,issues]);
  if(!rows)return <p role="status">{rows===null?<Loader/>:'Public activity unavailable.'}</p>;
  const visible=ranked(rows,sort).filter(row=>matches(row,term));
  if(!visible.length)return term&&!demos?<p>No matching posts.</p>:null;
  return <div className="action-grid">
    {visible.map(row=>issues?<article className="real-post" key={row.lat+','+row.lon}>
      <b>{Object.keys(row.counts).some(k=>k.includes("illegal dumping"))?<Truck size={18}/>:<Trash2 size={18}/>} Delhi · Approximate area {row.lat}° N, {row.lon}° E</b>
      {Object.entries(row.counts).map(([label,count])=><p key={label}>{label} · {count}</p>)}
      {row.targets?.map(t=><div key={t.key} style={{display:"flow-root"}}><PostMenu id={t.key} owned={t.mine}/>{t.title}</div>)}
      <small>Grouped location · not an incident address</small>
    </article>:<article key={row._id} className="real-post">
      <div className="post-heading">{row.author?<Author person={row.author}/>:<strong>Community contributor</strong>}<PostMenu id={"contribution:"+row._id} owned={row.mine}/></div>
      <p>Approved contribution · {row.city}</p>
      <Story row={{...row,type:row.category,text:row.caption}}/>
    </article>)}
  </div>;
}
