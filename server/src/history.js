import {hasReading,fields} from '../../shared/availability.mjs';
import {weatherYear,insight} from './intelligence.js';
import {analyze} from "./analytics.js";
import { Router } from 'express';
import {gunzipSync} from 'node:zlib';
import { readFileSync } from 'node:fs';

function load(city,name) {
  return JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/'+name+'.json.gz',import.meta.url))));
}

export function validDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}

async function loadCity(db,city){
  if(!db && process.env.NODE_ENV==='production')throw Error('Atlas required');
  const options={projection:{_id:0,publicationStatus:0}};
  const rows=(name,local)=>db?db.collection(name).find({city},options).batchSize(4000).toArray():load(city,local);
  const [stations,air,weather,summary]=await Promise.all([
    rows('historicalAirStations','stations'), rows('historicalAir','air'), rows('historicalWeather','weather'),
    db?db.collection('historicalAirSummary').findOne({city},options):load(city,'summary')
  ]);
  if(db){
    if(!summary || air.length!==summary.stationDays || stations.length!==summary.stations ||
       weather.length!==summary.weatherDays)throw Error('Incomplete collection');
    const byStation=(a,b)=>Number(a.stationId.slice(2))-Number(b.stationId.slice(2));
    stations.sort(byStation);
    air.sort((a,b)=>a.date.localeCompare(b.date)||byStation(a,b));
    weather.sort((a,b)=>a.date.localeCompare(b.date));
  }
  // Prefer the most recent day among those with the most mapped AQI values.
  const mapped = new Set(stations.filter(s=>s.location).map(s=>s.stationId));
  const counts = new Map();
  for (const row of air) {
    if (mapped.has(row.stationId) && row.readings.AQI != null)
      counts.set(row.date,(counts.get(row.date) || 0)+1);
  }
  const defaultDate = [...counts].sort(([a,x],[b,y])=>y-x || b.localeCompare(a))[0][0];
  return { stations, air, weather, summary: { ...summary, defaultDate,
    airSource:air[0].source, weatherSource:weather[0].source,
    weatherRange:[weather[0].date,weather.at(-1).date] } };
}

// Keep the archive in Atlas for map reads. Match loadCity's coverage/date tie-break.
async function metadata(db,city){
  const air=db.collection('historicalAir'),weather=db.collection('historicalWeather');
  const [stations,summary,first,last,sample]=await Promise.all([
    db.collection('historicalAirStations').find({city},{projection:{_id:0,publicationStatus:0}}).toArray(),
    db.collection('historicalAirSummary').findOne({city},{projection:{_id:0,publicationStatus:0}}),
    weather.findOne({city},{sort:{date:1}}),weather.findOne({city},{sort:{date:-1}}),
    air.findOne({city},{sort:{date:1}})
  ]);
  if(!summary||summary.stations!==stations.length)throw Error('Incomplete stations');
  stations.sort((a,b)=>Number(a.stationId.slice(2))-Number(b.stationId.slice(2)));
  const [day]=await air.aggregate([
    {$match:{city,stationId:{$in:stations.filter(s=>s.location).map(s=>s.stationId)},'readings.AQI':{$ne:null}}},
    {$group:{_id:'$date',count:{$sum:1}}},{$sort:{count:-1,_id:-1}},{$limit:1}
  ]).toArray();
  return {stations,summary:{...summary,defaultDate:day._id,airSource:sample.source,
    weatherSource:first.source,weatherRange:[first.date,last.date]}};
}

// The landing view needs one calendar year, not the entire monitoring archive.
async function overviewYear(db,city,info,year=info.summary.range[1].slice(0,4)){
  const {summary}=info;
  const query={city,date:{$gte:year+'-01-01',$lte:year+'-12-31'}};
  const airRows=db.collection('historicalAir'),weatherRows=db.collection('historicalWeather');
  const [air,weather,airCount,weatherCount]=await Promise.all([
    airRows.find(query,{projection:{_id:0,date:1,stationId:1,readings:1}}).batchSize(4000).toArray(),
    weatherRows.find(query,{projection:{_id:0,date:1,city:1,temperatureMeanC:1,humidityMeanPct:1,windMax10mKmh:1}}).toArray(),
    airRows.countDocuments({city}),weatherRows.countDocuments({city})
  ]);
  if(airCount!==summary.stationDays||weatherCount!==summary.weatherDays||air.length!==summary.years[year].days)
    throw Error('Incomplete collection');
  air.sort((a,b)=>a.date.localeCompare(b.date)||Number(a.stationId.slice(2))-Number(b.stationId.slice(2)));
  weather.sort((a,b)=>a.date.localeCompare(b.date));
  return {...info,air,weather};
}

function overview(data,year=data.summary.range[1].slice(0,4)){
  const {stations,summary}=data;
  const from=year+'-01-01',to=year+'-12-31';
  const result=analyze(data,from,to,stations.map(s=>s.stationId),'monthly');
  result.insight=insight(summary.city,'Air',from+'/'+to,result);
  return {summary,stations,result};
}

