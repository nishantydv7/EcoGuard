import {Loader} from './PullRefresh';
import {registerPull,singleFlight} from './PullRefresh';
import AnnualWater,{SiteBars} from './AnnualWater';
import CityHeader from './CityHeader';
import {oxygenPattern,assess} from './waterCriteria';
import {useWater,reference as waterReference} from './Water';
import {myCity,scoped} from './history';
import Sources from "./Sources";
import Tour,{needsTour} from "./Tour";
import {createContext,useContext,useEffect,useState} from 'react';
import {Wind,Droplets,CloudSun,CircleHelp,Activity,CalendarDays,RadioTower,ChartNoAxesCombined,Lightbulb} from 'lucide-react';
import './analytics.css';

const AnalyticsCity=createContext(null);
function useStats(url,initial){
  const city=useContext(AnalyticsCity);
  const [response,set]=useState({});
  const path=url.startsWith('analytics/reports')?url:scoped(url,city);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(initial)return;
    const controller=new AbortController();
    const load=()=>fetch('/api/'+path,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])})
      .then(async r=>{
        const data=await r.json();
        if(!controller.signal.aborted)set({path,attempt,...(r.ok?{data}:{error:data.error})});
        if(!r.ok)throw Error();
      });
    const refresh=singleFlight(load);
    const remove=registerPull(refresh);
    refresh().catch(()=>{if(!controller.signal.aborted)set({path,attempt,error:'Could not load data.'})});
    return ()=>{remove();controller.abort()};
  },[path,attempt,initial]);
  if(initial)return [initial,null];
  if(response.path!==path||response.attempt!==attempt)return [null,<p role="status"><Loader/></p>];
  return [response.data,response.error&&<p role="alert">{response.error} <button onClick={()=>retry(attempt+1)}>Retry</button></p>];
}
const num=x=>x==null?'—':x.toLocaleString('en-IN',{maximumFractionDigits:1});
const pct=x=>x==null?'—':num(100*x)+'%';
const metrics=['AQI','PM2.5','PM10'];
const weatherNames={temperatureMeanC:'Temperature (°C)',humidityMeanPct:'Humidity (%)',windMax10mKmh:'Max wind (km/h)'};
function Dates({range,set,min,max}){
  return ['from','to'].map(k=><label key={k}>{k==='from'?'From':'To'}
    <input type="date" value={range[k]} min={min} max={max} onChange={e=>set({...range,[k]:e.target.value})}/></label>);
}
function Tabs({choices,value,set}){
  return <div className="tabs">{choices.map(k=><button key={k} aria-pressed={value===k} onClick={()=>set(k)}>{k}</button>)}</div>;
}
function Bars({rows}){
  const max=Math.max(...rows.map(r=>r[1]),1);
  return rows.length?<div className="bars">{rows.map(([name,v,note])=><div key={name} tabIndex={0}>
    <div>{name}<strong>{num(v)}</strong></div>
    <div className="track"><div style={{width:100*v/max+'%'}}/></div>
    {note&&<small>{note}</small>}
  </div>)}</div>:<p>Insufficient comparable observations.</p>;
}
function periodName(label){
  if(label.length===4)return label;
  const date=label.length===7?label+'-01':label;
  return new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',month:'short',year:'numeric',day:label.length===10?'numeric':undefined});
}

function bounds(label,from,to){
  if(label.length===10)return {start:label,end:label};
  const start=label.length===4?label+'-01-01':label+'-01';
  const end=label.length===4?label+'-12-31':new Date(Date.UTC(+label.slice(0,4),+label.slice(5),0)).toISOString().slice(0,10);
  return {start:start<from?from:start,end:end>to?to:end,partial:start<from||end>to};
}

