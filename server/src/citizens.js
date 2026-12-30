import {googleLogin} from './googleLogin.js';
import {legacyIds} from './genuine.js';
import {visibility} from './visibility.js';
import {safety} from './safety.js';
import {messages} from "./messages.js";
import {verification} from './verification.js';
import {publicProfiles,publication} from './publicProfiles.js';
import {visitorReviews} from './visitorReviews.js';
import {summaryReview} from "./placeSummaries.js";
import {contributions,sanitizePhoto} from "./contributions.js";
import {moderation} from './moderation.js';
import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import {rateLimit} from 'express-rate-limit';
import validator from 'validator';
import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {ObjectId} from 'mongodb';

const derive = promisify(scrypt);
const hash = (password,salt)=>derive(password,salt,64,{N:131072,maxmem:192*1024*1024});
const unavailable = (_,res)=>res.status(503).json({error:'Accounts and reports are unavailable. Check MongoDB and session configuration.'});
const text = value=>typeof value==='string'?value.trim():'';

export function reportFields(body){
  const {category,latitude,longitude}=body;
  const title=text(body.title), description=text(body.description);
  if(Object.keys(body).some(k=>!['category','title','description','latitude','longitude'].includes(k)) ||
    !['garbage','illegal dumping'].includes(category) || !title || title.length>100 ||
    !description || description.length>600 || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude<28.4 || latitude>28.89 || longitude<76.83 || longitude>77.36) return null;
  return {category,title,description,location:{type:'Point',coordinates:[longitude,latitude]}};
}

