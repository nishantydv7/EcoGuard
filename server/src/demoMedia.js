import {visibleClip} from './visibility.js';
// Only the three fixed simulations. Mounted after the session gate, never a user upload route.
const clips=new Set(['tree-care','litter-report','nanaji']);
export function demoMedia(db){
  return async(req,res)=>{
    const id=req.params.id;
    if(!clips.has(id)||!await visibleClip(db,id))return res.sendStatus(404);
    const clip=await db.collection('demoMedia').findOne({_id:id,simulated:true});
    if(!clip)return res.sendStatus(404);
    const bytes=clip.data.buffer;
    res.set({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff'});
    if(!req.headers.range)return res.send(bytes);
    const ranges=req.range(bytes.length);
    if(!Array.isArray(ranges)||ranges.type!=='bytes'||ranges.length!==1)
      return res.status(416).set('Content-Range','bytes */'+bytes.length).end();
    const [{start,end}]=ranges;
    return res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+bytes.length)
      .send(bytes.subarray(start,end+1));
  };
}
