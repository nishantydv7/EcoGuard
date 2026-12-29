import {hasReading} from '../../shared/availability.mjs';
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

export function historyRouter(db) {
  const router = Router();
  const cache=new Map();
  router.use(async(req,res,next)=>{
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    if(!cache.has(city))cache.set(city,loadCity(db,city).catch(error=>{
      cache.delete(city);
      throw error;
    }));
    try{res.locals.history=await cache.get(city)}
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

  router.get('/analytics/weather',(req,res)=>{
    const {weather,summary}=res.locals.history;
    const {year}=req.query;
    if(typeof year!=='string'||!/^\d{4}$/.test(year)||year<summary.weatherRange[0].slice(0,4)||year>summary.weatherRange[1].slice(0,4))
      return res.status(400).json({error:'Choose a valid weather year.'});
    const result=weatherYear(weather,summary.city,year);
    res.json({...result,insight:insight(summary.city,'Weather',year,result)});
  });

  router.get('/analytics/overview',(req,res)=>{
    const data=res.locals.history;
    const {stations,summary}=data,year=summary.range[1].slice(0,4);
    const from=year+'-01-01',to=year+'-12-31';
    const result=analyze(data,from,to,stations.map(s=>s.stationId),'monthly');
    result.insight=insight(summary.city,'Air',from+'/'+to,result);
    res.json({summary,stations,result});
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
