import {waterRouter,reading,prepareWater} from "../src/water.js";
import {resourceRouter} from "../src/resources.js";
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {historyRouter} from '../src/history.js';

const server=express().use("/api/water",waterRouter()).use("/api/resources",resourceRouter()).use('/api',historyRouter()).listen(0,'127.0.0.1');
await once(server,'listening');
after(()=>server.close());
const get=path=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path);
const json=async path=>(await get(path)).json();
import {gunzipSync} from 'node:zlib';
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/Delhi/'+name+'.json.gz',import.meta.url))));

test('metadata and coverage match the archive',async()=>{
  assert.deepEqual(await json('stations'),load('stations'));
  const summary=await json('summary');
  assert.deepEqual(summary.range,load('summary').range);
  assert.deepEqual(summary.weatherRange,['2017-01-01','2025-12-31']);
  assert.equal(summary.defaultDate,'2025-10-13');
});
test('station date, missing AQI, inclusive range and pagination',async()=>{
  const expected=load('air').filter(r=>r.stationId==='OA17');
  const day=await json('air?stationId=OA17&date=2017-01-01');
  assert.deepEqual(day.items,[expected[0]]);
  assert.equal(day.items[0].readings.AQI,276);
  assert.equal((await json('air?stationId=OA103&date=2017-01-01')).items[0].readings.AQI,null);
  assert.equal((await json('air?stationId=OA17&date=2015-01-01')).total,0);
  const range=await json('air?stationId=OA17&from=2017-01-01&to=2017-01-03&page=2&limit=1');
  assert.equal(range.total,3);
  assert.deepEqual(range.items,[expected[1]]);
  assert.equal((await json('air')).items.length,100);
});
test('weather and validation',async()=>{
  assert.deepEqual((await json('weather?from=2017-01-01&to=2017-01-02')).items,load('weather').slice(0,2));
  assert.equal((await get('air?stationId=unknown')).status,404);
  for(const path of ['air?date=2019-02-29','air?limit=501','weather?page=0','weather?from=2020-01-01&to=2019-01-01','air?date=2019-01-01&from=2018-01-01','stations?x=y','air?page=1&page=2'])
    assert.equal((await get(path)).status,400,path);
});

import {analyze,correlation} from '../src/analytics.js';

test('analytics counts calendar gaps, zero and null separately',async()=>{
  const path='analytics/air?stationIds=OA13&interval=daily&from=2017-02-18&to=2017-02-19';
  const result=await json(path);
  assert.equal(result.summary.possible,2);
  assert.equal(result.summary.AQI.avg,null);
  assert.equal(result.summary['PM2.5'].avg,158.3913);
  assert.equal(result.summary['PM2.5'].coverage,0.5);
  assert.equal(result.trends[0].AQI.n,0);
  for(const suffix of ['&stationIds=OA17','&wrong=x'])
    assert.equal((await get(path+suffix)).status,400);
  assert.equal((await get(path.replace('OA13','ZZ999'))).status,400);
  assert.equal((await get(path.replace('daily','invalid'))).status,400);
});

test('2019 reference counts, extrema and monthly totals',async()=>{
  const d=await json('analytics/air?from=2019-01-01&to=2019-12-31');
  assert.equal(d.summary.AQI.n,4401);
  assert.equal(d.summary.AQI.coverage,4401/(365*68));
  assert.equal(d.trends.length,12);
  assert.equal(d.trends.reduce((s,r)=>s+r.AQI.n,0),4401);
  assert.equal(Object.values(d.categories).reduce((x,y)=>x+y),4401);
  assert.deepEqual(d.extremes.map(s=>s.label),[]);
  assert.equal(d.weather.windMax10mKmh.n,0);
});

test('local dates matched once, city independent of selection, correlation guarded',()=>{
  const data={summary:{},stations:[{},{}],air:[],weather:[]};
  for(let i=0;i<31;i++){
    const date='2019-01-'+String(i+1).padStart(2,'0');
    for(const stationId of ['A','B'])data.air.push({date,stationId,readings:{AQI:i}});
    data.weather.unshift({date,humidityMeanPct:i===4?null:90-i});
  }
  const d=analyze(data,'2019-01-01','2019-01-31',['A'],'yearly');
  assert.equal(d.summary.AQI.avg,15);
  assert.equal(d.weather.humidityMeanPct.n,30);
  assert(Math.abs(d.weather.humidityMeanPct.r+1)<1e-12);
  assert.equal(correlation(Array.from({length:29},(_,i)=>[i,i])).r,null);
  assert.equal(correlation(Array.from({length:31},(_,i)=>[i,0.1])).r,null);
});

