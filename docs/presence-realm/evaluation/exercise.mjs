import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'C:/Dev/presence-sydney-rail/presence-app/node_modules/playwright');
const discrete = process.argv.includes('--discrete');
const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), discrete ? 'observations-discrete' : 'observations');
fs.mkdirSync(directory,{recursive:true});
const base = process.argv[2];
const browser = await chromium.launch({args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', ...(discrete ? ['--force_high_performance_gpu'] : [])]});
const viewport = {width:1440, height:900};
const results = {utc:new Date().toISOString(), browser:browser.version(), cpu:os.cpus()[0].model, cores:os.cpus().length, os:os.release(), viewport, dpr:1, errors:[]};
const data = () => fs.writeFileSync(path.join(directory, 'exercise.json'), JSON.stringify(results,null,2));
function distribution(values) {
  const sorted = [...values].sort((a,b)=>a-b);
  const p = n => sorted[Math.ceil(n*sorted.length)-1];
  return {n:sorted.length, p50:p(.5), p95:p(.95), p99:p(.99), max:sorted.at(-1), raw:values};
}
async function load(context) {
  const p = await context.newPage();
  p.on('pageerror', e=>results.errors.push(String(e)));
  const t = Date.now();
  await p.goto(base);
  await p.waitForFunction(()=>window.hp?.viewer.firstFrame,null,{timeout:90000});
  results.navigationToFirstFrameMs ??= Date.now()-t;
  await p.waitForFunction(()=>window.hp.viewer.timings.gpuFrameMs!=null,null,{timeout:30000});
  return p;
}
async function edit(p, recordFrames) {
  await p.locator('.mode-tab[data-app-mode=design]').click();
  await p.getByRole('button',{name:'Plan',exact:true}).click();
  await p.waitForTimeout(1600);
  const target = await p.evaluate(()=>{
    const {store,viewer:v} = window.hp;
    const table = store.design.instances.find(i=>i.assetId==='table-round-180' && Math.abs(i.x)>2);
    const point = v.activeCamera.position.clone().set(table.x,.78,table.z).project(v.activeCamera);
    const rect = v.renderer.domElement.getBoundingClientRect();
    return {id:table.id, x:table.x,z:table.z, sx:rect.left + (point.x + 1)*rect.width/2, sy:rect.top + (1-point.y)*rect.height/2};
  });
  if (recordFrames) await p.evaluate(()=>{window.renderSamples.length=0; window.renderStarts.length=0;});
  await p.mouse.move(target.sx,target.sy);
  await p.mouse.down();
  for (let i=1;i<=24;i++){
    await p.mouse.move(target.sx + i*2, target.sy);
    await p.waitForTimeout(30);
  }
  await p.mouse.up();
  const after = () => p.evaluate(id=>{
    const table=window.hp.store.design.instances.find(i=>i.id===id);
    return {x:table.x,z:table.z,heading:table.heading};
  },target.id);
  const moved = await after();
  if(recordFrames) {
    const sample = await p.evaluate(()=>({cost:window.renderSamples.slice(), cadence:window.renderStarts.slice(1).map((x,i)=>x-window.renderStarts[i])}));
    results.dragFrameCostMs=distribution(sample.cost); results.dragFrameIntervalMs=distribution(sample.cadence);
  }
  await p.keyboard.press('Control+z'); const undone = await after();
  if(moved.x===target.x && moved.z===target.z || undone.x!==target.x || undone.z!==target.z) throw new Error('Table drag/undo evidence failed: '+JSON.stringify({target,moved,undone}));
  return {target,moved,undone};
}
try {
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  const p=await load(context);
  const setup = await p.evaluate(()=>{
    const v=window.hp.viewer; const gl=v.renderer.getContext(); const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,stats:v.renderStats(),performanceMode:v.performanceMode,pose:v.camera.position.toArray(),instanceCount:window.hp.store.design.instances.length};
  });
  Object.assign(results,setup); data();
  await p.evaluate(()=>{
    const v=window.hp.viewer; const gl=v.renderer.getContext(), pixel=new Uint8Array(4);
    const original=v.composer.render.bind(v.composer);
    window.renderStarts=[]; window.renderSamples=[];
    v.composer.render = function(...args) {
      const t=performance.now();
      original(...args); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      window.renderSamples.push(performance.now()-t); window.renderStarts.push(t);
    };
  });
  await p.locator('canvas').first().focus();
  const walkBefore=await p.evaluate(()=>window.hp.viewer.camera.position.toArray());
  await p.keyboard.down('w');
  try {await p.waitForFunction(()=>window.renderSamples.length>=40,null,{timeout:45000});}
  finally {await p.keyboard.up('w');}
  const sample=await p.evaluate(()=>({end:window.hp.viewer.camera.position.toArray(),cost:window.renderSamples.slice(),cadence:window.renderStarts.slice(1).map((t,i)=>t-window.renderStarts[i])}));
  results.walk={start:walkBefore,end:sample.end,metres:Math.hypot(...sample.end.map((v,i)=>v-walkBefore[i])),gpuSyncedFrameCostMs:distribution(sample.cost),renderStartIntervalMs:distribution(sample.cadence)};
  if (results.walk.metres < 1) throw new Error('Walking did not advance the camera by one metre');
  data();
  await p.locator('.day-stop[data-atmosphere=evening-dinner]').click();
  await p.waitForFunction(()=>window.hp.store.design.lighting.atmosphere==='evening-dinner');
  results.atmosphereAfterClick=await p.evaluate(()=>window.hp.store.design.lighting.atmosphere);
  results.edit=await edit(p,true); data(); await context.close();
  const videoContext=await browser.newContext({viewport,recordVideo:{dir:directory,size:viewport}});
  const vp=await load(videoContext);
  await vp.locator('canvas').first().focus();
  await vp.keyboard.down('w'); await vp.waitForTimeout(1600); await vp.keyboard.up('w');
  await vp.locator('.day-stop[data-atmosphere=evening-dinner]').click();
  await vp.waitForTimeout(1800);
  results.videoEdit=await edit(vp,false); await vp.waitForTimeout(900);
  const clip=vp.video(); await videoContext.close();
  await clip.saveAs(path.join(directory,'baseline-walk-light-drag-undo.webm')); await clip.delete(); data();
  console.log('Observed walk, lighting, drag and undo. Measurement and video are separate runs.',results.walk.metres,results.walk.renderStartIntervalMs.p95);
} catch(error) {results.failure=String(error); data(); throw error;}
finally {await browser.close();}
