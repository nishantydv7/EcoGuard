import {useEffect,useRef,useState} from 'react';
import {LocateFixed,MapPin} from 'lucide-react';
import L from 'leaflet';

const bounds=L.latLngBounds([28.4,76.83],[28.89,77.36]);
function Picker({initial,confirm,cancel}){
  const container=useRef(null);
  const [point,set]=useState(initial);
  useEffect(()=>{
    const map=L.map(container.current).setView(initial||bounds.getCenter(),initial?15:10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const icon=L.divIcon({className:'incident-pin',iconSize:[24,24],iconAnchor:[12,24]});
    const pin=L.marker(map.getCenter(),{icon,draggable:true,title:'Incident location',autoPanOnFocus:false}).addTo(map);
    const pick=p=>{pin.setLatLng(p);set([p.lat,p.lng])};
    map.on('click',e=>pick(e.latlng));
    pin.on('dragend',()=>pick(pin.getLatLng()));
    map.on('moveend',()=>pick(map.getCenter()));
    return ()=>map.remove();
  },[initial]);
  return <>
    <small>Tap the incident site or pan to move the pin. Confirm only a location in Delhi.</small>
    <div className="incident-map" ref={container} aria-label="Delhi location picker"/>
    {point&&!bounds.contains(point)&&<span role="alert">Choose a point within Delhi.</span>}
    <button type="button" disabled={!point||!bounds.contains(point)} onClick={()=>confirm(point)}>Confirm pin</button>
    <button type="button" onClick={cancel}>Cancel</button>
  </>;
}

export default function ReportLocation({value,onChange,onEditing}){
  const [open,toggle]=useState(false);
  const [note,set]=useState('');
  const attempt=useRef(0);
  useEffect(()=>{onEditing(open||note==='Locating…')},[open,note,onEditing]);
  function current(){
    const id=++attempt.current;
    const fallback=()=>{
      if(id!==attempt.current)return;
      set('Location unavailable or outside Delhi. Select the incident on the map.');
      toggle(true);
    };
    if(!navigator.geolocation)return fallback();
    set('Locating…');
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(id!==attempt.current)return;
      const p=[coords.latitude,coords.longitude];
      if(!bounds.contains(p))return fallback();
      onChange(p);set('');
    },fallback,{timeout:10000});
  }
  return <fieldset className="incident">
    <legend>Incident location · Delhi</legend>
    <small>Use your current location only at the site. Exact coordinates stay private; public reports show a wider area.</small>
    {!open?<><button type="button" onClick={current}><LocateFixed size={16}/>Use Current Location</button>
      <button type="button" onClick={()=>{attempt.current++;set('');toggle(true)}}><MapPin size={16}/>Select on Map</button></>:
      <Picker initial={value} confirm={p=>{onChange(p);toggle(false);set('')}} cancel={()=>{toggle(false);set('')}}/>}
    <span role="status">{note||(!open&&value?'Selected: '+value.map(v=>v.toFixed(5)).join(', '):'')}</span>
  </fieldset>;
}
