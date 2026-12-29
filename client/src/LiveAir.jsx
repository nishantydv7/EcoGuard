import {Loader} from './PullRefresh';
import {liveSort} from './liveSort';
import MapFilters from './MapFilters';
import AqiPreview from "./AqiPreview.jsx";
import {useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import ReadingCard from './ReadingCard';
import Sources from './Sources';
import {describeLiveAir} from './airCriteria';

const refreshMs=15*60000;
const source='https://data.gov.in/resource/real-time-air-quality-index-various-locations';
const time=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
const messages={
  configuration:'The server key is not configured.',authentication:'The source declined authentication.',
  'rate-limit':'The source has limited requests. Please try later.',source:'No usable response from the source.'
};

export function useLiveAir(enabled,city){
  const [query,search]=useState('');
  const [sort,order]=useState('default'),[type,pick]=useState('PM2.5');
  const [data,set]=useState(null);
  const [id,choose]=useState(null);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!enabled){set(null);choose(null);return}
    const controller=new AbortController();
    async function load(){
      try{
        const res=await fetch('/api/air/live?city='+city,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(16000)])});
        const result=await res.json();
        if(!controller.signal.aborted)set(result);
      }catch{
        if(!controller.signal.aborted)set({status:'unavailable',reason:'source'});
      }
    }
    load();
    const timer=setInterval(load,refreshMs);
    return ()=>{clearInterval(timer);controller.abort()};
  },[enabled,attempt,city]);
  const {rows,value}=useMemo(()=>liveSort(data?.stations||[],sort,type),[data,sort,type]);
  const numeric=sort==='high'||sort==='low';
  const results=useMemo(()=>data?.stations&&rows.filter(s=>s.name.toLowerCase().includes(query.trim().toLowerCase())),[rows,data,query]);
  return {query,search,sort,order,type,pick,value,numeric,results,city,data,active:data?.stations?.find(s=>s.id===id),choose,retry:()=>{set(null);retry(n=>n+1)}};
}

export function LiveLayer({api,live}){
  const {active,choose,data}=live;
  const stations=live.results;
  useEffect(()=>{
    const {map,padding}=api.current;
    const group=L.layerGroup().addTo(map);
    const fit=()=>{
      if(stations?.length)map.fitBounds(stations.map(s=>s.position),{paddingTopLeft:padding(),paddingBottomRight:[60,50],maxZoom:14,animate:false});
      else api.current.reset();
    };
    api.current.fitLive=fit;
    for(const station of stations||[]){
      const title=station.name+(live.numeric?' · '+live.type+': '+(station.readings.find(r=>r.type===live.type)?.avg??'No reading available')+' (unit not supplied)':'')+' · '+(station.stale?'Stale or unavailable':data.status==='cached'?'Cached':'Reported')+' · '+time(station.updated);
      const icon=L.divIcon({className:'water-pin live-pin'+(active===station?' current':''),iconSize:[30,30],html:station.stale?'–':'A'});
      const marker=L.marker(station.position,{title,icon}).addTo(group);
      marker.getElement().setAttribute('aria-label',title);
      marker.on('click',()=>choose(station.id));
      marker.getElement().onkeydown=e=>{
        if(['Enter',' '].includes(e.key)){e.preventDefault();choose(station.id)}
      };
    }
    if(active){
      const zoom=Math.max(map.getZoom(),13);
      map.setView(map.unproject(map.project(active.position,zoom).subtract([padding()[0]/2,0]),zoom),zoom,{animate:false});
    }else fit();
    map.on('click',clear);
    function clear(){choose(null)}
    return ()=>{map.off('click',clear);group.remove();delete api.current.fitLive};
  },[api,active,stations,choose,data,live.type,live.numeric]);
  return null;
}

