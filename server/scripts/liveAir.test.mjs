import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';
import {liveAir} from '../src/liveAir.js';

const start=Date.parse('2026-01-02T13:00:00+05:30');
const row={country:'India',state:'Delhi',city:'Delhi',station:'Test station',latitude:'28.6',longitude:'77.2',
  pollutant_id:'PM2.5',last_update:'02-01-2026 12:00:00',pollutant_min:'0',pollutant_max:'44',pollutant_avg:'20'};
const batch=(records,total=records.length)=>Response.json({records,total});
async function setup(t,request,key='test-only'){
  let now=start;
  const server=express().get('/api/air/live',liveAir({key,request,clock:()=>now})).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return {advance:minutes=>{now+=minutes*60000},get:async(query='')=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/air/live'+query);
    const text=await res.text();
    assert.ok(!text.includes('test-only'));
    return {...JSON.parse(text),code:res.status};
  }};
}

test('Delhi paging, cache, timestamps, stale rows and no derived AQI',async t=>{
  let calls=0;
  const {get,advance}=await setup(t,async(url,{signal,redirect})=>{
    const params=url.searchParams;
    assert.equal(url.hostname,'api.data.gov.in');
    assert.equal(params.get('filters[city]'),'Delhi');
    assert.equal(params.get('offset'),String(calls++));
    assert.equal(redirect,'error');
    assert.ok(signal);
    return batch([calls===1?row:{...row,pollutant_id:'OZONE',avg_value:'18',min_value:'3',max_value:'35',last_update:'02-01-2026 10:00:00'}],2);
  });
  assert.equal((await get('?city=Other')).code,400);
  const data=await get();
  assert.equal(data.status,'recent');
  assert.equal(data.stations.length,1);  assert.equal(data.stations[0].readings[1].avg,18);
  const [a,b]=data.stations[0].readings;
  assert.deepEqual([a.avg,a.min,a.updated,a.stale,b.stale],[20,0,start-3600000,false,true]);
  assert.ok(!('AQI' in data.stations[0]));
  advance(10);
  assert.equal((await get()).status,'cached');
  assert.equal(calls,2);
});

test('invalid locations, pollutants and dates excluded; no conversion of missing values to zero',async t=>{
  const bad=[{latitude:0},{longitude:88},{city:'Noida'},{pollutant_id:'AQI'},{last_update:'31-02-2025 12:00:00'},
    {last_update:'02-01-2026 14:00:00'},{station:'<script>'}];
  const {get}=await setup(t,()=>batch([...bad.map(x=>({...row,...x})),row,
    ...['NA','',null,-1,12345,false,0].map((v,i)=>({...row,station:'Mock '+i,pollutant_avg:v}))]));
  const data=await get();
  assert.deepEqual(data.stations.map(s=>s.readings[0].avg),[20,null,null,null,null,null,null,0]);
});

test('old feed and cache aging are not recent',async t=>{
  const {get,advance}=await setup(t,()=>batch([{...row,last_update:'02-01-2026 11:05:00'}]));
  assert.equal((await get()).status,'recent');
  advance(6);
  assert.equal((await get()).status,'stale');
  advance(20);
  assert.equal((await get()).status,'stale');
});

test('missing credentials, rejected key, network, timeout and invalid payload fail closed',async t=>{
  for(const request of [()=>new Response('test-only',{status:403}),()=>{throw Error('test-only')},
    ()=>{throw new DOMException('test-only','TimeoutError')},()=>batch([]),()=>batch([row],2)]){
    const {get}=await setup(t,request);
    const data=await get();
    assert.equal(data.code,503);
    assert.equal(data.status,'unavailable');
  }
  assert.equal((await (await setup(t,()=>batch([row]),'')).get()).reason,'configuration');
});

test('rate limit is shared, respects Retry-After and stale fallback expires',async t=>{
  let calls=0;
  const {get,advance}=await setup(t,()=>++calls===1?batch([row]):new Response('test-only',{status:429,headers:{'Retry-After':'3600'}}));
  await Promise.all([get(),get()]);
  advance(16);
  const stale=await get();
  assert.equal(stale.status,'stale');
  assert.equal(stale.reason,'rate-limit');
  assert.equal(stale.stations[0].readings[0].stale,true);
  advance(10);
  await get();
  assert.equal(calls,2);
  advance(1440);
  assert.equal((await get()).status,'unavailable');
});

import {bandFor,mockAqi} from '../../client/src/mockAqi.js';

test('Indian AQI preview includes both ends of every category and rejects non-index values',()=>{
  const ranges=[[0,50,'Good'],[51,100,'Satisfactory'],[101,200,'Moderate'],
    [201,300,'Poor'],[301,400,'Very Poor'],[401,500,'Severe']];
  ranges.forEach(([low,high,name])=>{
    for(const value of [low,high])assert.equal(bandFor(value).name,name);
  });
  for(const value of [null,NaN,-1,501,1.5,'50',undefined])assert.equal(bandFor(value),undefined);
  assert.equal(mockAqi('',1),null);
  assert.equal(mockAqi('demo',NaN),null);
});

test('station simulation repeats within a quarter hour, varies smoothly and spans six bands',()=>{
  const interval=900000;
  const at=(id,ms)=>mockAqi(id,Math.floor(ms/interval));
  const categories=new Set();
  for(let i=0;i<320;i++){
    const start=i*interval;
    const sample=at('station A',start);
    assert.deepEqual(sample,at('station A',start+interval-1));
    assert.deepEqual(Object.keys(sample),['value','disclosure']);
    assert.equal(sample.disclosure,'Simulated AQI · Demo only · Not actual air quality');
    categories.add(bandFor(sample.value).name);
    const difference=Math.abs(sample.value-at('station A',start+interval).value);
    assert.ok(difference>0&&difference<=8);
  }
  assert.equal(categories.size,6);
  assert.notEqual(at('station A',0).value,at('station B',0).value);
});

