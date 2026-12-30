import {legacyIds} from './genuine.js';
import {ObjectId} from 'mongodb';
import {rateLimit} from 'express-rate-limit';

// Fixed UTC minute/day windows. Bytes are a conservative cumulative ingress budget.
function limit(key,fallback){
  const n=Number(process.env['ECO_'+key]);
  return Number.isSafeInteger(n)&&n>0?n:fallback;
}
const defaults={requests:[3,15],messages:[20,300],reports:[5,30],contributions:[5,25],uploads:[10,40]};
const reject=(res,status,error)=>res.status(status).json({error});
export const fileLimit=Math.min(2097152,limit('FILE_BYTES',2097152));

export function safety(router,db,owner,role,check){
  const users=db.collection('users'),abuse=db.collection('privateAbuseReports'),audit=db.collection('safetyAudit');
  router.use((req,res,next)=>{
    // Conflict with account deletion before committing dependent records.
    req.personalWrite=(write,peers=[])=>db.client.withSession(session=>session.withTransaction(async()=>{
      const ids=[new ObjectId(req.session.userId),...peers];
      const guard=await users.updateMany({_id:{$in:ids},deleting:{$ne:true},suspended:{$ne:true}},
        {$inc:{writeRevision:1}},{session});
      if(guard.matchedCount!==ids.length)throw Error('Account unavailable');
      return write(session);
    }));
    req.charge=async(kind,count=1,bytes=0,session)=>{
      const id=new ObjectId(req.session.userId),now=Date.now(),conditions=[],fields={};
      const [burst,daily]=defaults[kind];
      const maxBytes=limit('STORAGE_BYTES',128*1024*1024);
      const used={$ifNull:['$usage.bytes',0]};
      conditions.push({$lte:[used,maxBytes-bytes]});
      fields['usage.bytes']={$add:[used,bytes]};
      for(const [unit,ms,max] of [['minute',60000,burst],['day',86400000,daily]]){
        const key='usage.'+kind+unit,window=Math.floor(now/ms);
        const previous={$cond:[{$eq:['$'+key+'.window',window]},'$'+key+'.count',0]};
        conditions.push({$lte:[previous,limit(kind.toUpperCase()+'_'+unit.toUpperCase(),max)-count]});
        fields[key]={window,count:{$add:[previous,count]}};
      }
      const result=await users.updateOne({_id:id,$expr:{$and:conditions}},[{$set:fields}],{session});
      if(result.matchedCount)return true;
      const user=await users.findOne({_id:id},{projection:{usage:1}});
      const day=user?.usage?.[kind+'day'];
      const storage=(user?.usage?.bytes||0)+bytes>maxBytes;
      const full=day?.window===Math.floor(now/86400000)&&day.count+count>limit(kind.toUpperCase()+'_DAY',daily);
      const period=full?86400000:60000;
      const seconds=Math.ceil((period-now%period)/1000);
      await users.updateOne({_id:id},{$set:{lastLimit:{kind,at:new Date(now)}},$inc:{limitHits:1}},{session});
      if(!storage)res.set('Retry-After',String(seconds));
      reject(res,429,storage?'Storage allowance reached. Contact the owner.':kind+' limit reached. Retry in '+seconds+' seconds.');
      return false;
    };
    next();
  });
  router.use('/safety',(req,res,next)=>owner(req)?next():reject(res,403,'Owner access required.'));
  router.get(['/safety','/safety/users'],async(req,res)=>{
    const directory=req.path.replace(/\/$/,'')==='/safety/users';
    if(directory&&!req.canManageVisibility)return reject(res,403,'Verified owner required.');
    res.set('Cache-Control','private, no-store');
    const since=new Date(Date.now()-7*86400000);
    const flags=await abuse.find({at:{$gte:since}},{projection:{reported:1,at:1}}).toArray();
    const rows=await users.find({},{projection:{...(directory?{email:1,username:1}:{}),name:1,'published.alias':1,suspended:1,deleting:1,lastLimit:1,limitHits:1,verifiedAt:1}}).toArray();
    const entries=rows.map(u=>({id:String(u._id),name:u.published?.alias||u.name||'',
      ...(directory?{email:u.email,username:u.username}:{}),role:role(String(u._id)),
      suspended:!!u.suspended,deleting:!!u.deleting,verified:!!u.verifiedAt,
      reports:flags.filter(f=>f.reported.equals(u._id)).length,
      limit:u.lastLimit?.at>=since?u.lastLimit:null}));
    res.json(directory?{total:entries.length,users:entries}:entries);
  });
  router.post('/safety/seen',async(req,res)=>{
    const at=new Date(req.body?.at);
    if(!Number.isFinite(+at)||at>new Date())return reject(res,400,'Invalid alert.');
    await users.updateOne({_id:new ObjectId(req.session.userId)},{$max:{safetySeen:at}});
    res.json({ok:true});
  });
  const attempts=rateLimit({windowMs:60000,limit:10,message:{error:'Retry in one minute.'}});
  router.post('/safety/:id',attempts,async(req,res)=>{
    const {action,password,confirmation,reason}=req.body??{},id=req.params.id;
    if(!/^[a-f0-9]{24}$/i.test(id)||role(id.toLowerCase())==='owner'||id.toLowerCase()===req.session.userId)
      return reject(res,403,'Protected account.');
    if(!['suspend','restore','revoke','delete'].includes(action)||typeof reason!=='string'||!reason.trim()||reason.length>240)
      return reject(res,400,'Select an action and give a reason (1–240 characters).');
    const actor=new ObjectId(req.session.userId),_id=new ObjectId(id);
    const target=await users.findOne({_id},{projection:{email:1,deleting:1}});
    if(!target)return reject(res,404,'Account unavailable.');
    if(target.deleting&&action!=='delete')return reject(res,409,'Deletion incomplete. Retry deletion.');
    if(action==='delete'){
      if(confirmation!=='DELETE '+id.slice(-6)||typeof password!=='string'||password.length>128||
        !await check(password,await users.findOne({_id:actor})))return reject(res,403,'Check your password and typed confirmation.');
    }
    const entry=await audit.insertOne({actor,target:_id,action,reason:reason.trim(),at:new Date(),complete:false});
    const changes={};
    if(action!=='revoke')changes.suspended=action!=='restore';
    if(action==='delete')changes.deleting=true;
    const changed=await users.updateOne({_id,...(action==='delete'?{}:{deleting:{$ne:true}})},
      {$inc:{sessionVersion:1},...(action==='revoke'?{}:{$set:changes})});
    if(!changed.matchedCount)return reject(res,409,'Account changed. Refresh and retry.');
    await db.collection('sessions').deleteMany({$or:[{'session.userId':String(_id)},{session:new RegExp('"userId":"'+_id+'"')}]});
    await db.collection('emailChallenges').deleteMany({_id:target.email});
    if(action==='delete'){
      for(const id of legacyIds()){
        if(await db.collection('citizenReports').findOne({_id:id,ownerId:_id},{projection:{_id:1}}))
          await db.collection('removedDemoReports').updateOne({_id:id},{$setOnInsert:{removed:true}},{upsert:true});
      }
      for(const name of ['citizenReports','contributions','natureReviews'])await db.collection(name).deleteMany({ownerId:_id});
      await db.collection('privateThreads').deleteMany({members:_id});
      await abuse.deleteMany({$or:[{reporter:_id},{reported:_id}]});
      await users.deleteOne({_id,deleting:true});
    }
    await audit.updateOne({_id:entry.insertedId},{$set:{complete:true}});
    res.json({ok:true});
  });
}
