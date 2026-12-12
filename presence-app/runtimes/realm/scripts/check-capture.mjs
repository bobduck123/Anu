import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {writeFile,mkdir,readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const req=createRequire(import.meta.url);
const {chromium}=req(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const out=process.argv[2]||await mkdtemp(path.join(tmpdir(),'presence-splats-'));
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server/cli.mjs','--db',out+'/test.sqlite','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
server.stderr.on('data',d=>process.stderr.write(d));
const url=await new Promise((ok,no)=>{server.stdout.on('data',d=>{const u=String(d).match(/http:\/\/[^\s]+/);if(u)ok(u[0]);});server.once('exit',n=>no(Error('Server '+n)));});
let browser;
const report={};
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu-rasterization']});
  const page=await browser.newPage({viewport:{width:1000,height:650}});
  const errors=[],requests=[],warnings=[];
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text());}if(m.type()==='warning')warnings.push(m.text());});
  page.on('request',r=>requests.push(r.url()));
  await page.goto(url+'/?lot=doltone&profile=standard&capture=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.realm?.place?.firstFrame&&realm.connected,undefined,{timeout:60000});
  report.defaultCaptureRequests=requests.filter(u=>/synthetic-relief|spark\.module/.test(u));
  const pose={position:[-2.51,1.03,15.75],target:[-2.6,.53,17.02]};
  async function photo(name){
    await page.evaluate(pose=>realm.place.pose(pose),pose);
    await page.waitForTimeout(1600);
    await page.locator('canvas').first().screenshot({path:out+'/'+name+'.png'});
  }
  await photo('before');
  requests.length=0;
  await page.goto(url+'/?lot=doltone&profile=standard&capture=1&overlay=synthetic-relief',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.realm?.place?.firstFrame&&realm.connected,undefined,{timeout:60000});
  await page.waitForFunction(()=>!!realm.place.capture,undefined,{timeout:30000}).catch(async e=>{console.log(await page.locator('body').innerText(),errors);throw e;});
  await photo('after');
  report.render=await page.evaluate(()=>{
    const p=realm.place,g=p.scene.getObjectByName('Synthetic brass relief'),s=p.scene.getObjectByName('Gaussian capture renderer');
    const gl=p.renderer.getContext();
    return {assetLabel:g.name,points:g.numSplats,state:g.isInitialized,worldPosition:g.position.toArray(),sparkRenderers:s?1:0,
      device:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      drawCalls:p.renderer.info.render.calls,proxy:p.world.entities.find(x=>x.id==='wed-011')};
  });
  await page.evaluate(()=>{realm.place.capture.dispose();realm.place.invalidate();});
  await photo('removed');
  report.detached=await page.evaluate(()=>!realm.place.scene.getObjectByName('Synthetic brass relief')&&!realm.place.scene.getObjectByName('Gaussian capture renderer'));
  report.errors=errors;report.warnings=warnings;report.foreignRequests=requests.filter(r=>r.startsWith('http')&&!r.startsWith(url));
  const photos=await Promise.all(['after','removed'].map(async n=>'data:image/png;base64,'+(await readFile(path.join(out,n+'.png'))).toString('base64')));
  report.pixelComparison=await page.evaluate(async photos=>{
    const bitmaps=await Promise.all(photos.map(async src=>{const im=new Image();im.src=src;await im.decode();return im;}));
    const buffers=bitmaps.map(img=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;});
    let changed=0;
    const [a,b]=buffers;
    for(let i=0;i<a.length;i+=4)if(Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])))>12)changed++;
    return {width:bitmaps[0].width,height:bitmaps[0].height,changedPixels:changed,percent:changed*400/a.length};
  },photos);
  await writeFile(out+'/browser.json',JSON.stringify(report,null,2));
  assert.equal(report.render.points,3542);assert.equal(report.detached,true);
  assert.deepEqual(report.defaultCaptureRequests,[]);assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.foreignRequests,[]);assert.ok(report.pixelComparison.percent>4);
  console.log(report);
}finally{await browser?.close();server.kill();}
