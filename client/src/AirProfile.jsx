import {useEffect,useRef} from 'react';
import {RadioTower} from 'lucide-react';
import {airMetrics,aqiSource,describeAir} from './airCriteria';
import {category,colors} from './history';
import ReadingCard from './ReadingCard';
import Sources from './Sources';

export default function AirProfile({summary,station,date,air,back,preview}){
  const heading=useRef(null);
  const row=air?.get(station.id);
  useEffect(()=>{
    if(preview)return;
    heading.current.focus({preventScroll:true});
    const aside=heading.current.closest('aside');
    if(matchMedia('(max-width:760px)').matches){
      aside.scrollIntoView({block:'start'});
      return;
    }
    const history=aside.querySelector('.filter-row');
    (history||heading.current.parentElement).scrollIntoView({block:'start'});
  },[station,preview]);
  return <article className="air-profile">
    <button onClick={back}>← All stations</button>
    <h2 ref={heading} tabIndex={-1}>{station.place}</h2>
    <p>Reporting: {station.first} to {station.last} · Choose highlighted dates in Filters.</p>
    <details><summary>Station details</summary><small><RadioTower size={16}/>{station.id} · {station.agency} · Historical, not live</small>
    <p>{station.position?<>{(row?.position||station.position).join(', ')}<br/>{row?.position?'OpenAQ archive coordinates':'OpenAQ location metadata'}</>:'Coordinates pending verification. Not mapped.'}</p></details>
    {air&&(!row?<p role="status">{date<station.first||date>station.last?'Outside reporting period':'Data unavailable'} · {date}.</p>:<>
      <p><b>Observation date: {date}</b><br/>Historical · Calculated AQI</p>
      <p>IST day ending midnight · CO and ozone: final 8 hours. Not an official reported index. {row.reason}</p>
      {Object.keys(airMetrics).map(key=>{
        const {name,value,label,description,explanation}=describeAir(key,row,summary);
        return <ReadingCard key={key} name={name} value={value} label={label}
          color={key==='AQI'?colors[category(row)]:colors[label]} context={station.place+' · '+date}>
          <p>{description}</p>{key!=='AQI'&&Number.isFinite(row[key])&&<p>{label?'CPCB pollutant band · '+airMetrics[key][2]+' h, not overall AQI.':key==='O3'&&row[key]>208?'One-hour ozone result needed.':'Averaging period or coverage unconfirmed.'}</p>}{key!=='AQI'&&<p>{row.coverage?.[key]??'Unknown'} of 24 hours represented. {Number.isFinite(row.partial?.[key]?.observedMean)&&<>Observed hours only: {Number(row.partial[key].observedMean.toFixed(2))} {key==='CO'?'mg/m³':'µg/m³'} · excluded from AQI.</>}</p>}<p>{explanation}</p>
          <a href={aqiSource} target="_blank" rel="noreferrer">CPCB · AQI reference ↗</a>
        </ReadingCard>;
      })}
      <Sources>
        <p>First and last measurement ends: {row.firstEnd} – {row.lastEnd}</p>
        <p><a href={'/api/air?city='+station.city+'&stationId='+station.id+'&date='+date} target="_blank" rel="noreferrer">CPCB via OpenAQ · Station record ↗</a>
          <small><a href="https://docs.openaq.org/aws/about">OpenAQ archive</a> · {station.id} · {date}</small></p>
        <p><a href={aqiSource} target="_blank" rel="noreferrer">CPCB · National AQI, Table 3.11 ↗</a></p>
      </Sources>
    </>)}
  </article>;
}
