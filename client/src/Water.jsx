import MapFilters from './MapFilters';
import ReadingCard from "./ReadingCard";
import Sources from "./Sources";
import {assess,oxygenPattern} from "./waterCriteria";
import {useState,useEffect,useRef} from 'react';
import {Droplet,ChevronRight,ExternalLink} from 'lucide-react';
import L from 'leaflet';
import './water.css';

export const reference='https://cpcb.nic.in/openpdffile.php?id=UmVwb3J0RmlsZXMvTmV3SXRlbV8xMTZfR3VpZGVsaW5lc29mIHdhdGVycXVhbGl0eW1vbml0b3JpbmdfMzEuMDcuMDgucGRm#page=6';
const format=date=>date.length===7?new Date(date+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}):new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const labels={
  DO:['Dissolved oxygen (DO)','Lower dissolved oxygen means less oxygen for fish and other aquatic life.'],
  BOD:['BOD','Biochemical oxygen demand measures oxygen microbes use to break down organic matter. Higher demand can leave less oxygen for aquatic life.'],
  COD:['COD','Higher chemical oxygen demand means more oxygen would be needed to oxidise substances in this sample.'],
  pH:['pH','Below 7 is acidic, above 7 is alkaline. Either extreme can stress aquatic life.'],
  fecalColiform:['Fecal coliform','Higher estimated bacterial counts can indicate more fecal contamination.'],
  phosphate:['Phosphate','Higher levels of this nutrient can encourage excess algae growth.'],
  ammoniacalNitrogen:['Ammoniacal nitrogen','Higher values indicate more nitrogen from ammonia and ammonium. Effects depend on pH and temperature.']
};

export function useWater(enabled,city){
  const [date,setDate]=useState('');
  const [active,choose]=useState(null);
  const [attempt,retry]=useState(0);
  const [result,set]=useState(null);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
    async function get(path){
      const res=await fetch('/api/water/'+path+(path.includes('?')?'&':'?')+'city='+city,{signal});
      if(!res.ok)throw Error();
      return res.json();
    }
    async function load(){
      const {dates}=await get('summary');
      const data=await get('samples?date='+(date||dates[0]));
      if(!controller.signal.aborted)set({...data,dates});
    }
    load().catch(()=>{if(!controller.signal.aborted)set({error:true})});
    return ()=>controller.abort();
  },[enabled,date,attempt,city]);
  function change(value){set(null);choose(null);setDate(value)}
  return {city,result,active,choose,change,retry:()=>{set(null);retry(n=>n+1)}};
}

export function WaterLayer({api,water}){
  const {result,active,choose}=water;
  const items=result?.items;
  useEffect(()=>{
    const {map,padding}=api.current;
    const group=L.layerGroup().addTo(map);
    const points=items?.filter(s=>s.position)||[];
    function fit(){
      if(points.length)map.fitBounds(points.map(s=>s.position),{paddingTopLeft:[padding()[0]+18,66],paddingBottomRight:[70,62],maxZoom:15,animate:false});
    }
    api.current.fitWater=fit;
    // The canal and barrage are only about 25 m apart. Group without shifting either point.
    const pair=points.filter(s=>['okhla','agra'].includes(s.id));
    function draw(){
      group.clearLayers();
      const close=pair.length===2&&map.latLngToLayerPoint(pair[0].position).distanceTo(map.latLngToLayerPoint(pair[1].position))<36;
      for(const station of points){
        const grouped=close&&pair.includes(station);
        if(grouped&&station!==pair[0])continue;
        const title=grouped?'Zoom to Okhla Barrage and Agra Canal':station.name;
        const icon=L.divIcon({className:'water-pin'+(active===station?' current':''),iconSize:[32,32],
          html:grouped?'2':'<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"><path fill="white" d="M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0C20 11 14 6 12 2Z"/></svg>'});
        const marker=L.marker(station.position,{title,icon}).addTo(group);
        marker.getElement().setAttribute('aria-label',title);
        function activate(){
          if(!grouped)return choose(station);
          focus(station,18);
          map.getContainer().querySelector('.water-pin[title="Okhla Barrage"]')?.focus({preventScroll:true});
        }
        marker.on('click',activate);
        marker.getElement().addEventListener('keydown',event=>{
          if(event.key==='Enter'||event.key===' '){
            event.preventDefault();
            event.stopPropagation();
            activate();
          }
        });
      }
    }
    function focus(station,zoom){
      const center=map.project(station.position,zoom).subtract([padding()[0]/2,0]);
      map.setView(map.unproject(center,zoom),zoom,{animate:false});
    }
    if(active?.position)focus(active,pair.includes(active)?18:14);
    else fit();
    draw();
    map.on('zoomend',draw);
    return ()=>{
      map.off('zoomend',draw);
      group.remove();
      delete api.current.fitWater;
    };
  },[api,items,active,choose]);
  return null;
}

