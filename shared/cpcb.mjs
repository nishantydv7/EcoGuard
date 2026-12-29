// CPCB National AQI, table 3.11. CO in mg/m³; other concentrations in µg/m³.
// Do not invent an upper breakpoint for the open-ended Severe interval.
export const breaks={
  'PM2.5':[30,60,90,120,250],PM10:[50,100,250,350,430],
  NO2:[40,80,180,280,400],SO2:[40,80,380,800,1600],
  CO:[1,2,10,17,34],O3:[50,100,168,208],NH3:[200,400,800,1200,1800]
};
export const bands=['Good','Satisfactory','Moderate','Poor','Very Poor','Severe'];

// daily() emits CO and ozone only when all eight hours in the final window exist.
export function pollutantBand(key,row,summary){
  const value=row[key], hours=row.coverage?.[key];
  if(!Object.hasOwn(breaks,key)||!Number.isFinite(value)||value<0||!Number.isInteger(hours)||
     hours<16||hours>24||row.partial?.[key]||
     summary?.airSource!=='Calculated AQI from OpenAQ measurements (CPCB methodology)'||
     summary.window!=='Asia/Kolkata day ending midnight; CO and O3 last 8 hours'||
     summary.units?.[key]!== (key==='CO'?'mg/m³':'µg/m³'))return null;
  const scale=key==='CO'?10:1;
  const index=breaks[key].findIndex(limit=>Math.round(value*scale)<=limit*scale);
  // Above 208 the CPCB ozone table needs a separate one-hour reading.
  return index>=0?bands[index]:key==='O3'?null:'Severe';
}