test('above-scale AQI stays in averages and is flagged separately',async()=>{
  const peak=analyze({air:[{stationId:'X',date:'2018-06-15',readings:{AQI:1019}}],stations:[{}],weather:[],summary:{}},'2018-06-15','2018-06-15',['X'],'daily');
  assert.equal(peak.trends[0].AQI.avg,1019);
  assert.equal(peak.trends[0].AQI.above500,1);
  assert.equal(peak.summary.AQI.above500,1);
  assert.equal((await json('analytics/air?from=2019-01-01&to=2019-12-31')).summary.AQI.above500,0);
});

test('curated place pins resolve to attributed history, not live measurements',async()=>{
  const places=await json('resources');
  assert.equal(new Set(places.map(p=>p.id)).size,10);
  for(const pin of places){
    assert.match(pin.id,/^[a-z-]+$/);
    const [lat,lng]=pin.position;
    assert.ok(lat>28.4&&lat<28.9&&lng>76.8&&lng<77.4);
    const profile=await json('resources/'+pin.id);
    for(const key of Object.keys(pin))assert.deepEqual(profile[key],pin[key]);
    assert.equal(profile.current,null);
    assert.ok(profile.sources[profile.locationSource-1]);
    assert.ok(profile.badges.length&&profile.habitat&&profile.wildlife);
    if(profile.access!=='Access unknown')assert.ok(profile.sources[profile.accessSource-1]);
    for(const record of profile.observations){
      assert.deepEqual(Object.keys(record).sort(),['name','source']);
      assert.match(record.source.url,/^https:\/\/www\.gbif\.org\/occurrence\/\d+$/);
      assert.ok(record.source.date);
    }
    for(const s of profile.sources){
      assert.equal(new URL(s.url).protocol,'https:');
      assert.ok(s.title&&s.publisher&&s.checked);
    }
    assert.deepEqual(profile.evidence.map(r=>r.topic),['story','value','challenge']);
    for(const r of profile.evidence)assert.ok(r.text&&r.references.length&&r.references.every(n=>profile.sources[n-1]));
  }
  assert.equal((await get('resources/unknown')).status,404);
});

test('DPCC archive: sample dates, per-date coverage, units and exact source values',async()=>{
  const summary=await json('water/summary');
  assert.deepEqual(summary.dates,['2025-08-05','2025-06-02','2025-05-01','2025-04-07']);
  assert.equal(summary.count,33);
  assert.equal(summary.units.fecalColiform,'MPN/100 mL');
  assert.equal(summary.units.DO,'mg/L');
  assert.equal(summary.units.pH,null);
  let nil=0;
  for(const [i,date] of summary.dates.entries()){
    const {items}=await json('water/samples?date='+date);
    assert.equal(items.length,i===0?9:8);
    assert.equal(new Set(items.map(s=>s.id)).size,items.length);
    assert.equal(items.filter(s=>s.position).length,i<2?7:6);
    for(const s of items){
      assert.equal(s.date,date);
      assert.equal(new URL(s.url).hostname,'www.dpcc.delhigovt.nic.in');
      assert.equal(Object.keys(s.readings).length,7);
      if(s.readings.DO.status==='nil'){
        assert.equal(s.readings.DO.value,null);
        nil++;
      }
      assert.equal(Boolean(s.position),!s.reason);
    }
    assert.equal(items.find(s=>s.id==='asgarpur').position,null);
    assert.deepEqual(items.find(s=>s.id==='okhla').position,i<2?[28.545636,77.311072]:null);
  }
  assert.equal(nil,18);
  const may=await json('water/samples?date=2025-05-01&stationId=palla');
  assert.equal(may.items.length,1);
  assert.deepEqual(may.items[0].position,[28.8138023,77.2100181]);
  assert.deepEqual(Object.values(may.items[0].readings).map(r=>r.value),[8.4,19,4,9.8,1700,0.2,0.32]);
  const june=await json('water/samples?stationId=ito&date=2025-06-02');
  assert.equal(june.items[0].readings.fecalColiform.value,3500000);
  assert.equal(june.items[0].readings.DO.raw,'Nil');
});

