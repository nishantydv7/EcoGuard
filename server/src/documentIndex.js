import {documents} from './sanjayDocuments.js';

const queries={
  discover:'lake floodplain water history opening maps developed rainwater park forest area Mayur Vihar',
  challenges:'sewage drains inflows oxygen quality discharges sampling January study water',
  protect:'bird habitat recreation walking waste bins nutrients rainwater drains'
};
const words=s=>s.toLowerCase().match(/[a-z0-9]+/g)||[];
export function buildIndex(docs,termsByTopic=queries,weight=null){
  const rows=[],df=new Map();
  for(const {passages,...source} of docs){
    for(const [key,[topic,text]] of Object.entries(passages)){
      const terms=words(text);
      const tf=new Map();
      for(const word of terms)tf.set(word,(tf.get(word)||0)+1);
      for(const word of tf.keys())df.set(word,(df.get(word)||0)+1);
      rows.push({source,topic,text,id:source.id+':'+key,tf,length:terms.length});
    }
  }
  const mean=rows.reduce((sum,row)=>sum+row.length,0)/rows.length;
  return (place,topic,allowed)=>{
    const eligible=rows.filter(r=>r.source.place===place&&r.topic===topic&&allowed.includes(r.source.id));
    function score(r){
      let total=0;
      for(const term of words(termsByTopic[topic])){
        const n=r.tf.get(term);
        if(n)total+=Math.log((rows.length+1)/(df.get(term)+0.5))*n*2.2/(n+1.2*(0.25+0.75*r.length/mean));
      }
      return weight?weight(r.source,total):total;
    }
    return eligible.map(r=>({...r,score:score(r)})).filter(r=>r.score>0)
      .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,4)
      .map(({id,text,source})=>({id,text,sourceId:source.id,date:source.date}));
  };
}
const rank=buildIndex(documents);
export const library=documents.map(({passages,...source})=>source);
export const allIds=library.map(s=>s.id);
export function retrieve(allowed=allIds){
  const sections=Object.fromEntries(Object.keys(queries).map(k=>[k,rank('sanjay',k,allowed)]));
  if(Object.values(sections).some(rows=>rows.length<2)||new Set(sections.challenges.map(r=>r.sourceId)).size<2)return null;
  return {id:'sanjay',name:'Sanjay Lake',sections};
}

const claim={type:'object',additionalProperties:false,required:['text','chunkId','sourceId'],
  properties:{text:{type:'string'},chunkId:{type:'string'},sourceId:{type:'string'}}};
export const documentSchema={type:'object',additionalProperties:false,required:Object.keys(queries),
  properties:Object.fromEntries(Object.keys(queries).map(k=>[k,{type:'array',items:claim,minItems:2,maxItems:4}]))};

export function documentPrompt(evidence){
  return `Write a warm, specific mini-guide to Sanjay Lake in plain English for young Delhi residents.
Compose three coherent paragraphs as arrays of 2–4 connected sentences each, one claim per sentence.
Choose distinct relevant passages within each section. Paraphrase naturally; do not copy passages.
Cite one different chunkId per sentence and its exact sourceId. Include a specific keyword
from that passage in the sentence. Do not cite a passage twice. Use only supplied evidence.
Discover: connect landscape to history. Challenges: use both research and planning evidence,
past tense only; explicitly date the January 2020 study. Do not claim current conditions,
confirmed causes, water safety or successful restoration. Do not add dates or quantities.
Protect: give low-impact visitor suggestions based on the passages (bird watching from a
distance, keeping paths and drains litter-free). Advice only, not official rules or promises.
No URLs, markdown, headings or extra fields. Evidence:\n${JSON.stringify(evidence.sections)}`;
}

// Conservative checks reject obvious mismatches. Semantic support still needs human review.
const stop=new Set(words('the this that and was were for with from lake sanjay are had its have into than around water delhi'));
function related(text,passage){
  const stems=s=>words(s).filter(w=>w.length>2&&!stop.has(w)).map(w=>w.slice(0,4));
  const terms=new Set(stems(passage));
  return stems(text).some(t=>terms.has(t));
}
export function validateDocument(evidence,raw){
  if(!evidence||typeof raw!=='string'||raw.length>12000)return null;
  let doc;
  try{doc=JSON.parse(raw)}catch{return null}
  if(!doc||Object.keys(doc).length!==3)return null;
  const used=new Set(),content={};
  for(const key of Object.keys(queries)){
    const claims=doc[key];
    if(!Array.isArray(claims)||claims.length<2||claims.length>4)return null;
    content[key]=[];
    for(const c of claims){
      const row=evidence.sections[key].find(r=>r.id===c?.chunkId&&r.sourceId===c.sourceId);
      if(!row||used.has(row.id)||Object.keys(c).length!==3||typeof c.text!=='string')return null;
      const text=c.text.trim();
      if(text.length<12||text.length>400||text===row.text||/https?:|[<>]|\b(today|now|currently|still|remains?|ongoing|safe|unsafe|proven|guarantees?|definitely|cured|restored)\b/i.test(text))return null;
      if(/[.!?]\s+[A-Z]|\n/.test(text))return null;
      if(key==='challenges'&&/\b(is|are|has|continues|caused|causes|suffers|persists|flows|enters)\b/i.test(text))return null;
      if(row.id==='sl-study:uncertainty'&&!/\b(may|might|possible|possibly|suggested|could)\b/i.test(text))return null;
      const numbers=s=>s.match(/\d+(?:\.\d+)?/g)||[];
      if(numbers(text).some(n=>!numbers(row.text).includes(n))||!related(text,row.text))return null;
      used.add(row.id);
      content[key].push({text,chunkId:row.id,sourceIds:[row.sourceId]});
    }
  }
  if(new Set(content.challenges.map(c=>c.sourceIds[0])).size<2)return null;
  if(!content.challenges.some(c=>c.sourceIds[0]==='sl-study'&&/\bJanuary 2020\b/i.test(c.text)))return null;
  const ids=new Set(Object.values(content).flat().flatMap(c=>c.sourceIds));
  return {format:'passages',...content,sources:library.filter(s=>ids.has(s.id)),
    limitations:'Historical evidence only. The January 2020 sampling cannot establish current water quality. Some source dates are unknown. Conservation tips are general advice, not park rules.'};
}
