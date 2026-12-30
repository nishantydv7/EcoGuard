import {useEffect,useState} from 'react';

export function myCity(){
  try{return localStorage.getItem('ecoguard.city')==='Bengaluru'?'Bengaluru':'Delhi'}catch{return 'Delhi'}
}
export const scoped=(path,city)=>path+(path.includes('?')?'&':'?')+'city='+city;
async function get(path,signal){
  // A sleeping backend can take longer than the normal day lookup.
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch('/api/'+path,{signal:AbortSignal.any([signal,AbortSignal.timeout([15000,20000,20000][attempt])])});
      if(response.ok)return await response.json();
      if(![502,503,504].includes(response.status))break;
    }catch(error){
      if(signal.aborted||!(error instanceof TypeError||error.name==='TimeoutError'))throw error;
    }
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));
    signal.throwIfAborted();
  }
  throw Error('Request failed');
}

// Never show a previous date's response while a new request is pending.
export function useHistoryData(date,city,initial){
  const [state,setState] = useState({});
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    if(date===''||(initial&&initial.date===date))return;
    const controller = new AbortController();
    const signal = controller.signal;
    get(scoped('monitoring'+(date?'?date='+date:''),city),signal).then(data=>{
      if(controller.signal.aborted)return;
      const day={city,date:data.date,air:new Map(data.air.map(r=>[r.stationId,{...r.readings,position:r.position,coverage:r.coverage,reason:r.reason,partial:r.partial,firstEnd:r.firstEnd,lastEnd:r.lastEnd}])),weather:data.weather};
      if(date)setState({...day,attempt});
      else{
        const stations = data.stations.map(({stationId:id,name,location,mapping,first,last})=>{
          const [place,agency] = name.replace(/, (Delhi|Bengaluru) - /,' - ').split(' - ');
          const position = mapping==='OpenAQ' && location ? [...location.coordinates].reverse() : null;
          return {id,place,agency,position,city,first,last};
        });
        setState({city,date,attempt,initial:day,summary:data.summary,mapped:stations.filter(s=>s.position),pending:stations.filter(s=>!s.position)});
      }
    }).catch(()=>{
      if(!controller.signal.aborted) setState({city,date,attempt,error:true});
    });
    return ()=>controller.abort();
  },[date,attempt,city,initial]);
  if(initial&&initial.date===date)return initial;
  if(state.city!==city || state.date!==date || state.attempt!==attempt) return {loading:true};
  return {...state,retry:()=>retry(attempt+1)};
}

export const colors = {Good:'#14764a',Satisfactory:'#75a52c',Moderate:'#e4b321',Poor:'#e97419','Very Poor':'#d63536',Severe:'#82183b'};
export const category = r=>r?.AQI==null ? 'Unavailable' : r.AQI_Bucket || 'Unavailable';
