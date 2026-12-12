import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRealmServer} from '../server/server.mjs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)), {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const world=JSON.parse(await readFile(new URL('../worlds/doltone.json',import.meta.url)));
const service=createRealmServer({worlds:[world],staticRoot:path.join(root,'dist')});const base=await service.listen();let browser;
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.addInitScript(()=>{
    window.longTasks=[];new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(e=>[Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true});
    window.slowGPU=[];
    for(const name of ['getProgramInfoLog','getShaderInfoLog','checkFramebufferStatus','getParameter','readPixels','getActiveUniform','getActiveAttrib','getActiveUniforms','getProgramParameter','linkProgram','drawElements','drawArrays','drawElementsInstanced','texImage2D','texSubImage2D','compileShader','copyTexSubImage2D','getUniformLocation']){
      const p=WebGL2RenderingContext.prototype,fn=p[name];if(!fn)continue;
      p[name]=function(...args){const t=performance.now();const value=fn.apply(this,args);const delta=performance.now()-t;if(delta>12)window.slowGPU.push([name,Math.round(t),Math.round(delta)]);return value;};
    }
  });
  await page.goto(base+'/?capture=1&profile=standard',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.realm?.connected&&realm.place.fullQualityFrame&&realm.place.scene.getObjectByName('Jacaranda leafy crowns'),null,{timeout:90000});
  const data=await page.evaluate(()=>({
    firstFrame:realm.place.firstFrame,fullQualityFrame:realm.place.fullQualityFrame,stages:performance.getEntriesByType('mark').map(x=>[x.name,x.startTime]),
    longTasks:window.longTasks,slowGPU:window.slowGPU,assets:performance.getEntriesByType('resource').filter(e=>!e.name.includes('/api/')).map(x=>({name:x.name.split('/').at(-1),start:Math.round(x.startTime),end:Math.round(x.responseEnd),bytes:x.transferSize})),gpu:realm.place.renderer.info.render,
  }));
  const out=process.env.REALM_EVIDENCE||path.join(root,'.local','startup');await mkdir(out,{recursive:true});
  await writeFile(path.join(out,'startup.json'),JSON.stringify(data,null,2));
  console.log(JSON.stringify({firstFrame:data.firstFrame,longTasks:data.longTasks,stages:data.stages}));
}finally{await browser?.close();await service.close();}
