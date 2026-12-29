import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {daily} from '../src/indianAqi.js';

const root=new URL('../data/',import.meta.url);
const raw=new URL('raw/oa/',root);
const read=p=>JSON.parse(fs.readFileSync(new URL(p,raw)));
const range=['2017-01-01','2025-12-31'];
const source='Calculated AQI from OpenAQ measurements (CPCB methodology)';
const fields={pm25:'PM2.5',pm10:'PM10',no2:'NO2',so2:'SO2',co:'CO',o3:'O3',nh3:'NH3'};
const units=Object.fromEntries(Object.values(fields).map(k=>[k,k==='CO'?'mg/m³':'µg/m³']));
const dayKey=t=>new Date(t).toISOString().slice(0,10);

async function weatherFor(city){
  const point=city==='Delhi'?'latitude=28.58&longitude=77.19':'latitude=12.97&longitude=77.59';
  const url='https://archive-api.open-meteo.com/v1/archive?'+point+'&start_date='+range[0]+'&end_date='+range[1]+'&hourly=relative_humidity_2m&daily=wind_speed_10m_max,temperature_2m_mean&timezone=Asia%2FKolkata';
  const file=city+'-weather.json';
  if(!fs.existsSync(new URL(file,raw))){
    const r=await fetch(url);
    assert(r.ok);
    fs.writeFileSync(new URL(file,raw),await r.text());
  }
  const {daily:d,hourly:h,timezone,latitude,longitude,daily_units,hourly_units}=read(file);
  assert(timezone==='Asia/Kolkata'&&daily_units.wind_speed_10m_max==='km/h'&&daily_units.temperature_2m_mean==='°C'&&hourly_units.relative_humidity_2m==='%');
  assert(d.time.length===3287&&h.time.length===3287*24);
  const weather=d.time.map((date,i)=>{
    assert.equal(date,dayKey(Date.UTC(2017,0,1+i)));
    for(let j=0;j<24;j++)assert.equal(h.time[i*24+j],date+'T'+String(j).padStart(2,'0')+':00');
    const rh=h.relative_humidity_2m.slice(i*24,i*24+24).filter(Number.isFinite);
    assert(rh.every(v=>v>=0&&v<=100));
    return {city,date,source:'Open-Meteo city-level reanalysis',windMax10mKmh:d.wind_speed_10m_max[i],
      temperatureMeanC:d.temperature_2m_mean[i],humidityHours:rh.length,humidityMeanPct:rh.length===24?rh.reduce((a,b)=>a+b)/24:null};
  });
  return {weather,grid:{latitude,longitude,timezone,url}};
}

// OpenAQ datetimes are exclusive interval ends. Bucket by local hour,
// deduplicate identical endpoints and average each represented hour once.
function stationDays(site,city,dir){
  const days=new Map(),sensors=new Map();
  for(const year of fs.readdirSync(dir).sort()){
    const sub=new URL(year+'/',dir);
    for(const key of JSON.parse(fs.readFileSync(new URL('manifest',sub)))){
      const csv=gunzipSync(fs.readFileSync(new URL(key.split('/').at(-1),sub))).toString();
      for(const line of csv.split(/\r?\n/).slice(1)){
        if(!line)continue;
        const cols=line.replaceAll('"','').split(',');
        const [stamp,lat,lon,param,unit,rawValue]=cols.slice(-6);
        const field=fields[param];
        if(!field||!rawValue||!Number.isFinite(+rawValue)||+rawValue<0)continue;
        assert.equal(+cols[0],site.id);
        if(unit!=='µg/m³'&&!(field==='CO'&&unit==='mg/m³'))continue;
        const local=Date.parse(stamp)+19800000-1;
        const date=dayKey(local);
        if(date<range[0]||date>range[1])continue;
        const sensor=cols[1];
        sensors.set(sensor,{param,unit});
        if(!days.has(date))days.set(date,{samples:new Map(),positions:new Set()});
        const day=days.get(date);
        day.positions.add(lat+','+lon);
        const id=field+':'+local;
        const value=field==='CO'&&unit==='µg/m³'?+rawValue/1000:+rawValue;
        const prior=day.samples.get(id);
        day.samples.set(id,{field,local,value:prior&&prior.value!==value?null:value,sensor});
      }
    }
  }
  const rows=[];
  for(const [date,{samples,positions}] of days){
    const hours=Array.from({length:24},()=>({}));
    const used=new Set();
    let first=Infinity,last=-Infinity;
    for(const {field,local,value,sensor} of samples.values()){
      if(value===null)continue;
      used.add(sensor);
      first=Math.min(first,local);last=Math.max(last,local);
      const h=hours[Math.floor(local/3600000)%24];
      (h[field]??=[]).push(value);
    }
    for(const h of hours)for(const k in h)h[k]=h[k].reduce((a,b)=>a+b)/h[k].length;
    if(!used.size)continue;
    const position=positions.size===1?[...positions][0].split(',').map(Number):null;
    assert(position&&position.length===2&&(city==='Delhi'?
      position[0]>=28.4&&position[0]<=28.9&&position[1]>=76.8&&position[1]<=77.4:
      position[0]>=12.76&&position[0]<=13.21&&position[1]>=77.38&&position[1]<=77.82));
    const timestamp=t=>new Date(t+1).toISOString().slice(0,19)+'+05:30';
    rows.push({date,position,firstEnd:timestamp(first),lastEnd:timestamp(last),sensors:[...used],...daily(hours)});
  }
  return {rows,sensors:Object.fromEntries(sensors)};
}

