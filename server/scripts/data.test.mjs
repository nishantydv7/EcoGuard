import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
test('synthetic reports are separate and cover all scenarios',()=>{
  const reports = load('synthetic/reports');
  assert(reports.every(r=>r.synthetic && r.city==='Delhi' && !r.readings));
  assert.equal(new Set(reports.map(r=>r.id)).size,120);
  assert.equal(new Set(reports.map(r=>[r.category,r.severity,r.status].join())).size,18);
});
