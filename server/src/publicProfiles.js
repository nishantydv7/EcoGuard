import {hiddenIds} from './visibility.js';
import {randomUUID} from 'node:crypto';
import {catalogue} from './resources.js';

const places=new Map(catalogue.map(p=>[p.id,p.name+' · '+p.city]));

// A separate alias is deliberate: a private display name can be derived from an email.
export function publication(value,current,avatar){
  if(!value||typeof value.alias!=='string'||!/^\p{L}[\p{L}\p{M} ’'-]{0,39}$/u.test(value.alias.trim())||
     !['','Delhi','Bengaluru'].includes(value.city)||typeof value.shareAvatar!=='boolean'||
     Object.keys(value).length!==3)return null;
  return {slug:current?.slug??randomUUID(),alias:value.alias.trim(),city:value.city,
    avatar:value.shareAvatar?avatar??null:null};
}

function card({published}){
  const {slug,alias,city,avatar}=published;
  return {slug,name:alias,city,avatar};
}

// Batch the lookup; never pass ownerId through even for anonymous authors.
export async function credit(db,items,viewer){
  if(!items.length)return [];
  const people=await db.collection('users').find({_id:{$in:items.map(row=>row.ownerId)},'published.slug':{$exists:true}},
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
    const {city}=req.query;
    if(!['Delhi','Bengaluru','','all'].includes(city))return res.status(400).json({error:'Choose a city.'});
    const people=await users.find({'published.city':city==='all'?{$in:['Delhi','Bengaluru']}:city,'published.slug':{$exists:true}},
      {projection:{published:1}}).sort({'published.alias':1}).limit(60).toArray();
    res.json(people.map(card));
  });
  router.get('/auth/community/:slug',async(req,res)=>{
    const person=await users.findOne({'published.slug':req.params.slug},{projection:{published:1,details:1,cover:1,createdAt:1}});
    if(!person)return res.status(404).json({error:'This profile is not public.'});
    const filter={ownerId:person._id,status:'approved',demo:false,synthetic:{$ne:true}};
    const [reviews,contributions]=await Promise.all([
      db.collection('natureReviews').find(filter,{projection:{_id:0,resourceId:1,date:1,text:1}}).sort({date:-1}).toArray(),
      db.collection('contributions').find({...filter,_id:{$nin:await hiddenIds(db,'contribution')}},{projection:{resourceId:1,date:1,category:1,caption:1,permission:1,'photos.name':1}}).sort({date:-1}).toArray()
    ]);
    const activities=[...reviews.map(r=>({type:'Visitor review',area:places.get(r.resourceId),date:r.date,text:r.text})),
      ...contributions.map(r=>({type:'Contribution',...(String(person._id)===req.session.userId?{mine:true}:{}),...(req.canManageVisibility||String(person._id)===req.session.userId?{postId:'contribution:'+r._id}:{}),area:places.get(r.resourceId),date:r.date,text:r.caption,
        images:r.permission===true?r.photos.map(p=>'/api/contributions/'+r._id+'/photos/'+encodeURIComponent(p.name)):[]}))];
    const d=person.details;
    res.json({...card(person),activities,
      ...(d?.shareDetails?{bio:d.bio,interests:d.interests,joined:person.createdAt instanceof Date?person.createdAt.toISOString().slice(0,7):undefined}:{}),
      ...(d?.shareCover&&person.cover?{cover:person.cover}:{})});
  });
}
