import {demoMedia} from '../src/demoMedia.js';
import {pilotFixture} from './pilotFixture.mjs';
import {publicSummaries} from "../src/placeSummaries.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import {MongoClient} from 'mongodb';
import {citizens,reportFields} from '../src/citizens.js';
import {sanitizePhoto} from '../src/contributions.js';
import sharp from 'sharp';

const report={category:'garbage',title:'Overflowing bin',description:'Waste by the park',latitude:28.6,longitude:77.2};
async function api(t,storage,adminId,generate,options={}){
  const inbox=new Map();
  const app=express();
  app.use('/api',await citizens(storage,randomBytes(32).toString("hex"),adminId,generate,{deliver:async(email,code)=>inbox.set(email,code),...options}));
  const clips=demoMedia(storage.db);
  app.locals.prepareClip=clips.prepare;
  app.get("/api/demo-media/:id.mp4",clips);
  app.get("/api/resources/:id/summary",publicSummaries(storage.db));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const send=async(path,body,cookie='',status=200)=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      headers:{cookie,'Content-Type':'application/json','X-EcoGuard':'1'},
      method:body?'POST':'GET', body:JSON.stringify(body)
    });
    if(Array.isArray(status))assert.ok(status.includes(res.status),path);
    else assert.equal(res.status,status,path);
    return {status:res.status,cookie:res.headers.get('set-cookie')?.split(';')[0],data:res.headers.get('content-type')?.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer())};
  };
  const call=async(path,body,cookie,status)=>{
    if(path!=='auth/register'||status!==201)return send(path,body,cookie,status);
    const {data:{challenge}}=await send(path,body,cookie,202);
    return send('auth/verify-email',{challenge,code:inbox.get(body.email.toLowerCase())},'',201);
  };
  return Object.assign(call,{send,inbox});
}

test('report validation and server-owned fields',()=>{
  assert.deepEqual(reportFields(report).location.coordinates,[77.2,28.6]);
  for(const changes of [{status:'verified'},{ownerId:'x'},{category:'other'},{latitude:0},{longitude:null},{title:' '},{description:'x'.repeat(601)}])
    assert.equal(reportFields({...report,...changes}),null);
});
test('no database means no account or report access',async t=>{
  const call=await api(t,{});
  await call('auth/me',undefined,'',503);
  await call('auth/register',{},'',503);
  await call('reports',report,'',503);
});

test('real MongoDB registration, isolation, sessions and persistence',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=new MongoClient(process.env.TEST_MONGODB_URI,{serverSelectionTimeoutMS:3000});
  await client.connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const call=await api(t,{client,db});
  const credentials={email:'test@example.org',password:randomBytes(20).toString('hex')};
  for(const path of ['stations','air/live','water','resources','resources/sanjay/summary','analytics/air','analytics/weather','auth/community','reviews/asita','contributions/public/sanjay','reports/public']){
    await call(path,undefined,'',401);
  }
  await call('reports',report,'',401);
  await call('reports',undefined,'',401);
  await call('auth/register',{...credentials,role:'admin'},'',400);
  const a=await call('auth/register',credentials,'',201);
  assert.ok(a.cookie);
  const user=await db.collection('users').findOne({});
  assert.ok(user.passwordHash && user.salt && !JSON.stringify(user).includes(credentials.password));
  await call('auth/register',{...credentials,email:'TEST@example.org'},'',429);
  await db.collection('emailChallenges').deleteMany({});
  await call('auth/register',{...credentials,email:'TEST@example.org'},'',202);
  await call('reports',{...report,status:'verified'},a.cookie,400);
  const saved=await call('reports',report,a.cookie,201);
  assert.equal(saved.data.status,'pending');
  assert.equal(await db.collection('citizenReports').countDocuments({ownerId:user._id}),1);
  const b=await call('auth/register',{...credentials,email:'second@example.org'},'',201);
  assert.deepEqual((await call('reports?ownerId='+user._id,undefined,b.cookie)).data,[]);
  await call('auth/logout',{},a.cookie);
  await call('reports',undefined,a.cookie,401);
  await call('auth/login',{...credentials,password:'invalid-password'},'',401);
  const login=await call('auth/login',credentials);
  assert.equal((await call('reports',undefined,login.cookie)).data[0]._id,saved.data.id);
});

test('isolated moderation, persistence and public privacy',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=new MongoClient(process.env.TEST_MONGODB_URI);
  await client.connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const setup=await api(t,{db,client});
  const admin={email:'reviewer@example.org',password:randomBytes(20).toString('hex')};
  await setup('auth/register',admin,'',201);
  const reviewer=(await db.collection('users').findOne({email:admin.email}))._id;
  const call=await api(t,{db,client},reviewer.toHexString());
  const a=await call('auth/login',admin);
  assert.equal(a.data.role,'owner');
  const b=await call('auth/register',{...admin,email:'citizen@example.org'},'',201);
  const c=b.cookie;
  await call('admin/reports',undefined,'',401);
  await call('admin/reports',undefined,c,403);
  const first=(await call('reports',report,c,201)).data.id;
  const second=(await call('reports',{...report,category:'illegal dumping'},c,201)).data.id;
  const path='admin/reports/'+first+'/review';
  const decision={status:'verified',reason:'Private review'};
  const published=async()=> (await call('reports/public',undefined,c)).data;
  assert.deepEqual(await published(),[]);
  await call(path,decision,c,403);
  await call(path,{...decision,reason:''},a.cookie,400);
  await call(path,{...decision,status:'resolved'},a.cookie,409);
  assert.equal((await call('admin/reports?status=pending&category=garbage',undefined,a.cookie)).data.length,1);
  await call('admin/reports/'+second+'/review',{...decision,status:'rejected'},a.cookie);
  await call(path,decision,a.cookie);
  await call(path,decision,a.cookie,409);
  const self=(await call('reports',report,a.cookie,201)).data.id;
  await call('admin/reports/'+self+'/review',decision,a.cookie,409);
  await call('reports/'+self+'/delete',{confirm:true},a.cookie);
  const collection=db.collection('citizenReports');
  const verified=await collection.findOne({status:'verified'});
  const {_id,...copy}=verified;
  await collection.insertOne({...copy,synthetic:true});
  assert.deepEqual(await published(),[{lat:28.625,lon:77.225,counts:{'verified · garbage':1}}]);
  await call(path,{status:'resolved',reason:'Cleaned'},a.cookie);
  assert.deepEqual(await published(),[{lat:28.625,lon:77.225,counts:{'resolved · garbage':1}}]);
  const own=(await call('reports',undefined,c)).data.find(r=>r._id===first);
  assert.equal(own.reviewReason,'Cleaned');
  assert.equal(own.history,undefined);
  const saved=await collection.findOne({_id});
  assert.deepEqual(saved.history.map(h=>h.status),['verified','resolved']);
  assert(saved.history.every(h=>h.reviewerId.equals(reviewer)&&h.at instanceof Date));
});

