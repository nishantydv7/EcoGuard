export async function request(path,body){
  const response=await fetch('/api/'+path,body===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json','X-EcoGuard':'1'},body:JSON.stringify(body)
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok || !result)throw new Error(result?.error || 'Service unavailable. Please retry.');
  return result;
}