function Confidence({data}){
  const a=data.summary.AQI;
  return <>
    <p>Calculated AQI from OpenAQ measurements (CPCB methodology). Days outside bounded breakpoints are excluded and averages may understate pollution.</p>
    {a.coverage<0.9&&<p className="caution">Limited data · {pct(a.coverage)} of expected AQI readings are available. This selection may not reflect the city as a whole.</p>}
    {a.above500>0&&<details className="scale"><summary>{num(a.above500)} source readings above the 0–500 AQI scale</summary>
      <p>The archive contains values above India’s published scale. They remain in averages and can raise them. They are not additional official categories. Their original cause is unknown.</p></details>}
  </>;
}

function Trend({data,metric,simple=false}){
  const rows=data.trends;
  const [index,set]=useState(rows.length-1);
  const [inspecting,inspect]=useState(false);
  function focusPoint(e){
    const box=e.currentTarget.getBoundingClientRect();
    set(Math.max(0,Math.min(rows.length-1,Math.round(((e.clientX-box.left)/box.width*1000-10)/980*(rows.length-1)))));
    inspect(true);
  }
  const values=rows.map(row=>row[metric]);
  const max=Math.max(1,...values.map(v=>v.avg));
  const x=i=>rows.length===1?500:10+i*980/(rows.length-1);
  const y=v=>205-190*v.avg/max;
  const point=values[index];
  const usable=v=>v.coverage>=0.9;
  const ranges=rows.map(r=>bounds(r.label,data.from,data.to));
  const {start,end,partial}=ranges[index];
  const selected=start===end?periodName(start):periodName(start)+' – '+periodName(end);
  const unit=metric==='AQI'?'':' µg/m³';
  const ticks=[...new Set([0,0.25,0.5,0.75,1].map(f=>Math.round(f*(rows.length-1))))];
  const joined=i=>i>0&&i<values.length&&usable(values[i])&&usable(values[i-1])&&!ranges[i].partial&&!ranges[i-1].partial;
  const path=values.map((v,i)=>usable(v)?(joined(i)?'L':'M')+x(i)+' '+y(v):'').join(' ');
  return <>
    <div className="readout"><strong>{periodName(rows[index].label)} · {metric} {num(point.avg)}</strong> {simple?num(point.n)+' readings':point.n+' / '+rows[index].possible+' readings · '+pct(point.coverage)+' coverage'}</div>
    <small className="axis-name">Average {metric}{unit} ↑</small>
    <div className="plot"><span>{num(max)}</span><span>0</span><span className="half">{num(max/2)}</span>
      <svg viewBox="0 0 1000 215" preserveAspectRatio="none" role="img" aria-label={metric+' means over time. Use the slider for exact values.'}
        onPointerDown={focusPoint} onPointerMove={focusPoint} onPointerLeave={e=>{if(e.pointerType==='mouse')inspect(false)}} onPointerCancel={()=>inspect(false)}>
        <path d="M0 15H1000 M0 110H1000 M0 205H1000" stroke="#dbe5df"/>
        <path d={path} stroke="#087755" fill="none" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        {values.map((v,i)=>v.avg!==null&&(!usable(v)||values.length<50||i===index||(!joined(i)&&!joined(i+1)))&&
          <circle key={i} cx={x(i)} cy={y(v)} r={i===index?7:4} fill={usable(v)?'#087755':'white'} stroke="#196953" strokeWidth="2"/>)}
        <path d={'M'+x(index)+' 0v210'} stroke="#425c54" strokeDasharray="4 4"/>
      </svg>
      {inspecting&&<output className="point-hint" style={{left:'clamp(72px,'+x(index)/10+'%,calc(100% - 72px))'}}>{periodName(rows[index].label)}<br/>{point.avg==null?'No reading available':metric+' '+num(point.avg)+unit}</output>}
    </div>
    <input onFocus={()=>inspect(true)} onBlur={()=>inspect(false)} aria-label="Inspect trend period" aria-valuetext={selected+" "+metric+" "+num(point.avg)+unit} type="range" min="0" max={rows.length-1} value={index} onChange={e=>set(+e.target.value)}/>
    <div className="time-axis">{ticks.map(i=><span key={i} style={{left:x(i)/10+'%'}}>{periodName(rows[i].label)}{ranges[i].partial?'*':''}</span>)}</div>
    <div className="chart-key">● At least 90% available　○ Limited data　┊ Selected period
      <br/>Gaps do not mean zero. {ranges.some(r=>r.partial)&&'* Partial periods are not connected. '}Tap or slide to explore.</div>
    <div className="meaning" aria-live="polite"><strong>What does this mean?</strong>
      <p>{selected}{partial?' (partial period)':''} · {point.n?
        <>Average {metric} was <b>{num(point.avg)}{unit}</b> across {num(point.n)} daily station {point.n===1?'reading':'readings'}. {metric==='AQI'?'Higher AQI means worse air quality.':'Higher values mean more particles in the air.'}</>:
        <>No {metric} readings are available. This does not mean clean air.</>}</p>
      {point.n>0&&(point.coverage<0.9||data.stations.length===1)&&<p className="caution">{(start===end&&point.n===1)||data.stations.length===1?'Only one station contributed. ':''}{pct(point.coverage)} of expected readings available. This may not represent the whole city.</p>}
      {point.above500>0&&<p className="caution">{point.avg>500?'This average exceeds India’s 0–500 AQI scale. ':''}{point.above500} above-scale source {point.above500===1?'value is':'values are'} included and can raise the average.</p>}
    </div>
  </>;
}