test('water filters reject unknown inputs and never substitute another sampling date',async()=>{
  const latest=await json('water/samples?stationId=hindon');
  assert.equal(latest.date,'2025-08-05');
  assert.equal(latest.items[0].position,null);
  assert.equal(latest.items[0].readings.DO.value,2.8);
  assert.deepEqual((await json('water/samples?stationId=hindon&date=2025-04-07')).items,[]);
  assert.equal((await get('water/samples?stationId=OA17')).status,404);
  for(const q of ['date=2025-07-01','date=bad','date=2025-06-02&date=2025-05-01','live=true'])
    assert.equal((await get('water/samples?'+q)).status,400);
});

test('water import distinguishes non-detects, missing and zero and rejects corrupt rows',()=>{
  assert.equal(reading(null).status,'missing');
  assert.deepEqual(reading('<0.1'),{raw:'<0.1',value:null,status:'below-detection'});
  assert.equal(reading('BDL').value,null);
  assert.equal(reading('NIL').status,'nil');
  assert.equal(reading('0').value,0);
  assert.throws(()=>reading('oops'));
  const source=JSON.parse(readFileSync(new URL('../data/yamuna.json',import.meta.url)));
  const damaged=structuredClone(source);
  damaged.stations[0][2]='0,0';
  assert.throws(()=>prepareWater(damaged));
  source.reports[0].rows.push(source.reports[0].rows[0]);
  assert.throws(()=>prepareWater(source));
});

test('DPCC display logic: inclusive boundaries, direction and neutral non-readings',async()=>{
  const {assess}=await import('../../client/src/waterCriteria.js');
  const tone=(key,value,date='2025-05-01')=>assess(date,key,reading(String(value))).tone;
  assert.deepEqual([4.9,5,6].map(v=>tone('DO',v)),['outside','within','within']);
  assert.deepEqual([2,3,3.1].map(v=>tone('BOD',v)),['within','within','outside']);
  assert.deepEqual([6.4,6.5,8.5,8.6].map(v=>tone('pH',v)),['outside','within','within','outside']);
  assert.deepEqual([500,501,2500,2501].map(v=>tone('fecalColiform',v)),['within','warning','warning','outside']);
  for(const raw of [null,'NIL','Nil','BDL','<1'])assert.equal(assess('2025-05-01','DO',reading(raw)).tone,'neutral');
  for(const key of ['COD','phosphate','ammoniacalNitrogen'])assert.equal(tone(key,200),'neutral');
  assert.equal(tone('DO',2,'2025-07-01'),'neutral');
  const data=JSON.parse(readFileSync(new URL('../data/yamuna.json',import.meta.url)));
  for(const report of data.reports){
    const {items,date}=await json('water/samples?date='+report.date);
    assert.equal(date,report.date);
    items.forEach((sample,index)=>{
      assert.equal(sample.url,report.url);
      assert.equal(sample.row,index+1);
      assert.equal([sample.id,...Object.values(sample.readings).map(r=>r.raw)].join(' '),report.rows[index]);
      assert.notEqual(assess(date,'BOD',sample.readings.BOD).tone,'neutral');
    });
  }
});

test('combined oxygen insight requires two numeric values at one site on one reviewed date',async()=>{
  const {oxygenPattern}=await import('../../client/src/waterCriteria.js');
  const date='2025-08-05';
  const data=await json('water/samples?date='+date);
  const pattern=(id,day=date)=>oxygenPattern(data,id,day);
  assert.deepEqual(pattern('isbt'),{triggered:true,demand:'24.0',oxygen:'2.0',maxDemand:3,minOxygen:5});
  assert.equal(pattern('ito').triggered,false); // DO exactly at minimum
  assert.equal(pattern('palla').triggered,false);
  assert.equal(pattern('isbt','2025-05-01'),null);
  assert.equal(pattern('unknown'),null);
  const may=await json('water/samples?date=2025-05-01');
  assert.equal(oxygenPattern(may,'isbt',may.date),null);
  const april=await json('water/samples?date=2025-04-07');
  assert.equal(oxygenPattern(april,'wazirabad',april.date).triggered,true);
  const row=data.items.find(s=>s.id==='isbt');
  row.readings.BOD=reading('3');
  assert.equal(pattern('isbt').triggered,false);
  for(const raw of [null,'NIL','BDL','<1']){
    row.readings.BOD=reading(raw);
    assert.equal(pattern('isbt'),null);
  }
  delete row.readings.BOD;
  assert.equal(pattern('isbt'),null);
  row.readings.BOD=reading('24');
  row.date='2025-06-02';
  assert.equal(pattern('isbt'),null);
  row.date=date;
  data.units.DO='unknown';
  assert.equal(pattern('isbt'),null);
});

