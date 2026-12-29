// CPCB National AQI, table 3.11. CO in mg/m³; other concentrations in µg/m³.
// Do not invent an upper breakpoint for the open-ended Severe interval.
const breaks={
  'PM2.5':[30,60,90,120,250],PM10:[50,100,250,350,430],
  NO2:[40,80,180,280,400],SO2:[40,80,380,800,1600],
  CO:[1,2,10,17,34],O3:[50,100,168,208],NH3:[200,400,800,1200,1800]
};
const bands=['Good','Satisfactory','Moderate','Poor','Very Poor','Severe'];
const limits=[50,100,200,300,400,500];
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
export function subIndex(key,value){
  const step=key==='CO'?10:1;
  const x=Math.round(value*step);
  const b=breaks[key].map(n=>n*step);
  const i=b.findIndex(n=>x<=n);
  if(i<0)return null;
  const low=i?b[i-1]+1:0,base=i?limits[i-1]+1:0;
  return Math.round(base+(x-low)*(limits[i]-base)/(b[i]-low));
}

export function daily(hours){
  const readings={},coverage={},indices=[],partial={};
  let unresolved=false;
  for(const key of Object.keys(breaks)){
    const series=hours.map(h=>h[key]).filter(Number.isFinite);
    const short=key==='CO'||key==='O3';
    const window=short?hours.slice(-8).map(h=>h[key]).filter(Number.isFinite):series;
    coverage[key]=series.length;
    readings[key]=null;
    if(series.length<16||short&&window.length!==8){
      if(series.length)partial[key]={observedMean:+mean(series).toFixed(4),hours:series.length};
      continue;
    }
    const value=mean(window);
    readings[key]=+value.toFixed(4);
    let index=subIndex(key,value);
    // The two highest ozone bands use a one-hour concentration, not 8 h.
    if(key==='O3'){
      const last=Math.round(hours.at(-1).O3);
      if(last>208)index=last>748?null:Math.round(301+(last-209)*99/539);
    }
    if(index===null)unresolved=true;
    else indices.push(index);
  }
  const enough=indices.length>=3&&(readings.PM10!=null||readings['PM2.5']!=null);
  readings.AQI=enough&&!unresolved?Math.max(...indices):null;
  readings.AQI_Bucket=readings.AQI==null?null:bands[limits.findIndex(n=>readings.AQI<=n)];
  return {readings,coverage,partial,reason:unresolved?'Outside bounded breakpoints':enough?null:'Insufficient coverage'};
}
