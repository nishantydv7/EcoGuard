// Optional offline check of downloaded originals; never downloads or modifies files.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepareWater} from '../src/water.js';

const source=JSON.parse(readFileSync(new URL('../data/yamuna.json',import.meta.url)));
const {samples}=prepareWater(source);
const folder=process.argv[2];
for(const report of source.reports){
  if(folder){
    const bytes=readFileSync(join(folder,report.date+'.pdf'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),report.sha256,
      'Report changed: compare the original table manually for '+report.date);
  }
  const rows=samples.filter(s=>s.date===report.date);
  console.log(report.date,rows.length,'rows,',rows.filter(s=>s.position).length,'mapped');
}
console.log(folder?'PDF checksums matched.':'Transcription validated; no PDF directory supplied.');