function History({stations,summary}){
  const city=useContext(AnalyticsCity);
  const [range,setRange]=useState({from:summary.range[1].slice(0,4)+'-01-01',to:summary.range[1]});
  const [ids,select]=useState([]);
  const [interval,change]=useState('monthly');
  const [metric,setMetric]=useState('AQI');
  const params=new URLSearchParams({...range,interval});
  if(ids.length)params.set('stationIds',ids.join(','));
  const [data,state]=useStats('analytics/air?'+params);
  const names=Object.fromEntries(stations.map(s=>[s.stationId,s.name.replace(', '+city+' - ',' · ')+' · '+s.stationId]));
  return <>
    <section className="controls-row">
      <Dates range={range} set={setRange} min={summary.range[0]} max={summary.range[1]}/>
      <details><summary>{ids.length?ids.length+' selected':'All stations'} ▾</summary>
        <div className="choices"><button onClick={()=>select([])}>Use all stations</button>
          {stations.map(({stationId:id})=><label key={id}><input type="checkbox" checked={ids.includes(id)} onChange={e=>select(e.target.checked?[...ids,id]:ids.filter(i=>i!==id))}/>{names[id]}</label>)}</div>
      </details>
      <Tabs choices={['daily','monthly','yearly']} value={interval} set={change}/>
    </section>
    {state || <Results data={data} names={names} metric={metric} setMetric={setMetric}/>}
  </>;
}

