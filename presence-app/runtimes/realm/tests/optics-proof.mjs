import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRealmServer} from '../server/server.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const world=JSON.parse(await readFile(new URL('../worlds/doltone.json',import.meta.url)));
const invite=randomBytes(24).toString('hex');
const service=createRealmServer({worlds:[world],editorInvite:invite,staticRoot:path.join(root,'dist')});
const base=await service.listen(),out=process.env.REALM_EVIDENCE||path.join(root,'.local','optics');
await mkdir(out,{recursive:true});let browser;
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist','--force_high_performance_gpu']});
  const errors=[],results=[];
  for(const profile of ['standard','high']){
    const page=await browser.newPage({viewport:{width:1200,height:750}});
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500));});
    await page.goto(base+'/?capture&profile='+profile+'#invite='+invite,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.realm?.connected&&realm.place.fullQualityFrame&&realm.place.bakedLighting&&realm.place.hdr,null,{timeout:90000});
    await page.getByRole('button',{name:'Experience settings'}).click();await page.getByRole('button',{name:'Lighting',exact:true}).click();
    await page.getByLabel('Time of day').selectOption('dusk');await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Views',exact:true}).click();await page.getByRole('button',{name:'Place setting'}).click();
    await page.waitForFunction(()=>realm.place.scene.getObjectByName('Jacaranda leafy crowns'));
    await page.screenshot({path:path.join(out,'table-'+profile+'.jpg'),type:'jpeg',quality:92});
    const result=await page.evaluate(()=>{
      const p=realm.place,group=p.scene.getObjectByName('Movable venue furniture'),material=group.children.find(m=>m.material.name==='crystalGlass')?.material;
      const gl=p.renderer.getContext();return {profile:p.profile,draws:p.draws,roomProbe:!!p.bakedLighting,transmission:material?.transmission,screenRefraction:material?.customProgramCacheKey().includes('room-refract'),glError:gl.getError()};
    });
    assert.equal(result.glError,0);if(profile==='high')assert.ok(result.transmission>.95);else assert.equal(result.screenRefraction,true);
    results.push(result);await page.close();
  }
  await writeFile(path.join(out,'optics.json'),JSON.stringify({results,errors},null,2));console.log(JSON.stringify({results,errors}));assert.deepEqual(errors,[]);
}finally{await browser?.close();await service.close();}
