import {ensureReady} from './login';
import {useEffect,useRef,useState} from 'react';

let loading;
function identity(){
  if(!loading)loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=()=>resolve(window.google.accounts.id);
    script.onerror=()=>{loading=null;script.remove();reject(new Error())};
    document.head.append(script);
  });
  return loading;
}

export default function GoogleSignIn({register,busy,onCredential}){
  const target=useRef(null),callback=useRef(null);
  callback.current=busy?null:onCredential;
  const [state,set]=useState('loading');
  // Don't let a late anonymous nonce cookie replace a successful login session.
  const defer=busy&&state==='loading';
  useEffect(()=>{
    if(defer)return;
    let active=true;
    const controller=new AbortController();
    const el=target.current;
    async function start(){
      await ensureReady();
      if(!active||!callback.current)return;
      const response=await fetch('/api/auth/google/config',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
      if(!response.ok)throw Error();
      const {clientId}=await response.json();
      if(!active||!clientId)return;
      const nonce=response.headers.get('X-Google-Nonce');
      if(!nonce)throw Error();
      const gis=await identity();
      if(!active)return;
      gis.initialize({client_id:clientId,nonce,ux_mode:'popup',auto_select:false,
        callback:({credential})=>{if(active&&credential)callback.current?.(credential)}});
      gis.renderButton(el,{type:'standard',theme:document.documentElement.dataset.theme==='dark'?'filled_black':'outline',
        size:'large',text:register?'signup_with':'signin_with',shape:'pill',width:Math.min(320,el.clientWidth)});
      set('ready');
    }
    start().catch(()=>{if(active)set('failed')});
    return ()=>{active=false;controller.abort();el.replaceChildren()};
  },[register,defer]);
  return <div className="google-access">
    {state==='ready'&&<small>or</small>}
    <div ref={target} inert={busy}/>
    {state==='ready'&&!register&&<small>New to EcoGuard? Google creates a basic profile visible to members. Manage visibility in Edit Profile.</small>}
    {state==='failed'&&<small role="status">Google sign-in unavailable. Use email or reload to retry.</small>}
  </div>;
}
