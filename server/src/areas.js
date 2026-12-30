// Longitude/latitude rectangles match the monitoring adapter. A rectangle alone
// includes neighbouring cities, so also require provider locality metadata.
const bounds={Delhi:[76.8,28.4,77.36,28.9],Bengaluru:[77.38,12.76,77.82,13.21]};
const normalize=s=>s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
function inCity(r,city){
  if(city==='Delhi'){
    if(r.state)return /^(Delhi|NCT of Delhi|National Capital Territory of Delhi|दिल्ली)$/i.test(r.state);
    return /^(New Delhi|Delhi|नई दिल्ली|दिल्ली)$/i.test(r.city);
  }
  if(r.state&&!/^(Karnataka|कर्नाटक|ಕರ್ನಾಟಕ)$/i.test(r.state))return false;
  if(r.city)return /^(Bengaluru|Bangalore|बेंगलुरु|बंगलौर|ಬೆಂಗಳೂರು)$/i.test(r.city);
  return /^(Bengaluru|Bangalore) Urban$/i.test(r.county)||/Bengaluru .*City Corporation/i.test(r.district);
}
export function areas(request=fetch,key=process.env.GEOAPIFY_API_KEY){
  return async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    const {city,q}=req.query;
    if(typeof city!=='string'||!Object.hasOwn(bounds,city)||typeof q!=='string'||q.trim().length<3||q.length>80)
      return res.status(400).json({error:'Choose a supported city and enter an area.'});
    const unavailable=()=>res.status(503).json({error:'Area search unavailable.'});
    if(!key)return unavailable();
    const [west,south,east,north]=bounds[city];
    const params=new URLSearchParams({text:q.trim(),filter:'rect:'+bounds[city],format:'json',limit:'15',apiKey:key});
    const hindi=/\p{Script=Devanagari}/u.test(q);
    if(hindi)params.set('lang','hi');
    const term=normalize(q);
    try{
      const response=await request('https://api.geoapify.com/v1/geocode/autocomplete?'+params,
        {signal:AbortSignal.timeout(5000),redirect:'error'});
      if(!response.ok)return unavailable();
      const {results}=await response.json();
      const matches=[];
      for(const r of results){
        if(r.country_code!=='in'||!Number.isFinite(r.lat)||!Number.isFinite(r.lon)||
          r.lat<south||r.lat>north||r.lon<west||r.lon>east)continue;
        if(!inCity(r,city))continue;
        const name=r.name||r.address_line1||r.suburb;
        if(!name)continue;
        const key=normalize(name);
        if(hindi&&!key.includes(term)&&!normalize(r.suburb||'').includes(term))continue;
        const context=r.suburb&&normalize(r.suburb)!==key?r.suburb:r.county;
        const label=[...new Set([name,context,r.postcode,city].filter(Boolean))].join(', ');
        const rank=key===term?0:key.startsWith(term)?1:key.includes(term)?2:3;
        matches.push({rank,local:r.result_type==='suburb'||r.result_type==='neighbourhood',label,position:[r.lat,r.lon]});
      }
      matches.sort((a,b)=>a.rank-b.rank||Number(b.local)-Number(a.local));
      const unique=new Map();
      for(const {label,position} of matches)if(!unique.has(label))unique.set(label,{label,position});
      res.json([...unique.values()].slice(0,5));
    }catch{return unavailable()}
  };
}