import {reportAnalytics} from '../src/reportStats.js';
import {ObjectId} from 'mongodb';

test('analytics excludes demos and private fields before local calendar and grid grouping',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=new MongoClient(process.env.TEST_MONGODB_URI);
  await client.connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const base={ownerId:new ObjectId(),createdAt:new Date('2020-01-31T19:00:00Z'),status:'verified',
    category:'garbage',history:[{status:'verified'}],description:'private',location:{coordinates:[77.21,28.61]}};
  const docs=[{}, {status:'resolved'}, {}, {synthetic:true},{demo:true},{status:'pending'},{status:'rejected'},
    {history:[]},{createdAt:new Date('2020-01-31T18:29:59Z')}].map(extra=>({...base,...extra}));
  const {insertedIds}=await db.collection('citizenReports').insertMany(docs);
  const req={query:{from:'2020-02-01',to:'2020-02-01'}};
  const run=config=>reportAnalytics(db,config)(req,{json:v=>v});
  assert.equal((await run('')).available,false);
  assert.equal((await run(new ObjectId().toString())).available,false);
  const stats=await run(insertedIds[2].toString());
  await db.collection('citizenReports').deleteOne({_id:insertedIds[2]});
  await db.collection('removedDemoReports').insertOne({_id:insertedIds[2]});
  assert.deepEqual(await run(String(insertedIds[2])),stats);
  assert.deepEqual(stats,{available:true,...req.query,categories:[{_id:'garbage',count:2}],
    statuses:[{_id:'resolved',count:1},{_id:'verified',count:1}],
    areas:[{_id:{lat:28.625,lon:77.225},count:2}],weekly:[{_id:'2020-W05',count:2}],monthly:[{_id:'2020-02',count:2}]});
});

test('photo limits, generated filenames and JPEG decoding',async()=>{
  const jpeg=await sharp({create:{width:1200,height:40,channels:3,background:'green'}}).jpeg().toBuffer();
  const file={name:'activity.jpeg',bytes:jpeg.toString('base64')};
  const safe=await sanitizePhoto(file);
  assert.match(safe.name,/^[a-f0-9-]{36}\.jpg$/);
  assert.equal((await sharp(safe.bytes).metadata()).width,960);
  await assert.rejects(sanitizePhoto({...file,bytes:Buffer.alloc(2097153).toString('base64')}));
  await assert.rejects(sanitizePhoto({...file,bytes:jpeg.subarray(0,20).toString('base64')}));
  await assert.rejects(sanitizePhoto({...file,name:'x.svg'}));
});

test('isolated contributions: ownership, sanitization, moderation and publication',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const setup=await api(t,{db,client});
  const user={email:'reviewer@example.org',password:randomBytes(20).toString('hex')};
  await setup('auth/register',user,'',201);
  const reviewer=await db.collection('users').findOne({});
  const call=await api(t,{db,client},reviewer._id.toString());
  const admin=(await call('auth/login',user)).cookie;
  const owner=(await call('auth/register',{...user,email:'owner@example.org'},'',201)).cookie;
  const other=(await call('auth/register',{...user,email:'other@example.org'},'',201)).cookie;
  const bytes=(await sharp({create:{width:40,height:40,channels:3,background:'green'}}).withExif({IFD0:{Artist:'private'}}).png().toBuffer()).toString('base64');
  const photo={name:'test.png',bytes};
  const base={category:'Tree care',date:'2025-01-01',resourceId:'sanjay',title:'Private title',description:'My private notes',demo:false,permission:true,photos:[photo]};
  const path='contributions',queue='admin/contributions',gallery='contributions/public/sanjay';
  await call(path,base,'',401);
  await call(queue,undefined,owner,403);
  for(const invalid of [{status:'approved'},{ownerId:'spoof'},{permission:false},{resourceId:'fake'},{photos:[photo,photo,photo]},
    {photos:[{...photo,name:'../a.png'}]},{photos:[{...photo,name:'a.jpg'}]},{photos:[{name:'x.png',bytes:'YmFk'}]}])
    await call(path,{...base,...invalid},owner,400);
  const submit=async(cookie=owner,demo=false)=>(await call(path,{...base,demo},cookie,201)).data.id;
  const id=await submit();
  const mine=(await call(path,undefined,owner)).data[0];
  assert.equal(mine.status,'pending');
  assert.equal(mine.resourceId,'sanjay');
  assert.ok((await call(queue,undefined,admin)).data.some(post=>post._id===id&&post.status==='pending'));
  assert.deepEqual((await call(path,undefined,other)).data,[]);
  const img=path+'/'+id+'/photos/'+mine.photos[0].name;
  await call(img,undefined,'',401);
  await call(img,undefined,other,404);
  const meta=await sharp((await call(img,undefined,admin)).data).metadata();
  assert.equal(meta.format,'jpeg');assert.equal(meta.exif,undefined);
  const review=(id,status,cookie=admin,code=200)=>call(queue+'/'+id+'/review',{status,reason:'private',caption:'Community tree care'},cookie,code);
  await review(id,'approved',owner,403);
  await review(id,'removed',admin,409);
  await review(id,'approved');
  await review(id,'rejected',admin,409);
  await call(img,undefined,other);
  const visible=(await call(gallery,undefined,other)).data;
  assert.equal(visible.length,1);
  assert.deepEqual(Object.keys(visible[0]).sort(),['_id','author','caption','category','date','photos']);
  assert.deepEqual((await call('contributions/public/bhalswa',undefined,other)).data,[]);
  await call(path+'/'+id+'/withdraw',{},other,404);
  await review(id,'removed');
  await call(img,undefined,other,404);
  const demo=await submit(owner,true);
  await review(demo,'approved',admin,409);
  const approvedDemo=(await call(path,undefined,owner)).data.find(r=>r._id===demo);
  assert.equal(approvedDemo.status,'pending');
  assert.ok(!(await call(queue,undefined,admin)).data.some(item=>item._id===demo));
  const demoPhoto=path+'/'+demo+'/photos/'+approvedDemo.photos[0].name;
  await call(demoPhoto,undefined,other,404);
  const rejected=await submit();
  await review(rejected,'rejected');
  assert.deepEqual((await call(gallery,undefined,other)).data,[]);
  await call(path+'/'+demo+'/withdraw',{},owner);
  await call(demoPhoto,undefined,owner,404);
  await review(demo,'approved',admin,409);
  assert.equal((await db.collection('contributions').findOne({status:'withdrawn'})).photos.length,0);
  await review(await submit(admin),'approved',admin,409);
});

