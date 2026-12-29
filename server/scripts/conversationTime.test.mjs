import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conversationTime} from '../../client/src/conversationTime.js';

test('inbox timestamps compare local calendar dates and omit redundant years',()=>{
  const now=new Date(2026,11,29,23,59);
  assert.equal(conversationTime(new Date(2026,11,29,10,39).toISOString(),now),'10:39 AM');
  assert.equal(conversationTime(new Date(2026,11,28,0,1).toISOString(),now),'Yesterday');
  assert.equal(conversationTime(new Date(2026,11,27),now),'27 Dec');
  assert.equal(conversationTime(new Date(2025,11,27),now),'27 Dec 2025');
  assert.equal(conversationTime(new Date(2025,11,31),new Date(2026,0,1)),'Yesterday');
  assert.equal(conversationTime(undefined,now),'');
});
test('yesterday survives a local daylight saving change',()=>{
  assert.equal(conversationTime(new Date(2026,2,8,23,45),new Date(2026,2,9,0,10)),'Yesterday');
  assert.equal(conversationTime(new Date(2026,10,1,0,30),new Date(2026,10,2,0,5)),'Yesterday');
});
