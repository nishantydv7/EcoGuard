import {fields} from '../../shared/availability.mjs';
import {historicalValue} from './liveSort.js';

const valid=n=>Number.isFinite(n)&&n>=0;
const radians=n=>n*Math.PI/180;
function distance([a,b],[x,y]){
  const h=Math.sin(radians(x-a)/2)**2+Math.cos(radians(a))*Math.cos(radians(x))*Math.sin(radians(y-b)/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}

export function nearest(area,stations,air,live,metric){
  let best=null;
  for(const s of stations||[]){
    const row=air?.get(s.id);
    const position=live?s.position:row?.position??s.position;
    if(!position?.every(Number.isFinite))continue;
    const km=distance(area.position,position);
    if(best&&km>=best.km)continue;
    if(live){
      const readings=s.readings.filter(r=>r.stale===false&&valid(r.avg)&&valid(r.updated)&&r.type!=='AQI');
      const r=readings.find(r=>r.type===metric)||readings[0];
      if(r)best={station:s,position,km,name:s.name,reading:r.type+': '+r.avg+' (unit not supplied)',time:r.updated};
    }else{
      const field=[metric,...fields].find(k=>valid(row?.[k])&&(k!=='AQI'||row[k]<=500));
      if(field)best={station:s,position,km,name:s.place,reading:(field==='AQI'?'Calculated AQI':field)+': '+historicalValue(row,field),time:row.lastEnd};
    }
  }
  return best;
}