test('private AI drafts, administrator-only versioned approval and approved-only public cache',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const setup=await api(t,{db,client});
  const credentials={email:'summary@example.org',password:randomBytes(20).toString('hex')};
  await setup('auth/register',credentials,'',201);
  const reviewer=(await db.collection('users').findOne({email:credentials.email}))._id.toHexString();
  let calls=0,mode='ok';
  const call=await api(t,{db,client},reviewer,async e=>{
    calls++;
    assert.equal(e.id,'sanjay');
    assert.doesNotMatch(JSON.stringify(e),/private-input|example.org/);
    if(mode==='invalid')return '{}';
    if(mode!=='ok')throw Object.assign(Error('private-input'),{status:mode});
    return JSON.stringify(pilotFixture());
  });
  const admin=(await call('auth/login',credentials)).cookie;
  const user=(await call('auth/register',{...credentials,email:'user@example.org'},'',201)).cookie;
  const base='admin/place-summaries/sanjay',path='resources/sanjay/summary';
  for(const suffix of ['','/generate','/approve','/discard']){
    await call(base+suffix,suffix?{}:undefined,'',401);
    await call(base+suffix,suffix?{}:undefined,user,403);
  }
  await call('admin/place-summaries/unknown/generate',{},admin,422);
  await call(base+'/generate',{sources:['sl-study']},admin,422);
  await call(base+'/generate',{sources:['user-url']},admin,400);
  await db.collection('placeSummaries').insertOne({_id:'sanjay',draft:{version:'legacy-private'}});
  assert.equal(calls,0);
  const draft=(await call(base+'/generate',{input:'private-input'},admin)).data.draft;
  assert.equal((await call(base,undefined,admin)).data.draft.version,draft.version);
  assert.equal((await call(path,undefined,user)).data.approved,null);
  const checked=Object.values(pilotFixture()).flat().map(c=>c.chunkId);
  await call(base+'/generate',{},admin,409);
  await call(base+'/approve',{version:draft.version,checked:[]},admin,400);
  await call(base+'/approve',{version:'wrong',checked},admin,409);
  await call(base+'/approve',{version:draft.version,text:'client override'},admin,400);
  await call(base+'/approve',{version:draft.version,checked},admin);
  await call(base+'/approve',{version:draft.version,checked},admin,409);
  const approved=(await call(path,undefined,user)).data.approved;
  assert.ok(approved.reviewedAt);
  assert.equal(approved.passages,undefined);
  assert.equal((await db.collection('placeSummaries').findOne({_id:'sanjay'})).draft.version,'legacy-private');
  assert.deepEqual(approved.discover,draft.discover);
  assert.ok(!JSON.stringify(approved).includes(reviewer));
  assert.equal(calls,1);
  for(const [failure,status] of [['invalid',422],[429,429],[403,503],[500,503]]){
    mode=failure;
    const result=await call(base+'/generate',{},admin,status);
    assert.ok(!JSON.stringify(result.data).includes('private-input'));
  }
  mode='ok';
  const next=(await call(base+'/generate',{},admin)).data.draft;
  assert.deepEqual((await call(path,undefined,user)).data.approved,approved);
  await call(base+'/discard',{version:next.version},admin);
  assert.equal((await call(base,undefined,admin)).data.draft,null);
  assert.deepEqual((await call(path,undefined,user)).data.approved,approved);
});

test('private profile editing, avatar validation and cross-session persistence',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const call=await api(t,{client,db});
  const credentials={email:'owner@example.org',password:randomBytes(20).toString('hex')};
  const owner=(await call('auth/register',credentials,'',201)).cookie;
  const other=(await call('auth/register',{...credentials,email:'other@example.org'},'',201)).cookie;
  const path='auth/profile';
  await call(path,{name:'Visitor'},'',401);
  const photo={name:'avatar.png',bytes:(await sharp({create:{width:450,height:240,channels:3,background:'green'}})
    .png().withMetadata().toBuffer()).toString('base64')};
  for(const fields of [{name:' '},{name:'a'.repeat(61)},{email:'other@example.org'},{role:'admin'},{ownerId:'other'},
    {photo:{...photo,name:'avatar.jpg'}},{photo:{...photo,bytes:'AAAA'}},{photo:{...photo,bytes:'a'.repeat(2796208)}}])
    await call(path,{name:'Owner',...fields},owner,400);
  const saved=(await call(path,{name:'  Green Citizen ',photo},owner)).data;
  assert.deepEqual(Object.keys(saved).sort(),['avatar','community','email','joined','name','role']);
  assert.equal(saved.name,'Green Citizen');
  const meta=await sharp(Buffer.from(saved.avatar.split(',')[1],'base64')).metadata();
  assert.deepEqual([meta.format,meta.width,meta.height,meta.exif],['jpeg',160,160,undefined]);
  assert.equal((await call(path,{name:'Other'},other)).data.avatar,null);
  const second=await call('auth/login',credentials);
  assert.deepEqual(second.data,saved);
  assert.equal((await call(path,{name:'Updated'},owner)).data.avatar,saved.avatar);
  const bytes=(await sharp({create:{width:180,height:180,channels:3,background:'red'}}).png().toBuffer()).toString('base64');
  const replacement=(await call(path,{name:'Updated',photo:{...photo,bytes}},owner)).data;
  assert.notEqual(replacement.avatar,saved.avatar);
  assert.deepEqual((await call('auth/me',undefined,second.cookie)).data,replacement);
  await call(path,{name:'Updated',photo:null},second.cookie);
  assert.equal((await call('auth/me',undefined,owner)).data.avatar,null);
  await call('auth/logout',{},owner);
  await call(path,{name:'Expired'},owner,401);
  assert.equal((await call('auth/me',undefined,owner)).data.email,null);
});

