import {legacyIds} from './genuine.js';
import {ObjectId} from 'mongodb';

const projection={suspended:1,verifiedAt:1,allowRequests:1,'published.alias':1,'published.slug':1,'published.avatar':1};
const valid=user=>!!user?.verifiedAt&&!user.suspended;
const clean=value=>typeof value==='string' && value.trim() && value.length<=1000 && !/[\x00-\x08\x0b-\x1f\x7f]/.test(value);
const fail=(res,status,error)=>res.status(status).json({error});

export async function messages(router,db,owner){
  const users=db.collection('users'), threads=db.collection('privateThreads');
  await threads.createIndex({pair:1},{unique:true});
  await threads.createIndex({members:1,updated:-1});
  const other=(row,id)=>row.members.find(x=>!x.equals(id));
  const pair=(a,b)=>[String(a),String(b)].sort().join(':');
  const unread=(row,id)=>row.blocked.length?0:row.entries.filter(m=>!m.from.equals(id)&&!m.read).length;

  // The bell never needs message text or the moderator's identity.
  router.get('/notices',async(req,res)=>{
    const id=new ObjectId(req.session.userId);
    const user=await users.findOne({_id:id},{projection:{verifiedAt:1}});
    const items=[];
    for(const [collection,type] of [['citizenReports','Report'],['contributions','Contribution']]){
      const rows=db.collection(collection).find({...(type==='Report'?{_id:{$nin:legacyIds()}}:{}),ownerId:id,synthetic:{$ne:true},demo:{$ne:true},
        status:{$in:['approved','rejected','verified','resolved','removed']}},
        {projection:{title:1,status:1,seenStatus:1}});
      for await(const row of rows)items.push({type,id:String(row._id),title:row.title,status:row.status,unread:row.seenStatus!==row.status});
    }
    if(valid(user)){
      const rows=threads.find({members:id,blocked:[]},{projection:{'entries.text':0}});
      for await(const row of rows){
        const count=unread(row,id);
        if(count)items.push({type:row.state==='pending'?'Message request':'Messages',thread:String(row._id),count,unread:true});
      }
    }
    if(owner(req)){
      const {safetySeen}=await users.findOne({_id:id},{projection:{safetySeen:1}});
      const since=new Date(Math.max(Date.now()-7*86400000,+safetySeen||0));
      const at=new Date();
      const recent={$gt:since,$lte:at};
      const count=await users.countDocuments({'lastLimit.at':recent})+await db.collection('privateAbuseReports').countDocuments({at:recent});
      if(count)items.unshift({type:'Safety',count,at,unread:true});
    }
    res.json(items);
  });
  router.post('/notices/read',async(req,res)=>{
    const {type,id,status}=req.body??{};
    if(!['Report','Contribution'].includes(type)||!ObjectId.isValid(id)||typeof status!=='string')return fail(res,400,'Invalid update.');
    await db.collection(type==='Report'?'citizenReports':'contributions').updateOne(
      {_id:new ObjectId(id),ownerId:new ObjectId(req.session.userId),status},{$set:{seenStatus:status}});
    res.json({ok:true});
  });

  router.use('/messages',async(req,res,next)=>{
    req.me=await users.findOne({_id:new ObjectId(req.session.userId)},{projection});
    if(!valid(req.me))return fail(res,403,'Verify your email in My Profile to use messages.');
    next();
  });
  router.get('/messages',async(req,res)=>{
    const me=req.me, id=me._id;
    const rows=await threads.aggregate([
      {$match:{members:id}},{$sort:{updated:-1}},
      {$project:{members:1,state:1,blocked:1,updated:1,'entries.from':1,'entries.read':1,
        last:{$arrayElemAt:['$entries',-1]}}}
    ]).toArray();
    const peers=await users.find({_id:{$in:rows.map(row=>other(row,id))}},{projection:{'published.alias':1,'published.avatar':1}}).toArray();
    res.json({allow:!!me.allowRequests,alias:me.published?.alias,rows:rows.map(row=>({
      id:String(row._id),name:peers.find(p=>p._id.equals(other(row,id)))?.published?.alias||'Member',
      avatar:peers.find(p=>p._id.equals(other(row,id)))?.published?.avatar,
      preview:!row.blocked.length&&row.state!=='declined'?row.last?.text?.slice(0,120):undefined,
      incoming:row.members[1].equals(id),at:row.last?.at,
      state:row.state,blocked:row.blocked.some(x=>x.equals(id)),unread:unread(row,id),updated:row.updated
    }))});
  });
  router.post('/messages/preferences',async(req,res)=>{
    if(typeof req.body?.allow!=='boolean')return fail(res,400,'Choose a setting.');
    await users.updateOne({_id:req.me._id},{$set:{allowRequests:req.body.allow}});
    res.json({ok:true});
  });
  router.get('/messages/contact/:slug',async(req,res)=>{
    const peer=await users.findOne({'published.slug':req.params.slug},{projection});
    const me=req.me;
    if(!valid(peer)||!peer.allowRequests||!me.published||peer._id.equals(me._id))return res.json({});
    const existing=await threads.findOne({pair:pair(me._id,peer._id)},{projection:{state:1,blocked:1}});
    if(existing?.blocked.length||existing?.state==='declined')return res.json({});
    res.json({name:peer.published.alias||'Name not set',avatar:peer.published.avatar,thread:existing?String(existing._id):null});
  });
  router.post('/messages/request',async(req,res)=>{
    const {slug,text}=req.body??{}, me=req.me;
    if(typeof slug!=='string'||!clean(text))return fail(res,400,'Enter 1–1000 characters.');
    if(!await req.charge('requests',1,Buffer.byteLength(text)))return;
    const peer=await users.findOne({'published.slug':slug},{projection});
    if(!valid(peer)||!peer.allowRequests||!me.published||peer._id.equals(me._id))return fail(res,403,'Messaging unavailable.');
    const now=new Date();
    try{
      const result=await req.personalWrite(session=>threads.insertOne({pair:pair(me._id,peer._id),members:[me._id,peer._id],blocked:[],
        state:'pending',updated:now,entries:[{from:me._id,text:text.trim(),at:now,read:false}]},{session}),[peer._id]);
      res.json({id:String(result.insertedId)});
    }catch(error){
      if(error.code!==11000)throw error;
      fail(res,409,'Conversation already exists or is unavailable.');
    }
  });
  router.post('/messages/thread/:id',async(req,res)=>{
    const {action,text}=req.body??{}, id=req.me._id;
    const filter={_id:ObjectId.isValid(req.params.id)?new ObjectId(req.params.id):null,members:id};
    const row=await threads.findOne(filter);
    if(!row)return fail(res,404,'Conversation unavailable.');
    const peerId=other(row,id);
    const peer=await users.findOne({_id:peerId},{projection});
    const incoming=row.members[1].equals(id);
    const blocked=row.blocked.some(x=>x.equals(id));
    const available=!row.blocked.length&&valid(peer)&&row.state!=='declined';
    if(action==='open'){
      // Only acknowledge entries actually included in this snapshot.
      const positions={};
      row.entries.forEach((m,i)=>{if(!m.read&&!m.from.equals(id))positions['entries.'+i+'.read']=true});
      if(Object.keys(positions).length)await threads.updateOne(filter,{$set:positions});
      return res.json({name:peer?.published?.alias||'Member',avatar:peer?.published?.avatar,blocked,incoming,state:row.state,
        canRespond:available&&incoming&&row.state==='pending'&&!!req.me.allowRequests,
        full:row.entries.length>=500,canSend:available&&row.state==='accepted'&&row.entries.length<500,
        entries:row.entries.map(m=>({mine:m.from.equals(id),text:m.text,at:m.at}))});
    }
    if(action==='report'){
      const abusive=row.entries.filter(m=>m.from.equals(peerId));
      if(!abusive.length)return fail(res,400,'No incoming messages.');
      await req.personalWrite(session=>db.collection('privateAbuseReports').updateOne({_id:String(row._id)+':'+id},
        {$set:{thread:row._id,reporter:id,reported:peerId,at:new Date(),through:abusive.at(-1).at}},{upsert:true,session}),[peerId]);
      return res.json({ok:true});
    }
    let update;
    if(action==='block')update={$addToSet:{blocked:id}};
    else if(action==='unblock')update={$pull:{blocked:id}};
    else if(available&&incoming&&row.state==='pending'&&(action==='decline'||(action==='accept'&&req.me.allowRequests))){
      Object.assign(filter,{blocked:[],state:'pending'});
      update={$set:{state:action==='accept'?'accepted':'declined','entries.0.read':true,updated:new Date()}};
    }else if(available&&row.state==='accepted'&&action==='send'){
      if(!clean(text))return fail(res,400,'Enter 1–1000 characters.');
      if(row.entries.length>=500)return fail(res,409,'Conversation full (500 messages).');
      Object.assign(filter,{blocked:[],state:'accepted','entries.499':{$exists:false}});
      const at=new Date();
      update={$push:{entries:{from:id,text:text.trim(),at,read:false}},$set:{updated:at}};
    }else return fail(res,403,'Action unavailable.');
    const result=action==='send'?await req.personalWrite(async session=>{
      const saved=await threads.updateOne(filter,update,{session});
      if(saved.matchedCount&&!await req.charge('messages',1,Buffer.byteLength(text),session)){
        await session.abortTransaction();
        return null;
      }
      return saved;
    },[peerId]):await threads.updateOne(filter,update);
    if(!result)return;
    if(!result.matchedCount)return fail(res,409,'Conversation changed or reached its 500 message limit.');
    res.json({ok:true});
  });
}
