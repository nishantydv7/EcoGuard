import {Loader} from './PullRefresh';
import {historicalOrder,historicalValue} from './liveSort';
import {hasReading} from '../../shared/availability.mjs';
import MapFilters,{HistoryDates,Tour} from './MapFilters';
import {useLiveAir,LivePanel} from './LiveAir';
import AirProfile from "./AirProfile";
import {NaturePanel,useNature} from "./Nature";
import {WaterPanel,useWater} from './Water';
import { useState,useEffect } from 'react';
import { RadioTower, Wind, Droplet, ChevronRight, Clock3 } from 'lucide-react';
import StationMap from './StationMap';
import AreaSearch from './AreaSearch';
import {nearest} from './nearest';
import {useHistoryData, category, colors} from './history';

import {myCity} from './history';
const locations = [
  {state:'National Capital Territory of Delhi', cities:[{name:'Delhi', source:'delhi'}]},
  {state:'Karnataka',cities:[{name:'Bengaluru',source:'bengaluru'}]},
  {state:'Haryana', cities:[{name:'Gurugram'}, {name:'Faridabad'}]},
  {state:'Uttar Pradesh', cities:[{name:'Noida'}, {name:'Ghaziabad'}]}
];
const supported=city=>Boolean(city.source);
function LocationSelector({city,change}){
  const activeState=locations.find(s=>s.cities.some(c=>c.name===city));

  return <div className="monitoring-location" role="group" aria-label="Monitoring location">
    <label>My State
      <select value={activeState.state} onChange={e=>change(locations.find(s=>s.state===e.target.value).cities.find(supported).name)}>
        {locations.map(({state,cities})=>{
          const available = cities.some(supported);
          return <option key={state} value={state} disabled={!available}>
            {available ? (state.startsWith("National Capital")?"NCT of Delhi":state) : `${state} (${cities.map(city=>city.name).join(', ')}) — Data not available yet`}
          </option>;
        })}
      </select>
    </label>
    <label>My City
      <select value={city} onChange={e=>change(e.target.value)}>
        {activeState.cities.map(city=><option key={city.name} value={city.name} disabled={!supported(city)}>
          {city.name}{!supported(city) && ' — Data not available yet'}
        </option>)}
      </select>
    </label>
  </div>;
}

function Failure({retry}){
  return <p role="alert">Could not load historical data. <button onClick={retry}>Retry</button></p>;
}

export default function MapPage(){
  const [city,set]=useState(myCity);
  function change(next){
    try{localStorage.setItem('ecoguard.city',next)}catch{}
    set(next);
  }
  return <CityMap key={city} city={city} change={change}/>;
}
function CityMap({city,change}){
  const data=useHistoryData(undefined,city);
  if(data.loading) return <main className="page" role="status"><Loader/></main>;
  if(data.error) return <main className="page"><LocationSelector city={city} change={change}/><Failure retry={data.retry}/></main>;
  return <Explorer city={city} change={change} {...data}/>;
}

export function NaturePage(){
  const nature=useNature(myCity());
  return <main className={'explorer'+(nature.active?' viewing':'')}>
    <div className="explorer-map">
      {nature.active&&<button className="return-explorer" onClick={()=>nature.choose(null)}>← Back to Explorer</button>}
      <StationMap key={nature.city} city={nature.city} nature={nature}/>
      {nature.active&&<div className="map-caption"><strong>{nature.active.name}</strong><br/>{nature.active.area} · {nature.city}</div>}
    </div>
    <div className="explorer-content"><NaturePanel nature={nature}/></div>
  </main>;
}