export async function citizens({db,client},secret,adminId=process.env.ADMIN_USER_ID,generate,options){
  const router=express.Router();
  router.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    // Custom headers require a browser preflight across origins. No CORS is enabled.
    if(req.method==='POST' && (req.get('X-EcoGuard')!=='1' || !req.is('application/json') ||
      (req.get('Sec-Fetch-Site') && req.get('Sec-Fetch-Site')!=='same-origin')))
      return res.status(403).json({error:'Use the EcoGuard form.'});
    next();
  });
  if(!db || !secret || secret.length<32) return router.use(unavailable);
  const users=db.collection('users'), reports=db.collection('citizenReports');
  try {
    await db.collection('emailChallenges').createIndex({purgeAt:1},{expireAfterSeconds:0});
    await db.collection('emailChallenges').createIndex({challenge:1},{sparse:true,unique:true});
    await users.createIndex({email:1},{unique:true});
    await users.createIndex({googleSubject:1},{unique:true,sparse:true});
    await reports.createIndex({ownerId:1,createdAt:-1});
    await db.collection('sessions').createIndex({expires:1},{expireAfterSeconds:0});
  } catch { return router.use(unavailable); }

  router.ready=true;
  const secure=process.env.NODE_ENV==='production';
  const cookie={httpOnly:true,secure,sameSite:'lax',path:'/'};
  const smallBody=express.json({limit:"8kb"});
  router.use((req,res,next)=>/^\/(?:contributions|auth\/profile)\/?$/i.test(req.path)?next():smallBody(req,res,next));
  router.use(session({name:'eco.sid',secret,resave:false,saveUninitialized:false,
    store:MongoStore.create({client,dbName:db.databaseName,autoRemove:'disabled'}),
    cookie:{...cookie,maxAge:8*3600000}}));
  const throttle=rateLimit({windowMs:15*60000,limit:20,message:{error:'Too many attempts. Try later.'}});
  const moderators=new Set((options?.moderators??process.env.MODERATOR_USER_IDS??'').split(',').map(id=>id.trim()).filter(Boolean));
  const role=id=>id&&id===adminId?'owner':moderators.has(id)?'admin':'citizen';
  const owner=req=>role(req.session.userId)==='owner';
  const isAdmin=req=>owner(req)||role(req.session.userId)==='admin';
  // All feature routes, including downstream data routers, share this session gate.
  router.use(async(req,res,next)=>{
    const id=req.session.userId;
    if(id){
      const user=await users.findOne({_id:new ObjectId(id)},{projection:{verifiedAt:1,suspended:1,sessionVersion:1}});
      if(!user||(!owner(req)&&user.suspended)||(user.sessionVersion??0)!==(req.session.version??0)){
        delete req.session.userId;
        delete req.session.email;
      }else req.canManageVisibility=owner(req)&&!!user.verifiedAt;
    }
    if(/^\/auth\/(me|google|google\/config|login|register|verify-email|resend|logout)\/?$/i.test(req.path))return next();
    if(!req.session.userId)return res.status(401).json({error:'Please log in.'});
    next();
  });
  visibility(router,db);
  safety(router,db,owner,role,async(password,user)=>timingSafeEqual(await hash(password,user.salt),Buffer.from(user.passwordHash,'hex')));
  await messages(router,db,owner);
  router.get('/profile/counts',async(req,res)=>{
    const ownerId=new ObjectId(req.session.userId);
    const excluded=legacyIds();
    const [reports,contributions,reviews]=await Promise.all(['citizenReports','contributions','natureReviews'].map(name=>
      db.collection(name).countDocuments({ownerId,...(name==='citizenReports'?{_id:{$nin:excluded}}:{}),demo:{$ne:true},synthetic:{$ne:true},status:{$ne:'withdrawn'}})));
    res.json({reports,contributions,reviews});
  });
  publicProfiles(router,db);
  const projection={email:1,details:1,cover:1,createdAt:1,name:1,published:1,avatar:1,_id:0};
  const account=(req,user)=>user?{email:user.email,role:role(req.session.userId),
    ...(user.createdAt?{joined:user.createdAt}:{}),...(user.details?{details:user.details}:{}),...(user.cover?{cover:user.cover}:{}),
    ...(user.published?{community:{alias:user.published.alias,city:user.published.city,shareReports:!!user.published.shareReports,shareAvatar:!!user.published.avatar}}:{}),
    name:user.name??'',avatar:user.avatar??null}:{email:null,role:'citizen'};
  router.get('/auth/me',async(req,res)=>{
    const user=req.session.userId && await users.findOne({_id:new ObjectId(req.session.userId)},{projection});
    res.json(account(req,user));
  });
  router.post('/auth/profile',(req,res,next)=>{
    if(!req.session.userId)return res.status(401).json({error:'Please log in.'});
    next();
  },throttle,express.json({limit:'6mb',inflate:false}),async(req,res)=>{
    const body=req.body??{};
    const name=text(body.name);
    if((!name&&!(body.name===''&&(body.community===null||body.community?.alias===''))) || name.length>60 || /[\x00-\x1f\x7f]/.test(name) ||
       Object.keys(body).some(key=>!['name','photo','community','details','cover'].includes(key)))
      return res.status(400).json({error:'Use a display name of 1–60 characters.'});
    const update={$set:{name}};
    if(body.details?.shareDetails&&/@|https?:\/\/|www\.|\d{7,}/i.test([body.details.bio,body.details.interests].join(' ')))
      return res.status(400).json({error:'Remove contact details from your public bio and interests.'});
    const uploads=[body.photo,body.cover].filter(Boolean);
    if(uploads.length&&!await req.charge('uploads',uploads.length,Buffer.byteLength(JSON.stringify(uploads))))return;
    if(body.details!==undefined){
      const d=body.details;
      if(typeof d?.bio!=='string'||d.bio.length>240||typeof d.interests!=='string'||d.interests.length>120||
        !['','Delhi','Bengaluru'].includes(d.city)||typeof d.shareDetails!=='boolean'||typeof d.shareCover!=='boolean')
        return res.status(400).json({error:'Check your profile details.'});
      update.$set.details={bio:d.bio.trim(),interests:d.interests.trim(),city:d.city,shareDetails:d.shareDetails,shareCover:d.shareCover};
    }
    if(body.cover===null)update.$unset={cover:1};
    else if(['/pine.webp','/terracotta.webp'].includes(body.cover))update.$set.cover=body.cover;
    else if(body.cover!==undefined){
      try{update.$set.cover='data:image/jpeg;base64,'+(await sanitizePhoto(body.cover)).bytes.toString('base64')}
      catch{return res.status(400).json({error:'Choose a valid cover image up to 2 MB and 16 MP.'})}
    }
    if(body.photo===null)update.$unset={...update.$unset,avatar:1};
    else if(body.photo!==undefined){
      try{
        const photo=await sanitizePhoto(body.photo,true);
        update.$set.avatar='data:image/jpeg;base64,'+photo.bytes.toString('base64');
      }catch{return res.status(400).json({error:'Choose a valid JPG or PNG up to 2 MB and 16 megapixels.'})}
    }
    if(body.community===null){update.$unset={...update.$unset,published:1};update.$set.profileOptOut=true;}
    else if(body.community!==undefined){
      const current=await users.findOne({_id:new ObjectId(req.session.userId)},{projection});
      const profile=publication(body.community,current?.published,body.photo===undefined?current?.avatar:update.$set.avatar);
      if(!profile)return res.status(400).json({error:'Use a public name of up to 60 letters without contact details and a supported city.'});
      update.$set.published=profile;
      update.$set.profileOptOut=false;
    }else if(body.photo!==undefined){
      update.$unset={...update.$unset,'published.avatar':1};
    }
    const user=await users.findOneAndUpdate({_id:new ObjectId(req.session.userId)},update,
      {projection,returnDocument:'after',includeResultMetadata:false});
    if(!user)return res.status(401).json({error:'Please log in again.'});
    res.json(account(req,user));
  });
  async function signIn(req,res,user,status=200){
    if(user.suspended&&role(String(user._id))!=='owner')return res.status(403).json({error:'Account suspended.'});
    await promisify(req.session.regenerate.bind(req.session))();
    Object.assign(req.session,{version:user.sessionVersion??0,userId:user._id.toHexString(),email:user.email});
    await promisify(req.session.save.bind(req.session))();
    res.status(status).json(account(req,user));
  }
  googleLogin(router,users,signIn,throttle);
  const verify=verification(router,db,secret,signIn,options);
  router.post('/auth/register',verify.limit);
  router.post(['/auth/register','/auth/login'],throttle,async(req,res)=>{
    const body=req.body??{};
    const email=text(body.email).toLowerCase(), password=body.password;
    if(Object.keys(body).some(k=>!['email','password'].includes(k)) || !validator.isEmail(email) ||
       typeof password!=='string' || password.length<12 || password.length>128)
      return res.status(400).json({error:'Provide only a valid email and a 12–128 character password.'});
    const register=req.path==='/auth/register';
    const user=await users.findOne({email});
    const salt=user?.salt??randomBytes(16).toString('hex');
    const digest=await hash(password,salt);
    if(register){
      return verify.start(res,{_id:email,salt,passwordHash:digest.toString('hex')});
    }
    if(!user?.passwordHash || user.verified===false || !timingSafeEqual(digest,Buffer.from(user.passwordHash,'hex'))){
      return res.status(401).json({error:'Incorrect email or password.'});
    }
    return signIn(req,res,user);
  });
  router.post('/auth/logout',async(req,res)=>{
    await promisify(req.session.destroy.bind(req.session))();
    res.clearCookie('eco.sid',cookie).json({email:null});
  });
  summaryReview(router,db,owner,generate);
  contributions(router,db,isAdmin);
  visitorReviews(router,db,owner);
  moderation(router,reports,isAdmin,db);
  router.use('/reports',(req,res,next)=>{
    if(!req.session.userId)return res.status(401).json({error:'Log in to access reports.'});
    req.ownerId=new ObjectId(req.session.userId);
    next();
  });
  router.post('/reports',async(req,res)=>{
    const fields=reportFields(req.body??{});
    if(!fields)return res.status(400).json({error:'Check category, title, description and Delhi coordinates.'});
    if(!await req.charge('reports',1,Buffer.byteLength(JSON.stringify(fields))))return;
    const report={...fields,ownerId:req.ownerId,createdAt:new Date(),status:'pending'};
    const {insertedId}=await req.personalWrite(session=>reports.insertOne(report,{session}));
    res.status(201).json({id:insertedId,status:report.status});
  });
  // Only session-owned documents. Contribution photos live inside the same
  // document, so the post and all media disappear in one atomic operation.
  for(const [path,collection] of [['reports','citizenReports'],['contributions','contributions']]){
    router.post('/'+path+'/:id/delete',async(req,res)=>{
      if(!/^[a-f0-9]{24}$/.test(req.params.id)||req.body?.confirm!==true)
        return res.status(400).json({error:'Confirm deletion of this post.'});
      const result=await req.personalWrite(async session=>{
        const result=await db.collection(collection).deleteOne({
        _id:new ObjectId(req.params.id),ownerId:new ObjectId(req.session.userId),synthetic:{$ne:true}
        },{session});
        if(result.deletedCount&&collection==='citizenReports'&&legacyIds().some(id=>id.equals(req.params.id)))
          await db.collection('removedDemoReports').insertOne({_id:new ObjectId(req.params.id)},{session});
        return result;
      });
      if(!result.deletedCount)return res.status(404).json({error:'Post unavailable.'});
      res.json({deleted:true});
    });
  }
  router.post('/reports/:id/withdraw',async(req,res)=>{
    if(!/^[a-f0-9]{24}$/.test(req.params.id)||req.body?.confirm!==true)
      return res.status(400).json({error:'Confirm withdrawal of this report.'});
    const result=await reports.updateOne({_id:new ObjectId(req.params.id),ownerId:req.ownerId,
      synthetic:{$ne:true},demo:{$ne:true},status:{$in:['pending','verified','resolved','rejected']}},
      {$set:{status:'withdrawn',withdrawnAt:new Date()}});
    if(!result.modifiedCount)return res.status(404).json({error:'Report unavailable or already withdrawn.'});
    res.json({status:'withdrawn'});
  });
  router.get('/reports',async(req,res)=>{
    res.json(await reports.find({ownerId:req.ownerId},{projection:{ownerId:0,history:0}}).sort({createdAt:-1}).toArray());
  });
  router.use((error,req,res,next)=>{
    if(error.status===400 || error.status===413)return res.status(error.status).json({error:'Invalid request body.'});
    unavailable(req,res);
  });
  return router;
}