function Measurement({station,metric,unit}){
  const [name,description]=labels[metric];
  const reading=station.readings[metric];
  const {tone,label,criterion,reason}=assess(station.date,metric,reading);
  const value=reading.status==='recorded'
    ? (metric==='fecalColiform'?reading.value.toLocaleString('en-IN'):reading.raw)+(unit?' '+unit:'')
    : reading.raw||'Unavailable';
  const unitText=unit==='mg/L'?'Milligrams per litre (mg/L).':unit?'Most probable number per 100 millilitres (MPN/100 mL).':'pH has no unit.';
  return <ReadingCard name={name} value={value} tone={tone} label={label} context={station.name+" · "+format(station.date)}>
      <p>{description} {unitText}</p>
      <p><b>{station.agency?'CPCB Class C · reference only':'DPCC report · Class C'}</b><br/>{criterion}</p>
      <p>{reason}</p>
      <a href={station.url} target="_blank" rel="noreferrer">{station.agency?'KSPCB via OpenCity · Station '+station.id:'DPCC lab report · Row '+station.row} ↗</a>
    </ReadingCard>;
}

function Profile({station,collection,back}){
  const heading=useRef(null);
  useEffect(()=>{
    heading.current.focus({preventScroll:true});
    if(matchMedia('(max-width:760px)').matches)heading.current.scrollIntoView({block:'center'});
    else heading.current.closest('aside').scrollTop=0;
  },[station]);

  return <article>
    <button onClick={back}>← All sampling points</button>
    <h2 ref={heading} tabIndex={-1}>{station.name}</h2>
    <p>{station.position?.join(', ')||station.reason+' · Not mapped'}</p>
    <p><b>{station.agency?'Sampling month (day not reported):':'Sample collected:'} {format(station.date)}</b></p>
    <div className="measurements">{Object.keys(labels).map(metric=>
      <Measurement key={metric} station={station} metric={metric} unit={collection.units[metric]}/>
    )}</div>
    <CombinedInsights station={station} collection={collection}/>
    <p className="water-note">{station.agency?'CPCB Class C reference only, not the reported lake class.':'Compared only with the DPCC report’s Class C row.'} This use requires conventional treatment and disinfection. No overall rating is assigned.</p>
    <Sources>{station.coordinateSource&&<p><a href={station.coordinateSource}>Monitoring station register · {station.id} ↗</a></p>}<p><a href={station.url} target="_blank" rel="noreferrer">{station.agency?'KSPCB via OpenCity · Station '+station.id:'DPCC lab report · Row '+station.row} <ExternalLink size={13}/></a>
      <small>{station.name} · Sampled {format(station.date)}</small></p></Sources>
    <p>This sample does not establish whether the water is safe to drink or swim in. It does not describe nearby lakes or ponds.</p>
  </article>;
}