test('nature reviews require independent moderation and never publish demos or owner data',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const setup=await api(t,{db,client});
  const admin={email:'nature@example.org',password:randomBytes(20).toString('hex')};
  await setup('auth/register',admin,'',201);
  const reviewer=await db.collection('users').findOne({email:admin.email});
  const call=await api(t,{db,client},reviewer._id.toHexString());
  const a=(await call('auth/login',admin)).cookie;
  const b=(await call('auth/register',{...admin,email:'visitor@example.org'},'',201)).cookie;
  const note={date:'2025-04-12',resourceId:'asita',text:'I enjoyed watching the grass sway.'};
  const body={...note,demo:false};
  await call('reviews',body,'',401);
  await call('admin/reviews',undefined,b,403);
  for(const patch of [{resourceId:'unknown'},{date:'2025-02-30'},{status:'approved'},{text:'28.61234, 77.25122'}])
    await call('reviews',{...body,...patch},b,400);
  for(const [cookie,fields] of [[b,body],[b,{...body,demo:true}],[a,body],[b,{...body,text:'Reject'}]])
    await call('reviews',fields,cookie,201);
  const visible=async()=> (await call('reviews/asita',undefined,b)).data;
  assert.deepEqual(await visible(),[]);
  const queue=(await call('admin/reviews',undefined,a)).data;
  assert.equal(queue.length,3);
  for(const item of queue){
    const path='admin/reviews/'+item._id;
    await call(path,{status:'approved'},b,403);
    await call(path,{status:item.text==='Reject'?'rejected':'approved'},a,item.own?409:200);
  }
  const [{author,...review}]=await visible();
  assert.deepEqual(review,note);
  assert.deepEqual(Object.keys(author).sort(),['avatar','city','name','slug']);
  assert.deepEqual((await call('reviews/sanjay',undefined,b)).data,[]);
  const genuine=queue.find(r=>!r.demo&&!r.own&&r.text===note.text);
  await call('admin/reviews/'+genuine._id,{status:'removed'},a);
  assert.deepEqual(await visible(),[]);
});

test('Explorer knowledge: scoped retrieval, cached generation and checked approval',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const {retrieveKnowledge,draftKnowledge,validateKnowledge}=await import('../src/knowledge.js');
  const {catalogue}=await import('../src/resources.js');
  for(const place of catalogue){
    const evidence=retrieveKnowledge(place.id);
    assert.ok(evidence.sources.length<=7&&evidence.sources.every(s=>s.place===place.id&&s.url.startsWith('https://')));
    assert.ok(evidence.passages.every(r=>evidence.sources.some(s=>s.id===r.sourceId)));
    assert.ok(!evidence.passages.some(r=>r.topic==='folklore'||r.sourceId.endsWith('/trees')||r.sourceId.endsWith('/sparrow')));
  }
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const records=db.collection('placeSummaries');
  const park=retrieveKnowledge('cubbon');
  const fixture={};
  for(const p of park.passages)fixture[p.topic]??={citation:p.id,text:p.text};
  assert.equal(await draftKnowledge(records,'cubbon',async prompt=>{
    assert.match(prompt,/Bengaluru/);
    assert.doesNotMatch(prompt,/Delhi/);
    return JSON.stringify(fixture);
  }),'pending approval');
  assert.equal(await draftKnowledge(records,'cubbon',()=>assert.fail('duplicate generation')),'cached draft');
  const e=retrieveKnowledge('sanjay');
  const result={};
  for(const p of e.passages)result[p.topic]??={citation:p.id,text:p.text};
  result.challenges.text='The January 2020 study suggested that sewage may have affected water chemistry.';
  assert.equal(validateKnowledge(e,JSON.stringify({...result,flora:result.fauna})),null);
  assert.equal(validateKnowledge(e,JSON.stringify({...result,flora:{...result.flora,text:'There were 9876 invented shoreline trees.'}})),null);
  let calls=0;
  const generate=async(prompt,schema,settings)=>{
    calls++;
    assert.ok(!prompt.includes('private-marker'));
    assert.ok(settings.maxOutputTokens<=1300);
    assert.ok(schema.properties.flora.properties.citation.enum.includes(result.flora.citation));
    return JSON.stringify(result);
  };
  await records.insertOne({_id:'sanjay',draft:{version:'private-marker'}});
  assert.equal(await draftKnowledge(records,'sanjay',generate),'pending approval');
  assert.equal(await draftKnowledge(records,'sanjay',generate),'cached draft');
  const setup=await api(t,{db,client});
  const creds={email:'review@example.org',password:randomBytes(20).toString('hex')};
  const citizen=(await setup('auth/register',creds,'',201)).cookie;
  const path='admin/place-summaries/sanjay/knowledge',pub='resources/sanjay/summary';
  await setup(path,undefined,'',401);
  await setup(path,undefined,citizen,403);
  const user=await db.collection('users').findOne({email:creds.email});
  const call=await api(t,{db,client},user._id.toHexString());
  const admin=(await call('auth/login',creds)).cookie;
  const parkPath='admin/place-summaries/cubbon/knowledge';
  await setup(parkPath,undefined,citizen,403);
  const guide=(await call(parkPath,undefined,admin)).data.draft;
  assert.equal(guide.claims.length,4);
  assert.equal((await call('resources/cubbon/summary',undefined,admin)).data.knowledge,null);
  await call(parkPath+'/approve',{version:guide.version,checked:[]},admin,400);
  const {draft}= (await call(path,undefined,admin)).data;
  assert.equal((await call(pub,undefined,admin)).data.knowledge,null);
  await call(path+'/approve',{version:draft.version,checked:[]},admin,400);
  const checked=draft.claims.map(c=>c.citation);
  await call(path+'/approve',{version:'old',checked},admin,409);
  await call(path+'/approve',{version:draft.version,checked},admin);
  const published=(await call(pub,undefined,admin)).data.knowledge;
  assert.deepEqual(published.claims,draft.claims);
  assert.equal(published.passages,undefined);
  assert.equal(await draftKnowledge(records,'sanjay',generate),'already approved');
  assert.equal(calls,1);
  assert.equal((await records.findOne({_id:'sanjay'})).draft.version,'private-marker');
});

