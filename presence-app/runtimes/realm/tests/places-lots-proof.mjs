// Opt-in room installations. No changes to the installed lot registry or manifests.
import {execFileSync} from 'node:child_process';
import {walkable} from '../client/motion.js';
import {checkPlaces} from './places-proof.mjs';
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
const rooms=JSON.parse(execFileSync('python',['scripts/manifest.py','resolve','--worlds','integrations/places/worlds','--contracts','integrations/places/contracts'],{encoding:'utf8'}));
for(const {world} of rooms){
  for(const view of [world.spawn,...world.cameras]){
    const [x,,z]=view.position;
    assert.ok(walkable(world,x,z),world.id+' '+view.label+' inside obstacle');
  }
}
const worlds=[venue,...rooms.map(item=>item.world),{...venue,id:'private-control',title:'Private control',visibility:'private'}];
const visible=await createStudio(undefined,true);
const original=await createStudio();
const open=localStudio=>createRealmServer({worlds:localStudio.connections?worlds:[venue],staticRoot:'dist',localStudio,walkthrough:async()=>{throw Error('out of scope');}});
const enabled=open(visible), standard=open(original);
const browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
try {
  const url=await enabled.listen(),off=await standard.listen();
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on('pageerror',e=>{console.warn(e.message);errors.push(e.name);});
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,480));});
  page.on('response',res=>{if(res.status()>=400)console.log(res.status(),res.url());});
  const api=page.context().request;
  for(const name of ['doors.js','places.css','rooms/listening/system.glb']){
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
  const offPage=await browser.newPage();
  await offPage.goto(off+'/?capture=1');
  await offPage.waitForFunction(()=>window.realm?.lots?.length);
  assert.deepEqual(await offPage.evaluate(()=>realm.lots.map(l=>l.id)),['doltone']);
  await offPage.close();
  const report={};
  await checkPlaces(page,report,shot,false);
  console.log(JSON.stringify(report));
  await page.evaluate(()=>{realm.select('listening-portal');realm.act();});await waitFor('signal-room');
  await page.locator('#room').click();
  assert.equal(await page.locator('#panel [aria-pressed=true]').innerText(),'Blue Hour');
  await page.locator('#lots').click();await page.getByText(/Doltone House/).last().click();await waitFor('doltone');
  assert.equal(await page.evaluate(()=>realm.actor.id),actor);
  assert.equal(await page.locator('#scene canvas').count(),1);assert.deepEqual(errors,[]);
  console.log('Normal rehearsal assets hidden. No private fixture, contact or remote image references. Private control denied.');
  console.log('Directory and 3D portal returned with one canvas and the same actor. Native rooms.');
}finally{await browser.close();await enabled.close();await standard.close();}
