import {genuine} from './genuine.js';
import {hiddenIds} from './visibility.js';
import {ObjectId} from "mongodb";
import {validDate} from './history.js';

// Call only with a population already cleared of manual demonstrations.
export function reportPipeline(from,to,excluded){
  const start=new Date(from+'T00:00:00+05:30');
  const end=new Date(Date.parse(to+'T00:00:00+05:30')+86400000);
  const counts=key=>[{$group:{_id:key,count:{$sum:1}}},{$sort:{_id:1}}];
  const period=format=>counts({$dateToString:{date:'$createdAt',format,timezone:'Asia/Kolkata'}});
  const center=i=>({$divide:[{$add:[{$floor:{$multiply:[20,{$arrayElemAt:['$location.coordinates',i]}]}},0.5]},20]});
  return [
    {$match:{_id:{$nin:excluded},createdAt:{$gte:start,$lt:end},...genuine,
      category:{$in:['garbage','illegal dumping']},status:{$in:['verified','resolved']},'history.status':'verified'}},
    {$facet:{categories:counts('$category'),statuses:counts('$status'),weekly:period('%G-W%V'),
      monthly:period('%Y-%m'),areas:counts({lat:center(1),lon:center(0)})}}
  ];
}

export function reportAnalytics(db,config){
 return async (req,res)=>{
  const {from,to}=req.query;
  if(![from,to].every(v=>typeof v==='string'&&validDate(v))||from>to)
    return res.status(400).json({error:'Select an ordered report date range.'});
  const ids=config?.split(',').map(id=>id.trim())??[];
  if(!ids.length || !ids.every(id=>ObjectId.isValid(id)))
    return res.json({available:false,reason:'Demo exclusions are not confirmed. Incident counts withheld.'});
  if(!db)return res.status(503).json({error:'Report database unavailable.'});
  try{
    const reports=db.collection('citizenReports');
    const excluded=ids.map(id=>new ObjectId(id));
    const present=await reports.countDocuments({_id:{$in:excluded}});
    if(present!==excluded.length){
      const removed=await db.collection('removedDemoReports').countDocuments({_id:{$in:excluded}});
      if(present+removed!==excluded.length)return res.json({available:false,reason:'Demo exclusions could not be verified.'});
    }
    const [stats]=await reports.aggregate(reportPipeline(from,to,excluded.concat(await hiddenIds(db,'report')))).toArray();
    return res.json({available:true,from,to,...stats});
  }catch{
    res.status(503).json({error:'Report statistics unavailable.'});
  }
 };
}
