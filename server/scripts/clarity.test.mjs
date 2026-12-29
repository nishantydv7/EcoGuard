import test from 'node:test';
import assert from 'node:assert/strict';
import {pollutantBand,bands} from '../../shared/cpcb.mjs';
import {daily} from '../src/indianAqi.js';
import {examples} from '../../client/src/demoPeople.js';
import {ranked} from '../../client/src/priority.js';

const summary={airSource:'Calculated AQI from OpenAQ measurements (CPCB methodology)',
  window:'Asia/Kolkata day ending midnight; CO and O3 last 8 hours',
  units:{'PM2.5':'µg/m³',PM10:'µg/m³',CO:'mg/m³',O3:'µg/m³',SO2:'µg/m³',NO2:'µg/m³'}};
const pm=(value,hours=24,meta=summary)=>pollutantBand('PM2.5',{'PM2.5':value,coverage:{'PM2.5':hours}},meta);

test('pollutant bands use only eligible archive concentrations',()=>{
  assert.equal(pm(47.79),'Satisfactory');
  for(const [i,v] of [30,60,90,120,250].entries()){
    assert.equal(pm(v,16),bands[i]);
    assert.equal(pm(v+1),bands[i+1]);
  }
  for(const v of [null,NaN,-1,undefined])assert.equal(pm(v),null);
  assert.equal(pm(0),'Good');
  assert.equal(pm(40,15),null);
  for(const meta of [{},{...summary,units:{}},{...summary,window:'unknown'},{...summary,airSource:'live'}])
    assert.equal(pm(40,24,meta),null);
});

test('CO is the last eight hours, ozone does not infer a one-hour band',()=>{
  const hours=Array.from({length:24},(_,i)=>({CO:i<16?8:1.2,O3:220}));
  function band(key){
    const data=daily(hours);
    return pollutantBand(key,{...data.readings,...data},summary);
  }
  assert.equal(band('CO'),'Satisfactory');
  assert.equal(band('O3'),null);
  delete hours[22].CO;
  assert.equal(band('CO'),null);
});

test('three simulations lead their own city and type but never genuine results',()=>{
  const clips=examples.filter(r=>r.video);
  assert.equal(clips.length,3);
  for(const clip of clips){
    const group=examples.filter(r=>r.author.city===clip.author.city&&r.type===clip.type);
    assert.equal(ranked(group,'Priority',true)[0],clip);
    assert.equal(ranked(group,'Priority').length,0);
  }
  assert.equal(clips.find(c=>c.video==='nanaji').text,'ये पेड़ मेरे नानाजी ने लगाया था। इसकी हर शाखा से मेरी खूबसूरत यादें जुड़ी हैं। 🌳💚');
});