test('public community requires consent, redacts private account data and follows moderation',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const call=await api(t,{client,db});
  const credentials={email:'private-member@example.org',password:randomBytes(20).toString('hex')};
  const owner=(await call('auth/register',credentials,'',201)).cookie;
  const { _id:ownerId }=await db.collection('users').findOne({email:credentials.email});
  const all=async()=> (await call('auth/community?city=all',undefined,owner)).data;
  const [basic]=await all();
  assert.deepEqual(basic,{name:'',city:'',avatar:null,slug:basic.slug});
  assert.ok(basic.slug&&basic.slug!==String(ownerId));
  const publicPath='auth/community/'+basic.slug;
  const example={ownerId,status:'verified',category:'garbage',title:'secret',createdAt:new Date(),history:[{status:'verified'}],location:{coordinates:[77,28]}};
  await db.collection('citizenReports').insertMany([{}, {demo:true},{synthetic:true},{status:'pending'},{status:'rejected'},{history:[]}].map(v=>({...example,...v})));
  const initial=(await call(publicPath,undefined,owner)).data;
  assert.equal(initial.activities.length,1);
  assert.equal(initial.activities[0].type,'Issue');
  assert.doesNotMatch(JSON.stringify(initial),/secret|email|ownerId|coordinates|history|private-member|password|_id/);
  const viewer=(await call('auth/register',{...credentials,email:'viewer@example.org'},'',201)).cookie;
  await call('auth/profile',{name:'Viewer',community:null},viewer);
  for(const flag of [{suspended:true},{verifiedAt:null},{demo:true}]){
    await db.collection('users').updateOne({_id:ownerId},{$set:flag});
    assert.deepEqual((await call('auth/community?city=all',undefined,viewer)).data,[]);
    await call(publicPath,undefined,viewer,404);
    await db.collection('users').updateOne({_id:ownerId},{$set:{verifiedAt:new Date(),suspended:false,demo:false}});
  }
  const base={ownerId,resourceId:'cubbon',date:'2025-04-17',status:'approved',demo:false};
  const variants=[base,{...base,demo:true},...['pending','rejected','removed'].map(status=>({...base,status}))];
  await db.collection('natureReviews').insertMany(variants.map((row,i)=>({...row,text:i?'secret':'Park walk'})));
  await db.collection('contributions').insertMany(variants.map((row,i)=>({...row,caption:i?'secret':'Tree care',title:'secret',description:'secret',photos:[{name:i?'secret':'tree.jpg'}],permission:true,category:'Tree care'})));
  const path='auth/community?city=Bengaluru';
  const alias={alias:'Green Neighbour',city:'Bengaluru',shareAvatar:false,shareReports:false};
  const publish=community=>({name:'secret',community});
  assert.deepEqual((await call(path,undefined,owner)).data,[]);
  await call('auth/profile',publish(alias),'',401);
  for(const extra of [{role:'admin'},{alias:credentials.email},{city:'Other'},{shareAvatar:'true'}])
    await call('auth/profile',publish({...alias,...extra}),owner,400);
  const photo={name:'private.png',bytes:(await sharp({create:{width:80,height:80,channels:3,background:'green'}}).png().toBuffer()).toString('base64')};
  await call('auth/profile',{...publish(alias),photo},owner);
  const [card]=(await call(path,undefined,owner)).data;
  assert.equal(card.name,alias.alias);
  assert.deepEqual(await all(),[card]);
  assert.equal(card.avatar,null);
  assert.deepEqual((await call('auth/community?city=Delhi',undefined,owner)).data,[]);
  const profile='auth/community/'+card.slug;
  const data=(await call(profile,undefined,owner)).data;
  assert.equal(data.activities.length,2);
  const feed=(await call('contributions/community?city=Bengaluru',undefined,owner)).data;
  assert.equal(feed.length,1);
  assert.deepEqual(feed[0].author,card);
  assert.doesNotMatch(JSON.stringify(feed),/secret|private-member|ownerId|email|history|coordinates/);
  assert.deepEqual((await call('contributions/community?city=Delhi',undefined,owner)).data,[]);
  assert.ok(data.activities.some(a=>a.images?.[0].endsWith('/tree.jpg')));
  for(const url of ['reviews/cubbon','contributions/public/cubbon']){
    const rows=(await call(url,undefined,owner)).data;
    assert.deepEqual(rows[0].author,card);
    assert.doesNotMatch(JSON.stringify([rows,data]),/secret|private-member|ownerId|email|password|history|coordinates|role/);
  }
  await call('auth/profile',publish({...alias,shareAvatar:true}),owner);
  assert.match((await call(profile,undefined,owner)).data.avatar,/^data:image\/jpeg/);
  await db.collection('natureReviews').updateMany({ownerId},{$set:{status:'removed'}});
  assert.equal((await call(profile,undefined,owner)).data.activities.length,1);
  await call('auth/profile',publish(null),owner);
  await call(profile,undefined,owner,404);
  assert.deepEqual(await all(),[]);
  assert.deepEqual((await call(path,undefined,owner)).data,[]);
  assert.equal((await call('contributions/public/cubbon',undefined,owner)).data[0].author,undefined);
});

test('fictional stories link only to their own city and never require a login',async()=>{
  const {demoPeople,examples}=await import('../../client/src/demoPeople.js');
  const {catalogue}=await import('../src/resources.js');
  assert.equal(new Set(examples.map(row=>row.author)).size,demoPeople.length);
  for(const row of examples){
    assert.ok(row.demo&&row.author.demo);
    if(row.resourceId)assert.equal(catalogue.find(p=>p.id===row.resourceId)?.city,row.author.city);
    assert.ok(Number.isFinite(Date.parse(row.date)));
  }
  assert.equal(new Set(examples.map(r=>r.resourceId).filter(Boolean)).size,20);
});

test('verification gate, resend, expiry, exhaustion, atomic use and legacy admin',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  let clock=Date.now();
  const {send,inbox}=await api(t,{client,db},undefined,undefined,{now:()=>clock});
  const email='otp@example.org',credentials={email,password:randomBytes(16).toString('hex')};
  const {data:{challenge},cookie}=await send('auth/register',credentials,'',202);
  assert.ok(!cookie && /^\d{6}$/.test(inbox.get(email)));
  assert.equal(await db.collection('users').countDocuments(),0);
  await send('auth/login',credentials,'',401);
  await send('auth/resend',{challenge},'',429);
  const verify=(code,status)=>send('auth/verify-email',{challenge,code},'',status);
  const wrong=inbox.get(email)==='000000'?'111111':'000000';
  for(let i=0;i<5;i++)await verify(wrong,400);
  await verify(inbox.get(email),400);
  clock+=61000;
  await send('auth/resend',{challenge},'',202);
  clock+=300000;
  await verify(inbox.get(email),400);
  for(let i=0;i<2;i++){clock+=61000;await send('auth/resend',{challenge},'',202)}
  clock+=61000;
  await send('auth/resend',{challenge},'',429);
  const races=await Promise.all([1,2].map(()=>verify(inbox.get(email),[201,400])));
  assert.deepEqual(races.map(r=>r.status).sort(),[201,400]);
  await verify(inbox.get(email),400);
  const users=db.collection('users'),user=await users.findOne({email});
  assert.ok(user.verifiedAt);
  await users.updateOne({email},{$unset:{verifiedAt:1}});
  const legacy=await api(t,{client,db},user._id.toString(),undefined,{now:()=>clock});
  const login=await legacy('auth/login',credentials);
  assert.equal(login.data.role,'owner');
  const start=await legacy('auth/verify-existing',{},login.cookie,202);
  const body={challenge:start.data.challenge,code:legacy.inbox.get(email)};
  await legacy('auth/verify-email',body,'',400);
  await legacy('auth/verify-email',body,login.cookie);
  assert.ok((await users.findOne({email})).verifiedAt);
  const limited={...credentials,email:'limit@example.org'};
  for(let i=0;i<6;i++){
    await send('auth/register',limited,'',i===5?429:202);
    clock+=61000;
  }
  const failed=await api(t,{client,db},undefined,undefined,{deliver:async()=>{throw Error()}});
  await failed('auth/register',{...credentials,email:'failed@example.org'},'',503);
  assert.equal(await users.countDocuments(),1);
  for(let i=0;i<15;i++)await failed('auth/resend',{},'',i===14?429:400);
});

