// Transport fixtures only. No changes to the installed lot registry or manifests.
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createStudio} from '../integrations/gigos/studio.mjs';
import {createRealmServer} from '../server/server.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=process.env.REALM_EVIDENCE;
mkdirSync(out,{recursive:true});
const venue=JSON.parse(readFileSync('worlds/doltone.json','utf8'));
const sample={schemaVersion:1,id:'signal-room',realmId:'presence-local',title:'Test lot',visibility:'public',units:'m',ownerTenantId:1,
  bounds:[-6,6,-6,6],spawn:{position:[0,1.6,4],target:[0,1,0]},environment:{preset:'day',intensity:1,fixture:1,diffusion:.5},
  entities:[{id:'threshold',label:'Return',kind:'portal',behavior:'portal',targetLot:'doltone',position:[0,0,-3],rotation:0,
    size:[2,2,.12],material:'wood',editable:false,solid:false,active:false}]};
const worlds=[venue,sample,{...sample,id:'private-control',title:'Private control',visibility:'private'}];
const visible=await createStudio(undefined,true);
const original=await createStudio();
const open=localStudio=>createRealmServer({worlds,staticRoot:'dist',localStudio,walkthrough:async()=>{throw Error('out of scope');}});
const enabled=open(visible), standard=open(original);
const browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
try {
  const url=await enabled.listen(),off=await standard.listen();
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.name));
  const api=page.context().request;
  for(const name of ['doors.js','places.css','places.js']){
    assert.equal((await api.get(off+'/ballroom/'+name)).status(),404);
    const response=await api.get(url+'/ballroom/'+name);
    assert.equal(response.status(),200);
    if(name.endsWith('.js'))assert.doesNotMatch(await response.text(),/ggm-christina|ggm-faithful-room|@mirak.fm|images\.unsplash\.com|private-control/i);
  }
  const shot=name=>page.screenshot({path:join(out,name+'.jpg'),quality:90});
  await page.goto(url+'/?capture=1&profile=performance');
  const waitFor=id=>page.waitForFunction(id=>window.realm?.connected&&realm.world.id===id&&realm.place?.fullQualityFrame,id);
  await waitFor('doltone');
  const actor=await page.evaluate(()=>realm.actor.id);
  const access=await api.get(url+'/api/worlds/private-control');assert.equal(access.status(),404);
  await page.locator('#lots').click();await page.getByText('Explore Presence rooms').click();
  const map=page.locator('.network-map');await map.waitFor();
  assert.doesNotMatch(await map.innerText(),/Private control/);
  await map.getByText(/Test lot/).click();await waitFor('signal-room');
  assert.ok(await page.locator('#event-modes').isHidden());assert.ok(await page.locator('#walkthrough').isHidden());
  await shot('transport-fixture');
  await page.locator('#lots').click();await page.getByText('Explore Presence rooms').click();
  await page.locator('.network-lot').click();await waitFor('doltone');
  await page.evaluate(()=>{realm.select('listening-portal');realm.act();});await waitFor('signal-room');
  await page.evaluate(()=>{realm.select('threshold');realm.act();});await waitFor('doltone');
  assert.equal(await page.evaluate(()=>realm.actor.id),actor);
  assert.equal(await page.locator('#scene canvas').count(),1);assert.deepEqual(errors,[]);
  console.log('Normal rehearsal assets hidden. No private fixture, contact or remote image references. Private control denied.');
  console.log('Directory and two-way 3D portals returned with one canvas and the same actor. Test lot only.');
}finally{await browser.close();await enabled.close();await standard.close();}
