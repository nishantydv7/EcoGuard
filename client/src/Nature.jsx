import {Loader} from './PullRefresh';
import photos from './photos';
import VisitorReviews from './VisitorReviews';
import {ApprovedSummary} from "./PlaceSummary";
import {BookOpen} from 'lucide-react';
import {Community} from "./Community";
import PlaceCards from "./PlaceCards";
import {useEffect,useState,useRef,useMemo} from 'react';
import {Trees,Waves,Leaf,Droplets,ChevronRight} from 'lucide-react';
import L from 'leaflet';
import './nature.css';

const paths={Park:"M12 2L4 12H8L3 18H21L16 12H20Z M12 18V22",Wetland:"M4 20L15 9 M6 18C-1 6 13 7 21 3Q22 22 6 18Z",Pond:"M12 2Q-3 21 12 21Q27 21 12 2Z",Lake:"M2 7Q7 3 12 7T22 7M2 13Q7 9 12 13T22 13M2 19Q7 15 12 19T22 19"};
const icons={'Biodiversity Park':Trees,Park:Trees,Wetland:Leaf,Pond:Droplets,Lake:Waves,River:Waves};
function SymbolIcon({category}){
  const Icon=icons[category]||Leaf;
  return <Icon size={19} aria-hidden="true"/>;
}

function useResource(path){
  const [state,set]=useState({});
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/resources'+path,{signal:controller.signal})
      .then(response=>{if(!response.ok)throw Error();return response.json()})
      .then(data=>{if(!controller.signal.aborted)set({data,path})})
      .catch(()=>{if(!controller.signal.aborted)set({error:true,path})});
    return ()=>controller.abort();
  },[path]);
  return state.path===path?state:{};
}

export function NatureLayer({api,places,active,choose}){
  useEffect(()=>{
    const {map}=api.current;
    function fit(){
      if(active){
        map.setView(active.position,14,{animate:false});
      }else if(places.length){
        map.fitBounds(places.map(p=>p.position),{paddingTopLeft:[36,42],paddingBottomRight:[62,60],maxZoom:14,animate:false});
      }else api.current.reset();
    }
    api.current.fitNature=fit;
    fit();
    const layer=L.layerGroup().addTo(map);
    // Group only pins whose hit areas overlap at this zoom; keep real coordinates.
    function draw(){
      layer.clearLayers();
      const groups=[];
      for(const place of active?[active]:places){
        const point=map.latLngToLayerPoint(place.position);
        const nearby=groups.find(g=>g.point.distanceTo(point)<35);
        if(nearby)nearby.members.push(place);
        else groups.push({point,members:[place]});
      }
      for(const {members} of groups){
        const [place]=members;
        if(members.length===1){addPlace(place);continue}
        const title='Zoom to '+members.map(p=>p.name).join(', ');
        const icon=L.divIcon({className:'nature-pin pin-group',iconSize:[34,34],html:String(members.length)});
        const expand=()=>map.fitBounds(members.map(p=>p.position),{padding:[52,52],maxZoom:15,animate:false});
        const pin=L.marker(place.position,{icon,title}).addTo(layer).on('click',expand);
        pin.getElement().setAttribute('aria-label',title);
        pin.getElement().onkeydown=e=>{
          if(e.key==='Enter'||e.key===' '){e.preventDefault();expand()}
        };
      }
    }
    function addPlace(place){
      const selected=place===active;
      const icon=L.divIcon({className:'nature-pin '+place.category.replaceAll(' ','-')+(selected?' active':''),iconSize:[34,34],
        html:`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="${paths[place.category]||(place.category.includes('Park')?paths.Park:['Forest','Wildlife Area'].includes(place.category)?paths.Wetland:paths.Lake)}"/></svg>`});
      const marker=L.marker(place.position,{icon,title:place.name,zIndexOffset:selected?1800:1200}).addTo(layer);
      marker.getElement().setAttribute('aria-label',place.name);
      const label=document.createElement('span');
      label.textContent=place.name;
      const left=['bhalswa','yamuna','neela-hauz','hauz-khas','lodhi'].includes(place.id);
      const permanent=!active&&map.getSize().x>650;
      const offset=place.id==='asita'?-20:place.id==='sanjay'?14:0;
      marker.bindTooltip(label,{direction:permanent?(left?'left':'right'):'top',
        offset:permanent?[left?-15:15,offset]:[0,-17],permanent});
      marker.on('click',()=>choose(place));
      marker.getElement().onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(place)}
      };
    }
    draw();
    map.on('zoomend resize',draw);
    return ()=>{map.off('zoomend resize',draw);delete api.current.fitNature;layer.remove()};
  },[api,places,active,choose]);
  return null;
}

const groups={
  'All places':[], 'Lakes & ponds':['Lake','Pond'], Parks:['Park','Biodiversity Park'],
  'Biodiversity parks':['Biodiversity Park'], Rivers:['River'], Wetlands:['Wetland'], 'Wildlife areas':['Wildlife Area'], Forests:['Forest']
};