test('Brevo fails closed and uses HTTPS with mocked transport',async()=>{
  const {sendBrevo}=await import('../src/verification.js');
  const env={BREVO_API_KEY:'placeholder',BREVO_SENDER_EMAIL:'sender@example.org'};
  await assert.rejects(sendBrevo('reader@example.org','',{},()=>assert.fail()));
  await sendBrevo('reader@example.org','',env,async(url,options)=>{
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    assert.equal(JSON.parse(options.body).sender.name,'EcoGuard');
    return {status:201};
  });
  await assert.rejects(sendBrevo('reader@example.org','',env,async()=>({status:403})));
});

test('private messages: consent, ownership, moderation notices and blocks',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const call=await api(t,{client,db});
  async function member(alias){
    const credentials={email:alias+'@example.org',password:randomBytes(20).toString('hex')};
    const {cookie}=await call('auth/register',credentials,'',201);
    await call('auth/profile',{name:alias,community:{alias,city:'Delhi',shareAvatar:false}},cookie);
    const user=await db.collection('users').findOne({email:credentials.email.toLowerCase()});
    return {credentials,cookie,id:user._id,slug:user.published.slug};
  }
  const a=await member('Asha'),b=await member('Ravi'),c=await member('Other');
  const admin=await api(t,{client,db},String(c.id));
  const owner=(await admin('auth/login',c.credentials)).cookie;
  const start='messages/request',body={slug:b.slug,text:'Hello'};
  const notices=async user=>(await call('notices',undefined,user.cookie)).data;
  await call('messages',undefined,'',401);
  assert.equal((await call('messages',undefined,b.cookie)).data.allow,true);
  await call('messages/preferences',{allow:false},b.cookie);
  await call(start,body,a.cookie,403);
  await call('messages/preferences',{allow:true},b.cookie);
  const {id}=(await call(start,body,a.cookie)).data;
  const path='messages/thread/'+id;
  const act=(user,action,status=200,text='hello')=>call(path,{action,text},user.cookie,status);
  const inbox=(await call('messages',undefined,b.cookie)).data;
  assert.equal(inbox.rows[0].preview,body.text);
  assert.equal(inbox.rows[0].incoming,true);
  assert.equal(inbox.rows[0].avatar,null);
  assert.deepEqual((await admin('messages',undefined,owner)).data.rows,[]);
  await act(a,'accept',403);
  await act(a,'send',403);
  await act(c,'open',404);
  await admin(path,{action:'open'},owner,404);
  assert.deepEqual((await notices(b))[0],{type:'Message request',thread:id,count:1,unread:true});
  assert.deepEqual(await notices(a),[]);
  assert.doesNotMatch(JSON.stringify((await act(b,'open')).data),/@example|password|ownerId/);
  assert.deepEqual(await notices(b),[]);
  await act(b,'accept');
  await act(a,'send',400,'   ');
  await act(a,'send',200,'<script>text</script>');
  const threads=db.collection('privateThreads'),key={_id:new ObjectId(id)};
  const original=(await threads.findOne(key)).entries;
  await threads.updateOne(key,{$set:{entries:Array(499).fill(original[0])}});
  await act(a,'send');
  const usage=()=>db.collection('users').find({},{projection:{usage:1}}).toArray();
  const before=await usage();
  await act(a,'send',409);
  assert.deepEqual(await usage(),before);
  assert.equal((await act(a,'open')).data.canSend,false);
  await threads.updateOne(key,{$set:{entries:original}});
  await act(b,'report');
  assert.equal(await db.collection('privateAbuseReports').countDocuments(),1);
  await act(b,'block');
  await act(a,'send',403);
  await act(b,'send',403);
  await act(a,'unblock');
  await act(a,'send',403);
  await act(b,'unblock');
  await act(b,'send');
  assert.equal((await notices(a))[0].count,1);
  await act(a,'open');
  const second=(await call(start,body,c.cookie)).data;
  await call('messages/thread/'+second.id,{action:'decline'},b.cookie);
  await call('messages/thread/'+second.id,{action:'send',text:'test'},c.cookie,403);
  // The preceding conversation may span a UTC minute boundary on remote test storage.
  await call(start,body,a.cookie,409);
  let limited=false;
  for(let i=0;i<6&&!limited;i++)limited=(await call(start,body,a.cookie,[409,429])).status===429;
  assert.equal(limited,true);
  await db.collection('users').updateOne({_id:c.id},{$unset:{verifiedAt:1}});
  await call('messages',undefined,c.cookie,403);
  const reason='Test decision';
  const reportId=(await call('reports',report,a.cookie,201)).data.id;
  await admin('admin/reports/'+reportId+'/review',{status:'verified',reason},owner);
  const {insertedId}=await db.collection('contributions').insertOne({ownerId:a.id,title:'Cleanup',demo:false,status:'pending',history:[]});
  await admin('admin/contributions/'+insertedId+'/review',{status:'rejected',reason},owner);
  const updates=await notices(a);
  assert.deepEqual(updates.map(n=>n.status),['verified','rejected']);
  assert.ok(!(await notices(b)).some(n=>n.status));
  await call('notices/read',updates[0],b.cookie);
  assert.ok((await notices(a))[0].unread);
  await call('notices/read',updates[0],a.cookie);
  assert.equal((await notices(a))[0].unread,false);
});

