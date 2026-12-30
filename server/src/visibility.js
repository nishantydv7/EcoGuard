import {ObjectId} from 'mongodb';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {demoPeople,examples} from '../../client/src/demoPeople.js';

const collections={report:'citizenReports',contribution:'contributions'};
const people=demoPeople.map(({index,name,city,demo})=>({index,name,city,demo}));
// Identity is independent of feed order, caption, featured status and media.
const posts=new Map();
for(const row of examples){
  if(!['Contribution','Issue'].includes(row.type))continue;
  const id='demo:'+createHash('sha256').update(JSON.stringify([row.author.name,row.type,row.area])).digest('hex');
  if(posts.has(id))throw Error('Duplicate simulated post');
  posts.set(id,row);
}
const issues={Harjit:12,Tara:14,Khushi:14,Nidhi:12,Priya:16,Meera:25,Ajay:17,Dev:24,Ananya:19,Kavya:21,
  Latha:16,Sneha:22,Rohan:12,Manoj:26,Ravi:18,Asha:14,Sunita:27,Geetha:20,Kabir:21,
  Arun:23,Prakash:28,Pragati:29};
const activities={bins:0,paper:1,lake:2,birds:3,bags:4,park:5,compost:6,cups:7,tree:8};
const local={bhalswa:0,'hauz-khas':11,hebbal:2,puttenahalli:11,'neela-hauz':10,turahalli:9,yamuna:10,bellandur:19};

const states=db=>db.collection('postVisibility');
export async function hiddenIds(db,type){
  const ids=await states(db).distinct('_id',{hidden:true,_id:new RegExp('^'+type+':')});
  return ids.map(key=>new ObjectId(key.split(':')[1]));
}
export async function visibleClip(db,video){
  const entry=[...posts].find(([,row])=>row.video===video);
  return !!entry&&!await states(db).findOne({_id:entry[0],hidden:true},{projection:{_id:1}});
}
async function describe(db,key){
  const demo=posts.get(key);
  if(demo)return {key,title:demo.title,type:demo.type,area:demo.area,demo:true};
  if(!/^(report|contribution):[0-9a-f]{24}$/.test(key))return;
  const [type,id]=key.split(':');
  const row=await db.collection(collections[type]).findOne({_id:new ObjectId(id)},
    {projection:{title:1,category:1,caption:1,date:1,createdAt:1}});
  if(row)return {key,type,title:row.title||row.caption||row.category,date:row.date||row.createdAt};
}

export function visibility(router,db){
  router.get('/community/posts',async(req,res)=>{
    const hidden=new Set(await states(db).distinct('_id',{hidden:true,_id:/^demo:/}));
    const rows=examples.filter(r=>r.type==='Visitor review').map(r=>({...r,author:r.author.index}));
    for(const [postId,row] of posts){
      if(!hidden.has(postId))rows.push({...row,postId,author:row.author.index,
        position:row.type==='Issue'?row.author.position:undefined});
    }
    if(req.query.feed==='1'){
      const first=rows.filter(row=>row.type==='Contribution'&&row.video)
        .sort((a,b)=>b.date.localeCompare(a.date))[0];
      if(first)req.app.locals.prepareClip?.(first.video);
    }
    res.json({people,rows,manage:!!req.canManageVisibility});
  });
  router.get('/community/images/:key/:slot',async(req,res)=>{
    const {key,slot}=req.params,row=posts.get(key);
    if(!row||row.video||!(slot==='0'||(slot==='1'&&['overflow','litter'].includes(row.scene)))||
      await states(db).findOne({_id:key,hidden:true},{projection:{_id:1}}))return res.sendStatus(404);
    const index=row.type==='Issue'?issues[row.author.name]:local[row.resourceId]??activities[row.scene];
    if(!Number.isInteger(index))return res.sendStatus(404);
    res.set('Cache-Control','private, no-store').sendFile(fileURLToPath(new URL('../media/simulated/'+(index+Number(slot))+'.webp',import.meta.url)),{cacheControl:false});
  });
  router.use('/owner/visibility',(req,res,next)=>req.canManageVisibility?next():res.status(403).json({error:'Verified Owner required.'}));
  router.get('/owner/visibility',async(req,res)=>{
    const keys=await states(db).distinct('_id',{hidden:true});
    res.json((await Promise.all(keys.map(key=>describe(db,key)))).filter(Boolean));
  });
  router.post('/owner/visibility',async(req,res)=>{
    const {key,hidden}=req.body??{};
    if(typeof key!=='string'||typeof hidden!=='boolean')return res.status(400).json({error:'Invalid visibility change.'});
    if(!await describe(db,key))return res.status(404).json({error:'Post not found.'});
    // One document write: a transition and its audit event cannot diverge.
    const event={by:new ObjectId(req.session.userId),at:new Date(),hidden};
    try{
      const change=await states(db).updateOne({_id:key,hidden:{$ne:hidden}},
        {$set:{hidden},$push:{audit:event}},{upsert:hidden});
      if(change.modifiedCount||change.upsertedCount)return res.json({hidden});
    }catch(e){if(e.code!==11000)throw e}
    res.status(409).json({error:'Visibility already changed. Refresh to see the latest state.'});
  });
}
