import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const scratch=mkdtempSync(path.join(tmpdir(),'realm-arranger-'));
const evidence=process.env.REALM_EVIDENCE;
if(evidence)mkdirSync(evidence,{recursive:true});
const child=spawn(process.execPath,['server/cli.mjs','--port','0','--db',path.join(scratch,'test.sqlite')],{
  cwd:root,env:{...process.env,REALM_EDITOR_INVITE:'synthetic-arranger-proof'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let browser;
try{
  let stderr='';child.stderr.on('data',data=>stderr+=String(data));
  const lines=createInterface({input:child.stdout});
  const origin=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('Realm startup timeout')),12000);
    lines.on('line',line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);ok(m[0]);}});
    child.once('exit',()=>{clearTimeout(timer);no(Error(stderr.slice(-800)));});
  });
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const url=origin+'/?lot=doltone&profile=performance&capture=1';
  await page.goto(url);await page.waitForFunction(()=>window.realm?.connected);
  assert.equal(await page.locator('#arrange').isHidden(),true);
  await page.locator('#views').click();
  assert.ok((await page.getByLabel('Objects in this place').locator('option').allTextContents()).every(s=>!s.includes('wed-')));
  await page.getByText('Find yourself on the plan').click();
  await page.getByRole('img',{name:/Provisional room plan/}).waitFor();
  await page.getByRole('button',{name:'Take the nearest seat'}).click();
  assert.equal(await page.evaluate(()=>realm.place.seated),true);
  await page.locator('#action').click();assert.equal(await page.evaluate(()=>realm.place.seated),false);
  await page.goto(url+'#invite=synthetic-arranger-proof');await page.reload();
  await page.getByRole('button',{name:'Arrange',exact:true}).click();
  await page.getByRole('heading',{name:'Arrange tables'}).waitFor();
  assert.equal(await page.evaluate(()=>realm.world.id),'doltone-design');
  const table=page.getByLabel('Table',{exact:true});
  assert.equal(await table.locator('option:checked').textContent(),'Guest table 1');
  const labels=await table.locator('option').allTextContents();
  assert.ok(labels.includes('Bridal table'));assert.ok(labels.includes('Guest table 19'));assert.ok(labels.every(l=>!l.includes('wed-')));
  const group=()=>page.evaluate(()=>realm.world.entities.filter(e=>e.group==='set-wed-t1').map(e=>e.position));
  const from=await group();

  // Use the normal fixture action before returning to the arranger.
  const switchId=await page.evaluate(()=>realm.world.entities.find(e=>e.behavior==='switch'&&e.asset?.startsWith('gigos:chandelier-')).id);
  await page.locator('#views').click();await page.getByLabel('Objects in this place').selectOption(switchId);
  await page.locator('#action').click();await page.getByText('Adjust this fixture',{exact:true}).click();
  await page.getByLabel('Colour temperature (K)').fill('4100');
  await page.getByRole('button',{name:'Apply fixture'}).click();
  await page.waitForFunction(id=>realm.world.entities.find(e=>e.id===id).light?.kelvin===4100,switchId);
  await page.locator('#arrange').click();
  const point=await page.evaluate(()=>{
    const {place,world}=realm,rect=place.canvas.getBoundingClientRect();
    for(const chair of world.entities.filter(e=>e.group==='set-wed-t1'&&e.kind==='chair')){
      for(const y of [.45,.72,.85]){
        const p=place.eye.clone().set(chair.position[0],y,chair.position[2]).project(place.camera);
        const x=rect.left+(p.x+1)*rect.width/2,screenY=rect.top+(1-p.y)*rect.height/2;
        if(document.elementFromPoint(x,screenY)===place.canvas&&place.pickId(x,screenY)===chair.id)return {x,y:screenY};
      }
    }
  });
  assert.ok(point,'A visible chair in the selected table group must be pickable');
  await page.mouse.move(point.x,point.y);await page.mouse.down();
  assert.equal(await page.evaluate(()=>realm.place.drag?.entity.id),'wed-t1');
  await page.mouse.move(point.x+56,point.y,{steps:8});
  assert.equal(await page.evaluate(()=>Boolean(realm.place.ghost)),true);
  const command=page.waitForResponse(r=>r.url().endsWith('/commands'));
  await page.mouse.up();assert.equal((await command).status(),200);await page.waitForFunction(()=>!realm.busy);
  const after=await group(),dx=after[0][0]-from[0][0],dz=after[0][2]-from[0][2];
  assert.ok(Math.abs(dx)+Math.abs(dz)>.1);
  from.forEach((p,i)=>{assert.ok(Math.abs(after[i][0]-p[0]-dx)<.0002);assert.ok(Math.abs(after[i][2]-p[2]-dz)<.0002);});
  const movedRevision=await page.evaluate(()=>realm.revision);
  assert.match(await page.locator('[data-arranger-revision]').textContent(),new RegExp('Revision '+movedRevision+'$'));
  await page.getByLabel('Layout name').fill('Evening reception');
  await page.getByRole('button',{name:'Save layout',exact:true}).click();
  await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent.includes('Saved layout'));
  const saved=await page.evaluate(async()=>(await realm.api('snapshots')).snapshots);
  assert.ok(saved.some(s=>s.name==='Evening reception'&&s.revision===movedRevision));
  if(evidence)await page.screenshot({path:path.join(evidence,'arranger-desktop.jpg'),type:'jpeg',quality:85});
  await page.getByRole('button',{name:'Undo',exact:true}).click();await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent==='Change undone.');
  assert.deepEqual(await group(),from);
  assert.equal(await page.evaluate(id=>realm.world.entities.find(e=>e.id===id).light.kelvin,switchId),4100);
  assert.match(await page.locator('[data-comparison]').innerText(),/25 cm from saved/);
  await page.getByLabel('Room lighting').selectOption(switchId);
  await page.getByLabel('Colour temperature (K)').fill('3350');
  await page.getByRole('button',{name:'Apply fixture'}).click();
  await page.waitForFunction(id=>!realm.busy&&realm.world.entities.find(e=>e.id===id).light.kelvin===3350,switchId);
  await page.getByRole('button',{name:'Saved layouts'}).click();
  await page.getByLabel('Select a layout').selectOption('Evening reception');
  await page.getByRole('button',{name:'Restore layout'}).click();
  await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent==='Layout restored.');
  assert.deepEqual(await group(),after);
  assert.equal(await page.evaluate(id=>realm.world.entities.find(e=>e.id===id).light.kelvin,switchId),4100);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent==='Change undone.');
  assert.deepEqual(await group(),from);
  await page.locator('#build').click();
  await page.getByText('Versions and interchange',{exact:true}).click();
  await page.getByRole('button',{name:'Load a saved configuration'}).click();
  await page.getByLabel('Saved configurations').selectOption('Evening reception');await page.getByRole('button',{name:'Restore selected'}).click();
  await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent==='Configuration restored.');
  assert.deepEqual(await group(),after);
  assert.equal(await page.evaluate(id=>realm.world.entities.find(e=>e.id===id).light.kelvin,switchId),4100);
  await page.setViewportSize({width:390,height:844});await page.locator('#arrange').click();
  await table.selectOption({label:'Guest table 2'});await page.getByRole('button',{name:'Move table 25 cm east'}).click();
  await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent.includes('Guest table 2 and chairs moved.'));
  await page.locator('#panel').evaluate(el=>el.scrollTop=0);
  const panel=await page.locator('#panel').boundingBox();
  assert.ok(panel.y>460,'Drawer leaves the upper portion of the touch viewport usable');
  const notice=await page.locator('#feedback').boundingBox(),nav=await page.locator('nav').boundingBox();
  assert.ok(notice.y>=nav.y+nav.height&&notice.y+notice.height<340,'Feedback clears navigation and the table');
  if(evidence)await page.screenshot({path:path.join(evidence,'arranger-mobile.jpg'),type:'jpeg',quality:85});
  const deskNavigation=page.context().waitForEvent('request',r=>r.url()==='http://127.0.0.1:4399/presence-event');
  await page.context().route('http://127.0.0.1:4399/presence-event',route=>route.fulfill({status:200,contentType:'text/plain',body:'Isolated destination check'}));
  await page.getByRole('button',{name:'Open private seating desk'}).click();await deskNavigation;
  const touch=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  touch.on('pageerror',e=>errors.push(e.message));
  await touch.goto(url);
  await touch.waitForFunction(()=>window.realm?.place?.fullQualityFrame);
  const arrow=touch.getByRole('button',{name:'Walk forward'});
  await arrow.focus();
  for(const key of ['Enter','Space']){
    const z=await touch.evaluate(()=>realm.place.eye.z);
    await touch.keyboard.press(key);
    await touch.waitForFunction(before=>realm.place.eye.z<before-.01&&!realm.place.keys.size,z,{timeout:3500});
  }
  const stopped=await touch.evaluate(()=>realm.place.eye.z);
  await touch.waitForTimeout(300);
  assert.equal(await touch.evaluate(()=>realm.place.eye.z),stopped);
  await touch.close();
  assert.deepEqual(errors,[]);
  const result={browser:browser.version(),authorizedLot:'doltone-design',visitorArrangeHidden:true,namedTableSets:labels.length-1,
    gesture:'dragged a chair by pointer',groupSize:from.length,deltaMeters:[dx,dz],namedLayout:saved[0],undoVerified:true,
    coarseKeyboard:['Enter','Space'],noticeClearsNav:true,seatShortcut:true,restoredInArrange:true,adjustedInArrange:3350,restoredInAdvancedBuild:true,fixtureKelvinAfterUndoAndRestore:4100,mobileViewport:[390,844],mobileVisibleCanvasHeight:panel.y,
    seatingDesk:'original local destination requested; isolated routing check',pageErrors:errors};
  if(evidence)writeFileSync(path.join(evidence,'arranger-proof.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{
  await browser?.close();
  if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}
  rmSync(scratch,{recursive:true,force:true});
}