test('air display retains archive categories, scale anomalies and neutral pollutants',async()=>{
  const {describeAir,airMetrics}=await import('../../client/src/airCriteria.js');
  const row={AQI:555,AQI_Bucket:'Severe',PM10:461.17};
  assert.equal(describeAir('AQI',row).value,555);
  assert.equal(describeAir('AQI',row).label,'Severe · Outside scale');
  assert.equal(describeAir('AQI',{AQI:500,AQI_Bucket:'Severe'}).label,'Severe');
  assert.equal(describeAir('AQI',{AQI:null,AQI_Bucket:'Good'}).label,null);
  assert.equal(describeAir('AQI',{AQI:40}).label,'Category unavailable');
  for(const key of Object.keys(airMetrics).filter(k=>k!=='AQI')){
    const result=describeAir(key,{[key]:999});
    assert.equal(result.label,null);
    assert.match(result.explanation,['CO','O3'].includes(key)?/8-hour/:/24-hour/);
    assert.equal(describeAir(key,{[key]:null}).label,null);
    assert.equal(describeAir(key,{[key]:null}).value,'Data unavailable');
  }
  assert.equal(describeAir('CO',{CO:0}).value,'0 mg/m³');
  assert.equal(describeAir('PM10',row).value,'461.17 µg/m³');
});

import {evidenceFor} from '../src/placeEvidence.js';
import {validateSummary,generateSummary} from '../src/placeSummaries.js';

test('all place registries resolve public facts; invalid citations and altered claims fail closed',async()=>{
  for(const {id} of await json('resources')){
    const e=evidenceFor(id);
    const doc={discover:e.discover[0],challenges:e.challenges[0],protect:e.protect[0],limitations:e.limitations[0]};
    const result=validateSummary(e,JSON.stringify(doc));
    assert.ok(result.sources.every(s=>s.id.startsWith(id+':')&&s.checked&&s.publisher&&s.url.startsWith('https://')));
    for(const patch of [{extra:true},{protect:'Invented advice'},{limitations:''},
      {discover:{...doc.discover,sourceIds:['other:fake']}},
      {discover:{...doc.discover,sourceIds:[]}},
      {challenges:{...doc.challenges,text:'The site is safe now.'}},{discover:doc.challenges}]){
      assert.equal(validateSummary(e,JSON.stringify({...doc,...patch})),null);
    }
    assert.equal(validateSummary(e,'not JSON'),null);
  }
  assert.equal(evidenceFor('unknown'),null);
  assert.equal(validateSummary(null,'{}'),null);
});

test('Gemini SDK uses structured extraction, no tools, and no calls without a key',async t=>{
  const e=evidenceFor('sanjay');
  const previous=process.env.GEMINI_API_KEY;
  t.after(()=>{if(previous===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=previous});
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(generateSummary(e),{status:503});
  process.env.GEMINI_API_KEY='mock-only';
  const answer=JSON.stringify({discover:e.discover[2],challenges:e.challenges[1],protect:e.protect[0],limitations:e.limitations[0]});
  let payload;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    payload=JSON.parse(init.body);
    return Response.json({candidates:[{content:{role:'model',parts:[{text:answer}]}}]});
  });
  assert.equal(await generateSummary(e),answer);
  assert.equal(payload.generationConfig.responseMimeType,'application/json');
  assert.ok(payload.generationConfig.responseJsonSchema);
  assert.equal(payload.tools,undefined);
  assert.ok(JSON.stringify(payload.contents).includes('Sanjay Lake'));
  assert.doesNotMatch(JSON.stringify(payload.contents),/mock-only|userId|email|session|Bhalswa/i);
});

import {retrieve,validateDocument,buildIndex,library} from '../src/documentIndex.js';
import {pilotFixture} from './pilotFixture.mjs';

test('pilot retrieval scopes, ranks and filters passages independently',()=>{
  const {sections}=retrieve();
  assert.equal(library.length,5);
  assert.equal(sections.discover[0].id,'sl-duac:origins');
  assert.ok(sections.challenges.some(r=>r.id==='sl-ncr:oxygen'));
  assert.ok(sections.protect.some(r=>r.id==='sl-ncr:habitat'));
  assert.ok(!sections.protect.some(r=>r.id==='sl-study:sampling'));
  assert.equal(retrieve(['sl-study']),null);
  assert.equal(retrieve(['sl-ncr']),null);
  assert.ok(!JSON.stringify(retrieve(['sl-duac','sl-ncr','sl-study'])).includes('sl-dda'));
  assert.deepEqual(buildIndex([{place:'other',id:'other',passages:{x:['discover','lake history']}}])('sanjay','discover',['other']),[]);
});

