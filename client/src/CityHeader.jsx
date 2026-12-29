import {MapPin,ChevronDown,Leaf} from 'lucide-react';
export default function CityHeader({title,city,choose,optional=false}){
  const selector=<select aria-label={title+' city'} value={city} onChange={event=>choose(event.target.value)}>
      {optional&&<option value="">City</option>}
      <option>Delhi</option><option>Bengaluru</option>
    </select>;
  return <div className="city-head">
    <a className="page-leaf" href="#home" aria-label="EcoGuard Home"><Leaf size={25}/></a>
    <h1>{title}</h1>
    {choose&&(optional?selector:<label className="city-picker">
      <MapPin size={15} aria-hidden="true"/><span aria-hidden="true">{city}</span><ChevronDown size={14} aria-hidden="true"/>
      {selector}
    </label>)}
  </div>
}
