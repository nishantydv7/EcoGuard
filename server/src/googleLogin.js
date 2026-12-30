import {rateLimit} from 'express-rate-limit';
import {OAuth2Client} from 'google-auth-library';
import {randomBytes} from 'node:crypto';
import validator from 'validator';
import {basicProfile} from './publicProfiles.js';

const client=new OAuth2Client();
const conflict=res=>res.status(409).json({error:'Google sign-in cannot be used for this account. Use your original sign-in method.'});
const invalid=res=>res.status(401).json({error:'Google sign-in expired or could not be verified. Reload and try again.'});

export function googleLogin(router,users,signIn,throttle,verifier=client){
  const id=process.env.GOOGLE_CLIENT_ID?.trim();
  const clientId=/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)?id:null;
  router.get('/auth/google/config',rateLimit({windowMs:60000,limit:40}),(req,res)=>{
    if(clientId){
      // Reuse across login/register tabs until signIn rotates the entire session.
      if(!(req.session.googleUntil>Date.now())){
        req.session.googleNonce=randomBytes(32).toString('hex');
        req.session.googleUntil=Date.now()+600000;
      }
      res.set('X-Google-Nonce',req.session.googleNonce);
    }
    res.json({clientId});
  });

  router.post('/auth/google',throttle,async(req,res)=>{
    if(!clientId)return res.status(503).json({error:'Google sign-in is unavailable.'});
    const {credential}=req.body??{};
    if(typeof credential!=='string'||!credential||Object.keys(req.body).length!==1||
       !req.session.googleNonce||!(req.session.googleUntil>Date.now()))return invalid(res);
    let claims;
    try{
      const ticket=await verifier.verifyIdToken({idToken:credential,audience:clientId});
      claims=ticket.getPayload();
    }catch{return invalid(res)}
    const {iss,aud,azp,exp,nonce,sub,email_verified,hd}=claims??{};
    const email=typeof claims?.email==='string'?claims.email.trim().toLowerCase():'';
    if(!['accounts.google.com','https://accounts.google.com'].includes(iss)||aud!==clientId||
       (azp!==undefined&&azp!==clientId)||!Number.isInteger(exp)||exp<=Date.now()/1000||
       nonce!==req.session.googleNonce||typeof sub!=='string'||!sub.trim()||sub.length>255||
       email_verified!==true||!validator.isEmail(email))return invalid(res);
    // A third-party mailbox may have changed hands since Google verified it.
    if(!email.endsWith('@gmail.com')&&!(typeof hd==='string'&&hd.trim()))
      return res.status(403).json({error:'Use email and password for this address. Google cannot confirm current mailbox ownership.'});
    const lookup=()=>users.findOne({googleSubject:sub});
    let user=await lookup();
    if(!user){
      // Never attach an identity to an existing email, even when verified.
      const collision=async()=>{
        const other=await users.findOne({email},{projection:{googleSubject:1}});
        if(!other)return false;
        if(other.googleSubject)return conflict(res);
        return res.status(409).json({error:'This email is already registered. Please sign in using your email and password.'});
      };
      if(await collision())return;
      const now=new Date();
      user={email,googleSubject:sub,createdAt:now,verifiedAt:now,allowRequests:true,published:basicProfile()};
      try{await users.insertOne(user)}
      catch(error){
        if(error.code!==11000)throw error;
        user=await lookup(); // Concurrent first sign-in or an OTP registration won.
        if(!user&&await collision())return;
      }
    }
    if(!user||user.email!==email||!user.verifiedAt||user.verified===false||user.deleting||user.demo||user.synthetic)return conflict(res);
    return signIn(req,res,user);
  });
}