test('pilot rejects unsupported numbers, stale framing, fabricated claims and unrelated citations',()=>{
  const e=retrieve();
  const validate=d=>validateDocument(e,JSON.stringify(d));
  assert.ok(validate(pilotFixture()));
  for(const change of [{sourceId:'sl-other'},{chunkId:'sl-ncr:habitat'},
    {text:'Sewage is entering the lake now.'},{text:'Oxygen dropped by 45 percent.'},
    {text:'A palace stood beside the lake.'},{text:'Sewage caused an ongoing crisis.'}]){
    const doc=pilotFixture();
    Object.assign(doc.challenges[0],change);
    assert.equal(validate(doc),null);
  }
  const doc=pilotFixture();
  doc.challenges[1].text='Researchers sampled water at ten sites.';
  assert.equal(validate(doc),null);
  assert.equal(validateDocument(null,'{}'),null);
});

test('pilot SDK sends only selected sections in one mocked request, without search or private drafts',async t=>{
  const previous=process.env.GEMINI_API_KEY;
  t.after(()=>{if(previous===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=previous});
  process.env.GEMINI_API_KEY='mock-only';
  const selected=retrieve(['sl-ncr','sl-study','sl-duac']);
  let calls=0,payload;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    payload=JSON.parse(init.body);
    return Response.json({candidates:[{content:{role:'model',parts:[{text:JSON.stringify(pilotFixture())}]}}]});
  });
  const raw=await generateSummary({...selected,privateDraft:'never-forward'});
  assert.ok(validateDocument(selected,raw));
  assert.equal(calls,1);
  assert.equal(payload.tools,undefined);
  assert.equal(payload.generationConfig.responseJsonSchema.properties.discover.type,'array');
  assert.doesNotMatch(JSON.stringify(payload.contents),/never-forward|sl-dda|sl-dpgs|mock-only|email|session/i);
  assert.match(JSON.stringify(payload.contents),/sl-ncr:maps/);
});

test('Bengaluru archive, weather and lake results are isolated from Delhi',async()=>{
  const summary=await json('summary?city=Bengaluru');
  assert.match(summary.airSource,/Calculated AQI from OpenAQ measurements/);
  assert.equal((await json('weather?city=Bengaluru&date=2025-05-01')).items[0].city,'Bengaluru');
  assert.equal((await json('air?city=Bengaluru&date=2024-01-01')).total,0);
  assert.equal((await json('air?city=Bengaluru&date=2017-01-01')).items.every(s=>s.city==='Bengaluru'),true);
  for(const path of ['summary?city=Other','stations?city=Delhi&city=Bengaluru','water/summary?city=Other','analytics/air?city=Bengaluru&stationIds=OA17&from=2025-01-01&to=2025-12-31'])
    assert.equal((await get(path)).status,400);
  assert.equal((await get('air?city=Bengaluru&stationId=OA17')).status,404);
  const lake=await json('water/samples?city=Bengaluru&date=2025-11');
  assert.equal(lake.items.length,3);
  assert(lake.items.every(s=>s.agency==='KSPCB'&&s.position[0]<14&&s.coordinateSource));
  const {oxygenPattern}=await import('../../client/src/waterCriteria.js');
  assert(oxygenPattern(lake,'4523',lake.date).triggered);
  assert.equal((await json('water/summary')).count,33);
  assert.equal((await get('water/samples?city=Bengaluru&stationId=palla')).status,404);
});