function Results({data:d,names,metric,setMetric}){
  const city=useContext(AnalyticsCity);
  const {AQI,possible}=d.summary;
  const period=d.from+' to '+d.to;
  const covered=d.stations.filter(s=>s.AQI.coverage>=0.9).sort((a,b)=>b.AQI.avg-a.AQI.avg);
  const seasons=d.seasons.filter(s=>s[metric].coverage>=0.9);
  const wind=d.weather.windMax10mKmh;
  const cards=[[Activity,'Mean calculated AQI',num(AQI.avg),'Lower is better'],[ChartNoAxesCombined,'AQI observations',num(AQI.n),num(possible-AQI.n)+' missing or absent'],[RadioTower,'Reporting stations',d.stations.filter(s=>s.AQI.n).length+' / '+d.stations.length,'With at least one AQI'],[CalendarDays,'AQI coverage',pct(AQI.coverage),num(possible)+' possible station-days']];
  return <>
    <div className="metrics">{cards.map(([Icon,title,value,note])=><section key={title}><small><Icon size={16}/>{title}</small><strong>{value}</strong>{note}</section>)}</div>
    <section><div className="ends"><h2>Historical trend</h2><Tabs choices={metrics} value={metric} set={setMetric}/></div>
      <p>{metric==='AQI'?'AQI is an air quality index. Higher means worse air quality.':'Particles up to '+(metric==='PM10'?'10':'2.5')+' µm across · concentration in µg/m³ (provisional units).'}</p>
      <Confidence data={d}/>
      {d.summary[metric].n?<Trend key={period+d.interval+metric+d.stations.map(s=>s.label).join()} data={d} metric={metric}/>:<p>No {metric} readings for this selection.</p>}
      <Sources><p>{d.source} · {period}</p></Sources><p>Each available station-day has equal weight. Coverage counts all selected stations on every calendar day, even before a station began reporting. Partial periods use only selected dates.</p>
    </section>
    <section className="facts"><small><Lightbulb size={18}/>Did you know? · {period}</small>
      {d.extremes.length?<p>Among {covered.length} well-covered stations, {names[d.extremes[0].label]} had the lowest mean AQI ({num(d.extremes[0].AQI.avg)}, n={d.extremes[0].AQI.n}) and {names[d.extremes[1].label]} the highest ({num(d.extremes[1].AQI.avg)}, n={d.extremes[1].AQI.n}). These describe monitoring sites, not every street nearby.</p>:<p>{num(AQI.n)} of {num(possible)} possible station-days had AQI. At least two stations with 90% coverage are needed to compare extremes.</p>}
      {wind.r!==null&&<p>Across {city}, daily AQI and maximum wind speed had r = {wind.r.toFixed(2)} over {wind.n} matched days. {Math.abs(wind.r)<0.1?'There was little linear association.':wind.r<0?'Windier days tended to have lower AQI.':'Windier days tended to have higher AQI.'} This does not explain the cause.</p>}
    </section>
    <div className="split">
      <section><h2>Recorded AQI categories</h2><p>Station-days, not distinct city days. Missing AQI is excluded.</p>
        <Bars rows={Object.entries(d.categories).map(([k,n])=>[k,n,pct(n/AQI.n)])}/></section>
      <section><h2>Station hotspots</h2><p>Highest mean AQI first · at least 90% coverage. Not incident counts.</p>
        <Bars rows={covered.map(s=>[names[s.label],s.AQI.avg,s.AQI.n+' days · '+pct(s.AQI.coverage)])}/>
        <details><summary>All station coverage</summary>{d.stations.map(s=><p key={s.label}>{names[s.label]} · {s.AQI.n}/{s.possible} days · AQI {num(s.AQI.avg)}</p>)}</details>
      </section>
      <section><h2>Seasonal {metric}</h2><p>Calendar seasons pooled across selected years · minimum 89 selected days and 90% coverage per season. Partial seasons may differ.</p>
        <Bars rows={seasons.length>=2?seasons.map(s=>[s.label,s[metric].avg,num(s[metric].n)+' readings · '+pct(s[metric].coverage)]):[]}/></section>
      <section><h2>Weather & AQI</h2><Sources><p>{d.weatherSource} · {period}</p></Sources><p>City stations, independent of station filter. One station mean per local day with ≥90% of active location IDs reporting.</p>
        {Object.entries(d.weather).map(([key,{r,n}])=><div className="pair" key={key}>{weatherNames[key]}<strong>{r===null?'Insufficient data':'r = '+r.toFixed(2)}</strong><small>{n} paired days</small></div>)}
        <p>Pearson correlation ranges from −1 (opposite directions) to +1 (same direction). Near zero means little linear association. Requires 30 pairs and variation in both series. Not causation.</p></section>
    </div>
  </>;
}

