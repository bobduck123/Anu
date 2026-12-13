import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localWalkthrough} from '../server/walkthrough.mjs';

const pilot={nodeId:1,slug:'hyde-park-proof',port:5678};
const form={name:'Synthetic',email:'fixture@example.test',message:'Walkthrough',website:'',consent:true,form_started_at:Date.now()-5000};

test('one bound pilot, consent and allowlisted fields only',async()=>{
  for(const config of [{nodeId:0},{port:'https://example.test'},{slug:'different'}]){
    assert.throws(()=>localWalkthrough({...pilot,...config}));
  }
  for(const input of [{slug:'other'},{source_type:'nfc'},{consent:'true'},{form_started_at:0},{email:''}]){
    await assert.rejects(localWalkthrough(pilot)({...form,...input}),{status:422});
  }
});

test('unconfirmed and timed-out captures never replay or produce a receipt',async t=>{
  const send=localWalkthrough(pilot);
  let calls=0;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'http://127.0.0.1:5678/api/presence/public/hyde-park-proof/enquiries');
    assert.deepEqual(Object.keys(options.headers).sort(),['content-type','x-pilot-node']);
    assert.equal(options.redirect,'error');
    const data=JSON.parse(options.body);
    assert.equal(data.enquiry_type,'viewing');assert.equal(data.source_type,'realm_doltone');
    calls++;
    if(calls===1)throw new DOMException('Timeout','TimeoutError');
    if(calls===2)return Response.json({ok:false},{status:500});
    if(calls===3)return Response.json({ok:true,data:{id:1,delivery_status:'failed'}},{status:201});
    return Response.json({ok:true,data:{id:1,delivery_status:'unrouted'}},{status:201});
  });
  for(let i=1;i<=3;i++){
    await assert.rejects(send(form),{code:'UNCERTAIN'});assert.equal(calls,i);
  }
  assert.deepEqual(await send(form),{captured:true,delivery:'unrouted'});assert.equal(calls,4);
});
