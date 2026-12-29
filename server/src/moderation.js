import {hiddenIds} from './visibility.js';
import {ObjectId} from 'mongodb';

const categories=['garbage','illegal dumping'];
const statuses=['pending','verified','rejected','resolved'];
const excluded=(process.env.DEMO_REPORT_IDS||'').split(',').map(v=>v.trim()).filter(v=>ObjectId.isValid(v)).map(v=>new ObjectId(v));
const real={synthetic:{$ne:true},ownerId:{$type:'objectId'}};

export function moderation(router,reports,isAdmin,db){
  router.get('/reports/public',async(req,res)=>{
    // The feed can request the viewer’s own actions. Other authors stay anonymous.
    const mine=req.query.mine==='1';
    const rows=reports.find({...real,_id:{$nin:excluded.concat(await hiddenIds(db,'report'))},demo:{$ne:true},status:{$in:['verified','resolved']},
      category:{$in:categories},'history.status':'verified'},
      {projection:{category:1,status:1,location:1,...(mine||req.canManageVisibility?{title:1,ownerId:1}:{_id:0})}}).sort({createdAt:-1,_id:1});
    const cells=new Map();
    for await(const row of rows){
      const coords=row.location?.coordinates;
      if(!Array.isArray(coords) || coords.length!==2 || !coords.every(Number.isFinite))continue;
      const [lon,lat]=coords.map(v=>(Math.floor(v*20)+0.5)/20);
      const key=lat+','+lon;
      if(!cells.has(key))cells.set(key,{lat,lon,counts:{}});
      const {counts}=cells.get(key);
      const own=mine&&String(row.ownerId)===req.session.userId;
      if(req.canManageVisibility||own)(cells.get(key).targets??=[]).push({key:'report:'+row._id,title:row.title,...(own?{mine:true}:{})});
      const label=row.status+' · '+row.category;
      counts[label]=(counts[label]??0)+1;
    }
    res.json([...cells.values()]);
  });

  router.use('/admin',(req,res,next)=>{
    if(!req.session.userId)return res.status(401).json({error:'Log in first.'});
    if(!isAdmin(req))return res.status(403).json({error:'Administrator access required.'});
    next();
  });
  router.get('/admin/reports',async(req,res)=>{
    const {status,category}=req.query;
    if((status!==undefined&&!statuses.includes(status)) ||
       (category!==undefined&&!categories.includes(category)))
      return res.status(400).json({error:'Invalid filter.'});
    const filter={...real};
    if(status)filter.status=status;
    if(category)filter.category=category;
    res.json(await reports.find(filter,{projection:{ownerId:0}}).sort({createdAt:-1}).toArray());
  });
  router.post('/admin/reports/:id/review',async(req,res)=>{
    const {status,reason}=req.body??{};
    if(!ObjectId.isValid(req.params.id) || !['verified','rejected','resolved'].includes(status) ||
       typeof reason!=='string' || !reason.trim() || reason.length>400 ||
       Object.keys(req.body).some(k=>!['reason','status'].includes(k)))
      return res.status(400).json({error:'Choose a decision and give a reason (1–400 characters).'});
    const from=status==='resolved'?'verified':'pending';
    const event={from,status,reason:reason.trim(),at:new Date(),reviewerId:new ObjectId(req.session.userId)};
    // Match the expected state and write the audit entry in one atomic operation.
    const result=await reports.updateOne({...real,_id:new ObjectId(req.params.id),status:from},
      {$set:{status,reviewReason:event.reason},$push:{history:event}});
    if(!result.matchedCount)return res.status(409).json({error:'Report unavailable or already reviewed. Refresh the queue.'});
    res.json({status});
  });
}
