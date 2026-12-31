// Only the idempotent probe is retried. A cancelled form never cancels other callers.
export function createReadiness(send=fetch,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now){
  let pending,readyUntil=0;
  async function probe(){
    const deadline=now()+72000;
    for(let attempt=0;attempt<12&&now()<deadline;attempt++){
      try{
        const signal=AbortSignal.timeout(Math.max(1,Math.min(12000,deadline-now())));
        const res=await send('/api/health',{cache:'no-store',signal});
        if(res.ok&&(await res.json()).status==='ok'){
          readyUntil=now()+30000;
          return;
        }
      }catch{/* Network errors and temporary proxy responses can occur during startup. */}
      if(attempt<11)await pause(Math.max(0,Math.min(1000*2**attempt,8000,deadline-now())));
    }
    throw Error('EcoGuard is still starting or offline. Check your connection and try again.');
  }
  return function ensureReady(){
    if(now()<readyUntil)return Promise.resolve();
    return pending??=probe().finally(()=>{pending=null});
  };
}

export const ensureReady=createReadiness();

export async function login(body,signal,ready,send=fetch,check=ensureReady){
  await check();
  signal.throwIfAborted();
  ready();
  let res,data;
  try{
    res=await send('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-EcoGuard':'1'},
      body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
    data=await res.json();
  }catch{throw Error('Could not confirm login. Check your connection and try again.')}
  if(!res.ok||!data?.email)throw Error(res.status>=400&&res.status<500&&data?.error||'EcoGuard is temporarily unavailable. Please try again.');
  return data;
}