test('Bengaluru Explorer: city isolation, profile sources and credited local photos',async()=>{
  const {default:photos}=await import('../../client/src/photos.js');
  const places=await json('resources?city=Bengaluru');
  const delhi=await json('resources?city=Delhi');
  assert.deepEqual(delhi,await json('resources'));
  assert.equal(new Set([...delhi,...places].map(p=>p.id)).size,20);
  assert.equal((await get('resources?city=Mumbai')).status,400);
  assert.equal((await get('resources/sanjay?city=Bengaluru')).status,404);
  for(const pin of places){
    const [lat,lng]=pin.position;
    assert.equal(pin.city,'Bengaluru');
    assert.ok(lat>12.8&&lat<13.2&&lng>77.4&&lng<77.8);
    assert.equal((await get('resources/'+pin.id+'?city=Delhi')).status,404);
    const profile=await json('resources/'+pin.id+'?city=Bengaluru');
    for(const key in pin)assert.deepEqual(profile[key],pin[key]);
    assert.ok(profile.sources[profile.locationSource-1]?.url);
    if(profile.access!=='Access unknown')assert.ok(profile.sources[profile.accessSource-1]?.url);
    const {sources,passages}=profile.knowledge;
    for(const topic of ['flora','fauna','history','challenges']){
      assert.ok(passages.some(p=>p.topic===topic&&p.scope==='Site'));
    }
    for(const p of passages)assert.ok(sources.some(s=>s.id===p.sourceId&&s.url.startsWith('https://')&&(p.topic!=='challenges'||s.date)));
    assert.ok(photos[pin.id]?.length);
    for(const photo of photos[pin.id]){
      assert.ok(photo.title&&photo.author&&photo.uploaded&&photo.license.startsWith('by'));
      assert.equal(readFileSync(new URL('../../client/public/places/'+photo.file+'.jpg',import.meta.url)).readUInt16BE(),0xffd8);
    }
  }
});

test('Weather uses indexed city/year reads, shares requests and retries transient failures',async t=>{
  const queries=[];
  let incomplete=true,offline=true;
  const db={collection(name){
    if(name==='historicalAirSummary')return {findOne:async()=>({weatherDays:2})};
    assert.equal(name,'historicalWeather');
    return {
      countDocuments:async()=>incomplete?1:2,
      findOne:async(_,opts)=>({date:opts.sort.date===1?'2024-01-01':'2025-12-31'}),
      find(query){return {async toArray(){
        queries.push(query);
        if(offline)throw Error('temporary');
        return [{city:query.city,date:query.date.$gte,temperatureMeanC:query.city==='Delhi'?0:21}];
      }}}
    };
  }};
  const app=express().use(historyRouter(db)).listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>app.close());
  const open=path=>fetch('http://127.0.0.1:'+app.address().port+'/analytics/weather'+path);
  assert.equal((await open('/range')).status,503);
  incomplete=false;
  assert.deepEqual(await (await open('/range')).json(),{weatherRange:['2024-01-01','2025-12-31']});
  for(const q of ['','?year=2023','?year=2026','?year=bad','?year=2025&city=Unknown'])
    assert.equal((await open(q)).status,400);
  assert.equal(queries.length,0);
  assert.equal((await open('?year=2025')).status,503);
  offline=false;
  for(const city of ['Delhi','Bengaluru']){
    const read=async()=> (await open('?year=2025&city='+city)).json();
    const [a,b]=await Promise.all([read(),read()]);
    assert.deepEqual(a,b);
    assert.deepEqual(await read(),a);
    assert.equal(a.city,city);
    assert.equal(a.months[0].temperatureMeanC.avg,city==='Delhi'?0:21);
    assert.equal(a.months[1].temperatureMeanC.avg,null);
    assert.deepEqual(queries.at(-1),{city,date:{$gte:'2025-01-01',$lte:'2025-12-31'}});
  }
  assert.equal(queries.length,3);
});

test('weather analytics retain air-gap years, isolate cities and show observed days',async()=>{
  const {weatherYear}=await import('../src/intelligence.js');
  for(const city of ['Delhi','Bengaluru']){
    for(const year of ['2023','2024']){
      const data=await json('analytics/weather?year='+year+'&city='+city);
      assert.equal(data.city,city);
      assert.equal(data.months.length,12);
      assert.equal(data.months[1].possible,year==='2024'?29:28);
      assert.ok(data.months.every(row=>row.temperatureMeanC.n>0&&row.humidityMeanPct.n>0&&row.windMax10mKmh.n>0));
      const daily=await json('weather?city='+city+'&from='+year+'-01-01&to='+year+'-01-31');
      assert.equal(data.months[0].temperatureMeanC.avg,daily.items.reduce((sum,d)=>sum+d.temperatureMeanC,0)/daily.items.length);
    }
  }
  const days=[{city:'Delhi',date:'2024-01-01',temperatureMeanC:0},{city:'Bengaluru',date:'2024-01-01',temperatureMeanC:21}];
  const jan=weatherYear(days,'Delhi','2024').months[0];
  assert.deepEqual(jan.temperatureMeanC,{n:1,avg:0});
  assert.deepEqual(jan.windMax10mKmh,{n:0,avg:null});
  assert.throws(()=>weatherYear([...days,days[0]],'Delhi','2024'));
  for(const q of ['year=2016','year=2026','city=Unknown&year=2023','year=2023&year=2024'])
    assert.equal((await get('analytics/weather?'+q)).status,400);
});

