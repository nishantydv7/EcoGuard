// Order only like fields from the same feed update. No conversion or AQI inference.
export function liveSort(stations,sort,type){
  const reading=s=>s.readings.find(r=>r.type===type && r.stale===false &&
    Number.isFinite(r.updated)&&Number.isFinite(r.avg)&&r.avg>=0);
  const latest=Math.max(...stations.map(s=>reading(s)?.updated??-Infinity));
  const value=s=>{
    const r=reading(s);
    return r?.updated===latest?r.avg:null;
  };
  const rows=[...stations];
  if(sort==='name')rows.sort((a,b)=>a.name.localeCompare(b.name));
  if(sort==='high'||sort==='low')rows.sort((a,b)=>{
    const x=value(a),y=value(b);
    if(x===null||y===null)return Number(x===null)-Number(y===null);
    return sort==='high'?y-x:x-y;
  });
  return {rows,value,latest};
}

export function historicalValue(row,metric){
  const value=row?.[metric];
  if(!Number.isFinite(value)||value<0)return 'No reading available';
  return metric==='AQI'?String(value):value+(metric==='CO'?' mg/m³':' µg/m³');
}

export function historicalOrder(stations,air,metric,direction){
  if(direction==='default')return stations;
  return [...stations].sort((a,b)=>{
    const x=air?.get(a.id)?.[metric],y=air?.get(b.id)?.[metric];
    const valid=v=>Number.isFinite(v)&&v>=0;
    if(!valid(x)||!valid(y))return Number(valid(y))-Number(valid(x));
    return direction==='high'?y-x:x-y;
  });
}
