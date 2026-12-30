import {legacyIds,genuine} from './genuine.js';
import {hiddenIds} from './visibility.js';
import {randomUUID} from 'node:crypto';
import {catalogue} from './resources.js';

const places=new Map(catalogue.map(p=>[p.id,p.name+' · '+p.city]));

// Only explicitly supplied public values, never an email or an account identifier.
const eligible={verifiedAt:{$type:'date'},suspended:{$ne:true},deleting:{$ne:true},
  demo:{$ne:true},synthetic:{$ne:true},'published.slug':{$type:'string'}};
export function basicProfile(){
  return {slug:randomUUID(),alias:'',city:'',avatar:null,shareReports:true};
}
export function publication(value,current,avatar){
  if(!value||typeof value.alias!=='string'||value.alias.trim()&&!/^\p{L}[\p{L}\p{M} ’'-]{0,59}$/u.test(value.alias.trim())||
     !['','Delhi','Bengaluru'].includes(value.city)||typeof value.shareAvatar!=='boolean'||
     (value.shareReports!==undefined&&typeof value.shareReports!=='boolean')||
     Object.keys(value).some(key=>!['alias','city','shareAvatar','shareReports'].includes(key)))return null;
  return {slug:current?.slug??randomUUID(),alias:value.alias.trim(),city:value.city,
    shareReports:value.shareReports??current?.shareReports??false,avatar:value.shareAvatar?avatar??null:null};
}

function card({published}){
  const {slug,alias,city,avatar}=published;
  return {slug,name:alias,city,avatar};
}

// Batch the lookup; never pass ownerId through even for anonymous authors.
export async function credit(db,items,viewer){
  if(!items.length)return [];
  const people=await db.collection('users').find({_id:{$in:items.map(row=>row.ownerId)},...eligible},
    {projection:{published:1}}).toArray();
  const authors=new Map(people.map(p=>[String(p._id),card(p)]));
  return items.map(({ownerId,...item})=>{
    if(viewer&&String(ownerId)===viewer)item.mine=true;
    const author=authors.get(String(ownerId));
    return author?{...item,author}:item;
  });
}

export function publicProfiles(router,db){
  const users=db.collection('users');
  router.get('/auth/community',async(req,res)=>{
    const {city='all'}=req.query;
    if(!['Delhi','Bengaluru','','all'].includes(city))return res.status(400).json({error:'Choose a city.'});
    const people=await users.find({...eligible,...(city==='all'?{}:{'published.city':city})},
      {projection:{published:1}}).sort({'published.alias':1,'published.slug':1}).toArray();
    res.json(people.map(card));
  });
  router.get('/auth/community/:slug',async(req,res)=>{
    const person=await users.findOne({...eligible,'published.slug':req.params.slug},{projection:{published:1,details:1,cover:1,createdAt:1}});
    if(!person)return res.status(404).json({error:'This profile is not public.'});
    const filter={ownerId:person._id,status:'approved',demo:false,synthetic:{$ne:true}};
    const [reviews,contributions,reports]=await Promise.all([
      db.collection('natureReviews').find(filter,{projection:{_id:0,resourceId:1,date:1,text:1}}).sort({date:-1}).toArray(),
      db.collection('contributions').find({...filter,_id:{$nin:await hiddenIds(db,'contribution')}},{projection:{resourceId:1,date:1,category:1,caption:1,permission:1,'photos.name':1}}).sort({date:-1}).toArray(),
      person.published.shareReports===true?db.collection('citizenReports').find({
        ...genuine,ownerId:person._id,_id:{$nin:legacyIds().concat(await hiddenIds(db,'report'))},
        category:{$in:['garbage','illegal dumping']},status:{$in:['verified','resolved']},'history.status':'verified'
      },{projection:{_id:0,category:1,status:1,createdAt:1}}).sort({createdAt:-1}).toArray():[]
    ]);
    // Report titles, notes and even approximate coordinates stay off named profiles.
    const activities=[...reports.map(r=>({type:'Issue',text:r.category+' · '+r.status,
      date:r.createdAt instanceof Date?new Date(+r.createdAt+19800000).toISOString().slice(0,10):undefined})),
      ...reviews.map(r=>({type:'Visitor review',area:places.get(r.resourceId),date:r.date,text:r.text})),
      ...contributions.map(r=>({type:'Contribution',...(String(person._id)===req.session.userId?{mine:true}:{}),...(req.canManageVisibility||String(person._id)===req.session.userId?{postId:'contribution:'+r._id}:{}),area:places.get(r.resourceId),date:r.date,text:r.caption,
        images:r.permission===true?(r.photos??[]).map(p=>'/api/contributions/'+r._id+'/photos/'+encodeURIComponent(p.name)):[]}))];
    const d=person.details;
    res.json({...card(person),activities,
      ...(d?.shareDetails?{bio:d.bio,interests:d.interests,joined:person.createdAt instanceof Date?person.createdAt.toISOString().slice(0,7):undefined}:{}),
      ...(d?.shareCover&&person.cover?{cover:person.cover}:{})});
  });
}
