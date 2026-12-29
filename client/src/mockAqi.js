// Indian National AQI categories. These apply only to index values, not concentrations.
export const bands=[
  {min:0,max:50,name:'Good',color:'#38cf8c',meaning:'The lowest pollution band on the Indian scale.'},
  {min:51,max:100,name:'Satisfactory',color:'#ace367',meaning:'Pollution is above Good but still below the Moderate range.'},
  {min:101,max:200,name:'Moderate',color:'#ffda56',meaning:'Air quality is worse than Satisfactory but has not reached Poor.'},
  {min:201,max:300,name:'Poor',color:'#ff9943',meaning:'An elevated pollution level, between Moderate and Very Poor.'},
  {min:301,max:400,name:'Very Poor',color:'#ff585b',meaning:'A high pollution level, one band below Severe.'},
  {min:401,max:500,name:'Severe',color:'#982343',meaning:'The highest pollution band on the Indian scale.'}
];

export function bandFor(value){
  return Number.isInteger(value)?bands.find(b=>value>=b.min&&value<=b.max):undefined;
}

// Only an opaque station ID and a time bucket enter the simulation.
export function mockAqi(stationId,bucket){
  if(typeof stationId!=='string'||!stationId.trim()||!Number.isSafeInteger(bucket)||bucket<0)return null;
  let seed=0;
  for(const char of stationId)seed=(Math.imul(seed,31)+char.codePointAt(0))>>>0;
  // A slow fictional rise and fall, with a smaller independent ripple.
  // The slope keeps adjacent buckets distinct without random jumps.
  const phase=(bucket+seed)%160;
  const ripple=8*Math.sin(((bucket+(seed>>>8))%24)*Math.PI/12);
  const value=Math.round(30+5.4*Math.min(phase,160-phase)+ripple);
  return {value,disclosure:'Simulated AQI · Demo only · Not actual air quality'};
}
