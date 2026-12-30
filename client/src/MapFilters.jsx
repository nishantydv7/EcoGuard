import {Walkthrough} from './Tour';
import {useState,useEffect} from 'react';
import {SlidersHorizontal} from 'lucide-react';
import './monitor.css';

export default function MapFilters({description,children,query,search,input,suggestions}){
  const [open,toggle]=useState(false);
  return <div className="map-filters">
    <div className="filter-row">
      {search&&<input ref={input} type="search" aria-label="Search areas or stations" placeholder="Search areas or stations" value={query} onKeyDown={e=>{if(e.key==="Escape")search("")}} onChange={e=>search(e.target.value)}/>}
      <button aria-expanded={open} onClick={()=>toggle(!open)}><SlidersHorizontal size={15}/> Filters</button>
    </div>
    {suggestions}
    <small>{description}</small>
    <div hidden={!open}>{children}</div>
  </div>;
}

export function Tour({wet,online,preview}){
  const [open,set]=useState(()=>{
    try{return !localStorage.getItem('eco.monitorTour')}catch{return false}
  });
  useEffect(()=>{if(open)try{localStorage.setItem('eco.monitorTour','seen')}catch{}},[open]);
  const steps=[
    ['.monitoring-location','Choose your location','Select My State and My City. Your choice stays on this device.'],
    ['.quality-bar div','Air or water?','Explore air stations or dated laboratory water samples. Water is never live.'],
    !wet&&['.quality-bar div:nth-child(2)','Historical or live?','Historical AQI is calculated from archived measurements. Live reports show pollutants. Demo AQI is simulated.'],
    ['.filter-row',wet?'Choose a sample':'Find a station',wet?'Open Filters to select a sampling date or month.':'Search by name or open Filters for reporting dates or pollutant sorting.'],
    ['.air-profile article h2|.air-profile:not(.live-profile) h2|.water article h2|.list button:has([data-calculated])|.list button|.water-row|.water h2|.live-profile h2','Explore a location','Choose a station or sample from the list or its map marker to open details.'],
    ['.measure|.air-profile [role=status]|.list [data-calculated]|.list .aqi|.water .map-filters>small|.water-note|.history','Read the details',wet?'Check when the sample was collected. Open a measurement for units and limitations. A single sample cannot establish safety.':online?'Check the source update time. Stale or missing readings do not mean clean air.':'Open a reading to check its units and coverage. Missing AQI does not mean clean air.']
  ].filter(Boolean);
  return <><button className="tour-link" onClick={()=>set(true)}>Take a Tour</button>
    {open&&<Walkthrough steps={steps} onStep={i=>preview(!wet&&!online&&i===steps.length-1)} dismiss={()=>{preview(false);set(false)}}/>}</>;
}

const pad=n=>String(n).padStart(2,'0');
export function HistoryDates({city,station,date,setDate,range,onLatest}){
  const [records,update]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/air-calendar?available=1&city='+city+(station?'&stationId='+encodeURIComponent(station.id):''),{signal:controller.signal})
      .then(r=>r.ok?r.json():Promise.reject()).then(update).catch(()=>{if(!controller.signal.aborted)update(false)});
    return ()=>controller.abort();
  },[city,station]);
  const dates=Object.keys(records||{}),latest=dates.at(-1);
  useEffect(()=>{onLatest(latest)},[latest,onLatest]);
  const [year,month]=date.split('-');
  const prefix=year+'-'+month;
  function jump(value){setDate(dates.find(d=>d.startsWith(value))||value+(value.length===4?'-01-01':'-01'))}
  const years=Array.from({length:+range[1].slice(0,4)-+range[0].slice(0,4)+1},(_,i)=>String(+range[0].slice(0,4)+i));
  const label=value=>records&&!dates.some(d=>d.startsWith(value))?' · No valid readings':'';
  return <div className="calendar">
    <p>{station?station.place+' · '+station.first+' to '+station.last:city+' · All stations'}</p>
    <div><label>Year<select value={year} onChange={e=>jump(e.target.value)}>{years.map(y=><option key={y} value={y}>{y}{label(y)}</option>)}</select></label>
    <label>Month<select value={month} onChange={e=>jump(year+'-'+e.target.value)}>{Array.from({length:12},(_,i)=>
      <option key={i} value={pad(i+1)}>{new Date(2020,i,1).toLocaleString('en',{month:'short'})}{label(year+'-'+pad(i+1))}</option>)}</select></label></div>
    <label>Date<input type="date" min={range[0]} max={range[1]} value={date} onChange={e=>{if(e.target.value>=range[0]&&e.target.value<=range[1])setDate(e.target.value)}}/></label>
    {records?<><div className="days">
      {Array.from({length:new Date(+year,+month,0).getDate()},(_,i)=>{
        const d=prefix+'-'+pad(i+1);
        return <button key={d} aria-pressed={date===d} aria-label={d+' · '+(records[d]||'No valid readings')} data-record={records[d]} onClick={()=>setDate(d)}>{i+1}</button>;
      })}
    </div><p>{date}: {records[date]==='AQI'?'Calculated AQI':records[date]?'Pollutants only':'No record'}<br/>Green: calculated AQI · Blue: pollutants only · Grey: no valid daily reading</p>
    <button disabled={!latest} onClick={()=>setDate(latest)}>Latest Available Date · {latest}</button></>:<p>{records===null?'Checking dates…':'Date coverage unavailable'}</p>}
  </div>;
}
