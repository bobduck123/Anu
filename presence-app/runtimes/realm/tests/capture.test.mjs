import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {captureAnchor,relief,verifyCapture} from '../integrations/capture/catalog.js';
import {fixtureBytes} from '../integrations/capture/generate-fixture.mjs';
import {walkable} from '../client/motion.js';

const world=JSON.parse(await readFile(new URL('../worlds/doltone.json',import.meta.url)));
test('synthetic Gaussian fixture matches its exact provenance and refuses modified data',async()=>{
  const bytes=await readFile(new URL('..'+relief.url,import.meta.url));
  assert.deepEqual(bytes,fixtureBytes);
  await verifyCapture(bytes);
  const damaged=Buffer.from(bytes);damaged[damaged.length-7]^=1;
  await assert.rejects(()=>verifyCapture(damaged),/integrity/);
  await assert.rejects(()=>verifyCapture(bytes.subarray(1)),/size/);
  const body=bytes.indexOf('end_header\n')+11;
  assert.equal((bytes.length-body)/56,relief.count);
  const coordinates=Array.from({length:3},()=>[]);
  for(let i=0;i<relief.count;i++)for(let axis=0;axis<3;axis++){
    coordinates[axis].push(bytes.readFloatLE(body+i*56+axis*4));
  }
  const span=axis=>Math.max(...coordinates[axis])-Math.min(...coordinates[axis]);
  assert.ok(Math.abs(span(0)-relief.width)<1e-6 && Math.abs(span(1)-relief.height)<1e-6);
  assert.ok(span(2)>.01 && span(2)<.045);
});
test('capture follows a validated proxy and cannot replace mesh collision or inventory',()=>{
  assert.equal(captureAnchor('https://example.org/arbitrary-file',world),null);
  assert.equal(captureAnchor(relief.key,{...world,id:'other'}),null);
  assert.equal(captureAnchor(relief.key,{...world,entities:[]}),null);
  const e=world.entities.find(e=>e.id===relief.anchorId);
  assert.deepEqual(e.size,[1.6,1.05,.7]);
  assert.equal(e.behavior,'inventory');
  assert.equal(walkable(world,e.position[0],e.position[2]),false);
  const initial=captureAnchor(relief.key,world);
  assert.equal(initial.scale,1);
  assert.ok(Math.abs(initial.position[2]-(e.position[2]-.354))<1e-6);
  const transformed={...e,position:[1,0,2],rotation:Math.PI/2,size:[3.2,2.1,1.4]};
  const next={...world,entities:[transformed]};
  const changed=captureAnchor(relief.key,next);
  assert.equal(changed.scale,2);assert.ok(Math.abs(changed.position[0]-.292)<1e-9);assert.deepEqual(changed.position.slice(1),[1.05,2]);
  assert.equal(walkable(next,1,2),false);
  assert.equal(captureAnchor(relief.key,{...next,entities:[{...transformed,solid:false}]}),null);
});
