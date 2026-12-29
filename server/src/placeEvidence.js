import {buildIndex} from './documentIndex.js';
import {catalogue} from './resources.js';

// Stable local source keys correspond to the existing numbered citations.
// Short alternatives are editorial paraphrases of the linked evidence, not quotes.
const entries={
  'hauz-khas':[['inventory','reservoir','fort','gfdrr'],
    'The reservoir supplied the medieval city of Siri.',
    'The case study links wastewater entering the lake to algae and unpleasant odours.'],
  bhalswa:[['inventory','committee','cleanup'],
    'The committee documented seasonal waterbird visitors.',
    'The committee documented waste along the shoreline.'],
  sanjay:[['inventory','recharge'],
    'The lake collected local runoff in a natural depression.',
    'The study described oxygen loss linked to sewage inflows.'],
  'neela-hauz':[['djb','foundation','dda'],
    'The restoration design uses a constructed wetland to treat incoming water.',
    'DDA documented sewage entering the lake before restoration.'],
  shamsi:[['inventory','ministry','catchment'],
    'Rain reaches the tank from the surrounding catchment.',
    'In 2017, reporting described waste dumping and sewage discharge.']
};

export function evidenceFor(id){
  const place=catalogue.find(p=>p.id===id);
  if(!place)return null;
  if(!Object.hasOwn(entries,id))return rankedEvidence(place);
  const [keys,short,problem]=entries[id];
  const sources=place.sources.map((s,i)=>({...s,id:id+':'+keys[i]}));
  const facts=place.evidence.map(e=>({text:e.text,sourceIds:e.references.map(n=>sources[n-1]?.id)}));
  const [story,value,challenge]=facts;
  if(!story||!value||!challenge||!place.action||sources.length!==keys.length||
    sources.some(s=>!s.title||!s.publisher||!s.checked||!s.url?.startsWith('https://'))||
    facts.some(f=>!f.text||!f.sourceIds.length||f.sourceIds.includes(undefined)))return null;
  const concise={text:short,sourceIds:id==='hauz-khas'?story.sourceIds:value.sourceIds};
  const challenges=[challenge];
  if(problem!==challenge.text)challenges.push({text:problem,sourceIds:challenge.sourceIds});
  return {id,name:place.name,sources:sources.filter(s=>facts.some(f=>f.sourceIds.includes(s.id))),
    discover:[story,value,concise],challenges,protect:[place.action,...place.action.split(/(?<=\.) /)].filter((s,i,a)=>a.indexOf(s)===i),
    limitations:['Historical documentation only. Current conditions are unknown.']};
}

// The smaller profiles have too few independent documents for free paraphrase.
// Retrieve by place and topic, then require exact extractive claims and citations.
function rankedEvidence(place){
  const sources=place.sources.map((s,i)=>({...s,id:place.id+':ref-'+(i+1)}));
  const facts=place.evidence.map(({topic,text,references})=>({
    topic:topic==='challenge'?'challenges':'discover',text,sourceIds:references.map(n=>sources[n-1].id)
  }));
  const docs=facts.map((fact,i)=>({place:place.id,id:String(i),passages:{note:[fact.topic,fact.text]}}));
  const rank=buildIndex(docs,{
    discover:'garden forest grasslands river floodplain bird water wildlife sanctuary park wetland habitat ridge',
    challenges:'waste dumps degradation oxygen spread environmental problems assessment historical'+(place.city==='Bengaluru'?' mortality silt fire':'')
  });
  const get=topic=>rank(place.id,topic,docs.map(d=>d.id)).map(row=>{
    const {text,sourceIds}=facts[Number(row.sourceId)];
    return {text,sourceIds};
  });
  const discover=get('discover'),challenges=get('challenges');
  if(!discover.length||!challenges.length)return null;
  const used=new Set([...discover,...challenges].flatMap(f=>f.sourceIds));
  return {id:place.id,name:place.name,discover,challenges,sources:sources.filter(s=>used.has(s.id)),
    protect:[place.action],limitations:['Selected historical sources only. Current conditions and access require confirmation.']};
}
