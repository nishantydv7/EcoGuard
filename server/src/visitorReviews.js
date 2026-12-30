import {credit} from './publicProfiles.js';
import {ObjectId} from 'mongodb';
import {rateLimit} from 'express-rate-limit';
import {resourceNames} from './resources.js';

export function visitorReviews(router,db,isAdmin){
  const reviews=db.collection('natureReviews');
  const limit=rateLimit({windowMs:15*60000,limit:10,message:{error:'Please try again later.'}});
  const signed=(req,res,next)=>req.session.userId?next():res.status(401).json({error:'Log in first.'});
  const admin=(req,res,next)=>isAdmin(req)?next():res.status(403).json({error:'Administrator required.'});
  const fields={resourceId:1,date:1,text:1};
  router.get('/reviews/:place',async(req,res)=>{
    if(!resourceNames.has(req.params.place))return res.status(404).json({error:'Unknown place.'});
    res.json(await credit(db,await reviews.find({resourceId:req.params.place,status:'approved',demo:false,synthetic:{$ne:true}},
      {projection:{...fields,ownerId:1,_id:0}}).sort({date:-1,_id:-1}).limit(30).toArray()));
  });
  router.post('/reviews',signed,limit,async(req,res)=>{
    const {resourceId,date,text,demo}=req.body??{};
    const day=new Date(typeof date==='string'?date+'T00:00:00Z':'');
    if(!resourceNames.has(resourceId)||typeof demo!=='boolean'||Object.keys(req.body).length!==4||
      !/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date||
      date>new Date(Date.now()+19800000).toISOString().slice(0,10)||
      typeof text!=='string'||!text.trim()||text.length>400||/@|https?:|www\.|\d{5}|\d+\.\d{3}/i.test(text))
      return res.status(400).json({error:'Check your visit date and note. Omit contact details, links and coordinates.'});
    await req.personalWrite(session=>reviews.insertOne({ownerId:new ObjectId(req.session.userId),resourceId,date,text:text.trim(),demo,
      status:'pending',createdAt:new Date()},{session}));
    res.status(201).json({status:'pending'});
  });
  router.get('/admin/reviews',signed,admin,async(req,res)=>{
    const rows=await reviews.find({demo:false,synthetic:{$ne:true},status:{$in:['pending','approved']}},{projection:{...fields,status:1,demo:1,ownerId:1}})
      .sort({createdAt:-1}).toArray();
    res.json(rows.map(({ownerId,...item})=>({...item,own:ownerId.toString()===req.session.userId,place:resourceNames.get(item.resourceId)})));
  });
  router.post('/admin/reviews/:id',signed,admin,async(req,res)=>{
    const status=req.body?.status;
    if(!/^[a-f0-9]{24}$/.test(req.params.id)||!['approved','rejected','removed'].includes(status))
      return res.status(400).json({error:'Invalid review decision.'});
    const result=await reviews.updateOne({demo:false,synthetic:{$ne:true},_id:new ObjectId(req.params.id),ownerId:{$ne:new ObjectId(req.session.userId)},
      status:status==='removed'?'approved':'pending'},{$set:{status,reviewedAt:new Date(),reviewerId:new ObjectId(req.session.userId)}});
    if(!result.modifiedCount)return res.status(409).json({error:'Own review or decision already changed.'});
    res.json({status});
  });
}
