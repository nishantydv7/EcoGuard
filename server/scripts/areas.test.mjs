import {test} from 'node:test';
import assert from 'node:assert/strict';
import {areas} from '../src/areas.js';
import {nearest} from '../../client/src/nearest.js';

async function lookup(city,q,request,key='test-only'){
  const res={code:200,set(){},status(code){this.code=code;return this},json(data){this.data=data}};
  await areas(request,key)({query:{city,q}},res);
  return res;
}
test('area search enforces locality as well as bounds and returns minimal distinct matches',async()=>{
  for(const [city,state,name,lat,lon] of [['Delhi','Delhi','Rohini',28.72,77.1],['Bengaluru','Karnataka','Indiranagar',12.97,77.64]]){
    const row={city,state,name,lat,lon,country_code:'in',private:'omit'};
    const result=await lookup(city,name,async url=>{
      const params=new URL(url).searchParams;
      assert.equal(params.get('text'),name);
      assert.match(params.get('filter'),/^rect:/);
      return {ok:true,json:async()=>({results:[row,row,{...row,name:'outside',lat:0},{...row,name:'other',state:'Other',city:'Other'}]})};
    });
    assert.deepEqual(result.data,[{label:name+', '+city,position:[lat,lon]}]);
  }
});
test('provider names lead address context and locality prefixes precede landmarks',async()=>{
  const row={state:'Delhi',country_code:'in',lat:28.61,lon:77.28,suburb:'Shakarpur',address_line1:'Shakarpur'};
  const result=await lookup('Delhi','Pandav N',async()=>({ok:true,json:async()=>({results:[
    {...row,name:'Pandav Nagar Police Station',result_type:'amenity'},
    {...row,name:'Pandav Nagar',result_type:'suburb'},
    {...row,name:'Pandav Nagar',state:'Uttar Pradesh',suburb:'Outside'}
  ]})}));
  assert.deepEqual(result.data.map(x=>x.label),['Pandav Nagar, Shakarpur, Delhi','Pandav Nagar Police Station, Shakarpur, Delhi']);
});
test('Hindi lookups request Hindi and do not substitute an unrelated city result',async()=>{
  const result=await lookup('Delhi','पांडव नगर',async url=>{
    assert.equal(new URL(url).searchParams.get('lang'),'hi');
    return {ok:true,json:async()=>({results:[{name:'दिल्ली',state:'दिल्ली',country_code:'in',lat:28.61,lon:77.2}]})};
  });
  assert.deepEqual(result.data,[]);
});
test('missing Bengaluru city metadata requires local corroboration',async()=>{
  const row={name:'Whitefield',state:'Karnataka',county:'Bengaluru Urban',country_code:'in',lat:12.97,lon:77.75};
  const result=await lookup('Bengaluru','White',async()=>({ok:true,json:async()=>({results:[
    row,{...row,county:'Bengaluru Rural'},{...row,name:'White road',city:'Other'}
  ]})}));
  assert.deepEqual(result.data,[{label:'Whitefield, Bengaluru Urban, Bengaluru',position:[12.97,77.75]}]);
});
test('bad input, empty matches and provider failures reveal no credentials',async()=>{
  for(const [city,q] of [['Delhi','ab'],['Mumbai','test'],['constructor','test'],['Delhi',['test']]])
    assert.equal((await lookup(city,q)).code,400);
  assert.deepEqual((await lookup('Delhi','test',async()=>({ok:true,json:async()=>({results:[]})}))).data,[]);
  for(const provider of [async()=>({ok:false}),async url=>{throw Error(url)}]){
    const result=await lookup('Delhi','test',provider);
    assert.equal(result.code,503);
    assert.deepEqual(result.data,{error:'Area search unavailable.'});
  }
  assert.equal((await lookup('Delhi','test',null,'')).code,503);
});
test('nearest historical station uses daily coordinates and only valid readings',()=>{
  const area={position:[28.6,77.2]};
  const stations=[{id:1,place:'A',position:area.position},{id:2,place:'B',position:[28.61,77.2]}];
  const air=new Map([[1,{AQI:null,partial:{CO:2}}],[2,{AQI:57,lastEnd:'2025-01-01T23:00:00+05:30'}]]);
  const result=nearest(area,stations,air,false,'AQI');
  assert.equal(result.name,'B');
  assert.equal(result.station,stations[1]);
  assert.equal(result.km.toFixed(2),'1.11');
  assert.equal(result.reading,'Calculated AQI: 57');
  air.set(1,{AQI:501,CO:0,position:[28.62,77.2]});
  assert.equal(nearest(area,stations,air,false,'AQI').name,'B');
  air.delete(2);
  assert.equal(nearest(area,stations,air,false,'AQI').reading,'CO: 0 mg/m³');
  assert.equal(nearest(area,stations,new Map(),false,'AQI'),null);
});
test('live results exclude stale and missing measurements, never use demo AQI',()=>{
  const area={position:[12.98,77.6]};
  const station={name:'A',position:area.position,AQI:45,readings:[{type:'CO',avg:7,stale:true,updated:1},{type:'PM10',avg:null,updated:2,stale:false}]};
  assert.equal(nearest(area,[station],null,true,'CO'),null);
  station.readings.push({type:'PM2.5',updated:3,stale:false,avg:24});
  const result=nearest(area,[station],null,true,'CO');
  assert.equal(result.time,3);
  assert.equal(result.station,station);
  assert.equal(result.reading,'PM2.5: 24 (unit not supplied)');
});
