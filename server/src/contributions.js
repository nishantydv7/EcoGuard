import {hiddenIds} from './visibility.js';
import {credit} from './publicProfiles.js';
import express from 'express';
import {rateLimit} from 'express-rate-limit';
import {fileLimit} from './safety.js';
import {ObjectId} from 'mongodb';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {catalogue,resourceNames} from './resources.js';

const categories=['Litter cleanup','Tree care','Awareness','Responsible visit','Other'];
const validId=id=>/^[a-f0-9]{24}$/.test(id);
const short=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
const fail=(res,status,error)=>res.status(status).json({error});
const missing=res=>fail(res,404,'Contribution unavailable.');
function signed(req,res,next){
  if(!req.session.userId)return fail(res,401,'Please log in.');
  req.owner=new ObjectId(req.session.userId);
  next();
}

export async function sanitizePhoto(file,avatar=false){
  const match=typeof file?.name==='string'&&/^[^/\\\0]{1,150}\.(jpe?g|png)$/i.exec(file.name);
  if(!match||file.name.includes('..')||typeof file.bytes!=='string'||file.bytes.length>2796204)throw Error();
  const input=Buffer.from(file.bytes,'base64');
  if(input.length>fileLimit||input.toString('base64')!==file.bytes)throw Error();
  const format=match[1].toLowerCase()==='png'?'png':'jpeg';
  const signature=Buffer.from(format==='png'?'89504e470d0a1a0a':'ffd8ff','hex');
  if(!input.subarray(0,signature.length).equals(signature))throw Error();
  const image=sharp(input,{limitInputPixels:16000000,failOn:'warning'});
  const info=await image.metadata();
  if(info.format!==format||info.pages>1)throw Error();
  // Re-encode pixels only: no original filename, EXIF, GPS or embedded payload.
  const size=avatar?{width:160,height:160,fit:'cover'}:{width:960,height:960,fit:'inside',withoutEnlargement:true};
  const bytes=await image.rotate().resize(size)
    .flatten({background:'#fff'}).jpeg({quality:80}).toBuffer();
  return {name:randomUUID()+'.jpg',bytes};
}