test('snapshot validation rejects injected claims and falls back outside cached periods',async()=>{
  const {choices,validSelection,insight}=await import('../src/intelligence.js');
  const rows=await json('water/samples?city=Delhi&date=2025-04-07');
  const options=choices('Water',rows);
  const answer=Object.fromEntries(Object.entries(options).map(([k,list])=>[k,list[0]]));
  assert.ok(validSelection(options,answer));
  assert.ok(!validSelection(options,{...answer,action:'Safe to drink'}));
  assert.ok(!validSelection(options,{...answer,extra:true}));
  assert.equal(insight('Delhi','Water','uncached',rows).ai,false);
  assert.equal(choices('Water',{...rows,items:[]}),null);
  assert.equal(choices('Air',{trends:[]}),null);
});

test('demo community is a closed set of read-only persona fixtures, not user accounts',async()=>{
  const {demoPeople,examples}=await import('../../client/src/demoPeople.js');
  assert.equal(new Set(demoPeople.map(p=>p.name)).size,25);
  assert.equal(new Set(demoPeople.map(p=>p.index)).size,25);
  for(const city of ['Delhi','Bengaluru']){
    const people=demoPeople.filter(p=>p.city===city);
    assert.equal(people.length,city==='Delhi'?13:12);
    for(const type of ['Contribution','Issue']){
      const rows=examples.filter(r=>r.type===type&&r.author.city===city);
      assert.equal(rows.length,11);
      assert.equal(new Set(rows.map(r=>r.text)).size,11);
      assert.ok(rows.every(r=>r.demo&&r.author.demo));
      if(city==='Delhi')assert.ok(rows.some(r=>r.author.name==='Pragati'));
    }
    assert.equal(new Set(people.map(p=>p.type)).size,3);
    assert.ok(people.every(p=>p.demo&&!p.email&&!p.role&&!p.password));
  }
});

test('air calendar tracks city gaps, partial records and station spans',async()=>{
  for(const city of ['Delhi','Bengaluru']){
    const days=await json('air-calendar?city='+city);
    assert.deepEqual([...new Set(Object.keys(days).map(d=>d.slice(0,4)))],['2017','2018','2019','2020','2021','2022','2025']);
    const [first]=await json('stations?city='+city);
    const dates=Object.keys(await json('air-calendar?city='+city+'&stationId='+first.stationId));
    assert.equal(dates[0],first.first);
    assert.equal(dates.at(-1),first.last);
    assert.ok(dates.every(d=>days[d]));
  }
  assert.equal((await json('air-calendar?stationId=OA103'))['2017-01-01'],'Pollutants');
  assert.equal((await get('air-calendar?city=Bengaluru&stationId=OA17')).status,404);
});

test('available-only air calendar excludes partial-only days and retains valid zero and pollutant-only readings',async()=>{
  const {hasReading}=await import('../../shared/availability.mjs');
  assert.equal(hasReading({AQI:null,CO:0}),true);
  assert.equal(hasReading({AQI:0}),true);
  assert.equal(hasReading({AQI:null,CO:null,coverage:{CO:7},partial:{CO:{observedMean:2}}}),false);
  assert.equal(hasReading({AQI:-1,NO2:NaN,PM10:'0'}),false);
  for(const city of ['Delhi','Bengaluru']){
    const rows=JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/air.json.gz',import.meta.url))));
    const days=await json('air-calendar?available=1&city='+city);
    const valid=rows.filter(r=>Object.values(r.readings).some(Number.isFinite));
    assert.deepEqual(Object.keys(days),[...new Set(valid.map(r=>r.date))].sort());
    assert.equal(Object.keys(days).at(-1),'2025-12-31');
    const sample=rows.find(r=>!hasReading(r.readings));
    const local=await json('air-calendar?available=1&city='+city+'&stationId='+sample.stationId);
    assert.ok(!local[sample.date]);
    assert.ok(valid.some(r=>r.readings.AQI===null&&hasReading(r.readings)));
  }
});

