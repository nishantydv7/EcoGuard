import {usePosts} from './Visibility';
import {StoryDialog} from './DemoCommunity';
import {useEffect,useState} from 'react';
import L from 'leaflet';
import {request} from './Citizen';

function areaPopup(counts){
  const panel=document.createElement('div');
  function add(parent,tag,text,style){
    const node=document.createElement(tag);
    node.textContent=text;
    if(style)node.className=style;
    parent.append(node);
    return node;
  }
  add(panel,'strong','Citizen reports');
  add(panel,'div','Approximate area · About 5 km across','area-note');
  for(const [label,count] of Object.entries(counts)){
    const [status,category]=label.split(' · ');
    const row=add(panel,'div','','area-row');
    add(row,'span',category);
    add(row,'span',status,'area-badge '+status);
    add(row,'span',count+(count===1?' report':' reports'));
  }
  add(panel,'div','May include demos · Not measured AQI or site evidence.','area-note');
  return panel;
}

export default function ReportLayer({api,city}){
  const {examples,version,enable}=usePosts();
  const [enabled,toggle]=useState(false);
  const [person,select]=useState(null);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    if(!enabled)return;
    enable(true);
    let active=true;
    const layer=L.layerGroup().addTo(api.current.map);
    const issues=examples.filter(r=>r.type==='Issue'&&r.author.city===city);
    const {map}=api.current;
    const center=map.getCenter(),zoom=map.getZoom();
    const narrow=map.getSize().x<=760;
    const fit=cells=>map.fitBounds([...issues.map(r=>r.position),...cells.map(c=>[c.lat,c.lon])],{
      paddingTopLeft:narrow?[30,132]:[405,145],paddingBottomRight:[86,75],animate:false
    });
    if(issues.length)fit([]);
    function cleanup(){
      active=false;
      layer.remove();
      if(map.getContainer().isConnected&&api.current?.map===map)map.setView(center,zoom,{animate:false});
    }
    for(const row of issues){
      const title='Demo / simulated · '+row.author.name+' · '+row.area;
      const path=row.scene==='street'?'M2 5h12v12H2zM14 9h4l4 5v3h-8M5 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0':'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7';
      const icon=L.divIcon({className:'example-pin',html:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+path+'"/></svg><span>Demo</span>',iconSize:[54,25]});
      const marker=L.marker(row.position,{title,icon,zIndexOffset:1600}).addTo(layer);
      marker.getElement().setAttribute('aria-label',title);
      marker.on('click',()=>select(row));
      marker.getElement().onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){
          e.preventDefault();
          e.stopPropagation();
          select(row);
        }
      };
    }
    if(city!=='Delhi'){
      setNotice('Simulated examples only');
      return cleanup;
    }
    setNotice('Loading…');
    request('reports/public').then(cells=>{
      if(!active)return;
      if(cells.length)fit(cells);
      setNotice(cells.length?'◆ Verified · ✓ Resolved':'No approved reports');
      for(const {lat,lon,counts} of cells){
        const labels=Object.keys(counts);
        const verified=labels.some(k=>k.startsWith('verified'));
        const resolved=labels.some(k=>k.startsWith('resolved'));
        const symbol=(verified?'◆':'')+(resolved?'✓':'');
        const icon=L.divIcon({className:'incident '+(verified?'active':''),html:symbol,iconSize:[34,30]});
        const marker=L.marker([lat,lon],{icon,title:'Citizen reports '+symbol,zIndexOffset:1500}).addTo(layer);
        marker.bindPopup(()=>{
          marker.getPopup().options.autoPanPaddingTopLeft=[window.innerWidth>760?375:10,10];
          return areaPopup(counts);
        },{
          className:'area-popup',maxWidth:360,offset:[0,-12],
          autoPanPaddingBottomRight:[10,25]
        });
      }
    }).catch(()=>{if(active)setNotice('Unavailable · toggle to retry')});
    return cleanup;
  },[enabled,api,city,examples,version]);
  return <div className="layer">
    {person&&<StoryDialog row={person} close={()=>select(null)}/>}
    <label><input type="checkbox" checked={enabled} onChange={e=>toggle(e.target.checked)}/> Citizen reports</label>
    {enabled&&<div role="status">{notice}<br/>Approximate areas · All dates<br/>Purple pins: Demo / simulated<br/><a href="#community">Community</a></div>}
  </div>;
}
