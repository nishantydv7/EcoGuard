import {visibleClip} from './visibility.js';
// Only the three fixed simulations. Mounted after the session gate, never a user upload route.
const clips=new Set(['tree-care','litter-report','nanaji']);
export function demoMedia(db){
  // At most three immutable demo files, never user uploads. Recheck access
  // on every range, but share concurrent Atlas reads and reuse warm bytes.
  const media=new Map();
  async function load(id){
    const row=await db.collection('demoMedia').findOne({_id:id,simulated:true},{projection:{data:1}});
    return row?.data.buffer;
  }
  async function cachedBytes(id){
    const cached=media.get(id);
    if(!cached||cached.until<Date.now())media.set(id,{until:Date.now()+3600000,bytes:load(id)});
    const current=media.get(id);
    let bytes;
    try{bytes=await current.bytes}
    finally{if(!bytes&&current===media.get(id))media.delete(id)}
    return bytes;
  }
  async function serve(req,res){
    const id=req.params.id;
    if(!clips.has(id)||!await visibleClip(db,id))return res.sendStatus(404);
    const bytes=await cachedBytes(id);
    if(!bytes)return res.sendStatus(404);
    res.set({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff'});
    if(!req.headers.range)return res.send(bytes);
    const ranges=req.range(bytes.length);
    if(!Array.isArray(ranges)||ranges.type!=='bytes'||ranges.length!==1)
      return res.status(416).set('Content-Range','bytes */'+bytes.length).end();
    const [{start,end}]=ranges;
    res.set('Content-Length',String(end-start+1));
    return res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+bytes.length)
      .end(bytes.subarray(start,end+1));
  }
  // Hint only, after the authenticated directory has filtered hidden posts.
  // Never pass cached bytes to the browser without the range handler's own check.
  serve.prepare=id=>{
    if(clips.has(id))void cachedBytes(id).catch(()=>{}); // Retry on playback.
  };
  return serve;
}
