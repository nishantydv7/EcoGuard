// Longitude/latitude rectangles match the monitoring adapter. A rectangle alone
// includes neighbouring cities, so also require provider locality metadata.
const bounds={Delhi:[76.8,28.4,77.36,28.9],Bengaluru:[77.38,12.76,77.82,13.21]};
export function areas(request=fetch,key=process.env.GEOAPIFY_API_KEY){
  return async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    const {city,q}=req.query;
    if(typeof city!=='string'||!Object.hasOwn(bounds,city)||typeof q!=='string'||q.trim().length<3||q.length>80)
      return res.status(400).json({error:'Choose a supported city and enter an area.'});
    const unavailable=()=>res.status(503).json({error:'Area search unavailable.'});
    if(!key)return unavailable();
    const [west,south,east,north]=bounds[city];
    const params=new URLSearchParams({text:q.trim(),filter:'rect:'+bounds[city],format:'json',lang:'en',limit:'8',apiKey:key});
    try{
      const response=await request('https://api.geoapify.com/v1/geocode/autocomplete?'+params,
        {signal:AbortSignal.timeout(5000),redirect:'error'});
      if(!response.ok)return unavailable();
      const {results}=await response.json();
      const matches=new Map();
      for(const r of results){
        if(r.country_code!=='in'||!Number.isFinite(r.lat)||!Number.isFinite(r.lon)||
          r.lat<south||r.lat>north||r.lon<west||r.lon>east)continue;
        if(city==='Delhi'?!['Delhi','National Capital Territory of Delhi'].includes(r.state):
          r.state!=='Karnataka'||!['Bengaluru','Bangalore'].includes(r.city))continue;
        const name=r.address_line1||r.name;
        if(!name)continue;
        const label=[...new Set([name,r.suburb,r.postcode,city].filter(Boolean))].join(', ');
        if(!matches.has(label))matches.set(label,{label,position:[r.lat,r.lon]});
      }
      res.json([...matches.values()].slice(0,5));
    }catch{return unavailable()}
  };
}
