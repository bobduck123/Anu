import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRealmServer} from '../server/server.mjs';
import {localWalkthrough} from '../server/walkthrough.mjs';

const config=JSON.parse(readFileSync(0,'utf8'));
const require=createRequire(import.meta.url);
const resolved=JSON.parse(execFileSync(process.env.REALM_PYTHON||'python',
  ['scripts/manifest.py','resolve','--worlds','worlds','--contracts','contracts'],{encoding:'utf8',maxBuffer:32*1024*1024}));
if(config.events && config.connections){
  resolved.push(...JSON.parse(execFileSync(process.env.REALM_PYTHON||'python',
    ['scripts/manifest.py','resolve','--worlds','integrations/places/worlds','--contracts','integrations/places/contracts'],{encoding:'utf8'})));
}
const localStudio=config.events ? await (await import('../integrations/gigos/studio.mjs')).createStudio(undefined,config.connections) : undefined;
const server=createRealmServer({localStudio, ...(localStudio&&!config.connections?{host:'::1'}:{}),worlds:resolved.map(x=>x.world),staticRoot:'dist',editorInvite:randomUUID(),
  fallbacks:new Map(resolved.map(x=>[x.world.id,x.fallback])),
  seedDigests:new Map(resolved.map(x=>[x.world.id,x.digest])),
  walkthrough:localWalkthrough(config)});
