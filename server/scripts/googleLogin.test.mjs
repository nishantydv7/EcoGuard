import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import express from 'express';
import session from 'express-session';
import {OAuth2Client} from 'google-auth-library';
import {googleLogin} from '../src/googleLogin.js';

test('Google popup: signed credentials, session binding and account isolation',async t=>{
  const old=process.env.GOOGLE_CLIENT_ID;
  const id='fixture.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_ID=id;
  t.after(()=>{if(old===undefined)delete process.env.GOOGLE_CLIENT_ID;else process.env.GOOGLE_CLIENT_ID=old});
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const verifier=new OAuth2Client();
  verifier.getFederatedSignonCertsAsync=async()=>({certs:{fixture:publicKey.export({type:'spki',format:'pem'})}});
  const existing={email:'existing@gmail.com',verifiedAt:new Date()};
  const rows=[existing];
  const users={
    findOne:async query=>rows.find(row=>Object.entries(query).every(([k,v])=>row[k]===v)),
    insertOne:async row=>{
      if(rows.some(r=>r.email===row.email||r.googleSubject===row.googleSubject))throw Object.assign(Error(),{code:11000});
      rows.push(row);
    }
  };
  const app=express().use(express.json()).use(session({secret:'isolated-test-only',resave:false,saveUninitialized:false}));
  googleLogin(app,users,(req,res,user)=>req.session.regenerate(()=>res.json({ok:!!user.verifiedAt})),(req,res,next)=>next(),verifier);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/auth/google';
  const config=await fetch(url+'/config');
  assert.deepEqual(await config.json(),{clientId:id});
  const cookie=config.headers.get('set-cookie').split(';')[0];
  const now=Math.floor(Date.now()/1000);
  const payload={iss:'https://accounts.google.com',aud:id,sub:'12345',email:'Fixture@gmail.com',
    email_verified:true,nonce:config.headers.get('x-google-nonce'),iat:now,exp:now+300};
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  function token(changes){
    const input=encode({kid:'fixture',alg:'RS256'})+'.'+encode({...payload,...changes});
    return input+'.'+sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url');
  }
  const post=async(credential,extra={})=>(await fetch(url,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({credential,...extra})})).status;
  for(const changes of [{aud:'other'},{iss:'other'},{nonce:'wrong'},{exp:now-1},{email_verified:false},{sub:''},{azp:'other'}])
    assert.equal(await post(token(changes)),401);
  assert.equal(await post(token()+'xxxx'),401);
  assert.equal(await post(token(),{role:'owner'}),401);
  assert.equal(await post(token({email:'third@example.org'})),403);
  const collision=await fetch(url,{method:'POST',headers:{cookie,'Content-Type':'application/json'},
    body:JSON.stringify({credential:token({email:existing.email})})});
  assert.equal(collision.status,409);
  assert.deepEqual(await collision.json(),{error:'This email is already registered. Please sign in using your email and password.'});
  assert.equal(rows.length,1);
  assert.equal(await post(token()),200);
  assert.equal(rows[1].email,'fixture@gmail.com');
  assert.ok(rows[1].verifiedAt&&rows[1].published.slug&&!rows[1].role);
  assert.equal(await post(token()),401);
  const next=await fetch(url+'/config');
  payload.nonce=next.headers.get('x-google-nonce');
  const again=async changes=>(await fetch(url,{method:'POST',headers:{cookie:next.headers.get('set-cookie').split(';')[0],'Content-Type':'application/json'},body:JSON.stringify({credential:token(changes)})})).status;
  assert.equal(await again({sub:'different'}),409);
  assert.equal(await again({email:'changed@gmail.com'}),409);
  assert.equal(await again(),200);
  assert.equal(rows.length,2);
});