function Reports({simple}){
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const [range,set]=useState({from:today.slice(0,4)+'-01-01',to:today});
  const [interval,change]=useState('monthly');
  const [data,state]=useStats('analytics/reports?'+new URLSearchParams(range));
  const rows=key=>data[key].map(r=>[r._id,r.count]);
  if(simple)return <section><h2>Citizen reports · {today.slice(0,4)} so far</h2>
    {state||<p>{!data.available?data.reason:data.statuses.length?
      data.statuses.map(s=>s.count+' '+s._id).join(' · '):'No verified or resolved reports to show. Demonstration reports are excluded.'}</p>}
  </section>;
  return <section><h2>Citizen reporting · Separate timeline</h2>
    <p>Verified and resolved submissions by Delhi submission date, excluding known demos. Higher activity may mean more people reporting, not more pollution.</p>
    <div className="controls-row"><Dates range={range} set={set} max={today}/><Tabs choices={['weekly','monthly']} value={interval} set={change}/></div>
    {state||(!data.available?<p>{data.reason}</p>:!data.categories.length?<p>No eligible reports in this period. No hotspots to display.</p>:<>
      <h3>Approved reports</h3><Bars rows={rows('statuses')}/><h3>By category</h3><Bars rows={rows('categories')}/>
      <h3>Submission trend · periods with reports</h3><Bars rows={rows(interval)}/>
      <h3>Reporting hotspots · approximate 0.05° grid centers</h3>
      <Bars rows={data.areas.map(({_id,count})=>[_id.lat+'° N, '+_id.lon+'° E',count]).sort((a,b)=>b[1]-a[1])}/>
    </>)}
  </section>;
}

function Overview({stations,summary,initial}){
  const city=useContext(AnalyticsCity);
  const [year,choose]=useState(summary.range[1].slice(0,4));
  const interval="monthly";
  const from=year+"-01-01",to=year+"-12-31";
  const [data,state]=useStats('analytics/air?'+new URLSearchParams({from,to,interval}),year===summary.range[1].slice(0,4)?initial:null);
  const period='Jan–Dec '+year;
  return <>
    <div className="overview-period">
      <label>Year <select value={year} onChange={e=>choose(e.target.value)}>
        {Object.keys(summary.years).map(y=><option key={y} value={y} disabled={!summary.years[y].aqi}>{y}{!summary.years[y].aqi&&" · unavailable"}</option>)}
      </select></label>
      <span title={period}>Jan–Dec</span>
    </div>
    {state||<Snapshot data={data}/>}
    <Brief item={data?.insight}/>
    <section>
      <div className="ends trend-heading"><h2>Monthly Air Quality Summary</h2><small>Calculated AQI</small></div>
      {data&&<Change data={data}/>}
      {data&&<Confidence data={data}/>}
      {!state&&!data?.summary.AQI.n&&<p>No AQI readings for this period.</p>}
      <Sources><p>Calculated AQI from OpenAQ measurements (CPCB methodology) · {period}</p><p>Average of valid station-day AQIs, not today’s or an official city AQI.</p></Sources>
    </section>
    {data&&<Insights data={data} stations={stations} period={period}/>}
  </>;
}

function Change({data}){
  const [previous,last]=data.trends.slice(-2);
  if(!previous?.AQI.n||!last?.AQI.n)return <p>Not enough readings to compare the last two periods. Gaps are not clean air.</p>;
  const delta=last.AQI.avg-previous.AQI.avg;
  return <p><strong>{periodName(last.label)}: average AQI {num(last.AQI.avg)}</strong> · {Math.abs(delta)<0.05?'almost unchanged from':num(Math.abs(delta))+(delta>0?' higher':' lower')} than {periodName(previous.label)} ({num(previous.AQI.avg)}). Higher AQI means worse air quality.
    {Math.min(previous.AQI.coverage,last.AQI.coverage)<0.9&&' Limited coverage: the stations reporting can differ. This is not a citywide trend.'}</p>;
}

function Snapshot({data}){
  const {AQI}=data.summary;
  const cards=[
    [Activity,'Average AQI',num(AQI.avg),'Average across stations and days with AQI. Not today’s or an official city AQI.'],
    [RadioTower,'Stations with data',data.stations.filter(s=>s.AQI.n).length+' of '+data.stations.length,'At least one calculated AQI.'],
    [CalendarDays,'Data available',pct(AQI.coverage),num(AQI.n)+' daily station readings.']
  ];
  return <div className="metrics overview-cards">{cards.map(([Icon,title,value,note])=>
    <section key={title}><small><Icon size={17}/>{title}</small><strong>{value}</strong>{note}</section>)}</div>;
}

