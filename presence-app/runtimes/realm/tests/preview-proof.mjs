import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRealmServer} from '../server/server.mjs';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const world=JSON.parse(readFileSync(path.join(root,'worlds','doltone.json')));
const service=createRealmServer({worlds:[world],staticRoot:path.join(root,'dist')});
const base=await service.listen();
let browser;
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--force_high_performance_gpu','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:760,height:480}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260));});
  page.on('requestfailed',r=>{
    if(r.url().endsWith('/pose') && r.failure().errorText==='net::ERR_ABORTED')return;
    errors.push(r.url().split('/').slice(-2).join('/')+' '+r.failure().errorText);
  });
  await page.goto(base+'/?capture&profile=preview',{waitUntil:'domcontentloaded'});
  const started=Date.now();
  await page.waitForFunction(()=>window.realm?.place?.preview?.samples()>=4||window.realm?.place?.failedPreview,null,{timeout:190000});
  assert.match(await page.locator('#samples').innerText(),/\d+ \/ 64 samples/);
  const info=await page.evaluate(()=>({label:realm.place.preview?.label,samples:realm.place.preview?.samples(),firstFrame:realm.place.firstFrame,environmentWidth:realm.place.hdr?.image.width,failed:!!realm.place.failedPreview,feedback:document.getElementById('feedback').textContent}));
  const evidence=process.env.REALM_EVIDENCE||path.join(root,'.local','proof');mkdirSync(evidence,{recursive:true});
  await page.screenshot({path:path.join(evidence,'architectural-preview.jpg')});
  const data={progress:await page.locator('#samples').innerText(),...info,elapsedMs:Date.now()-started,errors};writeFileSync(path.join(evidence,'architectural-preview.json'),JSON.stringify(data,null,2));console.log(JSON.stringify(data));
  assert.equal(info.failed,false);assert.equal(info.label,'Path traced');assert.ok(info.samples>=4);assert.ok(info.environmentWidth>=512);assert.deepEqual(errors,[]);
}finally{await browser?.close();await service.close();}