export function LivePanel({live}){
  const {data,active,choose,retry}=live;
  const {query,search,sort,order,type,pick,value,numeric,results}=live;
  const heading=useRef(null);
  const input=useRef(null);
  useEffect(()=>{
    if(active){heading.current.focus({preventScroll:true});heading.current.parentElement.scrollIntoView({block:'start'})}
  },[active?.id]);
  return <section className="air-profile live-profile">
    <h2>{live.city} · CPCB feed</h2>
    <div className="water-note" role="status">
      {!data?<Loader/>:<>
        <b>{{recent:'Latest readings',cached:'Cached snapshot',stale:'Stale snapshot',unavailable:'Feed unavailable'}[data.status]}</b>
        {data.fetchedAt&&<><br/>Last updated {time(data.fetchedAt)}</>}
        {data.reason&&<> {messages[data.reason]}</>}
        {!data.stations&&<> <button onClick={retry}>Retry</button></>}
      </>}
    </div>
    {active?<article>
      <button className="live-back" onClick={()=>{choose(null);requestAnimationFrame(()=>input.current?.focus())}}>← All stations</button>
      <h2 tabIndex={-1} ref={heading}>{active.name}</h2>
      <AqiPreview key={active.id} stationId={active.id} refreshMs={refreshMs}/>
      <h3 className="live-readings-title">Live CPCB pollutant readings</h3>
      <p>Last updated {time(active.updated)}<br/>{data.status==='cached'?'Cached snapshot':data.status==='stale'?'Stale snapshot':'Source snapshot'} · Not an official AQI</p>
      <p className="water-note"><b>Reported averages · No severity ratings</b><br/>
        OGD doesn’t specify units, averaging periods or whether these numbers are concentrations or AQI sub-indices.</p>
      {active.readings.map(r=>{
        const {meaning,...card}=describeLiveAir(r);
        return <div key={r.type}>
          <ReadingCard {...card} context={active.name+' · '+time(r.updated)}>
            <p>{meaning}</p><p>Reported minimum: {r.min??'Unavailable'} · Maximum: {r.max??'Unavailable'}</p>
            <p>The time shown is the source update, not the averaging period. Without confirmed units, time windows and value type, these figures cannot be compared with pollution limits or assigned an AQI category.</p>
            <a href={source} target="_blank" rel="noreferrer">CPCB via OGD India ↗</a>
          </ReadingCard>
          <small>Updated {time(r.updated)}</small>
        </div>;
      })}
    </article>:results&&<>
      <details className="map-help"><summary>Map and sorting info</summary>A marks reporting stations. A dash means stale or missing data. Sorting compares the latest matching pollutant update. Older or missing values come last. Units and averaging times are not supplied. These are not AQI or safety rankings.</details>
      <MapFilters {...{query,search,input}} description={results.length+' stations'+(numeric?' · '+type+' · '+(sort==='high'?'Highest first':'Lowest first'):'')}>
        <label>Pollutant<select value={type} onChange={e=>{pick(e.target.value);if(!numeric)order("high")}}>
          {['PM2.5','PM10','NO2','SO2','CO','O3','NH3'].map(p=><option key={p}>{p}</option>)}
        </select></label>
        <label>Sort by<select value={sort} onChange={e=>order(e.target.value)}>
          <option value="default">Default</option><option value="name">Station name</option>
          <option value="high">{type}: Highest to Lowest</option><option value="low">{type}: Lowest to Highest</option>
        </select></label>
      </MapFilters>
      {!results.length&&<p>No matching stations.</p>}
      {results.map(s=>{
        const r=s.readings.find(item=>item.type===type);
        const available=Number.isFinite(r?.avg)&&r.avg>=0;
        return <button className="water-row" key={s.id} onClick={()=>choose(s.id)}>
          <span>{s.name}<small>Last updated {time(numeric&&r?r.updated:s.updated)}</small></span>
          {numeric&&<strong className="live-value">{available?r.avg:'No reading available'}
            {available&&<small>Unit not supplied{value(s)===null?' · Older update':''}</small>}</strong>}›
        </button>;
      })}
    </>}
    <Sources><p><a href={source} target="_blank" rel="noreferrer">CPCB · Real time Air Quality Index from various locations ↗</a>
      <small>OGD India · Hourly feed · Update times interpreted as IST. Instrument readings may contain errors.</small></p>
      <a href="https://data.gov.in/Godl" target="_blank" rel="noreferrer">Government Open Data License – India ↗</a></Sources>
  </section>;
}