const url=await server.listen();
if(config.demo){
  console.log('Synthetic pilot on '+(config.connections?url.replace('127.0.0.1','localhost'):url)+' (ends after one hour)');
  setTimeout(()=>server.close(),3600000);
}else{
  const out=process.env.REALM_EVIDENCE;
  assert.ok(out,'Set REALM_EVIDENCE to an output folder.');
  mkdirSync(out,{recursive:true});
  const report={lastTwoResponses:'simulated validation failure then ambiguous timeout',fallback:config.fallback,errors:[],requests:0};
  const save=()=>writeFileSync(path.join(out,'journey.json'),JSON.stringify(report,null,2));
  let browser;
  try{
    const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
    browser=await chromium.launch({args:config.fallback?['--disable-webgl']:['--use-angle=d3d11','--ignore-gpu-blocklist']});
    const context=await browser.newContext(config.fallback?
      {viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}:
      {viewport:{width:1440,height:900},recordVideo:{dir:out,size:{width:1152,height:720}}});
    const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push(error.name));
    page.setDefaultTimeout(15000);
    await page.goto(url+'/?capture=1');
    if(config.fallback)await page.locator('#plan').waitFor();
    else await page.waitForFunction(()=>window.realm?.connected&&realm.place?.fullQualityFrame);
    const shot=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:92});
    const pos=()=>page.evaluate(()=>window.realm?.place?.eye.toArray()||null);
    let before=await pos();
    const start=page.getByRole('button',{name:'Request a walkthrough'});
    await shot('entry');
    if(config.fallback){
      for(const id of ['options','views','lots']){
        await page.locator('#'+id).click();assert.ok(await start.isVisible());await page.keyboard.press('Escape');
      }
      await page.locator('#plan').click();await page.waitForURL('**/fallback.svg');await page.goBack();
      await start.waitFor();
    }
    if(config.events){
      try {
        if(config.connections)await (await import('./places-proof.mjs')).checkPlaces(page,report,shot,config.fallback);
        await (await import('./studio-proof.mjs')).checkEventStudio(page,url,report,shot,config.fallback);
      }
      catch(error){await shot('failed');throw error;}
      before=await pos();
    }
    await start.click();await page.keyboard.press('Escape');assert.ok(await start.evaluate(o=>o===document.activeElement));
    await start.click();const submit=page.getByRole('button',{name:'Send request'});
    await submit.click();assert.ok(await page.locator('#request input:invalid').count());
    if(process.env.AXE_MODULE){
      const {AxeBuilder}=require(process.env.AXE_MODULE);
      report.axe=(await new AxeBuilder({page}).include('#request').analyze()).violations.map(v=>v.id);
      assert.deepEqual(report.axe,[]);
    }
    const payload={name:'Fixture Visitor',email:'visitor@example.test',message:'May I see the window tables?',
      website:'',consent:true,form_started_at:Date.now()-3000};
    const send=(data,origin=url)=>context.request.post(url+'/api/walkthrough',{headers:{Origin:origin},data});
    assert.equal((await send(payload,'http://other.test')).status(),403);
    assert.equal((await send({...payload,slug:'other'})).status(),422);
    assert.equal((await send({...payload,form_started_at:Date.now()})).status(),422);
    assert.equal((await send({...payload,website:'bot'})).status(),422);
    assert.equal((await send({...payload,consent:false})).status(),422);
    await assert.rejects(localWalkthrough({...config,nodeId:config.nodeId+1})(payload),{status:404});
    report.boundaryChecks=['origin','wrong target','honeypot','consent','wrong node'];
    await page.getByLabel('Name',{exact:true}).fill(payload.name);
    await page.getByLabel('Email',{exact:true}).fill(payload.email);
    await page.getByLabel('What would you like to see?').fill(payload.message);
    await page.getByRole('checkbox').check();await shot('form');
    // Respect Flask's 1800 ms minimum form time even in a fast browser.
    await page.waitForTimeout(1850);
    await page.route('**/api/walkthrough',async route=>{
      report.requests++;await route.continue();
    });
    page.on('response',async res=>{
      if(res.url().endsWith('/api/walkthrough')){(report.httpSequence??=[]).push(res.status());save();}
    });
    const locked=page.evaluate(()=>new Promise(resolve=>document.querySelector('#request form')
      .addEventListener('submit',event=>{
        const button=event.submitter;
        resolve(button.disabled);
        button.click();
      },{once:true})));
    await submit.click();
    report.locked=await locked;
    assert.ok(report.locked);
    await page.waitForFunction(()=>!document.querySelector('#dismiss').disabled);
    report.receipt=await page.locator('#receipt').innerText();save();
    assert.match(report.receipt,/Request received/);
    assert.equal(report.requests,1);
    assert.match(await page.locator('#receipt').innerText(),/No email was sent/);
    await shot('receipt');await page.locator('#dismiss').click();
    assert.deepEqual(await pos(),before);
    assert.ok(await page.evaluate(()=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage),
      JSON.stringify(window.realm?.world??{})].some(x=>x.includes('visitor@example.test'))));
    await page.reload();await start.waitFor();assert.equal(report.requests,1);
    // Ambiguous response simulation is separate from the actual Flask capture.
    await page.unrouteAll();
    let attempts=0;
    await page.route('**/api/walkthrough',async route=>{
      attempts++;
      if(attempts===1)return route.fulfill({status:422,json:{error:'INVALID'}});
      await route.fulfill({status:504,json:{error:'UNCERTAIN'}});
    });
    await start.click();
    await page.getByLabel('Name',{exact:true}).fill('Timeout fixture');
    await page.getByLabel('Email',{exact:true}).fill(payload.email);
    await page.getByLabel('What would you like to see?').fill(payload.message);
    await page.getByRole('checkbox').check();await page.waitForTimeout(1850);
    await submit.click();await page.getByText(/Check your name/).waitFor();
    await submit.click();await page.getByText(/Receipt unconfirmed/).waitFor();
    await page.locator('#dismiss').click();await page.getByRole('button',{name:'Request status'}).click();
    assert.equal(attempts,2);assert.ok(await submit.isHidden());report.retryAfterValidation=true;report.noAmbiguousRetry=true;
    await shot('unconfirmed');await context.close();save();
    if(config.studio){
      const {checkStudio}=await import('./walkthrough-studio.mjs');
      try{await checkStudio(browser,config,out);report.studio=true;}
      catch(error){console.error(error.name,'Studio check failed');report.studio=false;}
    }
    assert.deepEqual(report.errors,[]);
  }finally{save();await browser?.close();await server.close();}
  if(config.studio)process.exit(report.studio?0:1);
}