test('owner safety: strict roles, quotas, alerts, revocation and disposable deletion',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const seed=await api(t,{client,db});
  const accounts=[];
  for(const name of ['owner','mod','member']){
    const credentials={email:name+'@example.org',password:randomBytes(20).toString('hex')};
    await seed('auth/register',credentials,'',201);
    const user=await db.collection('users').findOne({email:credentials.email});
    accounts.push({credentials,id:String(user._id),_id:user._id});
  }
  const [a,b,c]=accounts;
  const call=await api(t,{client,db},a.id,undefined,{moderators:b.id});
  for(const [i,u] of accounts.entries()){
    const login=await call('auth/login',u.credentials);
    assert.equal(login.data.role,['owner','admin','citizen'][i]);
    u.cookie=login.cookie;
  }
  const reason='Isolated test',path='safety/'+c.id;
  for(const u of [b,c]){
    await call('safety',undefined,u.cookie,403);
    await call('safety/users',undefined,u.cookie,403);
    await call(path,{action:'suspend',reason},u.cookie,403);
  }
  await call('admin/reports',undefined,b.cookie);
  await call('admin/contributions',undefined,b.cookie);
  await call('admin/reviews',undefined,b.cookie,403);
  await call('safety/'+a.id,{action:'suspend',reason},a.cookie,403);
  const details={bio:'Trees',interests:'Wetlands',city:'Delhi',shareDetails:false,shareCover:false};
  const bytes=(await sharp({create:{width:480,height:160,channels:3,background:'green'}}).png().toBuffer()).toString('base64');
  const profile={name:'Private',details,cover:{name:'cover.png',bytes},community:{alias:'Birder',city:'Delhi',shareAvatar:false}};
  await call('auth/profile',profile,c.cookie);
  const slug=(await db.collection('users').findOne({_id:c._id})).published.slug;
  const view=async()=> (await call('auth/community/'+slug,undefined,b.cookie)).data;
  assert.equal((await view()).bio,undefined);
  assert.equal((await view()).cover,undefined);
  assert.ok((await call('auth/me',undefined,c.cookie)).data.cover.startsWith('data:image/jpeg'));
  delete profile.cover;
  details.shareCover=true;
  details.shareDetails=true;
  await call('auth/profile',profile,c.cookie);
  assert.equal((await view()).bio,'Trees');
  assert.ok((await view()).cover.startsWith('data:image/jpeg'));
  assert.equal((await view()).city,'Delhi');
  await db.collection('users').updateOne({_id:c._id},{$set:{'usage.bytes':134217728}});
  await call('auth/profile',{name:'Private',photo:{name:'a.png',bytes}},c.cookie,429);
  await db.collection('users').updateOne({_id:c._id},{$set:{'usage.bytes':0}});
  await call('auth/profile',{name:'Private',cover:{name:'a.png',bytes:'bad'}},c.cookie,400);
  await db.collection('users').updateOne({_id:c._id},{$set:{'usage.reportsday':{window:Math.floor(Date.now()/86400000),count:30}}});
  await call('reports',report,c.cookie,429);
  await db.collection('privateAbuseReports').insertOne({reported:c._id,reporter:b._id,at:new Date()});
  const alert=(await call('notices',undefined,a.cookie)).data[0];
  assert.equal(alert.count,2);
  await call('safety/seen',{at:alert.at},b.cookie,403);
  await call('safety/seen',{at:alert.at},a.cookie);
  assert.deepEqual((await call('notices',undefined,a.cookie)).data,[]);
  assert.deepEqual((await call('notices',undefined,b.cookie)).data,[]);
  await call('safety/users',undefined,'',401);
  const directory=(await call('safety/users',undefined,a.cookie)).data;
  assert.equal(directory.total,3);
  assert.equal(directory.users.find(row=>row.id===c.id).email,c.credentials.email);
  assert.doesNotMatch(JSON.stringify(directory),/password|salt|sessionVersion|avatar/);
  const list=(await call('safety',undefined,a.cookie)).data;
  assert.equal(list.find(u=>u.id===c.id).reports,1);
  assert.doesNotMatch(JSON.stringify(list),/password|email|@example/);
  await call(path,{action:'revoke',reason},a.cookie);
  await call('reports',undefined,c.cookie,401);
  c.cookie=(await call('auth/login',c.credentials)).cookie;
  await call(path,{action:'suspend',reason},a.cookie);
  await call('messages',undefined,c.cookie,401);
  await call('auth/login',c.credentials,'',403);
  await call(path,{action:'restore',reason},a.cookie);
  await call('reports',undefined,c.cookie,401);
  c.cookie=(await call('auth/login',c.credentials)).cookie;
  const removal={action:'delete',reason,password:a.credentials.password,confirmation:'DELETE '+c.id.slice(-6)};
  await call(path,{...removal,password:'wrong'},a.cookie,403);
  await call(path,{...removal,confirmation:''},a.cookie,403);
  await db.collection('privateThreads').insertOne({members:[b._id,c._id],pair:'fixture',entries:[]});
  for(const name of ['citizenReports','contributions','natureReviews'])await db.collection(name).insertOne({ownerId:c._id});
  await call(path,removal,a.cookie);
  await call('reports',undefined,c.cookie,401);
  for(const name of ['citizenReports','contributions','natureReviews','privateThreads','privateAbuseReports'])
    assert.equal(await db.collection(name).countDocuments(),0);
  assert.equal(await db.collection('users').countDocuments(),2);
  assert.equal(await db.collection('safetyAudit').countDocuments({complete:true}),4);
});

