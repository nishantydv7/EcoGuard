// Run from the repository root. Only the metadata request uses the server key.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';
const root='server/data/raw/oa/';
fs.mkdirSync(root,{recursive:true});
const bucket='https://openaq-data-archive.s3.amazonaws.com/';
async function get(url,headers={}){
  for(let i=0;i<5;i++){
    try{
      const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});
      if(r.ok)return Buffer.from(await r.arrayBuffer());
      await r.body.cancel();
    }catch{}
    await pause(1500*2**i);
  }
  throw Error('Unavailable '+url);
}
const jobs=[];
for(const [city,bbox] of Object.entries({Delhi:'76.83,28.4,77.36,28.89',Bengaluru:'77.38,12.76,77.82,13.21'})){
  const file=root+city+'.json';
  if(!fs.existsSync(file)){
    assert(process.env.OPENAQ_API_KEY?.trim(),'Missing server OpenAQ key');
    const {results}=JSON.parse(await get('https://api.openaq.org/v3/locations?limit=1000&bbox='+bbox,{'X-API-Key':process.env.OPENAQ_API_KEY}));
    assert(results.length<1000);
    fs.writeFileSync(file,JSON.stringify(results.filter(x=>['CPCB','caaqm'].includes(x.provider.name))));
  }
  for(const x of JSON.parse(fs.readFileSync(file))){
    if(!x.datetimeFirst||!x.datetimeLast||!(city==='Delhi'?/Delhi - /:/Bengaluru - | - KSPCB$/).test(x.name))continue;
    for(let y=2017;y<=2025;y++)if(y>=+x.datetimeFirst.local.slice(0,4)&&y<=+x.datetimeLast.local.slice(0,4))jobs.push([x.id,y]);
  }
}
async function pool(n,list,fn){
  const queue=list.values();
  await Promise.all(Array.from({length:n},async()=>{for(const item of queue)await fn(item)}));
}
let completed=0;
const keys=[];
await pool(6,jobs,async([id,y])=>{
  const dir=root+id+'/'+y+'/';
  fs.mkdirSync(dir,{recursive:true});
  if(!fs.existsSync(dir+'manifest')){
    const xml=(await get(bucket+'?list-type=2&prefix=records/csv.gz/locationid='+id+'/year='+y+'/')).toString();
    assert(xml.includes('<IsTruncated>false</IsTruncated>'));
    fs.writeFileSync(dir+'manifest',JSON.stringify([...xml.matchAll(/<Key>([^<]+\.csv\.gz)<\/Key>/g)].map(m=>m[1])));
  }
  for(const key of JSON.parse(fs.readFileSync(dir+'manifest'))){
    const path=dir+key.split('/').at(-1);
    if(!fs.existsSync(path))keys.push({path,key});
  }
});
console.log(jobs.length,keys.length);
await pool(32,keys,async({path,key})=>{
  try{
    const bytes=await get(bucket+key);
    assert(gunzipSync(bytes).toString().includes('datetime'));
    fs.writeFileSync(path+'.part',bytes);
    fs.renameSync(path+'.part',path);
    if(++completed%2000===0)console.log(completed,new Date());
  }catch{process.exitCode=1;console.warn('Retry on resume:',key)}
});
