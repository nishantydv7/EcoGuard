import {useState} from 'react';
import {bands,bandFor} from './mockAqi.js';

const number=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2});
const percent=(n,total)=>!total?'—':n>0&&n/total<0.0005?'<0.1%':(100*n/total).toFixed(1)+'%';
const groups=[
  {keys:['PM2.5','PM10','NH3','NO2','SO2'],unit:'µg/m³',period:'24 h'},
  {keys:['O3'],unit:'µg/m³',period:'final 8 h'},
  {keys:['CO'],unit:'mg/m³',period:'final 8 h'}
];

function Distribution({data}){
  const total=data.summary.AQI.n;
  const [selected,select]=useState(null);
  let offset=0;
  const slices=bands.map(b=>{
    const count=data.categories[b.name]||0;
    const slice={...b,count,start:offset,share:total?100*count/total:0};
    offset+=slice.share;
    return slice;
  });
  if(!total)return <p>Data unavailable</p>;
  const active=slices[selected];
  return <div className="distribution">
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-label="AQI category distribution" role="img">
        {slices.map(({name,color,start,share,count},i)=>count>0&&<circle key={name} cx="60" cy="60" r="48"
          fill="none" stroke={color} strokeWidth={selected===i?18:14} pathLength="100"
          strokeDasharray={share+' '+(100-share)} strokeDashoffset={-start} transform="rotate(-90 60 60)"
          onPointerEnter={()=>select(i)} onClick={()=>select(i)}/>)}
      </svg>
      <div aria-live="polite"><b>{number(active?.count??total)}</b>{active?active.name+' · '+percent(active.count,total):'station-days'}</div>
    </div>
    <div>{slices.map(({name,count,color},i)=><button key={name} aria-pressed={selected===i}
      onFocus={()=>select(i)} onPointerEnter={e=>{if(e.pointerType==='mouse')select(i)}} onClick={()=>select(i)}>
      <span style={{background:color}}/>{name}<b>{number(count)}</b>{percent(count,total)}
    </button>)}</div>
    <small>{number(total)} valid station-day AQIs · missing observations excluded.</small>
  </div>;
}

function Pollutants({data,stations,summary}){
  const [id,choose]=useState(()=>data.stations.reduce((best,s)=>!best||s.AQI.n>best.AQI.n?s:best,null)?.label);
  const [selected,inspect]=useState('');
  const row=data.stations.find(s=>s.label===id);
  const valid=(key,unit)=>summary.units?.[key]===unit&&row?.[key]?.n>0;
  if(!row)return <p>Data unavailable</p>;
  return <>
    <select aria-label="Pollutant station" value={id} onChange={e=>{choose(e.target.value);inspect('')}}>
      {stations.map(s=><option key={s.stationId} value={s.stationId}>{s.name} · {s.stationId}</option>)}
    </select>
    <small>Yearly means of available daily readings · IST</small>
    {groups.map(({keys,unit,period})=>{
      const max=keys.length===1
        ?Math.max(0,...data.stations.map(station=>station[keys[0]]?.avg??0))
        :Math.max(0,...keys.map(key=>valid(key,unit)?row[key].avg:0));
      return <div className="gas-group" key={keys[0]}>
        {keys.map(key=>{
          const ok=valid(key,unit);
          const value=ok?number(row[key].avg)+' '+unit:'Data unavailable';
          const hint=key+' · '+period+' · '+value+(ok?' · '+row[key].n+' days':'');
          return <button key={key} data-gas={key} aria-label={hint} onFocus={()=>inspect(hint)}
            onPointerEnter={()=>inspect(hint)} onClick={()=>inspect(hint)}>
            <span>{key}</span><span>{period}</span>
            <span className="gas-line">{ok&&<span style={{width:(max?100*row[key].avg/max:0)+'%'}}/>}</span>
            <b>{value}</b>
          </button>;
        })}
      </div>;
    })}
    <small aria-live="polite">{selected||'Tap a reading for its day count.'}</small>
    <small>24 h bars share one scale. Each 8 h bar scales to its own citywide station maximum.</small>
  </>;
}

export default function AirCharts({data,city,year,summary,stations,children}){
  const {AQI,possible}=data.summary;
  const band=AQI.n?bandFor(Math.round(AQI.avg)):null;
  return <div className="air-dashboard overview-cards">
    <section className="annual-index">
      <h2>Average AQI</h2><small>{city} · Jan–Dec {year}</small>
      <div><strong>{AQI.n?number(AQI.avg):'Data unavailable'}</strong>
        {band&&<b style={{background:band.color,color:band.min>=401?'white':'#101e21'}}>{band.name}</b>}</div>
      <p>Mean of available calculated station-day AQIs, not an official city AQI.</p>
      <small>{data.stations.filter(s=>s.AQI.n).length} of {stations.length} stations reporting</small>
      <small>{number(AQI.n)} / {number(possible)} possible station-days · {percent(AQI.n,possible)}</small>
    </section>
    <section className="trend-heading"><h2>Monthly AQI trend</h2>{children}</section>
    <section><h2>AQI categories</h2><Distribution data={data}/></section>
    <section className="station-gases"><h2>Station pollutants</h2><Pollutants {...{data,summary,stations}}/></section>
  </div>;
}