function Insights({data,stations,period}){
  const city=useContext(AnalyticsCity);
  const [low,high]=data.extremes;
  const bestSampled=data.stations.filter(s=>s.AQI.n).sort((a,b)=>b.AQI.n-a.AQI.n)[0];
  const observed=data.trends.filter(row=>row.AQI.n);
  const peak=observed.reduce((a,b)=>!a||b.AQI.avg>a.AQI.avg?b:a,null);
  const site=row=>stations.find(s=>s.stationId===row.label)?.name.replace(', '+city+' - ',' · ');
  const months=data.interval==='monthly'?data.trends.filter(row=>row.AQI.coverage>=0.9 &&
    row.possible===new Date(Date.UTC(+row.label.slice(0,4),+row.label.slice(5),0)).getUTCDate()*stations.length)
    .sort((a,b)=>a.AQI.avg-b.AQI.avg):[];
  return <section className="facts overview-insights">
    <small className="attention"><Lightbulb size={18}/>Where to pay attention <time>{period}</time></small>
    {months.length<2&&observed.length>1&&<div>
      <h2>{periodName(peak.label)} stood out in the available readings</h2>
      <p>The highest average in this chart was AQI {num(peak.AQI.avg)} from {num(peak.AQI.n)} station-days ({pct(peak.AQI.coverage)} coverage). Gaps and changing station coverage can affect this comparison.</p>
    </div>}
    {months.length>=2&&<div><h2>{periodName(months[0].label)} had the lowest monthly average</h2>
      <p>AQI averaged {num(months[0].AQI.avg)}, compared with {num(months.at(-1).AQI.avg)} in {periodName(months.at(-1).label)}. A single yearly average can hide these changes.</p>
      <small>Compared {months.length} full months with at least 90% of expected readings.</small></div>}
    {low?<div><h2>Air quality varied across {city}</h2>
      <p>{site(low)} recorded the lowest average AQI ({num(low.AQI.avg)}) and {site(high)} the highest ({num(high.AQI.avg)}). A city average can miss local differences.</p>
      <small>Only stations with readings on at least 90% of days are compared. These are monitoring sites, not street-level estimates.</small></div>:
      <div><h2>Station coverage</h2>
        {bestSampled&&<p>{site(bestSampled)} had calculated AQI on {bestSampled.AQI.n} of {bestSampled.possible} days, averaging {num(bestSampled.AQI.avg)}.</p>}
        <small>Fewer than two stations covered 90% of days. A ranking would be misleading.</small>
      </div>}
    <div><h2>What you can do</h2>
      <p>Historical averages don’t describe today’s air. Select {city} in <a href="#map">My Air &amp; Water</a> for recent readings and their timestamps. Follow local air advisories when planning outdoor exercise.</p>
    </div>
  </section>;
}

export default function Analytics(){
  const [city,choose]=useState(myCity);
  const [topic,setTopic]=useState('Air');
  const [view,setView]=useState('Overview');
  const [restart,reset]=useState(0);
  return <AnalyticsCity.Provider value={city}>
    <main className="page analytics">
      <CityHeader title="Analytics" city={city} choose={next=>{reset(0);choose(next)}}/>
      <div className="topics" role="group" aria-label="Analytics topic">
        {Object.entries({Air:Wind,Water:Droplets,Weather:CloudSun}).map(([name,Icon])=>
          <button key={name} aria-pressed={topic===name} onClick={()=>{if(topic!==name){setTopic(name);setView('Overview');reset(0)}}}>
            <Icon size={19} aria-hidden="true"/>{name}
          </button>)}
      </div>
      <div className="view-switch">
        <h2>{city} {topic==='Air'?'Air Quality':topic==='Water'?'Water Quality':'Weather'}</h2>
        {topic==='Air'&&<button className="tour-start" aria-label="Take a Tour" title="Take a Tour" onClick={()=>{setView('Overview');reset(n=>n+1)}}><CircleHelp size={20}/></button>}
        <div className="analysis-mode">
          <strong>{view}</strong>
          <button onClick={()=>setView(view==='Overview'?'Detailed Analysis':'Overview')}>
            {view==='Overview'?'View detailed analysis →':'← Back to Overview'}
          </button>
        </div>
      </div>
      {topic==='Air'?<Dashboard key={city+restart} city={city} view={view} startTour={!!restart}/>:
        topic==='Weather'?<Weather key={city} city={city} simple={view==='Overview'}/>:<Water key={city} city={city} simple={view==='Overview'}/>}
    </main>
  </AnalyticsCity.Provider>;
}

