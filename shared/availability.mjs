// Archive coverage, partial hourly means and coordinates are not daily readings.
export const fields=['AQI','PM2.5','PM10','NO2','SO2','CO','O3','NH3'];
export function hasReading(row){
  return fields.some(key=>Number.isFinite(row?.[key])&&row[key]>=0);
}
