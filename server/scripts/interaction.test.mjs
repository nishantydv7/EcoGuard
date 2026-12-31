import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {ObjectId} from 'mongodb';
import {login,createReadiness} from '../../client/src/login.js';
import {publicProfiles} from '../src/publicProfiles.js';
import {messages} from '../src/messages.js';

test('login waits out an idle service and sends credentials exactly once',async()=>{
  const calls=[];
  const send=async path=>{
    calls.push(path);
    if(calls.length===1)throw new TypeError('network');
    if(calls.length===2)return new Response('',{status:503});
    return Response.json(path.endsWith('health')?{status:'ok'}:{email:'fixture@example.invalid'});
  };
  const user=await login({},new AbortController().signal,()=>calls.push('ready'),send,createReadiness(send,async()=>{}));
  assert.ok(user.email);
  assert.deepEqual(calls,['/api/health','/api/health','/api/health','ready','/api/auth/login']);
});
test('offline readiness never posts; invalid credentials and lost responses are distinct',async()=>{
  let count=0;
  const offline=createReadiness(async()=>{
    count++;throw new Error();
  },async()=>{});
  await assert.rejects(login({},new AbortController().signal,()=>assert.fail(),assert.fail,offline),/offline/);
  assert.equal(count,12);
  for(const status of [401,502]){
    let posts=0;
    const send=async path=>{
      if(path.endsWith('health'))return Response.json({status:'ok'});
      posts++;
      return Response.json({error:'Incorrect email or password.'},{status});
    };
    await assert.rejects(login({},new AbortController().signal,()=>{},send,createReadiness(send)),status===401?/Incorrect email/:/temporarily unavailable/);
    assert.equal(posts,1);
  }
});
test('public banner opt-in and private chat actions use only authorized fixture records',async t=>{
  const id=new ObjectId(),peer=new ObjectId(),stranger=new ObjectId();
  const user={_id:id,verifiedAt:new Date(),published:{slug:'member',alias:'Member'},cover:'/pine.webp',details:{shareCover:false}};
  const row={_id:new ObjectId(),members:[id,peer],blocked:[],state:'accepted',entries:[{from:peer,text:'private fixture',at:new Date(),read:true}]};
  let abuse;
  const db={collection(name){
    if(name==='users')return {findOne:async q=>q._id?{_id:q._id,verifiedAt:new Date()}:user};
    if(name==='privateThreads')return {createIndex:async()=>{},findOne:async q=>row.members.some(x=>x.equals(q.members))?row:null,
      updateOne:async(q,u)=>{if(u.$addToSet)row.blocked.push(u.$addToSet.blocked);return {matchedCount:1}}};
    if(name==='privateAbuseReports')return {updateOne:async(q,u)=>{abuse=u.$set}};
    return {distinct:async()=>[],find:()=>({sort:()=>({toArray:async()=>[]})})};
  }};
  const app=express().use(express.json()).use((req,res,next)=>{
    req.session={userId:req.get('fixture')};req.personalWrite=fn=>fn();next();
  });
  publicProfiles(app,db);
  await messages(app,db,()=>false);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const profile=async()=> (await fetch(base+'/auth/community/member',{headers:{fixture:String(peer)}})).json();
  assert.equal((await profile()).cover,undefined);
  user.details.shareCover=true;
  assert.equal((await profile()).cover,user.cover);
  const action=(actor,action)=>fetch(base+'/messages/thread/'+row._id,{method:'POST',headers:{fixture:String(actor),'Content-Type':'application/json'},body:JSON.stringify({action})});
  assert.equal((await action(stranger,'open')).status,404);
  assert.equal((await action(id,'report')).status,200);
  assert.ok(abuse.reported.equals(peer)&&!JSON.stringify(abuse).includes('private fixture'));
  assert.equal((await action(id,'block')).status,200);
  assert.equal((await action(peer,'send')).status,403);
});

test('Home, account lookup and pending login share one wake-up; warm login skips probes',async()=>{
  let release,now=0,gets=0,posts=0;
  const cold=new Promise(resolve=>{release=resolve});
  const send=async(path,options)=>{
    if(path==='/api/health'){
      gets++;
      await cold;
      return Response.json({status:'ok'});
    }
    posts++;
    assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),{email:'fixture@example.invalid'});
    return Response.json({email:'fixture@example.invalid'});
  };
  const check=createReadiness(send,assert.fail,()=>now);
  const opening=check();
  assert.equal(check(),opening);
  const submit=()=>login({email:'fixture@example.invalid'},new AbortController().signal,()=>{},send,check);
  const first=submit();
  assert.equal(posts,0);
  release();
  await first;
  assert.deepEqual([gets,posts],[1,1]);
  await submit();
  assert.deepEqual([gets,posts],[1,2]);
  now+=31000;
  await check();
  assert.equal(gets,2);
});

test('slow wake continues once at 60 seconds; cancellation cannot post',async()=>{
  let now=0,posts=0;
  const check=createReadiness(async()=>{
    now=Math.min(60000,now+12000);
    return Response.json({status:now>=60000?'ok':'unavailable'});
  },async ms=>{now+=ms},()=>now);
  const controller=new AbortController();
  const send=async()=>{posts++;return Response.json({email:'fixture@example.invalid'})};
  const cancelled=login({},controller.signal,assert.fail,send,check);
  controller.abort();
  await Promise.all([assert.rejects(cancelled,{name:'AbortError'}),login({},new AbortController().signal,()=>{},send,check)]);
  assert.equal(posts,1);
  assert.ok(now>=60000&&now<=72000);
});