test('browser simulations do not enter the cached CPCB station response',async t=>{
  const {get}=await setup(t,()=>batch([row]));
  const before=await get();
  for(let i=0;i<160;i++)mockAqi(before.stations[0].id,i);
  const after=await get();
  assert.equal(after.status,'cached');
  assert.deepEqual(after.stations,before.stations);
  assert.doesNotMatch(JSON.stringify(after),/simulated|synthetic|disclosure|example|aqi/i);
});

import {describeLiveAir} from '../../client/src/airCriteria.js';

test('all seven OGD pollutants keep numeric averages neutral, including zero and index-like values',()=>{
  for(const type of ['PM2.5','PM10','CO','SO2','NO2','O3','NH3']){
    for(const avg of [0,50,101,201,301,401,501]){
      const card=describeLiveAir({type,avg});
      assert.equal(card.value,avg);
      assert.equal(card.tone,'neutral');
      assert.equal(card.label,'');
      assert.ok(card.name&&card.meaning);
    }
  }
});

test('a verified NAAQS unit and window do not verify the OGD field at a threshold boundary',async t=>{
  // Reference only: CPCB Annexure II, not metadata for this resource.
  const standard={unit:'µg/m³',hours:24,limit:60};
  const rows=[];
  for(const metadata of [{},{unit:standard.unit},{hours:standard.hours},
    {unit:'mg/m³',hours:24},{unit:standard.unit,hours:1},{unit:standard.unit,hours:24}]){
    for(const avg of [standard.limit-1,standard.limit,standard.limit+1]){
      rows.push({...row,...metadata,station:'Fixture '+rows.length,avg_value:avg,max_value:80});
    }
  }
  // Even matching, unverified extra fields cannot establish measurement type or provenance.
  const {get}=await setup(t,()=>batch(rows));
  const {stations}=await get();
  assert.equal(stations.length,rows.length);
  stations.forEach(({readings},i)=>{
    const card=describeLiveAir(readings[0]);
    assert.equal(card.value,rows[i].avg_value);
    assert.equal(card.label,'');
    assert.equal(card.tone,'neutral');
  });
});

test('staleness and missing averages remain explicit without severity or zero substitution',()=>{
  for(const avg of [null,undefined,'NA',NaN,-1]){
    const card=describeLiveAir({type:'CO',avg,stale:true});
    assert.equal(card.value,'Unavailable');
    assert.equal(card.label,'Stale · Missing or invalid');
    assert.equal(card.tone,'neutral');
  }
  assert.equal(describeLiveAir({type:'CO',avg:0,stale:true}).label,'Stale');
  assert.equal(describeLiveAir({type:'CO',avg:null}).label,'Missing or invalid');
});

test('Bengaluru has separate filters, cache and coordinate bounds',async t=>{
  let calls=0;
  const {get}=await setup(t,async url=>{
    calls++;
    const city=url.searchParams.get('filters[city]');
    const state=url.searchParams.get('filters[state]');
    if(city==='Delhi')return batch([row]);
    assert.equal(state,'Karnataka');
    return batch([row,{...row,city,state},{...row,city,state,station:'Hebbal',latitude:13.03,longitude:77.58}]);
  });
  await get();
  const result=await get('?city=Bengaluru');
  assert.deepEqual(result.stations.map(s=>s.name),['Hebbal']);
  assert.equal((await get('?city=Bengaluru')).cached,true);
  assert.equal((await get()).stations[0].name,row.station);
  assert.equal(calls,2);
});

test('live sorting never mixes pollutants, timestamps, stale or demo readings',async()=>{
  const {liveSort}=await import('../../client/src/liveSort.js');
  const stations=[null,3,12,22,50,0].map((avg,i)=>({name:String(i),readings:[
    {type:'NO2',avg,updated:i===3?1:2,stale:i===4},{type:'CO',avg:100-i,updated:2,stale:false}
  ]}));
  const order=(sort,type='NO2')=>liveSort(stations,sort,type).rows.map(s=>s.name).join('');
  assert.equal(order('high'),'215034');
  assert.equal(order('low'),'512034');
  assert.equal(order('high','CO'),'012345');
  assert.equal(order('default'),'012345');
  assert.equal(liveSort(stations,'high','AQI').value(stations[0]),null);
});

test('historical sort and display preserve units, zero and missing values',async()=>{
  const {historicalOrder,historicalValue}=await import('../../client/src/liveSort.js');
  const rows=[{id:'a'},{id:'b'},{id:'c'}];
  for(const metric of ['CO','O3','PM2.5','PM10','SO2','NO2']){
    const air=new Map([['a',{[metric]:null}],['b',{[metric]:0}],['c',{[metric]:2.75}]]);
    assert.equal(historicalValue(air.get('a'),metric),'No reading available');
    assert.equal(historicalValue(air.get('b'),metric),'0 '+(metric==='CO'?'mg/m³':'µg/m³'));
    assert.deepEqual(historicalOrder(rows,air,metric,'high').map(r=>r.id),['c','b','a']);
    assert.deepEqual(historicalOrder(rows,air,metric,'low').map(r=>r.id),['b','c','a']);
  }
});
