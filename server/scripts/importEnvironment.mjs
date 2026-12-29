// Run privately with authorized local inputs. Never import or update Air here.
import {MongoClient} from 'mongodb';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {localWater} from '../src/water.js';

const source='https://www.data.gov.in/resource/monitoring-location-wise-details-water-quality-data-river-yamuna-under-national-water';
const resource='9654f228-1f7f-4e9b-b355-9e501ff84253';
const client=new MongoClient(process.env.MONGODB_URI);
const db=client.db();
async function store(name,keys,rows){
  const collection=db.collection(name);
  const filter=row=>Object.fromEntries(keys.map(k=>[k,row[k]]));
  assert(rows.length && new Set(rows.map(r=>JSON.stringify(filter(r)))).size===rows.length);
  const before=await collection.countDocuments();
  await collection.createIndex(Object.fromEntries(keys.map(k=>[k,1])),{unique:true});
  for(let i=0;i<rows.length;i+=500){
    await collection.bulkWrite(rows.slice(i,i+500).map(row=>({updateOne:{
      filter:filter(row),update:{$set:row},upsert:true
    }})));
  }
  const actual=await collection.find({},{projection:{_id:0}}).toArray();
  const byKey=new Map(actual.map(r=>[JSON.stringify(filter(r)),r]));
  for(const row of rows)assert.deepEqual(byKey.get(JSON.stringify(filter(row))),row);
  console.log(name,{before,source:rows.length,after:actual.length});
}
async function size(){
  const {dataSize,storageSize,indexSize}=await db.stats();
  console.log({dataSize,storageSize,indexSize,logicalPlusIndexes:dataSize+indexSize});
}
try{
  assert.equal(db.databaseName,'ecoguard');
  await size();
  const weather=[],water=[];
  for(const city of ['Delhi','Bengaluru']){
    const days=JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/weather.json.gz',import.meta.url))));
    assert(days.length && days.every(d=>d.city===city&&d.source&&/^20\d\d-\d\d-\d\d$/.test(d.date)));
    weather.push(...days);
    if(city==='Delhi')continue; // Annual NWMP only; do not restore retired samples.
    const {samples,units}=localWater(city);
    samples.forEach((sample,order)=>water.push({city,date:sample.date,id:sample.id,order,units,sample}));
    console.log(city,days.length,samples.length);
  }
  // JSON records from the OGD API, not a response URL containing an API key.
  const records=JSON.parse(readFileSync(process.argv[2]));
  const number=v=>{
    if(v==null||v==='')return null;
    assert(/^\d+(\.\d+)?$/.test(v));return Number(v);
  };
  const annual=records.filter(r=>r.state_ut==='Delhi').map(r=>{
    assert(r.monitoring_location&&/^202[1-5]$/.test(r.year));
    const values=['dissolved_o2___min__milligrams_per_liter__mg_l__','dissolved_o2___max__milligrams_per_liter__mg_l__','bod___mean__milligrams_per_liter__mg_l__','fecal_coliform___mean__mpn_100_milliliter__ml__'].map(k=>{assert(Object.hasOwn(r,k));return number(r[k])});
    const [doMin,doMax,bodMean,fecalMean]=values;
    return {city:'Delhi',year:String(r.year),location:r.monitoring_location,source,resource,doMin,doMax,bodMean,fecalMean,
      units:{doMin:'mg/L',doMax:'mg/L',bodMean:'mg/L',fecalMean:'MPN/100 mL'}};
  });
  assert.equal(new Set(annual.map(r=>r.year)).size,5);
  await store('historicalWeather',['city','date'],weather);
  await store('historicalWater',['city','date','id'],water);
  await store('yamunaAnnual',['city','year','location'],annual);
  await size();
}catch(e){console.error('Import failed',e.name,e.code);process.exitCode=1}
finally{await client.close()}
