import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicLayout,privateDesignLayout,applyToPrivateDesign,venueLayoutCommands} from '../integrations/gigos/layout.js';
import {roomKit,moveSet,designChanges,snapChanged,newEntity} from '../client/build-mode.js';
import {lightDefaults} from '../shared/light.js';
import {walkable} from '../client/motion.js';
import {applyOperations} from '../server/operations.mjs';

const venue=JSON.parse(readFileSync(new URL('../worlds/doltone.json',import.meta.url)));
const table=venue.entities.find(e=>e.id==='wed-t1');
const privateEvent={schema:'gigos.event-design/1',venueId:'doltone-hyde-park-ballroom',venueRevision:1,
  instances:[{id:table.id,assetId:table.asset.slice(6),x:0,y:0,z:0,heading:90}],
  seating:{guests:[{id:'guest-1',name:'Synthetic Guest'}],assignments:{'guest-1':'wed-t1-c1'}},
  photos:{surfaces:{private:{mediaIds:['private-only']}}},lighting:{timeline:[{name:'Speeches'}]}};
test('an event retains its own seating, media and lighting across a placement round trip',()=>{
  const handoff=applyToPrivateDesign(privateEvent,publicLayout(venue));
  assert.equal(handoff.count,1);assert.deepEqual(handoff.design.seating,privateEvent.seating);
  assert.deepEqual(handoff.design.photos,privateEvent.photos);assert.deepEqual(handoff.design.lighting,privateEvent.lighting);
  const outgoing=privateDesignLayout(handoff.design);
  assert.deepEqual(Object.keys(outgoing).sort(),['format','items','venueId']);
  assert.equal(JSON.stringify(outgoing).includes('guest-1'),false);
  assert.deepEqual(venueLayoutCommands(venue,outgoing),[]);
  const original=privateDesignLayout(privateEvent);assert.ok(venueLayoutCommands(venue,original).length);
  assert.deepEqual(privateEvent.instances[0].x,0);
});
test('unsupported venue versions and mismatched assets cannot alter a layout',()=>{
  assert.throws(()=>privateDesignLayout({...privateEvent,venueRevision:2}));
  const l=privateDesignLayout(privateEvent);l.items[0].assetId='wrong';assert.deepEqual(venueLayoutCommands(venue,l),[]);
  l.items[0].position[0]=NaN;assert.throws(()=>venueLayoutCommands(venue,l));
});
const empty={...venue,id:'test',bounds:[-8,8,-8,8],entities:[],footprint:undefined};
test('dragging one axis keeps off-grid height and depth',()=>{
  assert.deepEqual(snapChanged([-.28,.011,-2.6],[-.75,.011,-2.6],.25),[-.25,.011,-2.6]);
});
test('table settings pass through interchange and only apply to supported venue furniture',()=>{
  const op={type:'style',id:table.id,variant:'cleared'};
  const changed=applyOperations(venue,[op]);
  assert.deepEqual(designChanges(venue,changed),[op]);
  assert.throws(()=>applyOperations(venue,[{...op,variant:'unregistered'}]));
  const chair=venue.entities.find(e=>e.kind==='chair');
  assert.throws(()=>applyOperations(venue,[{...op,id:chair.id}]));
});
test('fixture controls survive interchange and reject unsupported lamp settings',()=>{
  const world=applyOperations(empty,[{type:'add',entity:newEntity('light',[0,0,0])}]);
  const id=world.entities[0].id, light={...lightDefaults,type:'area',kelvin:2700,output:1.8,emissivity:0};
  const changed=applyOperations(world,[{type:'lighting',id,light}]);
  assert.deepEqual(applyOperations(world,designChanges(world,changed)),changed);
  assert.throws(()=>applyOperations(world,[{type:'lighting',id,light:{...light,kelvin:100000}}]));
  assert.throws(()=>applyOperations(venue,[{type:'lighting',id:table.id,light}]));
});
test('place a modular room with a real, reversible doorway in a single operation',()=>{
  const room=applyOperations(empty,roomKit([0,0,0]));assert.equal(room.entities.length,9);
  const door=room.entities.find(e=>e.kind==='door');
  assert.equal(walkable(room,0,1.5,.10),false);
  const opened=applyOperations(room,[{type:'interact',id:door.id}]);assert.equal(walkable(opened,0,1.5,.10),true);
  const shifted=applyOperations(opened,moveSet(opened,door,[1,0,1.5],true));
  assert.ok(shifted.entities.every((e,i)=>Math.abs(e.position[0]-opened.entities[i].position[0]-1)<.001));
  assert.deepEqual(designChanges(shifted,shifted),[]);
});
test('world interchange rejects another lot and submits the resulting operations for normal validation',()=>{
  assert.throws(()=>designChanges(venue,{...venue,id:'other'}));
  const unsafe=structuredClone(venue);unsafe.entities.find(e=>e.id===table.id).position=[200,0,1];
  assert.throws(()=>applyOperations(venue,designChanges(venue,unsafe)));
});
