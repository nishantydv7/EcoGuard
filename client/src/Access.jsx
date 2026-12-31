import GoogleSignIn from './GoogleSignIn';
import {login} from './login';
import {useState,useEffect,useRef} from 'react';
import {Leaf} from 'lucide-react';
import {request} from './request';
import './access.css';

const key='eco.verification';
export function safeDestination(value){
  return ['messages','map','nature','analytics','community','report','share','reports','profile','admin'].includes(value)?value:'home';
}
function begin({challenge},legacy=false,destination='home'){
  sessionStorage.setItem(key,JSON.stringify({challenge,legacy,destination,until:Date.now()+60000}));
  location.hash='verify-email';
}

export function VerifyExisting(){
  const [legacy,set]=useState(null),[busy,wait]=useState(false),[error,fail]=useState('');
  useEffect(()=>{request('auth/verification').then(r=>set(r.legacy)).catch(()=>{})},[]);
  if(legacy===false)return <span className="verified-email">✓ Verified</span>;
  if(!legacy)return null;
  return <><button disabled={busy} onClick={async()=>{
    wait(true);
    try{begin(await request('auth/verify-existing',{}),true)}
    catch(e){fail(e.message)}finally{wait(false)}
  }}>Verify email</button>{error&&<p role="alert">{error}</p>}</>;
}

export default function Access({page,refresh,returnPage}){
  const next=returnPage==='home'?'':'?next='+returnPage;
  const verify=page==='verify-email',register=page==='register';
  const [pending,set]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}});
  const [time,tick]=useState(Date.now),[busy,wait]=useState(false),[error,fail]=useState(''),[notice,say]=useState('');
  const pendingLogin=useRef(null);
  useEffect(()=>()=>pendingLogin.current?.abort(),[]);
  const seconds=Math.max(0,Math.ceil((pending?.until-time)/1000));
  useEffect(()=>{
    if(!verify||!seconds)return;
    const timer=setTimeout(()=>tick(Date.now()),1000);
    return ()=>clearTimeout(timer);
  },[seconds,verify]);
  async function google(credential){
    if(busy||pendingLogin.current)return;
    pendingLogin.current=new AbortController();
    wait(true);fail("");say("Signing in with Google…");
    try{
      const result=await request("auth/google",{credential});
      if(pendingLogin.current.signal.aborted)return;
      sessionStorage.removeItem(key);
      refresh(result);location.hash=safeDestination(returnPage);
    }catch(e){fail(e.message)}finally{pendingLogin.current=null;say("");wait(false)}
  }
  async function submit(event,resend=false){
    event.preventDefault();
    if(busy||pendingLogin.current)return;
    wait(true);fail('');say('');
    try{
      if(resend){
        await request('auth/resend',{challenge:pending.challenge});
        const next={...pending,until:Date.now()+60000};
        sessionStorage.setItem(key,JSON.stringify(next));set(next);tick(Date.now());
        say('New code sent. Use only the latest email.');return;
      }
      const body=Object.fromEntries(new FormData(event.currentTarget));
      if(verify)body.challenge=pending.challenge;
      let result;
      if(page==='login'){
        const controller=new AbortController();
        pendingLogin.current=controller;
        const timer=setTimeout(()=>say(<>
          <span aria-hidden="true" className="leaf-loader"><Leaf size={18}/></span>
          EcoGuard is starting up. The first login after inactivity may take 30–60 seconds. Please wait.
        </>),1000);
        const stop=()=>clearTimeout(timer);
        controller.signal.addEventListener('abort',stop,{once:true});
        try{
          result=await login(body,controller.signal,()=>{stop();say('Signing in…')});
        }finally{stop()}
        if(controller.signal.aborted)return;
      }else result=await request('auth/'+page,body);
      if(register)return begin(result,false,returnPage);
      sessionStorage.removeItem(key);
      if(verify&&pending.legacy){location.hash='profile';return}
      refresh(result);location.hash=safeDestination(verify?pending.destination:returnPage);
    }catch(e){fail(e.message)}finally{pendingLogin.current=null;if(page==='login')say('');wait(false)}
  }
  return <main className="access"><section>
    <Leaf aria-hidden="true" size={34}/>
    <h1>{verify?'Verify your email':register?'Create your account':'Log in'}</h1>
    {verify&&!pending?.challenge?<p>No verification in progress. <a href="#register">Start registration</a></p>:<>
      <p>{verify?'Enter the six-digit code sent to your inbox. It expires in five minutes. Check spam too.':register?'For email registration, we’ll send a verification code. Once verified, your basic profile is visible to signed-in members, including approved contributions, reviews and verified report summaries. Your email stays private. Change visibility in Edit Profile.':'Welcome back to EcoGuard.'}</p>
      <form onSubmit={submit}>
        {verify?<label htmlFor="email-code">Email code<input id="email-code" type="text" name="code" autoCapitalize="none" spellCheck={false} enterKeyHint="done" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}/></label>:<>
          <label>Email<input name="email" type="email" required autoComplete="username"/></label>
          <label>Password (12–128 characters)<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
        </>}
        {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
        <button disabled={busy}>{busy?'Please wait…':verify?'Verify email':register?'Send verification code':'Log in'}</button>
      </form>
      {!verify&&<GoogleSignIn register={register} busy={busy} onCredential={google}/>}
      {verify?<><button disabled={busy||seconds>0} onClick={e=>submit(e,true)}>Resend code{seconds>0?' in '+seconds+'s':''}</button>
        <a href={pending.legacy?'#profile':'#register'+(safeDestination(pending.destination)==='home'?'':'?next='+pending.destination)} onClick={()=>sessionStorage.removeItem(key)}>{pending.legacy?'Back to profile':'Change email'}</a></>:
        <a href={(register?'#login':'#register')+next}>{register?'Already registered? Log in':'New here? Register'}</a>}
    </>}
  </section></main>
}