function Explorer({city,change,mapped,summary,initial}){
  const [date,setDate] = useState(summary.defaultDate);
  const valid = date>=summary.range[0] && date<=summary.range[1];
  const day = useHistoryData(valid?date:'',city,initial);
  const {air,weather} = day;
  const [query,setQuery] = useState('');
  const [previewing,preview]=useState(false);
  const [selected,select] = useState(null);
  const [medium,setMedium]=useState('Air');
  const wet=medium==='Water';
  const [mode,setMode]=useState("Live");
  const online=!wet&&mode==="Live";
  const live=useLiveAir(online,city);
  const [metric,pick]=useState('AQI'),[order,sort]=useState('default');
  const [area,setArea]=useState(null);
  const nearby=area&&!wet?nearest(area,online?live.data?.stations:mapped,air,online,online?live.type:metric):null;
  function chooseArea(next){
    select(null);
    live.choose(null);
    if(next){setQuery('');live.search('')}
    setArea(next);
  }
  useEffect(()=>{
    if(wet||selected||live.active||(online?live.query:query))setArea(null);
  },[wet,selected,live.active,online,live.query,query]);
  const water=useWater(wet,city);
  const [all,showAll]=useState(false);
  const [latest,setLatest]=useState();
  const available=mapped.filter(s=>hasReading(air?.get(s.id)));
  const results = historicalOrder(all?mapped:available,air,metric,order).filter(s=>[s.place,s.agency,s.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const visible=new Set(results.map(s=>s.id));
  const active=visible.has(selected?.id)?selected:null;
  useEffect(()=>{
    if(air&&selected&&!active)select(null);
  },[air,selected,active]);
  // Tour preview uses the loaded day without changing map selection or requesting data.
  const detail=active || (previewing && results.find(s=>air?.get(s.id)?.AQI!=null));
  const suggestions=<AreaSearch key={mode} bucket={live.bucket} text={online?live.query:query} set={online?live.search:setQuery} city={city} area={area} choose={chooseArea} nearest={nearby} date={online?null:date} loading={online?!live.data:day.loading}
        openStation={station=>online?live.choose(station.id):select(station)}/>;
  return <main className="workspace">
    <StationMap city={city} range={summary.range} live={online?live:null} water={wet?water:null} air={air} stations={mapped} visible={visible} metric={metric} selected={active} select={select}
      area={!wet&&area} nearby={nearby} clearArea={()=>setArea(null)}/>
    <aside aria-labelledby="monitoring-title">
      <div className="monitoring-title">
        <h1 id="monitoring-title">My Air &amp; Water</h1>
        <Tour wet={wet} online={online} preview={preview}/>
        <p>{city}, India · Explore air and water quality.</p>
        <LocationSelector city={city} change={change}/>
      </div>
      <div className="quality-bar">
        <div role="group" aria-label="Air & Water Quality">
          {['Air','Water'].map(m=><button key={m} aria-pressed={medium===m} onClick={()=>{select(null);water.choose(null);setMedium(m)}}>
            {m==='Air'?<Wind size={15}/>:<Droplet size={15}/>}{m}</button>)}
        </div>
        {wet?<span>{city==='Delhi'?'Annual statistics':'Historical samples'}</span>:<div role="group" aria-label="Air data source">
          {['Live','Historical'].map(label=><button key={label} aria-pressed={mode===label} onClick={()=>{select(null);setMode(label)}}>{label}</button>)}
        </div>}
      </div>
      {wet?<WaterPanel water={water}/>:online?<LivePanel suggestions={suggestions} live={live}/>:<>
      <MapFilters suggestions={suggestions} query={query} search={setQuery} description={(air?available.length+'/'+mapped.length+' stations with data':'Checking coverage')+' · '+date+' · '+(metric==='AQI'?'Calculated AQI':metric)}>
        <label>Reading<select value={metric} onChange={e=>pick(e.target.value)}>
          {['AQI','PM2.5','PM10','CO','O3','SO2','NO2'].map(m=><option value={m} key={m}>{m==='O3'?'Ozone (O3)':m}</option>)}
        </select></label>
        <label>Sort by<select value={order} onChange={e=>sort(e.target.value)}>
          <option value="default">Default</option><option value="high">Highest first</option><option value="low">Lowest first</option>
        </select></label>
        <label className="all-stations"><input type="checkbox" checked={all} onChange={e=>showAll(e.target.checked)}/> Show all stations</label>
        <HistoryDates onLatest={setLatest} key={selected?.id||city} station={selected} {...{city,date,setDate}} range={summary.range}/>
      </MapFilters>
      <div className="history" aria-live="polite">
        {!valid ? 'Choose a date within '+summary.range.join(' – ') :
          day.loading ? <Loader/> : day.error ? <Failure retry={day.retry}/> : <>
            {!query.trim()&&available.length>0&&<p>{[...air.values()].filter(r=>r.AQI!=null).length} calculated AQIs · missing AQI doesn’t rule out pollutant readings</p>}
            {!available.length && <div className="archive-gap"><strong>{air.size?'No valid daily readings on this date.':'No OpenAQ station records on this date.'}</strong>
              <p>Missing data does not mean clean air.</p>
              <button disabled={!latest} onClick={()=>{select(null);setQuery('');setDate(latest)}}>Latest Available Date{latest?' · '+latest:''}</button></div>}
            {!query.trim()&&<><p>{city} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> city reanalysis</p>
            {weather ? <p>{weather.temperatureMeanC ?? 'Data unavailable'} °C · {weather.humidityMeanPct?.toFixed(1) ?? 'Data unavailable'}% RH · Max wind {weather.windMax10mKmh ?? 'Data unavailable'} km/h</p> : 'Weather unavailable'}
            </>}
          </>}
      </div>
      {detail && <AirProfile summary={summary} preview={previewing} station={detail} date={date} air={air} back={()=>{
        select(null);
        document.querySelector('.filter-row button')?.focus();
      }}/>}
      <div className="list">
        {air && !!(all||available.length) && !results.length && <p>No matching stations.</p>}
        {results.map(s=><button key={s.id} aria-pressed={selected===s} onClick={()=>select(s)}>
          <i>{s.position?<RadioTower size={20}/>:<Clock3 size={20}/>}</i>
          <span>{s.place}<em>{s.id} <b>·</b> {s.agency}{(date<s.first||date>s.last)&&' · Outside reporting period'}</em></span>
          <span className="aqi" data-calculated={air?.get(s.id)?.AQI!=null||undefined} title={metric==='AQI'?category(air?.get(s.id)):metric}>{metric==='AQI'&&<u style={{background:colors[category(air?.get(s.id))]||'#79838b'}}/>}{day.loading?'Loading…':historicalValue(air?.get(s.id),metric)}</span><ChevronRight size={17}/>
        </button>)}
      </div>
      <details className="method"><summary>Data Source &amp; Methodology</summary>
        <p>{summary.airSource} · Historical only, not an official index. Local day ending at midnight IST; CO and ozone use the final eight hours. Limited coverage may prevent AQI calculation even where pollutants are recorded.</p>
        <a href="https://docs.openaq.org/aws/about">OpenAQ archive</a> · Weather: Open-Meteo
      </details>
      </>}
    </aside>
  </main>
}
