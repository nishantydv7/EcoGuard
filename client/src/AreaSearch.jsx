import {useEffect,useState} from 'react';
import {MapPin} from 'lucide-react';

export default function AreaSearch({city,area,choose,nearest,date,loading,openStation}){
  const [text,set]=useState(''),[state,update]=useState(null);
  const q=text.trim();
  useEffect(()=>{
    if(q.length<3)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch('/api/air/areas?'+new URLSearchParams({city,q}),{signal:controller.signal});
        if(!response.ok)throw Error();
        const items=await response.json();
        if(!controller.signal.aborted)update({items});
      }catch{if(!controller.signal.aborted)update({error:true})}
    },380);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[q,city]);
  const reset=()=>{set('');update(null);choose(null)};
  return <section className="area-search" aria-label="Nearby air monitoring" onKeyDown={e=>{if(e.key==='Escape')reset()}}>
    {area?<div aria-live="polite">
      <button className="area-clear" aria-label="Clear area" onClick={reset}>×</button>
      <b>{area.label}</b>
      {nearest?<><p>Nearest reporting station: <button className="area-station" onClick={()=>openStation(nearest.station)}>{nearest.name}</button> · {nearest.km.toFixed(2)} km away</p>
        <strong>{nearest.reading}</strong>
        <small>{date?date+' · Daily · Last measurement':'Updated'} {nearest.time!=null?new Date(nearest.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST':'Time unavailable'}</small>
        <small>Station reading only. The circle shows distance, not air-quality coverage.</small></>:<p>{loading?'Checking stations…':'No available station readings '+(date?'on '+date:'right now')+'.'}</p>}
    </div>:<>
      <label><MapPin size={16}/><input type="search" aria-label={'Search areas in '+city} placeholder={'Search areas in '+city+'…'} value={text} maxLength={80}
        onChange={e=>{if(q!==e.target.value.trim())update(null);set(e.target.value)}}/></label>
      {q.length>=3&&<div role="status">{!state?'Searching…':state.error?'Area search unavailable. Try again later.':!state.items.length?(/\p{Script=Devanagari}/u.test(q)?'कोई मिलान नहीं मिला। अंग्रेज़ी में खोजें। · Try the English spelling.':'No matching areas in '+city+'. Try a shorter name.'):
        state.items.map(item=><button key={item.label} onClick={()=>{set('');update(null);choose(item)}}>{item.label}</button>)}</div>}
    </>}
    {(area||q.length>=3)&&<small><a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Powered by Geoapify</a> · © OpenStreetMap contributors</small>}
  </section>;
}
