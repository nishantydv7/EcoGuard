import {pollutantBand} from '../../shared/cpcb.mjs';
// Table 3.11 of CPCB's National AQI report. Reference periods are not
// evidence that an individual archive row meets the averaging requirements.
export const aqiSource='https://cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvRklOQUwtUkVQT1JUX0FRSV8ucGRm#page=37';
export const airMetrics={
  AQI:['Air quality index (AQI)','A unitless index of air pollution. Higher readings indicate worse air quality.'],
  'PM2.5':['PM₂.₅','Fine airborne particles up to 2.5 micrometres across. Higher levels mean more particle mass in the air.',24],
  PM10:['PM₁₀','Airborne particles up to 10 micrometres across, including smaller particles. A higher value means more particle mass.',24],
  NO2:['Nitrogen dioxide (NO₂)','A gas associated with combustion. Higher readings indicate more nitrogen dioxide in the air.',24],
  O3:['Ozone (O₃)','Ground-level ozone can form in sunlight. Higher readings indicate more ozone near the ground.',8],
  SO2:['Sulphur dioxide (SO₂)','A gas that can form when fuels containing sulphur burn. Higher values mean more of this gas.',24],
  CO:['Carbon monoxide (CO)','A gas produced by incomplete combustion. Higher values indicate a greater concentration.',8]
};

const liveMeanings={
  'PM2.5':'Fine airborne particles up to 2.5 micrometres across.',
  PM10:'Airborne particles up to 10 micrometres across, including finer particles.',
  NO2:'A gas associated with combustion.',
  SO2:'A gas that can form when fuels containing sulphur burn.',
  O3:'Ground-level ozone can form in sunlight.',
  CO:'A gas produced by incomplete combustion.',
  NH3:'A gas that can contribute to particle formation.'
};

// OGD's field dictionary names the statistics but not the underlying quantity.
// Never inherit concentration descriptions, units or windows from the archive.
export function describeLiveAir({type,avg,stale}){
  const missing=!Number.isFinite(avg)||avg<0;
  return {
    name:type==='NH3'?'Ammonia (NH₃)':airMetrics[type]?.[0]??type,
    meaning:liveMeanings[type],
    value:missing?'Data unavailable':avg,
    label:stale?'Stale':'',
    tone:'neutral'
  };
}

export function describeAir(key,row,summary){
  const [name,description,hours]=airMetrics[key];
  const number=row[key];
  const missing=!Number.isFinite(number);
  if(key==='AQI'){
    const outside=!missing&&(number<0||number>500);
    return {name,description,value:missing?'Data unavailable':number,
      label:missing?null:(row.AQI_Bucket||'Category unavailable')+(outside?' · Outside scale':''),
      explanation:missing?'No numeric AQI could be calculated. Missing does not mean clean air.':
        (outside?'This source value is outside CPCB’s 0–500 scale. It was not capped. ':'')+
        'Calculated from eligible pollutant sub-indices, not reported by CPCB.'};
  }
  const co=key==='CO';
  return {name,description,value:missing?'Data unavailable':(number!==0&&Math.abs(number)<0.01?number.toPrecision(2):Number(number.toFixed(2)))+(co?' mg/m³':' µg/m³'),
    label:pollutantBand(key,row,summary),
    explanation:'OpenAQ · '+(co?'milligrams':'micrograms')+' per cubic metre. CPCB uses '+(hours===8?'an ':'a ')+hours+'-hour average for this AQI sub-index. '+
      (missing?'No concentration was recorded.':'This concentration is not a separate safety rating.')};
}
