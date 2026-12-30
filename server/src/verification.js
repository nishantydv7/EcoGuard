import {basicProfile} from './publicProfiles.js';
import {createHmac,randomInt,randomUUID} from 'node:crypto';
import {ObjectId} from 'mongodb';
import {rateLimit} from 'express-rate-limit';

export async function sendBrevo(email,code,env=process.env,post=fetch){
  const {BREVO_API_KEY:key,BREVO_SENDER_EMAIL:sender}=env;
  if(!key?.trim() || !sender?.trim())throw Error('Delivery unavailable');
  const note='Expires in five minutes. Never share this code. If you did not request it, ignore this email.';
  const response=await post('https://api.brevo.com/v3/smtp/email',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'api-key':key,'Content-Type':'application/json'},
    body:JSON.stringify({sender:{email:sender,name:'EcoGuard'},to:[{email}],subject:'Verify your EcoGuard email',
      textContent:'Your EcoGuard verification code: '+code+'. '+note,
      htmlContent:'<div style="font:16px sans-serif;background:#edf9f4;color:#12372d;padding:32px"><b>EcoGuard</b><h2>Verify your email</h2><p>Your verification code is</p><strong style="font-size:30px;letter-spacing:6px">'+code+'</strong><p>'+note+'</p></div>'})
  });
  if(response.status!==201)throw Error('Delivery unavailable');
}

export function verification(router,db,secret,signIn,{deliver=sendBrevo,now=Date.now}={}){
  const pending=db.collection('emailChallenges'),users=db.collection('users');
  const limit=rateLimit({windowMs:3600000,limit:15,message:{error:'Too many email requests. Try later.'}});
  const attempts=rateLimit({windowMs:900000,limit:40,message:{error:'Too many attempts. Try later.'}});
  const hash=(nonce,code)=>createHmac('sha256',secret).update('email-verification:'+nonce+':'+code).digest('hex');
  const invalid=res=>res.status(400).json({error:'Invalid, expired or exhausted code. Check your email or request a new code.'});
  const slow=res=>res.status(429).json({error:'Please wait a minute between codes. Limit: three resends and five emails per hour.'});

  async function send(res,identity,previous){
    const {_id}=identity, time=now();
    const old=previous??await pending.findOne({_id});
    const fresh=!old || old.resetAt<=time;
    if(old?.nextSend>time || (!fresh && old.sends>=5) || (previous && previous.resends>=3))return slow(res);
    const nonce=randomUUID(),challenge=previous?.challenge??randomUUID();
    const code=String(randomInt(1000000)).padStart(6,'0');
    const record={...identity,challenge,nonce,attempts:5,resends:previous?previous.resends+1:0,
      sends:fresh?1:old.sends+1,resetAt:fresh?time+3600000:old.resetAt,
      expiresAt:time+300000,nextSend:time+60000,purgeAt:new Date(time+3600000)};
    // Reserve before delivery. A resend racing consumption must not resurrect credentials.
    try{
      if(!old)await pending.insertOne(record);
      else if(!(await pending.replaceOne({_id,nonce:old.nonce},record)).matchedCount)return slow(res);
    }catch(e){if(e.code===11000)return slow(res);throw e}
    try{await deliver(_id,code)}
    catch{
      await pending.updateOne({_id,nonce},{$unset:{passwordHash:1,salt:1,challenge:1}});
      return res.status(503).json({error:'Could not send verification email. Please start again in a minute.'});
    }
    await pending.updateOne({_id,nonce},{$set:{digest:hash(nonce,code)}});
    res.status(202).json({challenge});
  }

  router.get('/auth/verification',async(req,res)=>{
    if(!req.session.userId)return res.sendStatus(401);
    const user=await users.findOne({_id:new ObjectId(req.session.userId)},{projection:{verifiedAt:1}});
    res.json({legacy:!!user&&!user.verifiedAt});
  });
  router.post('/auth/verify-existing',limit,async(req,res)=>{
    const owner=req.session.userId;
    const user=owner && await users.findOne({_id:new ObjectId(owner),verifiedAt:{$exists:false}});
    if(!user)return res.status(403).json({error:'Sign in to an eligible existing account.'});
    return send(res,{_id:user.email,owner});
  });
  async function lookup(req){
    const challenge=req.body?.challenge;
    if(typeof challenge!=='string'||challenge.length!==36)return;
    const row=await pending.findOne({challenge,digest:{$exists:true},purgeAt:{$gt:new Date(now())}});
    if(row && (!row.owner || row.owner===req.session.userId))return row;
  }
  router.post('/auth/resend',limit,async(req,res)=>{
    const row=await lookup(req);
    if(!row)return invalid(res);
    const {_id,owner,salt,passwordHash}=row;
    return send(res,owner?{_id,owner}:{_id,salt,passwordHash},row);
  });
  router.post('/auth/verify-email',attempts,async(req,res)=>{
    const code=req.body?.code;
    if(typeof code!=='string'||!/^\d{6}$/.test(code)||Object.keys(req.body).length!==2)return invalid(res);
    const row=await lookup(req);
    if(!row)return invalid(res);
    const {_id:email,nonce,owner,salt,passwordHash}=row;
    const match={_id:email,nonce,attempts:{$gt:0},expiresAt:{$gt:now()}};
    const digest=hash(nonce,code);
    const result=await pending.updateOne({...match,digest},{$set:{nonce:randomUUID()},
      $unset:{challenge:1,digest:1,passwordHash:1,salt:1}});
    if(!result.modifiedCount){
      await pending.updateOne({...match,digest:{$ne:digest}},{$inc:{attempts:-1}});
      return invalid(res);
    }
    const verifiedAt=new Date(now());
    if(owner){
      await users.updateOne({_id:new ObjectId(owner),email},{$set:{verifiedAt}});
      return res.json({verified:true});
    }
    const user={email,salt,passwordHash,createdAt:verifiedAt,verifiedAt,allowRequests:true,published:basicProfile()};
    try{await users.insertOne(user)}
    catch(e){if(e.code===11000)return res.status(409).json({error:'Email already registered.'});throw e}
    return signIn(req,res,user,201);
  });
  return {limit,start:send};
}
