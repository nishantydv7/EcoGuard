// Explicit, local operator action only. Never imported by the web server.
import {MongoClient} from 'mongodb';
import {setTimeout as pause} from 'node:timers/promises';
import {catalogue as all} from '../src/resources.js';
import {draftKnowledge} from '../src/knowledge.js';

const catalogue=all.filter(place=>place.city==='Bengaluru');
if(catalogue.length!==10)throw Error('Review the ten-place generation budget first.');
let client,records,stop;
if(!process.env.GEMINI_API_KEY?.trim())stop='missing Gemini key';
else try{
  client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:5000});
  await client.connect();
  records=client.db().collection('placeSummaries');
}catch{stop='profile database unavailable'}
try{
  for(const {id} of catalogue){
    let status=stop;
    if(!stop){
      try{status=await draftKnowledge(records,id)}
      catch(e){
        if(e.status===429)status=stop='quota or rate limit (429)';
        else if([400,401,403,404].includes(e.status))status=stop='Gemini request rejected ('+e.status+')';
        else status=e.message==='input budget'?'input budget':e.status?'provider error '+e.status:'generation or storage unavailable';
      }
    }
    console.log(id,status);
    if(!stop&&(status==='pending approval'||status.startsWith('validation failed'))&&id!==catalogue.at(-1).id)await pause(13000);
  }
}finally{await client?.close()}
