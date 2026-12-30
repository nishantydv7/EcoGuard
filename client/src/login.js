// Only the idempotent readiness probe may be repeated, never a credential POST.
export async function login(body,signal,ready,send=fetch,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  for(let attempt=0;attempt<4;attempt++){
    let healthy=false;
    try{
      const res=await send('/api/health',{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
      healthy=res.ok&&(await res.json()).status==='ok';
    }catch{signal.throwIfAborted()}
    signal.throwIfAborted();
    if(healthy)break;
    if(attempt===3)throw Error('EcoGuard is still starting or offline. Check your connection and try again.');
    await pause(1000*(attempt+1));
    signal.throwIfAborted();
  }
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
