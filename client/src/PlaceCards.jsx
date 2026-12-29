import {useRef,useState} from 'react';
import {Compass,TriangleAlert,Leaf,CameraOff,ChevronLeft,ChevronRight,MapPin,BookOpen,Bird} from 'lucide-react';
import photos from './photos';

function Gallery({place}){
  const items=photos[place.id]||[];
  const [index,setIndex]=useState(0);
  const [failed,setFailed]=useState(false);
  const start=useRef(null);
  const [credit,showCredit]=useState(false);
  const photo=items[index];
  function move(delta){
    if(items.length<2)return;
    showCredit(false);
    setFailed(false);
    setIndex(i=>(i+delta+items.length)%items.length);
  }
  return <figure className="gallery" aria-label={place.name+' photographs'}
    onTouchStart={e=>start.current=e.touches[0]}
    onTouchEnd={e=>{
      const end=e.changedTouches[0];
      if(!start.current)return;
      const dx=end.clientX-start.current.clientX;
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(end.clientY-start.current.clientY))move(dx<0?1:-1);
      start.current=null;
    }}
    onKeyDown={e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();move(e.key==='ArrowRight'?1:-1);
      }
    }}>
    <div className="scene">
      {photo&&!failed?<img key={photo.file} src={'/places/'+photo.file+'.jpg'} alt={place.name+' — '+photo.caption} onError={()=>setFailed(true)}/>:
        <div className="no-photo"><CameraOff size={24}/>Photo unavailable</div>}
      <div className="cover-title"><h1>{place.name}</h1><span><MapPin size={15}/>{place.category} · {place.area}, {place.city}</span></div>
      {items.length>1&&<>
        <button aria-label="Previous photo" onClick={()=>move(-1)}><ChevronLeft/></button>
        <button aria-label="Next photo" onClick={()=>move(1)}><ChevronRight/></button>
        <span>{index+1} / {items.length}</span>
      </>}
      {photo&&<button className="photo-credit" aria-expanded={credit} onClick={()=>showCredit(!credit)}>ⓘ Photo credit</button>}
    </div>
    {photo&&credit&&<figcaption>
      <strong>{photo.caption}</strong><br/>{photo.title.replaceAll('_',' ')}<br/>Photographer: {photo.author}
      {' · '}Captured {photo.date} · Uploaded {photo.uploaded} ·
      <a href={'https://commons.wikimedia.org/wiki/File:'+photo.title} target="_blank" rel="noreferrer">Wikimedia Commons</a> · <a href={'https://creativecommons.org/licenses/'+photo.license+'/'} target="_blank" rel="noreferrer">CC {photo.license.replace('/',' ').toUpperCase()}</a> · Resized and cropped
    </figcaption>}
  </figure>;
}

const tips={
  'hauz-khas':'Avoid throwing food into the water.',
  bhalswa:'Keep dogs away from resting birds.',
  sanjay:'Avoid feeding waterbirds.',
  'neela-hauz':'Carry your litter out of the park.',
  shamsi:'Avoid climbing or marking historic stonework.'
};

// Only attach illustrations to matching curated passages, never to generated claims.
const illustrations=[
  ['Purple sunbird','purple sunbirds','sunbird','Charles J. Sharp / Sharp Photography','Purple_sunbird_(Cinnyris_asiaticus_asiaticus)_male_non_breeding_Udaipur.jpg','by-sa/4.0'],
  ['Common pochard','Aythya ferina','pochard','Alexis Lours','Common_Pochard_2025_11_15_04.jpg','by/4.0'],
  ['Kapok','Ceiba pentandra','kapok','Klaus Schönitzer','Panguana-Lupuna-2008-2.jpg','by-sa/3.0'],
  ['Bermuda grass','Cynodon dactylon','grass','Bidgee','Cynodon_dactylon_2.jpg','by-sa/3.0']
];
function SpeciesExample({passage}){
  const [failed,hide]=useState(false);
  const photo=illustrations.find(([,match])=>passage.title.includes(match)||passage.text.includes(match));
  if(failed||!photo)return null;
  const [name,,file,author,title,license]=photo;
  return <figure className="species-example">
    <img loading="lazy" src={'/species/'+file+'.webp'} alt={name} onError={()=>hide(true)}/>
    <figcaption>{name} · Illustration, not a site record<br/>
      <a href={'https://commons.wikimedia.org/wiki/File:'+title} target="_blank" rel="noreferrer">{author}</a> · <a href={'https://creativecommons.org/licenses/'+license+'/'} target="_blank" rel="noreferrer">CC {license.replace('/',' ').toUpperCase()}</a> · resized
    </figcaption></figure>;
}