test('community cards enrich 44 simulated activities without renaming people or creating accounts',async()=>{
  const {demoPeople,examples}=await import('../../client/src/demoPeople.js');
  const activities=examples.filter(r=>r.type==='Contribution'||r.type==='Issue');
  assert.equal(activities.length,44);
  assert.equal(new Set(activities.map(r=>r.author)).size,25);
  const clips=activities.filter(r=>r.video);
  assert.deepEqual(clips.map(r=>r.video).sort(),['litter-report','nanaji','tree-care']);
  assert.equal(clips.find(r=>r.video==='nanaji').author.name,'Pragati');
  assert.equal(clips.filter(r=>r.type==='Issue')[0].video,'litter-report');
  assert.equal(new Set(activities.map(r=>r.title)).size,44);
  assert.ok(activities.every(r=>r.demo&&r.status&&r.scene&&r.detail&&r.area&&r.date&&demoPeople.includes(r.author)));
  assert.ok(demoPeople.every(p=>!p.name.startsWith('Demo ')&&examples.some(r=>r.author===p)));
});

test('bundled monitoring and overview preserve city, readings and coverage',async()=>{
  for(const city of ['Delhi','Bengaluru']){
    const m=await json('monitoring?city='+city);
    assert.deepEqual(m.summary,await json('summary?city='+city));
    assert.deepEqual(m.stations,await json('stations?city='+city));
    assert.deepEqual(m.air,(await json('air?city='+city+'&date='+m.date)).items);
    assert.deepEqual(m.weather,(await json('weather?city='+city+'&date='+m.date)).items[0]);
    assert.deepEqual((await json('monitoring?city='+city+'&date=2024-01-01')).air,[]);
    const overview=await json('analytics/overview?city='+city);
    assert.deepEqual(overview.result,await json('analytics/air?city='+city+'&from=2025-01-01&to=2025-12-31&interval=monthly'));
  }
});

test('overview limits Atlas reads to the latest year, retries failures and reuses successful results',async t=>{
  const date='2025-01-01',city='Delhi',stationId='OA1';
  const summary={city,stations:1,range:['2017-01-01','2025-12-31'],years:{2025:{days:1}},stationDays:2,weatherDays:2};
  const rows={historicalAirStations:[{stationId,location:true}],
    historicalAir:[{date,stationId,readings:{AQI:42}}],historicalWeather:[{city,date}]};
  const reads=[];
  let unavailable=true;
  const db={collection:name=>({
    findOne:async()=>name==='historicalAirSummary'?summary:{date,source:'fixture'},
    aggregate:()=>({toArray:async()=>[{_id:date}]}),
    countDocuments:async()=>2,
    find:query=>({
      batchSize(){return this},
      async toArray(){
        if(name!=='historicalAirStations')reads.push(query);
        if(name==='historicalAir'&&unavailable)throw Error('Temporary failure');
        return rows[name];
      }
    })
  })};
  const app=express().use(historyRouter(db)).listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>app.close());
  const open=()=>fetch('http://127.0.0.1:'+app.address().port+'/analytics/overview');
  assert.equal((await open()).status,503);
  unavailable=false;
  const first=await (await open()).json();
  assert.equal(first.result.summary.AQI.avg,42);
  assert.deepEqual(await (await open()).json(),first);
  assert.equal(reads.length,4);
  for(const query of reads)assert.deepEqual(query,{city,date:{$gte:date,$lte:'2025-12-31'}});
});

test('Air overview uses each city/year’s observed AQIs and independent concentration counts',async()=>{
  for(const city of ['Delhi','Bengaluru']){
    const path='analytics/overview?city='+city+'&year=';
    const result=await json(path+'2020');
    assert.equal(result.trends.length,12);
    assert.equal(result.from,'2020-01-01');
    assert.equal(Object.values(result.categories).reduce((sum,n)=>sum+n,0),result.summary.AQI.n);
    const gap=await json(path+'2024');
    assert.equal(gap.summary.AQI.n,0);
    assert.ok(gap.trends.every(month=>month.AQI.avg===null));
    assert.equal((await get(path+'2026')).status,400);
    const source=JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/air.json.gz',import.meta.url))));
    const annual=source.filter(r=>r.date.startsWith('2020-'));
    for(const key of ['PM2.5','PM10','NH3','CO','NO2','SO2','O3']){
      const station=result.stations.find(s=>s[key].n)||result.stations[0];
      const values=annual.filter(r=>r.stationId===station.label).map(r=>r.readings[key]).filter(Number.isFinite);
      assert.equal(station[key].n,values.length);
      if(values.length)assert.ok(Math.abs(station[key].avg-values.reduce((a,b)=>a+b,0)/values.length)<1e-7);
      else assert.equal(station[key].avg,null);
    }
  }
});
