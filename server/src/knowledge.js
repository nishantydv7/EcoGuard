import {randomUUID} from 'node:crypto';
import {buildIndex} from './documentIndex.js';
import {profileNotes} from './profileNotes.js';
import {catalogue} from './resources.js';
import {requestGemini} from './gemini.js';

const queries={
  flora:'plant trees vegetation wetland forest invasive root treatment cover soil canopy water bank habitat grasses',
  fauna:'bird birds fish waterbird wildlife butterfly animals migrant camera survey observation species habitat water',
  history:'history reservoir origin catchment lake restoration developed park construction project flood notification river wetland',
  challenges:'historical study reported waste quality oxygen sewage spread impact observed pressure water ground habitat'
};
const reliability={agency:1,research:1,occurrence:.93,project:.82,reporting:.65};
const topics=Object.keys(queries);
function documents(place){
  const {sources,passages}=profileNotes(place);
  return sources.map(source=>({...source,id:place.id+'/'+source.id,place:place.id,
    passages:Object.fromEntries(passages.filter(p=>p.scope==='Site'&&p.sourceId===source.id)
      .map(p=>[p.id,[p.topic,p.title+' — '+p.text]]))
  })).filter(s=>Object.keys(s.passages).length);
}
const library=catalogue.flatMap(documents);
// Topic and place are hard filters. Score within them by BM25, evidence
// class and date availability. Keep dated history even when it is old.
const rank=buildIndex(library,queries,(s,score)=>
  (1+Math.log1p(score))*reliability[s.kind]*(s.date?1:.87));

export function retrieveKnowledge(id){
  const place=catalogue.find(p=>p.id===id);
  if(!place)return null;
  const available=library.filter(s=>s.place===id);
  const ids=available.map(s=>s.id);
  const rows=topics.flatMap(topic=>rank(id,topic,ids).slice(0,3).map(row=>({...row,topic})));
  const used=new Set();
  const passages=[];
  // Round-robin across topics before spending the remaining source budget.
  for(let i=0;i<3;i++)for(const topic of topics){
    const row=rows.filter(r=>r.topic===topic)[i];
    if(!row||(!used.has(row.sourceId)&&used.size>=7))continue;
    used.add(row.sourceId);
    passages.push(row);
  }
  const sources=available.filter(s=>used.has(s.id)).map(({passages,...s})=>s);
  if(!['flora','fauna','history'].every(t=>passages.some(p=>p.topic===t)))return null;
  return {id,name:place.name,city:place.city,sources,passages};
}

