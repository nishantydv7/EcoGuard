import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {oxygenPattern} from '../../client/src/waterCriteria.js';

const fields=['temperatureMeanC','humidityMeanPct','windMax10mKmh'];
export function weatherYear(rows,city,year){
  const days=new Map();
  for(const row of rows){
    if(row.city!==city||!row.date.startsWith(year+'-'))continue;
    if(days.has(row.date))throw Error('Duplicate weather day');
    days.set(row.date,row);
  }
  const months=Array.from({length:12},(_,i)=>{
    const label=year+'-'+String(i+1).padStart(2,'0');
    const possible=new Date(Date.UTC(+year,i+1,0)).getUTCDate();
    const local=[...days.values()].filter(r=>r.date.startsWith(label));
    const result={label,possible};
    for(const field of fields){
      const values=local.map(r=>r[field]).filter(Number.isFinite);
      result[field]={n:values.length,avg:values.length?values.reduce((a,b)=>a+b,0)/values.length:null};
    }
    return result;
  });
  return {city,year,months};
}

// Closed, evidence-bound sentence choices: even a compromised cache cannot add claims.
export function choices(topic,data){
  if(topic==='Water'){
    const pairs=data.items.map(row=>oxygenPattern(data,row.id,data.date)).filter(Boolean);
    if(!pairs.length)return null;
    const n=pairs.filter(p=>p.triggered).length;
    return {
      finding:[n+' of '+pairs.length+' paired samples showed high oxygen demand with low dissolved oxygen.',
        'Of '+data.items.length+' samples, '+pairs.length+' had both oxygen measurements. The combined flag appeared in '+n+'.'],
      caution:['One sampling round cannot establish a trend.','These samples do not establish water safety.'],
      action:['Check the site report before drawing conclusions.','Look for repeat testing at flagged sites.']
    };
  }
  if(topic==='Weather'){
    const full=data.months.filter(m=>m.temperatureMeanC.n===m.possible);
    if(full.length<2)return null;
    const sorted=full.sort((a,b)=>a.temperatureMeanC.avg-b.temperatureMeanC.avg);
    return {
      finding:[sorted.at(-1),sorted[0]].map((m,i)=>m.label+' had the '+(i?'lowest':'highest')+' mean temperature among complete months: '+m.temperatureMeanC.avg.toFixed(1)+' °C.'),
      caution:['City estimates can differ from street conditions.','Historical temperatures are not a forecast.'],
      action:['Check current forecasts before planning outdoor work.','Use local weather alerts for day-to-day decisions.']
    };
  }
  const [a,b]=data.trends.slice(-2);
  if(!a?.AQI.n||!b?.AQI.n)return null;
  const values=a.AQI.avg.toFixed(1)+' in '+a.label+' to '+b.AQI.avg.toFixed(1)+' in '+b.label+'.';
  return {
    finding:['Mean calculated AQI went from '+values,'Available station-days show a change from '+values],
    caution:['Different stations may report each month.','Missing station-days can shift the average.'],
    action:['Check recent station readings before outdoor exercise.','Use current local advisories, not historical averages, to plan activities.']
  };
}
export const cacheFile=city=>new URL('../data/prepared/'+city+'-insights.json',import.meta.url);
export const fingerprint=input=>createHash('sha256').update(JSON.stringify(input)).digest('hex');
export function validSelection(options,answer){
  return !!options&&!!answer&&Object.keys(answer).length===3&&
    Object.entries(options).every(([k,allowed])=>allowed.includes(answer[k]));
}
export function insight(city,topic,period,data){
  const options=choices(topic,data);
  if(!options)return null;
  const key=fingerprint({city,topic,period,options});
  try{
    const row=JSON.parse(readFileSync(cacheFile(city),'utf8'))[topic];
    if(row.key===key&&validSelection(options,row.answer))return {ai:true,...row.answer};
  }catch{/* Optional local cache. */}
  return {ai:false,...Object.fromEntries(Object.entries(options).map(([k,v])=>[k,v[0]]))};
}
