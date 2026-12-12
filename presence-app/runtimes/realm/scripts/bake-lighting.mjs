import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {createRealmServer} from '../server/server.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=(await build({absWorkingDir:root,entryPoints:['scripts/probe-baker.js'],bundle:true,write:false,format:'esm',minify:true})).outputFiles[0].contents;
const world=JSON.parse(await readFile(new URL('../worlds/doltone.json',import.meta.url)));
const service=createRealmServer({worlds:[world],staticRoot:fileURLToPath(new URL('../dist/',import.meta.url))});
const origin=await service.listen();let browser;
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--force_high_performance_gpu','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:520,height:360}});
  await page.route(origin+'/offline-baker.js',route=>route.fulfill({contentType:'text/javascript',body:Buffer.from(source)}));
  await page.goto(origin+'/?capture&bake&profile=standard',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.realm?.connected&&realm.place.hdr?.image.width>0,null,{timeout:90000});
  const atlas=await page.evaluate(async()=>await (await import('/offline-baker.js')).bake(realm.place));
  if(!Object.values(atlas.presets).every(rows=>rows.length===20&&rows.every(r=>r.length===27&&r.every(Number.isFinite)&&r[0]>0)))throw Error('Incomplete bake');
  await writeFile(new URL('../assets/gigos-irradiance.json',import.meta.url),JSON.stringify(atlas)+'\n');
  console.log('Baked 60 measured probes from 360 cubemap faces across three lighting presets.');
}finally{await browser?.close();await service.close();}