export function contributions(router,db,isAdmin){
  const rows=db.collection('contributions');
  const admin=(req,res,next)=>isAdmin(req)?next():fail(res,403,'Administrator required.');
  const publicFilter=async()=>({status:'approved',demo:false,synthetic:{$ne:true},_id:{$nin:await hiddenIds(db,'contribution')}});
  const projection={'photos.bytes':0,ownerId:0,'history.by':0};
  const quota=rateLimit({windowMs:15*60000,limit:12,message:{error:'Please try again later.'}});
  router.post('/contributions',signed,quota,express.json({limit:'6mb',inflate:false}),async(req,res)=>{
    const body=req.body??{};
    const {resourceId,category,title,description,date,demo,photos=[],permission}=body;
    const day=new Date(typeof date==='string'?date+'T00:00:00Z':'');
    if(Object.keys(body).some(k=>!['resourceId','category','title','description','date','demo','photos','permission'].includes(k))||
      !resourceNames.has(resourceId)||!categories.includes(category)||!short(title,80)||!short(description,400)||
      !Number.isFinite(+day)||day.toISOString().slice(0,10)!==date||date>new Date(Date.now()+19800000).toISOString().slice(0,10)||
      typeof demo!=='boolean'||!Array.isArray(photos)||photos.length>2||(photos.length&&permission!==true))
      return fail(res,400,'Check the place, activity, date and photo permission.');
    if(photos.length&&!await req.charge('uploads',photos.length,Buffer.byteLength(JSON.stringify(photos))))return;
    const safe=[];
    try{for(const photo of photos)safe.push(await sanitizePhoto(photo))}
    catch{return fail(res,400,'Use valid JPG or PNG photos up to 2 MB and 16 megapixels each.')}
    if(!await req.charge('contributions',1,Buffer.byteLength(title+description)))return;
    const {insertedId}=await req.personalWrite(session=>rows.insertOne({resourceId,ownerId:req.owner,category,date,demo,title:title.trim(),
      description:description.trim(),photos:safe,permission:safe.length>0,status:'pending',createdAt:new Date(),history:[]},{session}));
    res.status(201).json({id:insertedId,status:'pending'});
  });
  router.get('/contributions/community',async(req,res)=>{
    const places=catalogue.filter(p=>req.query.city==='all'||p.city===req.query.city);
    if(!places.length)return fail(res,400,'Choose a supported city.');
    const items=await rows.find({...await publicFilter(),resourceId:{$in:places.map(p=>p.id)}},
      {projection:{ownerId:1,resourceId:1,category:1,date:1,caption:1,permission:1,'photos.name':1}})
      .sort({date:-1,_id:1}).limit(60).toArray();
    res.json(await credit(db,items.map(({photos,permission,...item})=>({...item,
      city:places.find(p=>p.id===item.resourceId)?.city,area:resourceNames.get(item.resourceId),status:'approved',demo:false,
      images:permission?photos.map(p=>'/api/contributions/'+item._id+'/photos/'+p.name):[]})),req.session.userId));
  });
  router.get('/contributions/public/:resource',async(req,res)=>{
    if(!resourceNames.has(req.params.resource))return missing(res);
    res.json(await credit(db,await rows.find({...await publicFilter(),resourceId:req.params.resource},
      {projection:{ownerId:1,category:1,date:1,caption:1,'photos.name':1}}).sort({createdAt:-1}).limit(30).toArray(),req.session.userId));
  });
  router.get('/contributions/:id/photos/:name',async(req,res)=>{
    if(!validId(req.params.id))return missing(res);
    const filter={_id:new ObjectId(req.params.id)};
    if(!isAdmin(req))filter.$or=req.session.userId?[await publicFilter(),{ownerId:new ObjectId(req.session.userId)}]:[await publicFilter()];
    const row=await rows.findOne(filter,{projection:{photos:1}});
    const photo=row?.photos.find(p=>p.name===req.params.name);
    if(!photo)return missing(res);
    res.set({'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}).type('jpeg').send(Buffer.from(photo.bytes.buffer));
  });
  function list(own){
    return async(req,res)=>{
      const items=await rows.find(own?{ownerId:req.owner}:{demo:false,synthetic:{$ne:true}},{projection}).sort({createdAt:-1}).toArray();
      res.json(items.map(item=>({...item,place:resourceNames.get(item.resourceId)})));
    };
  }
  router.get('/contributions',signed,list(true));
  router.get('/admin/contributions',signed,admin,list(false));
  router.post('/contributions/:id/withdraw',signed,async(req,res)=>{
    if(!validId(req.params.id))return missing(res);
    const result=await rows.updateOne({_id:new ObjectId(req.params.id),ownerId:req.owner,status:{$ne:'withdrawn'}},
      {$set:{status:'withdrawn',photos:[]},$unset:{title:1,description:1,caption:1},
       $push:{history:{status:'withdrawn',by:req.owner,at:new Date()}}});
    if(!result.modifiedCount)return missing(res);
    res.json({status:'withdrawn'});
  });
  router.post('/admin/contributions/:id/review',signed,admin,async(req,res)=>{
    const {status,reason,caption}=req.body??{};
    if(!validId(req.params.id)||!['approved','rejected','removed'].includes(status)||!short(reason,240)||
       (status==='approved'&&(!short(caption,250)||/[@]|https?:|\d{5}|\d+\.\d{3}/i.test(caption))))
      return fail(res,400,'Add a reason and, for approval, a public caption without personal details.');
    const decision={by:req.owner,at:new Date(),status,reason:reason.trim()};
    const result=await rows.updateOne({_id:new ObjectId(req.params.id),ownerId:{$ne:req.owner},demo:false,synthetic:{$ne:true},
      status:status==='removed'?'approved':'pending'},
      {$set:status==='approved'?{status,caption:caption.trim()}:{status,photos:[]},$push:{history:decision}});
    if(!result.modifiedCount)return fail(res,409,'Cannot review your own submission or change this status.');
    res.json({status});
  });
}
