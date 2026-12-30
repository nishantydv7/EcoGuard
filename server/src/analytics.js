import {breaks} from '../../shared/cpcb.mjs';
const metrics=['AQI','PM2.5','PM10'];
const stationMetrics=['AQI',...Object.keys(breaks)];
const fields=['temperatureMeanC','humidityMeanPct','windMax10mKmh'];
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

export function correlation(pairs){
  const n=pairs.length;
  if(n<30)return {n,r:null};
  if(pairs.every(p=>p[0]===pairs[0][0])||pairs.every(p=>p[1]===pairs[0][1]))return {n,r:null};
  const x=mean(pairs.map(p=>p[0])), y=mean(pairs.map(p=>p[1]));
  let xy=0,xx=0,yy=0;
  for(const [a,b] of pairs){
    xy+=(a-x)*(b-y);
    xx+=(a-x)**2;
    yy+=(b-y)**2;
  }
  return {n,r:xx&&yy?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null};
}

function bucket(label,keys=metrics){
  return {label,possible:0,values:Object.fromEntries(keys.map(k=>[k,[]]))};
}
function summarize({label,possible,values}){
  const result={label,possible};
  for(const key of Object.keys(values)){
    const n=values[key].length;
    result[key]={n,avg:mean(values[key]),coverage:possible?n/possible:null};
  }
  result.AQI.above500=values.AQI.filter(value=>value>500).length;
  return result;
}

export function analyze(data,from,to,ids,interval){
  const days=new Map(), periods=new Map(), seasons=new Map();
  const stationKeys=interval==='monthly'?stationMetrics:metrics;
  const stations=new Map(ids.map(id=>[id,bucket(id,stationKeys)]));
  const total=bucket('Overall'), categories={};
  const width={daily:10,monthly:7,yearly:4}[interval];
  // Build the calendar first: days with no rows still count toward coverage.
  for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000){
    const date=new Date(t).toISOString().slice(0,10);
    const label=date.slice(0,width);
    const season=['Winter (Dec–Feb)','Spring (Mar–May)','Summer (Jun–Aug)','Autumn (Sep–Nov)'][Math.floor((Number(date.slice(5,7))%12)/3)];
    if(!periods.has(label))periods.set(label,bucket(label));
    if(!seasons.has(season))seasons.set(season,bucket(season));
    const groups=[total,periods.get(label),seasons.get(season)];
    for(const group of groups)group.possible+=ids.length;
    days.set(date,{groups,city:[]});
  }
  for(const station of stations.values())station.possible=days.size;
  for(const {date,stationId,readings} of data.air){
    const day=days.get(date);
    if(!day)continue;
    if(Number.isFinite(readings.AQI))day.city.push(readings.AQI);
    if(!stations.has(stationId))continue;
    if(Number.isFinite(readings.AQI)){
      const name=readings.AQI_Bucket??'Unclassified';
      categories[name]=(categories[name]??0)+1;
    }
    const station=stations.get(stationId);
    for(const key of stationKeys){
      const value=readings[key];
      if(!Number.isFinite(value)||value<0)continue;
      station.values[key].push(value);
      if(metrics.includes(key))for(const group of day.groups)group.values[key].push(value);
    }
  }
  const pairs=Object.fromEntries(fields.map(k=>[k,[]]));
  const matched=new Set();
  for(const row of data.weather){
    if(matched.has(row.date)||data.summary.city&&row.city!==data.summary.city)continue;
    matched.add(row.date);
    const city=days.get(row.date)?.city;
    if(!city||!city.length)continue;
    const active=data.stations.filter(s=>!s.first||(s.first.slice(0,10)<=row.date&&s.last.slice(0,10)>=row.date));
    if(city.length<active.length*0.9)continue;
    const aqi=mean(city);
    for(const key of fields)if(Number.isFinite(row[key]))pairs[key].push([aqi,row[key]]);
  }
  const stationRows=Array.from(stations.values(),summarize);
  const ranked=stationRows.filter(s=>s.AQI.coverage>=0.9).sort((a,b)=>a.AQI.avg-b.AQI.avg);
  return {from,to,interval,summary:summarize(total),categories,stations:stationRows,
    extremes:ranked.length>=2?[ranked[0],ranked.at(-1)]:[],
    trends:Array.from(periods.values(),summarize),
    seasons:Array.from(seasons.values(),summarize).filter(s=>s.possible>=ids.length*89),
    weather:Object.fromEntries(fields.map(k=>[k,correlation(pairs[k])])),
    source:data.summary.airSource,weatherSource:data.summary.weatherSource};
}