function generationInput(evidence){
  const properties={};
  for(const topic of topics){
    const ids=evidence.passages.filter(p=>p.topic===topic).map(p=>p.id);
    if(ids.length)properties[topic]={type:'object',required:['citation','text'],additionalProperties:false,
      properties:{citation:{type:'string',enum:ids},text:{type:'string'}}};
  }
  const schema={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
  const prompt=`Prepare a concise, site-specific field guide to ${evidence.name}, ${evidence.city}. For each required topic select one strong passage and write one clear sentence (15–35 words) explaining its most useful ecological or historical detail. Use only that passage, with its exact citation ID. Retain at least two distinctive terms verbatim. Preserve uncertainty and survey scope. If a passage says possible, might, may or suggested, retain the same qualifier even when shortening the passage. Use past tense for observations and challenges. Attribute press or project reports as reports. Do not infer current conditions, cause, local abundance, threat status, or absence. No outside facts, new dates, species, precise locations, links or markdown. Do not turn a plan into an outcome. Use plain language. For challenges avoid present-tense verbs entirely. Do not add conservation status or origin unless the cited passage explicitly gives it.
${JSON.stringify(evidence.passages.map(({id,text,topic,sourceId,date})=>{
    const {publisher,kind}=evidence.sources.find(s=>s.id===sourceId);
    return {id,text,topic,publisher,kind,date};
  }))}`;
  // UTF-8 bytes bound the text sent without an extra token-count API call.
  if(Buffer.byteLength(prompt+JSON.stringify(schema))>8500)throw Error('input budget');
  return {prompt,schema};
}

const words=text=>text.toLowerCase().match(/[a-z]{4,}/g)?.filter(w=>!['that','with','this','from','were','have','their','which','been','there','they'].includes(w))||[];
export function validateKnowledge(evidence,raw,diagnostic={}){
  function fail(reason){diagnostic.reason=reason;return null}
  if(typeof raw!=='string'||raw.length>6500)return fail('missing or oversized response');
  let result;
  try{result=JSON.parse(raw)}catch{return fail('invalid JSON')}
  const expected=topics.filter(t=>evidence.passages.some(p=>p.topic===t));
  if(!result||Object.keys(result).length!==expected.length)return fail('unexpected section count');
  const claims=[];
  for(const topic of expected){
    const claim=result[topic];
    const row=evidence.passages.find(p=>p.topic===topic&&p.id===claim?.citation);
    const text=claim?.text;
    if(!row)return fail(topic+': invalid passage citation');
    if(Object.keys(claim).length!==2||typeof text!=='string')return fail(topic+': invalid claim shape');
    if(text.length<20||text.length>380)return fail(topic+': length outside 20–380 characters');
    if(/[<>@\n]|https?:|\b(currently|today|proves?|guarantees?|caused|safe|unsafe|endangered|abundant|extinct)\b/i.test(text))return fail(topic+': prohibited assertion or markup');
    const terms=new Set(words(row.text));
    if(new Set(words(text).filter(w=>terms.has(w))).size<2)return fail(topic+': fewer than two matching evidence terms');
    const numbers=s=>s.match(/\d+(?:\.\d+)?/g)||[];
    if(numbers(text).some(n=>!numbers(row.text+' '+(row.date||'')).includes(n)))return fail(topic+': number absent from cited passage');
    if(topic==='challenges'&&/\b(is|are|continues|persists|causes|suffers)\b/i.test(text))return fail(topic+': present-tense incident');
    if(/\b(may(?!\s+\d{4})|might|suggested|possible)\b/i.test(row.text)&&!/\b(may|might|could|possible|suggested|potential)\b/i.test(text))return fail(topic+': uncertainty qualifier lost');
    claims.push({topic,text,citation:row.id,sourceId:row.sourceId});
  }
  return claims;
}

export async function draftKnowledge(records,id,generate=requestGemini){
  const evidence=retrieveKnowledge(id);
  if(!evidence)return 'insufficient evidence';
  const {prompt,schema}=generationInput(evidence);
  const token=randomUUID();
  // A short lease prevents two runners spending quota on the same profile.
  try{
    await records.updateOne({_id:id,knowledgeDraft:{$exists:false},knowledgeApproved:{$exists:false},
      $or:[{knowledgeLease:{$exists:false}},{'knowledgeLease.until':{$lt:new Date()}}]},
      {$set:{knowledgeLease:{token,until:new Date(Date.now()+120000)}}},{upsert:true});
  }catch(e){
    if(e.code!==11000)throw e;
    const row=await records.findOne({_id:id},{projection:{'knowledgeDraft.version':1,'knowledgeApproved.version':1}});
    return row?.knowledgeDraft?'cached draft':row?.knowledgeApproved?'already approved':'busy';
  }
  const lock={_id:id,'knowledgeLease.token':token};
  try{
    let raw;
    try{
      raw=await generate(prompt,schema,{maxOutputTokens:1300,temperature:0.2});
    }catch(error){
      const reason=Number.isInteger(error.status)?'Provider error '+error.status:'Generation unavailable';
      await records.updateOne(lock,{$set:{knowledgeFailure:{reason,at:new Date()}}});
      throw error;
    }
    const diagnostic={};
    const claims=validateKnowledge(evidence,raw,diagnostic);
    if(!claims){
      await records.updateOne(lock,{$set:{knowledgeFailure:{reason:diagnostic.reason,at:new Date()}}});
      return 'validation failed: '+diagnostic.reason;
    }
    const draft={version:randomUUID(),claims,sources:evidence.sources,passages:evidence.passages,
      model:process.env.GEMINI_MODEL?.trim()||'gemini-3.5-flash-lite',createdAt:new Date()};
    const saved=await records.updateOne(lock,{$set:{knowledgeDraft:draft},$unset:{knowledgeLease:'',knowledgeFailure:''}});
    return saved.modifiedCount?'pending approval':'lease expired';
  }finally{await records.updateOne(lock,{$unset:{knowledgeLease:''}})}
}

// Registered after the same signed-in administrator guard as legacy summaries.
export function knowledgeReview(router,base,records){
  router.get(base+'/knowledge',async(req,res)=>{
    const row=await records.findOne({_id:req.params.id},{projection:{knowledgeFailure:1,knowledgeDraft:1,'knowledgeApproved.reviewedAt':1}});
    res.json({failure:row?.knowledgeFailure??null,draft:row?.knowledgeDraft??null,reviewedAt:row?.knowledgeApproved?.reviewedAt??null});
  });
  router.post(base+'/knowledge/:decision',async(req,res)=>{
    const {decision,id}=req.params;
    const {version,checked}=req.body??{};
    if(!['approve','discard'].includes(decision)||typeof version!=='string')return res.status(400).json({error:'Invalid decision.'});
    const filter={_id:id,'knowledgeDraft.version':version};
    const update={$unset:{knowledgeDraft:''}};
    if(decision==='approve'){
      const draft=(await records.findOne(filter))?.knowledgeDraft;
      if(!draft)return res.status(409).json({error:'Draft changed. Reload.'});
      if(!Array.isArray(checked)||checked.length!==draft.claims.length||!draft.claims.every(c=>checked.includes(c.citation)))
        return res.status(400).json({error:'Verify every citation.'});
      const {claims,sources}=draft;
      update.$set={knowledgeApproved:{claims,sources:sources.filter(s=>claims.some(c=>c.sourceId===s.id)),
        reviewedAt:new Date(),version},knowledgeReviewer:req.session.userId};
    }
    const result=await records.updateOne(filter,update);
    if(!result.matchedCount)return res.status(409).json({error:'Draft changed. Reload.'});
    res.json({reviewedAt:update.$set?.knowledgeApproved.reviewedAt??null});
  });
}
