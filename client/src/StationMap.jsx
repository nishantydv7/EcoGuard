import {historicalValue} from './liveSort';
import {LiveLayer} from './LiveAir';
import {NatureLayer} from "./Nature";
import {WaterLayer} from './Water';
import ReportLayer from './ReportLayer';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { colors, category } from "./history";
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Plus, Minus, Scan, RadioTower, Droplet, Trees } from 'lucide-react';

const noStations=[];
export default function StationMap({city='Delhi',range,live,water,nature,stations=noStations,visible,metric,selected,select,air,area,nearby,clearArea}){
  const container = useRef(null);
  const api = useRef(null);
  const [failed,setFailed] = useState(false);
  useLayoutEffect(()=>{
    const map = L.map(container.current,{zoomAnimation:false,zoomControl:false,zoomSnap:0.25, attributionControl:false});
    L.control.attribution({prefix:false}).addTo(map);
    const padding = ()=>[container.current.clientWidth>760?385:15,30];
    const reset = ()=>stations.length?map.fitBounds(stations.map(s=>s.position),{paddingTopLeft:padding(),paddingBottomRight:[65,45],animate:false}):map.setView(city==='Bengaluru'?[12.97,77.59]:[28.61,77.21],11);
    reset();
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    tiles.on('tileerror',()=>setFailed(true));
    tiles.on('tileload',()=>setFailed(false));
    const markers = new Map();
    for(const s of stations){
      const icon = L.divIcon({className:'pin',iconSize:[28,28],html:'<span></span>'});
      const marker = L.marker(s.position,{icon,title:s.place, riseOnHover:true}).addTo(map);
      marker.getElement().setAttribute('aria-label',s.place);
      marker.on('click',()=>select(s));
      marker.on('keydown',e=>{if(e.originalEvent.key==='Enter')select(s)});
      markers.set(s.id,marker);
    }
    if(select)map.on('click',()=>select(null));
    api.current={map,markers,reset,padding};
    const resize = new ResizeObserver(()=>{map.invalidateSize();(api.current.fitArea||api.current.fitNature||api.current.fitLive||api.current.fitWater||reset)()});
    resize.observe(container.current);
    return ()=>{resize.disconnect();map.stop();map.remove()};
  },[stations,select]);
  useEffect(()=>{
    const {map,markers,padding}=api.current;
    if(!selected?.position)return;
    const marker=markers.get(selected.id);
    if(!marker)return;
    marker.getElement().classList.add('chosen');
    marker.setZIndexOffset(1000);
    const zoom=Math.max(13,map.getZoom());
    map.setView(map.unproject(map.project(air?.get(selected.id)?.position||selected.position,zoom).subtract([padding()[0]/2,0]),zoom),zoom,{animate:false});
    marker.bindTooltip(selected.place,{permanent:true,direction:'top',offset:[0,-16]}).openTooltip();
    return ()=>{marker.unbindTooltip();marker.getElement()?.classList.remove('chosen');marker.setZIndexOffset(0)};
  },[selected,stations,select,air]);
  useEffect(()=>{
    for(const station of stations){
      const marker=api.current.markers.get(station.id);
      const reading=air?.get(station.id);
      const label=metric==='AQI'?category(reading):metric;
      const pin=marker.getElement();
      pin.style.display=visible&&!visible.has(station.id)?'none':'';
      marker.setLatLng(reading?.position||station.position);
      // Do not let an older ID at the same site obscure a reporting monitor.
      if(!reading&&air?.size){
        marker.setZIndexOffset(-1000);
        marker.setOpacity(0.38);
      }else{
        marker.setZIndexOffset(selected===station?1000:0);
        marker.setOpacity(1);
      }
      pin.style.backgroundColor=colors[label] || "#79838b";
      pin.title=station.place+' · '+label+' · '+historicalValue(reading,metric);
      pin.setAttribute("aria-label",pin.title);
    }
  },[air,stations,select,selected,visible,metric]);
  const airMode=!live&&!water&&!nature;
  useEffect(()=>{if(airMode&&!selected)api.current.reset()},[airMode,selected]);
  return <div className={water||live?'mapwrap water-mode':'mapwrap'}>
    <div ref={container} className="map" aria-label={nature?city+' nature places':city+' monitoring stations'} role="region"/>
    {nature&&<NatureLayer api={api} {...nature}/>}
    {live&&<LiveLayer api={api} live={live}/>}
    {area&&!selected&&!live?.active&&<AreaLayer api={api} area={area} position={nearby?.position} results={live?.results} metric={live?.type} numeric={live?.numeric}/>}
    {water&&<WaterLayer api={api} water={water}/>}
    {!nature&&<ReportLayer city={city} api={api}/>}
    <div className="controls">
      <button title="Zoom in" onClick={()=>api.current.map.zoomIn()}><Plus/></button>
      <button title="Zoom out" onClick={()=>api.current.map.zoomOut()}><Minus/></button>
      <button title={nature?'Fit visible places':'Fit all stations'} onClick={()=>{clearArea?.();select?.(null);nature?.choose(null);live?.choose(null);water?.choose(null);(api.current.fitNature||api.current.fitLive||api.current.fitWater||api.current.reset)()}}><Scan size={21}/></button>
    </div>
    <div className={water?'legend water-key':'legend'}>{nature?<Trees size={17}/>:water?<Droplet size={17}/>:<RadioTower size={17}/>}{nature?'Nature Explorer':water?(city==='Delhi'?'OGD · Annual water':'KSPCB · Water samples'):live?'CPCB · '+(live.data?.status||'Checking…'):failed?'Basemap unavailable':(metric==='AQI'?'Calculated AQI':metric)+' · '+range?.map(d=>d.slice(0,4)).join('–')}{(nature||water||live)&&failed?' · Map offline':''}</div>
  </div>
}

function AreaLayer({api,area,position,results,metric,numeric}){
  useEffect(()=>{
    const {map,padding}=api.current;
    const group=L.layerGroup().addTo(map);
    L.circleMarker(area.position,{radius:8,color:'#fff',fillColor:'#075c45',fillOpacity:1,interactive:false}).addTo(group);
    const points=[area.position];
    if(position){
      points.push(position);
      L.polyline(points,{color:'#075c45',weight:3,dashArray:'5 6',interactive:false}).addTo(group);
    }
    const fit=()=>map.fitBounds(points,{paddingTopLeft:padding(),paddingBottomRight:[60,55],maxZoom:15,animate:false});
    api.current.fitArea=fit;
    fit();
    return ()=>{delete api.current.fitArea;group.remove()};
  },[api,area,position,results,metric,numeric]);
  return null;
}