test('verified owner visibility: public surfaces, media, audit and restore',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const setup=await api(t,{db,client});
  const users=db.collection('users');
  const credentials=['owner','moderator','reader'].map(name=>({email:name+'@example.org',password:randomBytes(20).toString('hex')}));
  for(const data of credentials)await setup('auth/register',data,'',201);
  const [owner,admin,reader]=await Promise.all(credentials.map(({email})=>users.findOne({email})));
  const call=await api(t,{db,client},String(owner._id),undefined,{moderators:String(admin._id)});
  const [a,b,c]=await Promise.all(credentials.map(async data=>(await call('auth/login',data)).cookie));
  const get=async(path,cookie=c,status=200)=>(await call(path,undefined,cookie,status)).data;
  const path='owner/visibility',feed='community/posts';
  await get(feed+'?feed=1','',401);
  const demo=await get(feed+'?feed=1');
  assert.equal(demo.manage,false);
  assert.equal(demo.rows.filter(r=>r.postId).length,44);
  assert.equal((await get(feed,a)).manage,true);
  const picture=demo.rows.find(r=>r.type==='Issue'&&!r.video);
  const change=(key,hidden,cookie=a,status=200)=>call(path,{key,hidden},cookie,status);
  for(const cookie of ['',b,c]){
    await get(path,cookie,cookie?403:401);
    await change(picture.postId,true,cookie,cookie?403:401);
  }
  await users.updateOne({_id:owner._id},{$unset:{verifiedAt:1}});
  await change(picture.postId,true,a,403);
  await users.updateOne({_id:owner._id},{$set:{verifiedAt:owner.verifiedAt}});
  await change('demo:unknown',true,a,404);
  for(const row of demo.rows.filter(r=>r.video||r===picture)){
    const url=row.video?'demo-media/'+row.video+'.mp4':'community/images/'+row.postId+'/0';
    if(row.video)await db.collection('demoMedia').insertOne({_id:row.video,simulated:true,data:Buffer.from('fixture')});
    await get(feed+'?feed=1');
    assert.ok((await get(url)).length);
    await change(row.postId,true);
    await change(row.postId,true,a,409);
    await get(url,c,404);
    assert.ok(!JSON.stringify(await get(feed)).includes(row.postId));
    assert.equal((await get(path,a))[0].key,row.postId);
    await change(row.postId,false);
    assert.ok((await get(url)).length);
    const record=await db.collection('postVisibility').findOne({_id:row.postId});
    assert.deepEqual(record.audit.map(e=>e.hidden),[true,false]);
    assert.ok(record.audit.every(e=>e.by.equals(owner._id)&&e.at instanceof Date));
  }
  const ownerId=reader._id;
  await users.updateOne({_id:ownerId},{$set:{published:{slug:'fixture',alias:'Reader',city:'Delhi'}}});
  const {insertedId:id}=await db.collection('contributions').insertOne({ownerId,status:'approved',demo:false,
    resourceId:'sanjay',caption:'Test caption',permission:true,photos:[{name:'test.jpg',bytes:Buffer.from('fixture')}]});
  const photo='contributions/'+id+'/photos/test.jpg';
  const incident={...reportFields(report),ownerId,status:'verified',history:[{status:'verified'}],createdAt:new Date()};
  const {insertedIds}=await db.collection('citizenReports').insertMany([{...incident},{...incident}]);
  const key='report:'+insertedIds[0];
  assert.equal((await get('reports/public',a))[0].targets.length,2);
  for(const hidden of [true,false]){
    await change(key,hidden);
    await change('contribution:'+id,hidden);
    const cells=await get('reports/public');
    assert.equal(cells[0].targets,undefined);
    assert.equal(cells[0].counts['verified · garbage'],hidden?1:2);
    for(const route of ['contributions/community?city=Delhi','contributions/public/sanjay','auth/community/fixture'])
      assert.equal(JSON.stringify(await get(route,c)).includes('Test caption'),!hidden);
    await get(photo,c);
    const outsider=await setup('auth/login',credentials[1]);
    await setup(photo,undefined,outsider.cookie,hidden?404:200);
  }
  assert.deepEqual(await get(path,a),[]);
  assert.equal(await db.collection('citizenReports').countDocuments(),2);
  const reports='reports/public?mine=1',community='contributions/community?city=all';
  assert.equal((await get(reports,b))[0].targets,undefined);
  assert.equal((await get(reports,c))[0].targets.length,2);
  assert.equal((await get(community,c))[0].mine,true);
  assert.equal((await get(community,b))[0].mine,undefined);
  for(const url of ['reports/'+insertedIds[0]+'/delete','contributions/'+id+'/delete']){
    await call(url,{confirm:true},'',401);
    for(const cookie of [a,b])await call(url,{confirm:true,ownerId},cookie,404);
    await call(url,{confirm:false},c,400);
    await call(url,{confirm:true},c);
    await call(url,{confirm:true},c,404);
  }
  assert.equal(await db.collection('citizenReports').countDocuments(),1);
  assert.equal(await db.collection('contributions').countDocuments(),0);
  assert.equal((await get(reports,b))[0].counts['verified · garbage'],1);
  assert.deepEqual(await get(community,b),[]);
  assert.deepEqual(await get('contributions/public/sanjay',b),[]);
  assert.deepEqual((await get('auth/community/fixture',b)).activities,[]);
  for(const cookie of [a,b,c])await get(photo,cookie,404);
  assert.equal((await get(feed)).rows.filter(r=>r.postId).length,44);
});

test('own report withdrawal, combined feed and consented cover presets',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const call=await api(t,{db,client});
  const register=async email=>(await call('auth/register',{email,password:randomBytes(20).toString('hex')},'',201)).cookie;
  const a=await register('a@example.org'),b=await register('b@example.org');
  const community={city:'Delhi',alias:'Reader',shareAvatar:false};
  const details={city:'Delhi',bio:'',interests:'',shareDetails:false,shareCover:false};
  for(const cover of ['/pine.webp','/terracotta.webp']){
    await call('auth/profile',{name:'Reader',cover,community,details},a);
    assert.equal((await call('auth/me',undefined,a)).data.cover,cover);
    const person=(await call('auth/community?city=all',undefined,b)).data.find(p=>p.name==='Reader');
    const url='auth/community/'+person.slug;
    assert.equal((await call(url,undefined,b)).data.cover,undefined);
    await call('auth/profile',{name:'Reader',community,details:{...details,shareCover:true}},a);
    assert.equal((await call(url,undefined,b)).data.cover,cover);
  }
  await call('auth/profile',{name:'Reader',cover:'/unapproved.webp'},a,400);
  const {id}=(await call('reports',report,a,201)).data;
  const path='reports/'+id+'/withdraw',yes={confirm:true};
  await db.collection('citizenReports').updateOne({title:report.title},{$set:{status:'verified',history:[{status:'verified'}]}});
  await call(path,yes,'',401);
  await call(path,yes,b,404);
  await call(path,{},a,400);
  assert.equal((await call('reports/public',undefined,b)).data.length,1);
  await call(path,yes,a);
  await call(path,yes,a,404);
  assert.deepEqual((await call('reports/public',undefined,b)).data,[]);
  assert.equal((await call('reports',undefined,a)).data[0].status,'withdrawn');
  assert.equal((await call('profile/counts',undefined,a)).data.reports,0);
});

test('index failure leaves authentication unready',async()=>{
  const db={collection:()=>({createIndex:async()=>{throw Error('fixture')}})};
  const router=await citizens({db},randomBytes(32).toString('hex'));
  assert.ok(!router.ready);
});

test('deletion fences requests authorized before cleanup',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const {safety}=await import('../src/safety.js');
  const client=await new MongoClient(process.env.TEST_MONGODB_URI).connect();
  const db=client.db('eco_test_'+randomBytes(10).toString('hex'));
  t.after(async()=>{try{await db.dropDatabase()}finally{await client.close()}});
  const ownerId=new ObjectId(),users=db.collection('users'),posts=db.collection('contributions');
  await users.insertOne({_id:ownerId});
  const req={session:{userId:String(ownerId)}};
  let attach;
  safety({use:fn=>{attach??=fn},get(){},post(){}},db);
  attach(req,{},()=>{});
  const submit=()=>req.personalWrite(session=>posts.insertOne({ownerId},{session}));
  await users.updateOne({_id:ownerId},{$set:{deleting:true}});
  await assert.rejects(submit,/Account unavailable/);
  await users.deleteOne({_id:ownerId});
  await assert.rejects(submit,/Account unavailable/);
  assert.equal(await posts.countDocuments(),0);
});
