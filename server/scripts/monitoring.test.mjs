import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {daily,subIndex} from '../src/indianAqi.js';
import {scoped,myCity} from '../../client/src/history.js';
import {analyze} from '../src/analytics.js';

test('My City defaults to Delhi; Bengaluru URLs stay scoped across modes',()=>{
  global.localStorage={getItem:()=>null};
  try{
    assert.equal(myCity(),'Delhi');
    global.localStorage.getItem=()=> 'Bengaluru';
    for(const path of ['stations','air?date=2025-01-01','weather','analytics/air?interval=monthly'])
      assert.equal(new URL(scoped(path,myCity()),'http://localhost').searchParams.get('city'),'Bengaluru');
  }finally{delete global.localStorage}
});
test('daily AQI requires particulate matter, 3 eligible series, 16 hours and complete short windows',()=>{
  const hours=Array.from({length:24},(_,i)=>({PM10:50,NO2:80,CO:i<16?20:1}));
  const row=daily(hours);
  assert.equal(row.readings.CO,1);
  assert.equal(row.readings.AQI,100);
  assert.equal(row.readings.AQI_Bucket,'Satisfactory');
  assert.equal(subIndex('PM2.5',90),200);
  assert.equal(subIndex('PM10',500),null);
  assert.equal(daily(hours.map(({CO,NO2})=>({CO,NO2,SO2:80}))).readings.AQI,null);
  assert.equal(daily(hours.map((h,i)=>i<9?{}:h)).readings.AQI,null);
  delete hours[19].CO;
  assert.equal(daily(hours).readings.AQI,null);
});
for(const city of ['Delhi','Bengaluru']){
  const load=n=>JSON.parse(gunzipSync(readFileSync(new URL('../data/prepared/open/'+city+'/'+n+'.json.gz',import.meta.url))));
  test(city+' unique, attributed station days with bounded coordinates and matched IST weather',()=>{
    const stations=load('stations'),air=load('air'),weather=load('weather'),summary=load('summary');
    const ids=new Map(stations.map(s=>[s.stationId,s]));
    const dates=new Set(weather.map(r=>r.date));
    const inside=([lat,lon])=>city==='Delhi'?lat>=28.4&&lat<=28.9&&lon>=76.8&&lon<=77.4:lat>=12.76&&lat<=13.21&&lon>=77.38&&lon<=77.82;
    assert.equal(stations.length,city==='Delhi'?68:20);
    assert(stations.every(s=>s.city===city&&s.coordinateSource&&inside([...s.location.coordinates].reverse())));
    if(city==='Delhi')assert.equal(new Set(stations.filter(s=>s.name.startsWith('Pusa,')).map(s=>s.name)).size,2);
    assert.equal(air.length,city==='Delhi'?45382:13974);
    assert.equal(new Set(air.map(r=>r.stationId+r.date)).size,air.length);
    assert.equal(new Set(air.map(r=>r.position.join()+r.date)).size,air.length);
    assert.equal(air.filter(r=>r.readings.AQI!=null).length,city==='Delhi'?24725:8063);
    for(const row of air){
      assert(row.city===city&&inside(row.position)&&dates.has(row.date)&&row.weatherDate===row.date);
      assert(row.sensors.every(id=>ids.get(row.stationId).sensors[id]));
      assert(row.source===summary.airSource&&!row.synthetic&&row.firstEnd<=row.lastEnd);
      assert(row.readings.AQI==null||row.readings.AQI>=0&&row.readings.AQI<=500);
    }
    assert.equal(weather.length,3287);
    weather.forEach((w,i)=>{
      assert.equal(w.city,city);
      assert.equal(w.date,new Date(Date.UTC(2017,0,1+i)).toISOString().slice(0,10));
      assert.equal(w.humidityHours,24);
      assert(w.humidityMeanPct>=0&&w.humidityMeanPct<=100&&Number.isFinite(w.temperatureMeanC)&&Number.isFinite(w.windMax10mKmh));
    });
    const w=weather[0];
    assert.deepEqual([w.humidityMeanPct,w.temperatureMeanC,w.windMax10mKmh],city==='Delhi'?[79.625,15.7,13]:[64.41666666666667,20.1,14.5]);
    const trend=analyze({stations,air,weather,summary},'2025-01-01','2025-12-31',[...ids.keys()],'monthly');
    assert.equal(trend.weather.windMax10mKmh.n,city==='Delhi'?23:0);
    assert.equal(trend.weather.windMax10mKmh.r,null);
    const wrong=weather.map(w=>({...w,city:'Other'}));
    assert.equal(analyze({stations,air,weather:wrong,summary},'2025-01-01','2025-12-31',[...ids.keys()],'monthly').weather.humidityMeanPct.n,0);
  });
}
