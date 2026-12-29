// Private, read-only integration comparison against the authorized local originals.
import {MongoClient} from 'mongodb';
import express from 'express';
import {historyRouter} from '../src/history.js';
import {waterRouter} from '../src/water.js';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const client=new MongoClient(process.env.MONGODB_URI),db=client.db();
const app=express();
for(const [path,storage] of [['atlas',db],['local',undefined]]){
  app.use('/'+path+'/water',waterRouter(storage));
  app.use('/'+path,historyRouter(storage));
}
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
try{
  for(const city of ['Delhi','Bengaluru']){
    const get=async(prefix,path)=>{
      const r=await fetch('http://127.0.0.1:'+server.address().port+'/'+prefix+'/'+path+(path.includes('?')?'&':'?')+'city='+city);
      assert.equal(r.status,200,path+' '+r.status);
      return r.json();
    };
    const compare=async path=>{
      const [a,b]=await Promise.all(['local','atlas'].map(p=>get(p,path)));
      assert(isDeepStrictEqual(a,b),city+' mismatch: '+path);
      return a;
    };
    const summary=await compare('summary');
    const stations=await compare('stations');
    const local=JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/air.json.gz',import.meta.url))));
    const index=new Map(local.map(r=>[r.stationId+r.date,r]));
    let count=0;
    for await(const row of db.collection('historicalAir').find({city},{projection:{_id:0,publicationStatus:0}}).batchSize(4000)){
      assert(isDeepStrictEqual(row,index.get(row.stationId+row.date)),'air record mismatch');
      index.delete(row.stationId+row.date);count++;
    }
    assert.equal(index.size,0);
    await compare('air-calendar?available=1');
    await compare('air?stationId='+stations[0].stationId);
    await compare('air?date='+summary.defaultDate);
    for(const year of ['2023','2024','2025']){
      if(year!=='2025')assert.equal((await compare('air?date='+year+'-05-01')).total,0);
      await compare('analytics/weather?year='+year);
      await compare('analytics/air?from='+year+'-01-01&to='+year+'-12-31');
    }
    const water=await get('atlas','water/summary');
    if(city==='Delhi'){
      const all=(await get('atlas','water/annual')).items;
      assert.equal(all.length,32);
      assert.equal(water.count,32);
      for(const date of water.dates){
        const year=await get('atlas','water/samples?date='+date);
        assert.equal(year.annual,true);
        assert.equal(year.items.length,all.filter(r=>r.year===date).length);
        for(const item of year.items){
          const original=all.find(r=>r.location===item.location&&r.year===date);
          for(const key of Object.keys(original))assert.deepEqual(item[key],original[key]);
        }
      }
    }else for(const date of water.dates)await compare('water/samples?date='+date);
    console.log(city,count,stations.length,water.count,'verified');
  }
}catch(e){console.error(e.name,e.code,e.name==='AssertionError'?e.message.slice(0,110):'');process.exitCode=1}
finally{server.close();await client.close()}