export function useNature(myCity){
  const [city,selectCity]=useState(myCity);
  const {data,error}=useResource('?city='+city);
  function setCity(value){
    choose(null);filter('All places');search('');selectCity(value);
  }
  const [category,filter]=useState('All places');
  const [query,search]=useState('');
  const [active,choose]=useState(null);
  const places=useMemo(()=>!data?[]:data.filter(p=>p.city===city&&
    (!groups[category].length||groups[category].includes(p.category)||(category==='Lakes & ponds'&&p.category==='Wetland'&&p.name.endsWith(' Lake')))&&
    [p.name,p.area,p.category].join(' ').toLowerCase().replaceAll('–','-').includes(query.trim().toLowerCase().replaceAll('–','-'))
  ),[data,city,category,query]);
  return {data,error,city,setCity,category,filter,query,search,active,choose,places};
}

function Thumbnail({place}){
  const photo=photos[place.id]?.[0];
  const [failed,set]=useState(false);
  return <div className="place-thumb">{photo&&!failed?
    <img src={'/places/'+photo.file+'.jpg'} alt="" title={photo.author+' · CC '+photo.license+' · Wikimedia Commons · cropped'} onError={()=>set(true)}/>:
    <span className="place-missing"><SymbolIcon category={place.category}/>No photo</span>}</div>;
}

export function NaturePanel({nature}){
  const {data,error,category,filter,places,active,choose,query,search,city,setCity}=nature;
  const previous=useRef(null);
  useEffect(()=>{
    if(active){previous.current=active.id;return}
    if(previous.current){
      document.getElementById('place-'+previous.current)?.focus();
      previous.current=null;
    }
  },[active]);
  if(active)return <Profile key={active.id} place={active}/>;
  return <div className="nature directory">
    <h1>Nature Explorer</h1>
    <p>Discover nature. Understand it. Protect it.</p>
    <div className="explorer-tools">
    <label className="explorer-city">
      <span>City</span>
      <select value={city} onChange={e=>setCity(e.target.value)}>
        <option>Delhi</option><option>Bengaluru</option>
      </select>
    </label>
    <input type="search" aria-label="Search places" placeholder="Search places" value={query} onChange={e=>search(e.target.value)}/>
    </div>
    <div className="place-types" role="group" aria-label="Place type">
      {Object.keys(groups).filter(c=>!groups[c].length||data?.some(p=>groups[c].includes(p.category))).map(c=><button key={c} aria-pressed={category===c} onClick={()=>filter(c)}>{c}</button>)}
    </div>
    {error?<p role="alert">Places unavailable. Refresh to retry.</p>:!data?<p role="status"><Loader/></p>:<>
      <small role="status">{places.length} of {data.length} places · {city} pilot, not a complete inventory</small>
      {!places.length&&<button onClick={()=>{search('');filter('All places')}}>No matches · Clear filters</button>}
      {places.map(p=><button className="place-row" id={'place-'+p.id} key={p.id} onClick={()=>choose(p)}>
        <Thumbnail place={p}/>
        <span>{p.name}<em className={p.category.includes('Park')||['Forest','Wildlife Area'].includes(p.category)?'park-type':undefined}><SymbolIcon category={p.category}/>{p.category}</em><small>{p.area} · {city}</small></span><ChevronRight size={16}/>
      </button>)}
      <details className="map-help"><summary>Map info</summary>Tap a number to see nearby places. Pins mark places, not entrances or wildlife sightings.</details><small>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors · ODbL</a>.</small>
      <details><summary>Photo credits</summary>{data.map(p=>{
        const photo=photos[p.id]?.[0];
        return photo&&<p key={p.id}><a href={'https://commons.wikimedia.org/wiki/File:'+photo.title}>{p.name} · {photo.author}</a> · <a href={'https://creativecommons.org/licenses/'+photo.license+'/'}>CC {photo.license}</a> · cropped</p>;
      })}</details>
    </>}
  </div>;
}

function Profile({place}){
  const {data,error}=useResource('/'+place.id+'?city='+place.city);
  const panel=useRef(null);
  useEffect(()=>{
    panel.current.parentElement.scrollTop=0;
    panel.current.focus({preventScroll:true});
    if(matchMedia('(max-width:760px)').matches)window.scrollTo(0,0);
  },[]);
  return <article className="nature place-profile" ref={panel} tabIndex={-1} aria-label={place.name}>
    {error?<p role="alert">Details unavailable. Go back and select again to retry.</p>:!data?<p role="status"><Loader/></p>:<>
      <PlaceCards data={data}/>
      <ApprovedSummary id={place.id}/>
      <VisitorReviews id={place.id}/>
      <details className="nature-sources"><summary><BookOpen size={16}/> Learn more about this place</summary>
        {data.knowledge.sources.map((s,i)=><p key={s.id}><a href={s.url} target="_blank" rel="noreferrer">[{i+1}] {s.title} ↗</a>
          <small>{s.publisher} · {s.date||'Undated'} · Checked {s.checked}</small></p>)}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a>
      </details>
      <Community place={data}/>
    </>}
  </article>;
}
