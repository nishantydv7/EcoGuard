import {insight} from './intelligence.js';
import {Router} from 'express';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';

export function reading(raw){
  if(raw==null||raw==='')return {raw,value:null,status:'missing'};
  if(/^nil$/i.test(raw))return {raw,value:null,status:'nil'};
  if(raw.endsWith('(BDL)')||/^(BDL|<\s*\d+(\.\d+)?)$/i.test(raw))return {raw,value:null,status:'below-detection'};
  assert.ok(/^\d+(\.\d+)?(e\d+)?$/.test(raw)&&Number.isFinite(Number(raw)),'Invalid water reading');
  return {raw,value:Number(raw),status:'recorded'};
}

export function prepareWater({stations,units,reports,coordinateSource},lake=false){
  const names=new Map(stations.map(([id,name,coordinates])=>[id,{name,coordinates}]));
  assert.equal(names.size,stations.length);
  const fields=['pH','COD','BOD','DO','fecalColiform','phosphate','ammoniacalNitrogen'];
  assert.deepEqual(Object.keys(units),fields);
  const dates=reports.map(r=>r.date).sort().reverse();
  assert.equal(new Set(dates).size,reports.length);
  const samples=reports.flatMap(({date,url,coordinates,rows})=>{
    if(lake)assert(/^2025-(01|09|11)$/.test(date)&&url.startsWith('https://data.opencity.in/dataset/'));
    else {
      assert.equal(new Date(date).toISOString().slice(0,10),date);
      assert.ok(url.startsWith('https://www.dpcc.delhigovt.nic.in/uploads/'));
    }
    const seen=new Set();
    return rows.map((row,i)=>{
      const [id,...cells]=row.split(' ');
      assert.ok(names.has(id)&&!seen.has(id)&&cells.length===fields.length,'Invalid station or column count');
      seen.add(id);
      const readings=Object.fromEntries(fields.map((field,j)=>[field,reading(cells[j])]));
      assert.ok(readings.pH.value===null||readings.pH.value<=14);
      const site=names.get(id);
      const raw=coordinates?.[id]??site.coordinates;
      const reason=!raw?'No coordinates reported':id==='asgarpur'?'Coordinates conflict across reports':
        raw.includes('°')?'Ambiguous coordinate notation':null;
      const position=reason?null:raw.split(',').map(Number);
      if(position){
        const [lat,lon]=position;
        if(lake)assert.ok(coordinateSource&&position.length===2&&lat>12.76&&lat<13.21&&lon>77.38&&lon<77.82);
        else assert.ok(position.length===2&&lat>28.4&&lat<28.9&&lon>76.8&&lon<77.4,'Invalid Delhi point');
      }
      return {...(lake?{coordinateSource,agency:'KSPCB'}:{}),id,name:site.name,date,url,row:lake?null:i+1,reportedCoordinates:raw,position,reason,readings};
    });
  });
  // A new or changed decimal location must be corroborated before mapping.
  if(!lake)for(const item of samples.filter(s=>s.position)){
    const matches=samples.filter(s=>s.id===item.id&&s.position);
    assert.ok(matches.length>=2&&matches.every(s=>s.reportedCoordinates===item.reportedCoordinates));
  }
  return {dates,units,samples};
}

export function localWater(city){
  const delhi=prepareWater(JSON.parse(readFileSync(new URL('../data/yamuna.json',import.meta.url))));
  if(city==="Delhi")return delhi;
  const file=new URL('../data/raw/lakes.json',import.meta.url);
  return existsSync(file)?prepareWater({...JSON.parse(readFileSync(file)),units:delhi.units},true):null;
}

export function waterRouter(db){
  const router=Router();
  router.get('/annual',async(req,res)=>{
    if((req.query.city??'Delhi')!=='Delhi')return res.status(404).json({error:'No Yamuna series for this city.'});
    const items=db?await db.collection('yamunaAnnual').find({city:'Delhi'},{projection:{_id:0}}).sort({year:-1,location:1}).toArray():[];
    res.json({items});
  });
  router.use(async(req,res,next)=>{
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    try{
      if(db&&city==='Delhi'){
        const [rows,sites]=await Promise.all([
          db.collection('yamunaAnnual').find({city},{projection:{_id:0}}).sort({year:-1,location:1}).toArray(),
          db.collection('yamunaMapSites').find().toArray()
        ]);
        const pins=new Map(sites.map(s=>[s._id,s]));
        const samples=rows.map(row=>{
          const pin=pins.get(row.location);
          return {...row,date:row.year,id:row.location,name:row.location.replace(/^River Yamuna at /,''),
            position:pin?.position??null,reference:pin?.reference,mapName:pin?.name};
        });
        if(samples.length)res.locals.water={annual:true,samples,units:rows[0].units,
          dates:[...new Set(rows.map(r=>r.year))]};
      }else if(db){
        const rows=await db.collection('historicalWater').find({city}).sort({order:1}).toArray();
        if(rows.length)res.locals.water={samples:rows.map(r=>r.sample),units:rows[0].units,
          dates:[...new Set(rows.map(r=>r.date))].sort().reverse()};
      }else if(process.env.NODE_ENV!=='production')res.locals.water=localWater(city);
    }catch{ return res.status(503).json({error:'Water reports unavailable'}); }
    if(!res.locals.water)return res.status(503).json({error:'Water reports unavailable'});
    next();
  });
  router.get('/summary',(req,res)=>{
    const {dates,units,samples}=res.locals.water;
    res.json({source:res.locals.water.annual?'NWMP via OGD India · Annual':(req.query.city??'Delhi')==='Delhi'?'DPCC Water Laboratory':'KSPCB via OpenCity',dates,units,count:samples.length});
  });
  router.get('/samples',(req,res)=>{
    const {dates,units,samples}=res.locals.water;
    const {date=dates[0],stationId}=req.query;
    if(Object.keys(req.query).some(k=>!['date','stationId','city'].includes(k))||!dates.includes(date))
      return res.status(400).json({error:'Choose a date listed in the water summary.'});
    if(stationId!==undefined&&!samples.some(s=>s.id===stationId))
      return res.status(404).json({error:'Unknown water station.'});
    const result={date,dates,units,items:samples.filter(s=>s.date===date&&(!stationId||s.id===stationId))};
    if(res.locals.water.annual){
      result.annual=true;
      result.missing=[...new Set(samples.map(s=>s.name))].filter(name=>!samples.some(s=>s.date===date&&s.name===name));
    }else if(!stationId)result.insight=insight(req.query.city??'Delhi','Water',date,result);
    res.json(result);
  });
  return router;
}
