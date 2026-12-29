import {allIds,library,retrieve,documentSchema,documentPrompt,validateDocument} from './documentIndex.js';
import {randomUUID} from 'node:crypto';
import {requestGemini} from './gemini.js';
import {knowledgeReview} from './knowledge.js';
import {evidenceFor} from './placeEvidence.js';

const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const string={type:'string'};
const fact=object({text:string,sourceIds:{type:'array',items:string,minItems:1}});
const schema=object({discover:fact,challenges:fact,protect:string,limitations:string});

export async function generateSummary(evidence){
  return requestGemini(evidence.sections?documentPrompt(evidence):`Create a concise citizen summary for this place by extraction only.
For Discover the Place choose one discover object. For Environmental Challenges choose one challenges object.
Prefer a vivid fact that explains the challenge. Copy each object exactly including every source ID in order.
For Protect & Conserve select one relevant general advice string from protect. Copy the limitations string from the list.
Do not add words, citations, dates, current conditions or claims. Use only this public registry:
${JSON.stringify(evidence)}`,evidence.sections?documentSchema:schema);
}

function exact(value,keys){
  return value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}

// Reconstruct from the registry, not from model-supplied prose or URLs.
export function validateSummary(evidence,raw){
  if(!evidence||typeof raw!=='string'||raw.length>8000)return null;
  let doc;
  try{doc=JSON.parse(raw)}catch{return null}
  if(!exact(doc,schema.required)||!evidence.protect.includes(doc.protect)||
    !evidence.limitations.includes(doc.limitations))return null;
  const selected={};
  for(const key of ['discover','challenges']){
    const item=doc[key];
    if(!exact(item,fact.required)||!Array.isArray(item.sourceIds))return null;
    const match=evidence[key].find(f=>f.text===item.text&&
      JSON.stringify(f.sourceIds)===JSON.stringify(item.sourceIds));
    if(!match)return null;
    selected[key]=match;
  }
  const ids=new Set([...selected.discover.sourceIds,...selected.challenges.sourceIds]);
  const sources=evidence.sources.filter(s=>ids.has(s.id));
  if(!ids.size||sources.length!==ids.size)return null;
  return {...selected,protect:doc.protect,limitations:doc.limitations,sources};
}

const collection='placeSummaries';
export function publicSummaries(db){
  return async(req,res)=>{
    const id=req.params.id;
    if(!evidenceFor(id))return res.status(404).json({error:'No reviewed evidence.'});
    try{
      const row=await db?.collection(collection).findOne({_id:id},{projection:{approved:1,knowledgeApproved:1},timeoutMS:2000});
      res.json({approved:row?.approved??null,knowledge:row?.knowledgeApproved??null});
    }catch{res.status(503).json({error:'Summary unavailable.'})}
  };
}

export function summaryReview(router,db,isAdmin,generate=generateSummary){
  const records=db.collection(collection);
  const base='/admin/place-summaries/:id';
  router.use(base,(req,res,next)=>{
    if(!req.session.userId)return res.status(401).json({error:'Log in first.'});
    if(!isAdmin(req))return res.status(403).json({error:'Administrator access required.'});
    req.evidence=evidenceFor(req.params.id);
    if(!req.evidence)return res.status(422).json({error:'Insufficient curated evidence.'});
    req.pilot=req.params.id==='sanjay';
    req.slot=req.pilot?'pilotDraft':'draft';
    next();
  });
  knowledgeReview(router,base,records);
  router.get(base,async(req,res)=>{
    const row=await records.findOne({_id:req.params.id});
    const draft=row?.[req.slot]??null;
    res.json({draft,reviewedAt:row?.approved?.reviewedAt??null,
      evidence:req.pilot?{library,selected:row?.selected??allIds,legacy:row?.draft??null}:req.evidence});
  });
  router.post(base+'/generate',async(req,res)=>{
    const selected=req.body?.sources??allIds;
    if(req.pilot){
      if(!Array.isArray(selected)||selected.length>allIds.length||selected.some(id=>!allIds.includes(id))||
        new Set(selected).size!==selected.length)return res.status(400).json({error:'Choose registered sources only.'});
      req.evidence=retrieve(selected);
      if(!req.evidence)return res.status(422).json({error:'Insufficient passages. Include planning and research evidence for every section.'});
      if(await records.findOne({_id:req.params.id,pilotDraft:{$exists:true}}))
        return res.status(409).json({error:'Review the existing pilot draft first.'});
    }
    let raw;
    try{raw=await generate(req.evidence)}
    catch(error){
      if(error?.status===429)return res.status(429).json({error:'Gemini quota reached. Try later.'});
      return res.status(503).json({error:'Generation unavailable. Check the server key, model and free-tier access.'});
    }
    const summary=req.pilot?validateDocument(req.evidence,raw):validateSummary(req.evidence,raw);
    if(!summary)return res.status(422).json({error:'Unsupported claim, outdated framing or invalid citation. Nothing changed.'});
    const draft={...summary,version:randomUUID()};
    if(req.pilot){
      draft.passages=req.evidence.sections;
      try{
        await records.updateOne({_id:req.params.id,pilotDraft:{$exists:false}},{$set:{pilotDraft:draft,selected}},{upsert:true});
      }catch(error){
        if(error.code===11000)return res.status(409).json({error:'Another draft was saved first. Reload.'});
        throw error;
      }
    }else await records.updateOne({_id:req.params.id},{$set:{draft}},{upsert:true});
    res.json({draft});
  });
  for(const action of ['approve','discard']){
    router.post(base+'/'+action,async(req,res)=>{
      const review=req.pilot&&action==='approve';
      if(!exact(req.body,review?['version','checked']:['version'])||typeof req.body.version!=='string')
        return res.status(400).json({error:'Choose a draft version.'});
      const filter={_id:req.params.id,[req.slot+'.version']:req.body.version};
      const update={$unset:{[req.slot]:''}};
      if(action==='approve'){
        const row=await records.findOne(filter);
        if(!row)return res.status(409).json({error:'Draft changed. Reload and review it again.'});
        const {passages,...approved}=row[req.slot];
        if(review){
          const required=[...approved.discover,...approved.challenges,...approved.protect].map(c=>c.chunkId);
          const checked=req.body.checked;
          if(!Array.isArray(checked)||checked.length!==required.length||!required.every(id=>checked.includes(id)))
            return res.status(400).json({error:'Verify every claim against its cited passage.'});
        }
        update.$set={approved:{...approved,reviewedAt:new Date()},reviewerId:req.session.userId};
      }
      const result=await records.updateOne(filter,update);
      if(!result.matchedCount)return res.status(409).json({error:'Draft changed. Reload and review it again.'});
      res.json({reviewedAt:update.$set?.approved.reviewedAt??null});
    });
  }
}
