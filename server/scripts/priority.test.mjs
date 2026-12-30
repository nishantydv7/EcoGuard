import test from 'node:test';
import assert from 'node:assert/strict';
import {ranked,mixedFeed} from '../../client/src/priority.js';

test('community ranking keeps demos, private decisions and synthetic posts out',()=>{
  const post={_id:'a',status:'approved',demo:false,date:'2025-05-02',area:'Park'};
  const demo={...post,demo:true};
  const rows=[post,demo,{...post,synthetic:true},{...post,status:'pending'},{...post,status:'rejected'}];
  assert.deepEqual(ranked(rows,'Priority'),[post]);
  assert.deepEqual(ranked(rows,'Priority',true),[demo]);
});
test('priority uses public photo availability; latest keeps new activity discoverable and ties stable',()=>{
  const base={date:'2025-04-02',status:'approved',demo:false,area:'Lake'};
  const rows=[{...base,_id:'b'},{...base,_id:'a'},{...base,_id:'c',date:'2025-04-01',images:['photo']}];
  assert.deepEqual(ranked(rows,'Priority').map(r=>r._id),['c','a','b']);
  assert.deepEqual(ranked(rows,'Latest').map(r=>r._id),['a','b','c']);
});
test('coarse issue cells prioritize active dumping without vote or volume bias',()=>{
  const area=(lat,key,n)=>({lat,lon:77,counts:{[key]:n}});
  const rows=[area(1,'resolved · garbage',20),area(2,'verified · garbage',4),area(3,'verified · illegal dumping',1)];
  assert.deepEqual(ranked([...rows,area(4,'pending · garbage',50)],'Priority'),[rows[2],rows[1],rows[0]]);
  assert.deepEqual(ranked(rows,'Latest'),rows);
});

test('one mixed feed preserves eligibility, type discovery and featured simulations',()=>{
  const demo=type=>({demo:true,type});
  const video={...demo('Issue'),video:true};
  const report={lat:28,lon:77,counts:{'verified · garbage':1}};
  const post={status:'approved',demo:false};
  const demoPost=demo('Contribution');
  const rows=mixedFeed([post,report,{...post,status:'pending'}],[demoPost,video,demo('Review')]);
  assert.deepEqual(rows,[video,report,demoPost,post]);
  assert.deepEqual(mixedFeed([],[]),[]);
});