export function WaterPanel({water}){
  const {result,active,choose,change,retry}=water;
  if(!result)return <p className="water" role="status">Loading water samples…</p>;
  if(result.error)return <p className="water" role="alert">Water samples unavailable. <button onClick={retry}>Retry</button></p>;
  const {items,dates,date}=result;
  return <div className="water">
    <small><Droplet size={16}/>{water.city==='Delhi'?'DPCC':'KSPCB · Lake pilot'} · Historical, not live</small>
    <h2>{water.city==='Delhi'?'Yamuna water quality':'Bengaluru lake water quality'}</h2>
    {water.city==="Delhi"&&<AnnualRiver/>}
    <MapFilters description={format(date)}>
    <label>Year<select value={date.slice(0,4)} onChange={e=>change(dates.find(d=>d.startsWith(e.target.value)))}>{Array.from({length:9},(_,i)=>2025-i).map(y=><option key={y} value={y} disabled={!dates.some(d=>d.startsWith(String(y)))}>{y}{dates.some(d=>d.startsWith(String(y)))?' · Available':' · Unavailable'}</option>)}</select></label>
    <p>Collection: {dates.length} {date.length===7?'sampling months':'sampling dates'} · {format(dates.at(-1))} – {format(dates[0])}</p>
    <label>{date.length===7?'Sampling month':'Sample date'}<select value={date} onChange={e=>change(e.target.value)}>
      {dates.map(d=><option key={d} value={d}>{format(d)}{d===dates[0]?' · Latest in collection':''}</option>)}
    </select></label>
    </MapFilters>
    {active?<Profile station={active} collection={result} key={active.id+date} back={()=>choose(null)}/>:<>
      <p role="status">{items.length} samples · {items.filter(s=>s.position).length} mapped</p>
      <p>Select a location to view water test results.</p><details className="map-help"><summary>Map info</summary>Numbers group nearby samples. Blue pins show locations, not whether water is safe.</details>
      {items.map(s=><button className="water-row" key={s.id} onClick={()=>choose(s)}>
        <Droplet size={17}/><span>{s.name}{!s.position&&<small>Not mapped · {s.reason}</small>}</span><ChevronRight size={15}/>
      </button>)}
    </>}
  </div>;
}
function CombinedInsights({station,collection}){
  const pattern=oxygenPattern(collection,station.id,station.date);
  return <section className="oxygen-note">
    <h3>Combined Risk Insights</h3>
    <small>{station.name} · {format(station.date)}</small>
    {!pattern?<p>Not enough numeric data to compare oxygen demand and dissolved oxygen. Missing or NIL results are not zeros.</p>:
      pattern.triggered?<p>BOD was {pattern.demand} mg/L (above {pattern.maxDemand}), while dissolved oxygen was {pattern.oxygen} mg/L (below {pattern.minOxygen}). This can suggest organic pollution and oxygen stress for aquatic life. Microbes use oxygen as they break down organic matter.</p>:
      <p>This sample did not show both high BOD and low dissolved oxygen. That does not mean the water is safe.</p>}
    <p>One sample cannot establish a cause, trend or overall safety.</p>
    <a href={station.agency?reference:station.url} target="_blank" rel="noreferrer">{station.agency?"CPCB":"DPCC"} · Class C limits ↗</a>
    {' · '}<a href="https://www.epa.gov/caddis/dissolved-oxygen" target="_blank" rel="noreferrer">US EPA · Oxygen stress ↗</a>
  </section>;
}


function AnnualRiver(){
  const [rows,set]=useState(null);
  const [year,choose]=useState('');
  async function load(e){
    if(!e.currentTarget.open||rows)return;
    try{
      const res=await fetch('/api/water/annual?city=Delhi');
      if(!res.ok)throw Error();
      const {items}=await res.json();
      set(items);choose(items[0]?.year||'');
    }catch{set([])}
  }
  return <details className="map-help" onToggle={load}>
    <summary>Annual Yamuna statistics · 2021–2025</summary>
    {!rows?'Loading…':!rows.length?'Annual records unavailable.':<>
      <p><a href={rows[0].source} target="_blank" rel="noreferrer">NWMP via OGD India</a> · Annual summaries, not individual samples. Only reported locations shown.</p>
      <label>Reporting year<select value={year} onChange={e=>choose(e.target.value)}>
        {[...new Set(rows.map(r=>r.year))].map(y=><option key={y}>{y}</option>)}
      </select></label>
      {rows.filter(r=>r.year===year).map(r=><p key={r.location}><strong>{r.location}</strong><br/>
        DO min/max: {r.doMin??'—'} / {r.doMax??'—'} mg/L · BOD mean: {r.bodMean??'—'} mg/L<br/>
        Fecal coliform mean: {r.fecalMean??'—'} MPN/100 mL</p>)}
    </>}
  </details>;
}