export function historyRouter(db) {
  const meta=new Map(),calendars=new Map();
  const getMeta=city=>{
    if(!meta.has(city))meta.set(city,metadata(db,city).catch(error=>{meta.delete(city);throw error}));
    return meta.get(city);
  };
  const router = Router();
  const cache=new Map();
  // Same immutable snapshot lifetime as the full city cache. Never cache failures.
  const overviews=new Map();
  router.get('/analytics/overview',async(req,res)=>{
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    try{
      const info=await (cache.get(city)??(db?getMeta(city):fullCity(city)));
      const year=req.query.year??info.summary.range[1].slice(0,4);
      if(typeof year!=='string'||!/^\d{4}$/.test(year)||!Object.hasOwn(info.summary.years,year))
        return res.status(400).json({error:'Choose a valid air year.'});
      const bundle=await cached(overviews,city+':'+year,async()=>{
        const data=info.air?info:await overviewYear(db,city,info,year);
        return overview(data,year);
      });
      res.json(req.query.year===undefined?bundle:bundle.result);
    }
    catch{res.status(503).json({error:'Historical data unavailable.'})}
  });
  function fullCity(city){
    if(!cache.has(city))cache.set(city,loadCity(db,city).catch(error=>{
      cache.delete(city);
      throw error;
    }));
    return cache.get(city);
  }
  // Avoid the station/AQI aggregation even for the Weather year selector.
  const ranges=new Map(),weatherYears=new Map(),localWeather=new Map();
  function localRows(city){
    if(process.env.NODE_ENV==='production')throw Error('Atlas required');
    if(!localWeather.has(city))localWeather.set(city,load(city,'weather'));
    return localWeather.get(city);
  }
  async function weatherRange(city){
    if(!db){
      const rows=localRows(city);
      return [rows[0].date,rows.at(-1).date];
    }
    const rows=db.collection('historicalWeather');
    const edge=date=>rows.findOne({city},{sort:{date},projection:{date:1,_id:0}});
    const [first,last,count,summary]=await Promise.all([
      edge(1),edge(-1),rows.countDocuments({city}),
      db.collection('historicalAirSummary').findOne({city},{projection:{weatherDays:1}})
    ]);
    if(!first||!last||count!==summary?.weatherDays)throw Error('Incomplete weather collection');
    return [first.date,last.date];
  }
  async function annualWeather(city,year){
    const rows=db?await db.collection('historicalWeather').find(
      {city,date:{$gte:year+'-01-01',$lte:year+'-12-31'}},
      {projection:{_id:0,city:1,date:1,temperatureMeanC:1,humidityMeanPct:1,windMax10mKmh:1},sort:{date:1}}
    ).toArray():localRows(city);
    return weatherYear(rows,city,year);
  }
  // Share pending reads for this immutable snapshot, never cache failures.
  function cached(map,key,read){
    if(!map.has(key))map.set(key,read().catch(error=>{map.delete(key);throw error}));
    return map.get(key);
  }
  async function withWeatherRange(req,res,next){
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    try{
      res.locals.weatherRange=await cached(ranges,city,()=>weatherRange(city));
      next();
    }catch{res.status(503).json({error:'Historical data unavailable.'})}
  }
  router.get('/analytics/weather/range',withWeatherRange,(req,res)=>res.json({weatherRange:res.locals.weatherRange}));
  router.get('/analytics/weather',withWeatherRange,async(req,res)=>{
    const {city='Delhi',year}=req.query;
    const [first,last]=res.locals.weatherRange;
    if(typeof year!=='string'||!/^\d{4}$/.test(year)||year<first.slice(0,4)||year>last.slice(0,4))
      return res.status(400).json({error:'Choose a valid weather year.'});
    try{
      const result=await cached(weatherYears,city+':'+year,()=>annualWeather(city,year));
      res.json({...result,insight:insight(city,'Weather',year,result)});
    }catch{res.status(503).json({error:'Historical data unavailable.'})}
  });
  router.use(async(req,res,next)=>{
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    if(db&&!cache.has(city)){
      try{
        const route=req.path.toLowerCase().replace(/\/$/,'');
        if(route==='/air-calendar'){
          const {stationId,available}=req.query;
          const {stations}=await getMeta(city);
          if(stationId!==undefined&&!stations.some(s=>s.stationId===stationId))
            return res.status(404).json({error:'Unknown station'});
          // PM2.5 contains a literal dot; inspect keys instead of using dotted paths.
          const key=city+':'+(available==='1');
          if(!stationId&&calendars.has(key))return res.json(calendars.get(key));
          const days=await db.collection('historicalAir').aggregate([
            {$match:{city,...(stationId?{stationId}:{})}},
            ...(available==='1'?[{$match:{$expr:{$gt:[{$size:{$filter:{
              input:{$objectToArray:{$ifNull:['$readings',{}]}},as:'r',
              cond:{$and:[{$in:['$$r.k',fields]},{$isNumber:'$$r.v'},{$gte:['$$r.v',0]}]}
            }}},0]}}}]:[]),
            {$group:{_id:'$date',aqi:{$max:{$ne:[{$ifNull:['$readings.AQI',null]},null]}}}},
            {$sort:{_id:1}}
          ]).toArray();
          const result=Object.fromEntries(days.map(d=>[d._id,d.aqi?'AQI':'Pollutants']));
          if(!stationId)calendars.set(key,result);
          return res.json(result);
        }
        const dayRoute=['/air','/weather'].includes(route)&&req.query.date!==undefined;
        if(route==='/monitoring'||dayRoute){
          const info=req.query.date===undefined||req.query.stationId!==undefined?await getMeta(city):{};
          const date=req.query.date??info.summary.defaultDate;
          if(!validDate(date))return res.status(400).json({error:'Invalid date'});
          const rows=name=>db.collection(name).find({city,date},{projection:{_id:0,publicationStatus:0}}).toArray();
          const [air,weather]=await Promise.all([route==='/weather'?[]:rows('historicalAir'),route==='/air'?[]:rows('historicalWeather')]);
          air.sort((a,b)=>Number(a.stationId.slice(2))-Number(b.stationId.slice(2)));
          res.locals.history={...info,air,weather};
          return next();
        }
        if(['/stations','/summary','/analytics/metadata'].includes(route)){
          res.locals.history=await getMeta(city);
          return next();
        }
      }catch{return res.status(503).json({error:'Historical data unavailable.'})}
    }
    try{res.locals.history=await fullCity(city)}
    catch{return res.status(503).json({error:'Historical data unavailable.'})}
    next();
  });

  // One authenticated round trip for the current map, including its default day.
  router.get('/monitoring',(req,res)=>{
    const {summary,stations,air,weather}=res.locals.history;
    const date=req.query.date??summary.defaultDate;
    if(!validDate(date))return res.status(400).json({error:'Invalid date'});
    res.json({...(req.query.date===undefined?{stations,summary}:{}),date,
      air:air.filter(r=>r.date===date),weather:weather.find(r=>r.date===date)});
  });
  router.get('/air-calendar',(req,res)=>{
    const {air,stations}=res.locals.history;
    const {stationId}=req.query;
    if(stationId!==undefined&&!stations.some(s=>s.stationId===stationId))
      return res.status(404).json({error:'Unknown station'});
    const days={};
    for(const row of air){
      if(stationId&&row.stationId!==stationId)continue;
      if(req.query.available==='1'&&!hasReading(row.readings))continue;
      if(row.readings.AQI!=null)days[row.date]='AQI';
      else days[row.date]??='Pollutants';
    }
    res.json(Object.fromEntries(Object.keys(days).sort().map(d=>[d,days[d]])));
  });


  router.get('/analytics/metadata',(req,res)=>{
    const {summary,stations}=res.locals.history;
    res.json({summary,stations});
  });
  router.get('/analytics/air',(req,res)=>{
    const data=res.locals.history;
    const {from,to,stationIds,interval='monthly'}=req.query;
    const all=data.stations.map(s=>s.stationId);
    const ids=typeof stationIds==='string'?stationIds.split(','):all;
    if(Object.entries(req.query).some(([k,v])=>!['city','from','to','stationIds','interval'].includes(k)||typeof v!=='string') ||
       !validDate(from)||!validDate(to)||from>to||from<data.summary.range[0]||to>data.summary.range[1]||
       !['daily','monthly','yearly'].includes(interval)||ids.some(id=>!all.includes(id))||new Set(ids).size!==ids.length)
      return res.status(400).json({error:'Choose valid archive dates, unique stations and a trend interval.'});
    const result=analyze(data,from,to,ids,interval);
    if(!stationIds&&interval==='monthly')result.insight=insight(data.summary.city,'Air',from+'/'+to,result);
    res.json(result);
  });

  for (const name of ['stations','summary','air','weather']) {
    router.get('/'+name,(req,res)=>{
      const data=res.locals.history;
      const {city,...q}=req.query;
      const allowed = ['air','weather'].includes(name) ? ['date','from','to','page','limit'] : [];
      if (name==='air') allowed.push('stationId');
      const bad = error=>res.status(400).json({error});
      if (Object.keys(q).some(k=>!allowed.includes(k) || typeof q[k]!=='string'))
        return bad('Unsupported or repeated query parameter');
      if (!allowed.length) return res.json(data[name]);
      if (['date','from','to'].some(k=>k in q && !validDate(q[k])) ||
          (q.date && (q.from || q.to)) || q.from>q.to)
        return bad('Use date or an ordered from/to range in YYYY-MM-DD format');
      if ('stationId' in q && !data.stations.some(s=>s.stationId===q.stationId))
        return res.status(404).json({error:'Unknown station'});
      const {page='1',limit='100'} = q;
      if (![page,limit].every(v=>/^[1-9]\d{0,8}$/.test(v)) || +limit>500)
        return bad('Use positive integers for page and limit (maximum limit 500)');
      const rows = data[name].filter(row=>
        (!q.stationId || row.stationId===q.stationId) &&
        (!q.date || row.date===q.date) &&
        (!q.from || row.date>=q.from) && (!q.to || row.date<=q.to));
      res.json({total:rows.length,page:+page,limit:+limit,items:rows.slice((page-1)*limit,page*limit)});
    });
  }
  return router;
}