function Dashboard({city,view,startTour}){
  const [bundle,notice]=useStats(view==='Overview'?'analytics/overview':'analytics/metadata');
  const {summary,stations,result}=bundle||{};
  const simple=view==='Overview';
  const [tour,showTour]=useState(()=>startTour||needsTour());
  return <>
    <p>OpenAQ · Calculated AQI, not live · 2017–2025 historical air · 2023–24 unavailable.</p>
    {notice||(simple?<Overview initial={result} summary={summary} stations={stations}/>:<>
      <p>{summary.range.join(' – ')} · Calculated AQI from OpenAQ measurements (CPCB methodology), not live or an official city index.</p>
      <History summary={summary} stations={stations}/></>)}
    {!simple&&city==='Delhi'&&<Reports simple={simple} key={view}/>}
    {tour&&simple&&stations&&summary&&<Tour summary={summary} dismiss={()=>showTour(false)}/>}</>;
}

function Brief({item}){
  if(!item)return null;
  return <section className="brief">
    <small><Lightbulb size={17}/>{item.ai?'AI insights · Gemini-selected summary':'Data summary · calculated locally'}</small>
    <strong>{item.finding}</strong> {item.caution} {item.action}
  </section>;
}

function Weather({city,simple}){
  const [summary,notice]=useStats('analytics/weather/range');
  return notice||<WeatherPeriod simple={simple} city={city} range={summary.weatherRange}/>;
}

function WeatherSummary({months,field}){
  const records=months.filter(m=>m[field].n);
  const last=records.at(-1);
  if(!last)return <p>No readings available</p>;
  return <><strong>{num(last[field].avg)} · {periodName(last.label)}</strong>
    <p>Latest monthly average · {last[field].n} recorded days · {records.length} months with data</p></>;
}

function WeatherPeriod({city,range,simple}){
  const first=Number(range[0].slice(0,4)),last=Number(range[1].slice(0,4));
  const [year,set]=useState(last);
  const [data,state]=useStats('analytics/weather?year='+year);
  return <>

    <div className="overview-period">
      <label>Year <select aria-label="Weather year" value={year} onChange={e=>set(e.target.value)}>
        {Array.from({length:last-first+1},(_,i)=><option key={i}>{last-i}</option>)}
      </select></label>
      <span>Jan–Dec</span>
    </div>
    <p className="intelligence"><a href="https://open-meteo.com/en/docs/historical-weather-api">Open-Meteo · city reanalysis ↗</a> · Monthly averages use recorded days only. Wind uses daily highs at 10 m. Weather remains available during air data gaps.</p>
    {state||<>
      <Brief item={data.insight}/>
      <div className="weather-grid">
        {Object.entries(weatherNames).map(([field,label])=><section key={field}>
          <h2>{label}</h2>
          {simple?<WeatherSummary months={data.months} field={field}/>:<Bars rows={data.months.filter(m=>m[field].n).map(m=>[periodName(m.label),m[field].avg,m[field].n+' / '+m.possible+' days'])}/>}
          {data.months.filter(m=>!m[field].n).map(m=><p key={m.label}>{periodName(m.label)} · unavailable</p>)}
        </section>)}
      </div>
    </>}
  </>;
}

