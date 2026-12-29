// Local operator only. One bounded structured call per city, no visitor generation.
import express from 'express';
import {once} from 'node:events';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {historyRouter} from '../src/history.js';
import {waterRouter} from '../src/water.js';
import {requestGemini} from '../src/gemini.js';
import {choices,validSelection,cacheFile,fingerprint} from '../src/intelligence.js';

const server=express().use('/water',waterRouter()).use(historyRouter()).listen(0,'127.0.0.1');
await once(server,'listening');
const year='2025',from=year+'-01-01',to=year+'-12-31';
try{
  for(const city of ['Delhi','Bengaluru']){
    const file=cacheFile(city);
    let cache={};
    try{cache=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
    const input={},properties={};
    for(const [topic,path] of Object.entries({Air:'analytics/air?from='+from+'&to='+to,Water:'water/samples?',Weather:'analytics/weather?year='+year})){
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/'+path+'&city='+city);
      if(!response.ok){console.log(city,topic,'source unavailable');continue}
      const data=await response.json();
      const period=data.date||data.year||from+'/'+to;
      const options=choices(topic,data);
      if(!options)continue;
      const key=fingerprint({city,topic,period,options});
      if(cache[topic]?.key===key&&validSelection(options,cache[topic].answer))continue;
      input[topic]={period,options};
      properties[topic]={type:'object',additionalProperties:false,required:Object.keys(options),
        properties:Object.fromEntries(Object.entries(options).map(([k,values])=>[k,{type:'string',enum:values}]))};
    }
    if(!Object.keys(input).length)continue;
    try{
      const prompt='Compose a clear citizen briefing for '+city+'. For each topic select the most informative exact finding, related limitation and responsible action from these calculated facts. Prefer specific changes and areas needing attention. No additional text. '+JSON.stringify(input);
      if(prompt.length>5000)throw Error();
      const result=JSON.parse(await requestGemini(prompt,{type:'object',properties,additionalProperties:false,required:Object.keys(input)},{temperature:0,maxOutputTokens:1200}));
      for(const [topic,{options,period}] of Object.entries(input)){
        const answer=result[topic];
        if(!validSelection(options,answer)){console.log(city,topic,'invalid selection');continue}
        cache[topic]={answer,key:fingerprint({city,topic,period,options})};
        console.log(city,topic,'validated');
      }
      const tmp=new URL(file.href+'.tmp');
      writeFileSync(tmp,JSON.stringify(cache));
      renameSync(tmp,file);
    }catch(e){console.log(city,'fallback',e.status||'invalid response or unavailable cache')}
    if(city==='Delhi')await wait(13000);
  }
}finally{server.close()}
