import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';

const require=createRequire(import.meta.url);
const engine=process.env.REALM_BROWSER||'chromium';
const driver=require(process.env.PLAYWRIGHT_MODULE||'playwright')[engine];
const dir=mkdtempSync(path.join(tmpdir(),'plan-')),out=process.env.REALM_EVIDENCE||dir;
mkdirSync(out,{recursive:true});
const invite=randomUUID();
const child=spawn(process.execPath,['server/cli.mjs','--port','0','--db',path.join(dir,'isolated.sqlite')],
  {windowsHide:true,env:{...process.env,REALM_EDITOR_INVITE:invite},stdio:['ignore','pipe','pipe']});
const report={engine,paths:[],errors:[],axe:[]};
let browser;
try{
  const [buf]=await once(child.stdout,'data'),base=String(buf).match(/http:\/\/127.0.0.1:\d+/)[0];
  browser=await driver.launch({args:engine==='chromium'?['--ignore-gpu-blocklist','--use-angle=d3d11']:[]});
  for(const [width,height] of [[1440,900],[390,844],[320,568]]){
    for(const test of ['options','views','lots','Escape','Back']){
      const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,reducedMotion:'reduce'});
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>report.errors.push([width,test,e.message]));
      await page.addInitScript(()=>{
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(name,...args){
          return name.includes('webgl')?null:get.call(this,name,...args);
        };
      });
      await page.goto(base);
      const link=page.getByRole('link',{name:'Open accessible floor plan'});
      await link.waitFor();
      const check=async()=>{
        assert.ok(await link.isVisible());
        assert.ok(await page.locator('#schematic').evaluate(o=>o.naturalWidth>0));
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        assert.ok(await page.locator('#place').evaluate(o=>o.scrollWidth<=o.clientWidth),'container overflow at '+width);
        assert.doesNotMatch(await page.locator('body').innerText(),/THREE|WebGLRenderer|undefined/);
        assert.ok(await page.locator('#retry').isEnabled());
      };
      await page.waitForFunction(()=>document.querySelector('#schematic').naturalWidth);
      if(test==='Back'){
        await link.click();await page.waitForURL('**/fallback.svg');
        assert.match(await page.title(),/floor plan/i);
        await page.goBack();await link.waitFor();
        await page.waitForFunction(()=>document.querySelector('#schematic').naturalWidth);
      }else if(test!=='Escape'){
        await page.locator('#'+test).click();
        if(test==='views')assert.ok(await page.getByRole('button',{name:'Long axis'}).isDisabled());
        await check();
      }
      await page.keyboard.press('Escape');await check();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'plan-title');
      await page.keyboard.press('Tab');
      const tabTarget=await page.evaluate(()=>document.activeElement.id||document.activeElement.tagName);
      assert.equal(tabTarget,'plan',engine+' Tab must reach the accessible plan');
      assert.ok(await link.evaluate(o=>o===document.activeElement));
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'retry');
      await page.keyboard.press('Shift+Tab');
      assert.ok(await link.evaluate(o=>o===document.activeElement));
      if(test==='options'){
        await page.screenshot({path:path.join(out,'plan-'+width+'.jpg'),quality:91});
        if(process.env.AXE_MODULE){
          const {AxeBuilder}=require(process.env.AXE_MODULE);
          const a=await new AxeBuilder({page}).analyze();
          report.axe.push({width,violations:a.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])});
        }
        await page.evaluate(()=>document.body.style.zoom='200%');
        await check();
        await page.locator('#retry').click();await page.getByText(/couldn’t open/).waitFor();
        await check();
      }
      report.paths.push({width,test,tabTarget});await context.close();
    }
  }
  if(engine==='chromium'){
    const page=await browser.newPage();
    page.on('pageerror',e=>report.errors.push(e.message));
    await page.route('**/api/worlds/doltone',route=>route.abort(),{times:1});
    await page.goto(base+'/?capture=1&profile=performance#invite='+invite);
    await page.getByText('Connection interrupted').waitFor();
    assert.ok(await page.locator('#plan').isHidden());
    await page.getByRole('button',{name:'Reconnect'}).click();
    await page.waitForFunction(()=>window.realm?.place?.fullQualityFrame);
    await page.evaluate(()=>realm.place.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await page.locator('#plan').waitFor();
    await page.locator('#retry').click();
    await page.waitForFunction(()=>realm.connected&&realm.place?.fullQualityFrame);
    assert.equal(await page.locator('#scene canvas').count(),1);
    assert.ok(await page.locator('#fallback').isHidden());report.recovered=true;
    await page.evaluate(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:get.call(this,type,...args);};
    });
    await page.locator('#arrange').click();await page.locator('#plan').waitFor();
    assert.ok(await page.locator('#arrange').isHidden());
    assert.equal(await page.evaluate(()=>realm.world.id),'doltone-design');
    report.designerRecovery=true;
    await page.close();

    // A terminal response to an EventSource will not open itself again.
    // Require a fresh subscription on transient failure, and none after
    // revoking the synthetic session through the existing sign-out route.
    const lost=await browser.newPage();
    lost.on('pageerror',e=>report.errors.push(e.message));
    let attempts=0;
    await lost.route('**/api/worlds/doltone/events',route=>{
      attempts++;
      return attempts===1?route.fulfill({status:503,body:'temporary outage'}):route.continue();
    });
    await lost.goto(base+'/?capture=1&lot=doltone&profile=performance');
    await lost.waitForFunction(()=>window.realm?.connected&&realm.place?.fullQualityFrame);
    assert.equal(attempts,2);
    assert.equal(await lost.evaluate(async()=>(await fetch('/api/session',{method:'DELETE'})).status),204);
    await lost.getByText('Connection interrupted').waitFor();
    assert.equal(await lost.locator('#scene canvas').count(),0);
    assert.equal(await lost.evaluate(()=>realm.connected),false);
    assert.equal(attempts,2);
    report.terminalFailureRecovered=true;report.signOutStoppedRetries=true;await lost.close();

    // Simulate a changed grant on the second read. edit is false for
    // both public reads, only the entitlement to a private lot changes.
    const changed=await browser.newPage();
    changed.on('pageerror',e=>report.errors.push(e.message));
    let reads=0;
    await changed.route('**/api/worlds/doltone',async route=>{
      const response=await route.fetch(),json=await response.json();
      assert.ok(json.permissions.designLot&&!json.permissions.edit);
      if(++reads>1)delete json.permissions.designLot;
      await route.fulfill({response,json});
    });
    await changed.route('**/api/worlds/doltone/events',route=>route.fulfill({status:503,body:'outage'}),{times:1});
    await changed.goto(base+'/?capture=1&profile=performance&lot=doltone#invite='+invite);
    await changed.getByText('Connection interrupted').waitFor();
    assert.equal(reads,2);
    assert.ok(await changed.locator('#arrange').isHidden()&&await changed.locator('#build').isHidden());
    await changed.getByRole('button',{name:'Reconnect'}).click();
    await changed.waitForFunction(()=>realm.connected&&realm.place?.fullQualityFrame);
    assert.ok(await changed.locator('#arrange').isHidden()&&await changed.locator('#build').isHidden());
    report.simulatedDesignGrantChange=true;await changed.close();
  }
  assert.deepEqual(report.errors,[]);
  for(const a of report.axe)assert.deepEqual(a.violations,[]);
}finally{
  writeFileSync(path.join(out,'fallback.json'),JSON.stringify(report,null,2));
  await browser?.close();child.kill();
}
