import { readFileSync, writeFileSync } from 'node:fs';
import {gunzipSync} from 'node:zlib';
const input = new URL('../../server/data/prepared/open/Delhi/stations.json.gz', import.meta.url);
const rows = JSON.parse(gunzipSync(readFileSync(input))).map(({stationId, name, mapping, location}) => {
  const [place, agency] = name.split(', Delhi - ');
  const point = mapping === 'OpenAQ' ? location.coordinates : null;
  return { id:stationId, place, agency, position:point && [point[1],point[0]] };
});
writeFileSync(new URL('../src/stations.json', import.meta.url), JSON.stringify(rows,null,2)+'\n');