function KnowledgeTabs({entries}){
  const [tab,select]=useState('Flora');
  function navigate(e){
    const next={ArrowRight:tab==='Flora'?'Fauna':'Flora',ArrowLeft:tab==='Flora'?'Fauna':'Flora',Home:'Flora',End:'Fauna'}[e.key];
    if(!next)return;
    e.preventDefault();select(next);document.getElementById('tab-'+next).focus();
  }
  return <section className="place-card knowledge">
    <div role="tablist" aria-label="Species groups" onKeyDown={navigate}>
      {['Flora','Fauna'].map(name=><button key={name} role="tab" id={'tab-'+name} aria-selected={tab===name}
        aria-controls={'panel-'+name} tabIndex={tab===name?0:-1} onClick={()=>select(name)}>
        {name==='Flora'?<Leaf size={17}/>:<Bird size={17}/>}{name}
      </button>)}
    </div>

    {['Flora','Fauna'].map(name=><div key={name} role="tabpanel" id={'panel-'+name} aria-labelledby={'tab-'+name}
      tabIndex={0} hidden={tab!==name}>{entries(name.toLowerCase())}</div>)}
  </section>;
}

export default function PlaceCards({data}){
  const {passages,sources}=data.knowledge;
  const byTopic=topic=>passages.filter(p=>p.topic===topic);
  function citation(id,dated=false){
    const index=sources.findIndex(s=>s.id===String(id));
    const source=sources[index];
    return <a key={id} href={source.url} target="_blank" rel="noreferrer" aria-label={source.title}>
      {dated&&source.publisher+' · '+(source.date||'Undated · checked '+source.checked)+' '}[{index+1}]</a>;
  }
  const entries=topic=>byTopic(topic).map(p=><div key={p.id} className="field-entry">
    {p.scope!=='Site'&&<small>{p.scope}</small>}
    <h3>{p.title}</h3>{['flora','fauna'].includes(topic)&&<SpeciesExample passage={p}/>}<p>{p.text} {citation(p.sourceId)}</p>
  </div>);
  const [story,value]=data.evidence;
  const history=byTopic('history');
  return <>
    <Gallery place={data}/>
    <section className="place-card discover">
      <h2><Compass/>Discover the Place</h2>
      <div className="place-badges">{data.badges.map(b=><span key={b}>{b}</span>)}<span>{data.access}</span></div>
      <p>{data.summary} {data.habitat.endsWith('.')?data.habitat:value.text} {[...new Set([...story.references,...value.references])].map(n=>citation(n))}</p>
      {!data.habitat.endsWith('.')&&<small>Habitat · {data.habitat}</small>}
      {data.accessSource&&<small>{data.visit} {citation(data.accessSource)}</small>}
    </section>
    <KnowledgeTabs entries={entries}/>
    <section className="place-card site-history">
      <h2><BookOpen/>Stories &amp; History</h2>
      <small>Documented history</small>
      <p>{history[0].text} {citation(history[0].sourceId)}</p>
      <details><summary>How the site changed · Local stories</summary>
        {history.slice(1).map(p=><p key={p.id}><b>{p.title}.</b> {p.text} {citation(p.sourceId)}</p>)}
        {byTopic('folklore').length?entries('folklore'):<p>Local stories · No reliably attributed account in the reviewed sources.</p>}
      </details>
    </section>
    <div className="action-pair">
      <section className="place-card challenges">
        <h2><TriangleAlert/>Environmental Challenges</h2>
        <ul>{byTopic('challenges').map(p=><li key={p.id}>
          <h3>{p.title}</h3><p>{p.text}</p>
          <small>{p.kind==='reporting'?'News report':p.kind==='project'?'Project account':p.scope==='Evidence gap'?'Inventory':'Documented finding'} · {citation(p.sourceId,true)}</small>
        </li>)}</ul>
      </section>
      <section className="place-card conserve">
        <h2><Leaf/>Things You Can Do for Nature</h2>
        <ul>{[...data.action.split(/(?<=\.) /),tips[data.id]].filter(Boolean).map(t=><li key={t}>{t}</li>)}</ul>
        <details><summary>Before you volunteer</summary>Only plant native species or help restore habitat with the managing authority’s permission and expert supervision. Never remove species yourself or handle hazardous waste. <a href="https://birdcount.in/jul23-challenge/">Bird Count India: watching nesting birds responsibly</a>.</details>
      </section>
    </div>
  </>;
}