// An already-prepared local installation needs neither credentials nor a new download.
const cities=['Delhi','Bengaluru'];
const cached=!fs.existsSync(raw)&&cities.every(city=>['stations','summary','weather','air'].every(n=>
  fs.existsSync(new URL('prepared/open/'+city+'/'+n+'.json.gz',root))));
if(cached)console.log('Using local OpenAQ artifacts. Run data:test to validate.');
if(!cached&&!fs.existsSync(raw))throw Error('Stage station years first: node --env-file=server/.env server/scripts/openArchive.mjs');
if(!cached)for(const city of cities){
  const out=new URL('prepared/open/'+city+'/',root);
  fs.mkdirSync(out,{recursive:true});
  const {weather,grid}=await weatherFor(city);
  const stations=new Map(),records=new Map();
  for(const site of read(city+'.json')){
    const dir=new URL(site.id+'/',raw);
    if(!fs.existsSync(dir))continue;
    const {rows,sensors}=stationDays(site,city,dir);
    const stationId='OA'+site.id;
    const name=site.name.replace(/,\s*(New )?Delhi - /,', Delhi - ');
    const identity=name.toLowerCase().replace(/[^a-z0-9]/g,'');
    const {latitude,longitude}=site.coordinates;
    const valid=city==='Delhi'?latitude>=28.4&&latitude<=28.89&&longitude>=76.83&&longitude<=77.36:
      latitude>=12.76&&latitude<=13.21&&longitude>=77.38&&longitude<=77.82;
    assert(valid);
    stations.set(stationId,{stationId,name,city,source,provider:site.provider.name,sensors,
      coordinateSource:'https://api.openaq.org/v3/locations/'+site.id,location:{type:'Point',coordinates:[longitude,latitude]},
      mapping:'OpenAQ',first:site.datetimeFirst.local,last:site.datetimeLast.local});
    for(const row of rows){
      // Competing IDs for the same named agency: keep a single best-covered series, never concatenate.
      const key=identity+'/'+row.date;
      const score=r=>(r.readings.AQI!=null?500:0)+Object.values(r.coverage).reduce((a,b)=>a+b);
      if(records.has(key)&&score(records.get(key))>=score(row))continue;
      records.set(key,{stationId,city,source,weatherDate:row.date,...row});
    }
  }
  const air=[...records.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const ids=new Set(air.map(r=>r.stationId));
  const sites=[...stations.values()].filter(s=>ids.has(s.stationId));
  for(const site of sites){
    const rows=air.filter(r=>r.stationId===site.stationId);
    site.first=rows[0].date;
    site.last=rows.at(-1).date;
  }
  const years={};
  for(let y=2017;y<=2025;y++){
    const rows=air.filter(r=>r.date.startsWith(y));
    years[y]={days:rows.length,aqi:rows.filter(r=>r.readings.AQI!=null).length,stations:new Set(rows.map(r=>r.stationId)).size};
  }
  assert(years[2017].aqi&&years[2025].aqi);
  const summary={city,range,years,grid,units,stations:sites.length,stationDays:air.length,weatherDays:weather.length,
    archive:'https://docs.openaq.org/aws/about',window:'Asia/Kolkata day ending midnight; CO and O3 last 8 hours',airSource:source};
  for(const [name,value] of Object.entries({air,weather,stations:sites,summary}))
    fs.writeFileSync(new URL(name+'.json.gz',out),gzipSync(JSON.stringify(value)));
  console.log(city,sites.length,years);
}

// Fixed calendar and deterministic cycles keep demo reports reproducible.
const areas = [['Rohini',77.11,28.72],['Dwarka',77.04,28.59],['Saket',77.21,28.52],['Shahdara',77.29,28.67]];
const reports = Array.from({length:120}, (_,i)=>{
  const [area,x,y] = areas[(i*i+Math.floor(i/7))%4];
  return { id:'demo-'+i, synthetic:true, source:'EcoGuard synthetic fixture', city:'Delhi', area,
    date:new Date(Date.UTC(2020,0,1+i+Math.floor(i/4))).toISOString().slice(0,10),
    location:{type:'Point',coordinates:[x+(i%7)*0.001,y+(i%5)*0.001]},
    category:i%5<2?'illegal dumping':'garbage', severity:['low','moderate','high'][i%3],
    status:['pending','verified','verified','rejected'][Math.floor(i/3)%4] };
});

const fixture=new URL('synthetic/reports.json',root);
if(!fs.existsSync(fixture)){
  fs.mkdirSync(new URL('.',fixture),{recursive:true});
  fs.writeFileSync(fixture,JSON.stringify(reports)+'\n');
}