function sampleLabel(site,key,units){
  const reading=site.readings[key];
  return !reading||reading.status==='missing'?'Data unavailable':reading.raw+' '+(key==='pH'?'unitless':units[key]||'');
}

function Water({city,simple}){
  const water=useWater(true,city);
  const {result,change,retry}=water;
  const [metric,pick]=useState('DO');
  const lake=city==='Bengaluru';
  const labels={DO:'Dissolved oxygen',BOD:'Biochemical oxygen demand',COD:'Chemical oxygen demand',pH:'Acidity / alkalinity',fecalColiform:'Fecal coliform',phosphate:'Phosphate',ammoniacalNitrogen:'Ammoniacal nitrogen'};
  if(!result)return <p role="status"><Loader/></p>;
  if(result.error)return <p role="alert">{city} water records unavailable. <button onClick={retry}>Retry</button></p>;
  if(result.annual)return <AnnualWater water={water} analytics simple={simple}/>;
  const {date,dates,items,units}=result;
  const rows=items.map(site=>({site,reading:site.readings[metric],pair:oxygenPattern(result,site.id,date)}));
  const paired=rows.filter(r=>r.pair);
  return <>

    <div className="ends intelligence">
      <strong>{lake?'KSPCB lakes · OpenCity':'DPCC · Yamuna River'}</strong>
      <label>{lake?'Report month':'Sample date'} <select value={date} onChange={e=>change(e.target.value)}>
        {dates.map(d=><option key={d} value={d}>{periodName(d)}</option>)}
      </select></label>
    </div>
    <p>{dates.length} reports in 2025 · {items.length} sites in this round. {lake?'Exact sample days unavailable. ':''}Laboratory snapshots, not a trend or safety assessment.</p>
    <Brief item={result.insight}/>
    <div className="metrics water-totals">
      <section><small>Sites sampled</small><strong>{items.length}</strong>{periodName(date)}</section>
      <section><small>Sites with {metric.length<=3?metric:labels[metric]}</small><strong>{rows.filter(r=>r.reading.status==='recorded').length}</strong>Numeric results only</section>
      <section><small>Low oxygen + high demand</small><strong>{paired.length?paired.filter(r=>r.pair.triggered).length+' of '+paired.length:'No pairs'}</strong>Sites with both tests</section>
    </div>
    <section className="sample-section">
      <div className="ends"><h2>Compare sites</h2><select aria-label="Water parameter" value={metric} onChange={e=>pick(e.target.value)}>{Object.entries(labels).map(([k,title])=><option key={k} value={k}>{k.length<=3?k:title}</option>)}</select></div>
      <p>{labels[metric]} · {metric==='pH'?'unitless':units[metric]}</p>
      <p>{lake?<a href={waterReference} target="_blank" rel="noreferrer">CPCB Class C screening only, not a lake classification ↗</a>:'DPCC Class C report criteria'} · {assess(date,metric,rows[0].reading).criterion}</p>
      <SiteBars key={date} items={items} read={s=>s.readings[metric]?.value}
        label={s=>sampleLabel(s,metric,units)}
        details={s=><>
          <a href={s.url} target="_blank" rel="noreferrer">{periodName(date)} · Sample report ↗</a>
          {Object.keys(s.readings).map(k=><p key={k}>{labels[k]||k}: {sampleLabel(s,k,units)}</p>)}
          <p>{assess(date,metric,s.readings[metric]).label}</p>
        </>}/>
    </section>
    <section className="facts">
      <h2>Sites with low oxygen and high demand</h2>
      <p>High demand for oxygen during decomposition can leave less for aquatic life. We flag only the same sample with BOD above 3 mg/L and DO below {lake?4:5} mg/L. This does not identify the cause.</p>
      <strong>{paired.filter(r=>r.pair.triggered).length} flagged · {paired.length} comparable · {rows.length-paired.length} missing a numeric pair</strong>
      {paired.filter(r=>r.pair.triggered).map(({site,pair})=><p key={site.id}>{site.name} · BOD {pair.demand}, DO {pair.oxygen} mg/L</p>)}
    </section>
  </>;
}
