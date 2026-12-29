const endpoint='https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
const minute=60000;
const pollutants=new Set(['PM2.5','PM10','NO2','SO2','CO','OZONE','O3','NH3']);

function numeric(value){
  if(typeof value==='string' && /^\d+(?:\.\d+)?$/.test(value.trim()))value=Number(value);
  return Number.isFinite(value)&&value>=0?value:null;
}

// OGD's unzoned local update is not an instrument sampling interval.
function timestamp(text,now){
  const parts=/^(\d\d)-(\d\d)-(\d{4}) (\d\d):(\d\d)(?::(\d\d))?$/.exec(text);
  if(!parts)return null;
  const [,d,m,y,h,min,s='00']=parts;
  const local=y+'-'+m+'-'+d+'T'+h+':'+min+':'+s;
  const time=Date.parse(local+'+05:30');
  if(!Number.isFinite(time)||time>now||new Date(time+330*minute).toISOString().slice(0,19)!==local)return null;
  return time;
}

function normalize(records,now,city,state){
  const sites=new Map();
  for(const row of records){
    if(row?.country!=='India'||row.state!==state||row.city!==city)continue;
    const name=typeof row.station==='string'?row.station.trim():'';
    const lat=numeric(row.latitude),lon=numeric(row.longitude);
    const updated=timestamp(row.last_update,now);
    if(!name||name.length>160||/[<>\x00-\x1f]/.test(name)||!pollutants.has(row.pollutant_id)||
      (city==='Delhi'?lat<28.4||lat>28.9||lon<76.8||lon>77.36:lat<12.76||lat>13.21||lon<77.38||lon>77.82)||updated===null)continue;
    const id=[name,lat,lon].join('|');
    if(!sites.has(id))sites.set(id,{id,name,position:[lat,lon],readings:new Map()});
    const readings=sites.get(id).readings;
    const type=row.pollutant_id==='OZONE'?'O3':row.pollutant_id;
    if(readings.get(type)?.updated>=updated)continue;
    const metric=key=>numeric(Object.hasOwn(row,key+"_value")?row[key+"_value"]:row["pollutant_"+key]);
    const avg=metric("avg"),min=metric("min"),max=metric("max");
    const inconsistent=(min!==null&&max!==null&&min>max)||
      (avg!==null&&((min!==null&&avg<min)||(max!==null&&avg>max)));
    readings.set(type,{type,updated,avg:inconsistent?null:avg,min:inconsistent?null:min,max:inconsistent?null:max});
  }
  return Array.from(sites.values(),s=>({...s,readings:[...s.readings.values()]}));
}

async function download(key,request,clock,city,state){
  const signal=AbortSignal.timeout(12000);
  const records=[];
  const seen=new Set();
  let total;
  for(let page=0;page<12;page++){
    const url=new URL(endpoint);
    url.search=new URLSearchParams({'api-key':key,format:'json','filters[state]':state,
      'filters[city]':city,limit:'500',offset:String(records.length)});
    const response=await request(url,{signal,redirect:'error'});
    if(response.status===429){
      const header=response.headers.get('retry-after');
      const wait=header&&/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-clock();
      throw Object.assign(new Error('rate-limit'),{wait:Number.isFinite(wait)?Math.max(5*minute,wait):5*minute});
    }
    if([401,403].includes(response.status))throw Error('authentication');
    if(!response.ok)throw Error('upstream');
    const data=await response.json();
    if([401,403].includes(Number(data?.status_code)))throw Error('authentication');
    const count=numeric(data?.total);
    if(!Number.isInteger(count)||count>1200||(page&&count!==total)||!Array.isArray(data.records)||
      !data.records.length||data.records.length>500||records.length+data.records.length>count)throw Error('invalid');
    total=count;
    // A changing upstream ordering can repeat rows across offsets. Never
    // publish a partial sweep as a complete refresh.
    const identities=data.records.map(r=>JSON.stringify([r?.country,r?.state,r?.city,r?.station,
      r?.latitude,r?.longitude,r?.pollutant_id,r?.last_update]));
    if(identities.some(id=>seen.has(id)))throw Error('overlap');
    identities.forEach(id=>seen.add(id));
    records.push(...data.records);
    if(records.length===total){
      const stations=normalize(records,clock(),city,state);
      if(!stations.some(s=>s.readings.some(r=>r.avg!==null)))throw Error('invalid');
      return stations;
    }
  }
  throw Error('incomplete');
}

export function liveAir(options){
  const feeds=new Map([['Delhi',feed('Delhi','Delhi',options)],['Bengaluru',feed('Bengaluru','Karnataka',options)]]);
  return (req,res)=>{
    const handler=feeds.get(req.query.city??'Delhi');
    if(!handler)return res.status(400).json({status:'unavailable',reason:'unsupported-query'});
    return handler(req,res);
  };
}

function feed(city,state,{key=process.env.CPCB_OGD_API_KEY,request=fetch,clock=Date.now}={}){
  let snapshot,reason,next=0,pending;
  async function refresh(){
    try{
      const stations=await download(key,request,clock,city,state);
      snapshot={stations,fetchedAt:clock()};
      reason=null;
      next=clock()+15*minute;
    }catch(error){
      // Never forward request URLs, upstream bodies or transport errors.
      reason=['authentication','rate-limit'].includes(error.message)?error.message:'source';
      next=clock()+(error.wait||5*minute);
    }
  }
  return async (req,res)=>{
    res.set('Cache-Control','no-store');
    if(Object.keys(req.query).some(k=>k!=='city'))return res.status(400).json({status:'unavailable',reason:'unsupported-query'});
    if(!key?.trim())return res.status(503).json({status:'unavailable',reason:'configuration'});
    const cached=clock()<next;
    if(!cached){
      pending??=refresh().finally(()=>{pending=null});
      await pending;
    }
    const now=clock();
    if(!snapshot||now-snapshot.fetchedAt>=24*60*minute)
      return res.status(503).json({status:'unavailable',reason});
    const stations=snapshot.stations.map(s=>{
      const readings=s.readings.map(r=>({...r,stale:Boolean(reason)||now-r.updated>=120*minute}));
      return {...s,readings,updated:Math.max(...readings.map(r=>r.updated)),
        stale:!readings.some(r=>!r.stale&&r.avg!==null)};
    });
    res.json({status:stations.every(s=>s.stale)?'stale':cached?'cached':'recent',
      cached,reason,fetchedAt:snapshot.fetchedAt,stations});
  };
}
