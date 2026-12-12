import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {aisle} from './aisle.mjs';
const require=createRequire(import.meta.url),[url,gpu,input]=process.argv.slice(2),mobile=input==='touch';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'C:/Dev/presence-sydney-rail/presence-app/node_modules/playwright');
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu-rasterization','--ignore-gpu-blocklist',...(gpu==='discrete'?['--force_high_performance_gpu']:[])]});
try{
 const ctx=await browser.newContext(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900},deviceScaleFactor:1});
 const page=await ctx.newPage();await page.goto(url);
 await page.waitForFunction(()=>window.hp?.viewer?.firstFrame&&window.hp.viewer.timings.gpuFrameMs!=null,null,{timeout:90000});
 const load=await page.evaluate(()=>{const v=window.hp.viewer,gl=v.renderer.getContext();return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),dpr:v.dpr,quality:v.quality,performanceMode:!!v.performanceMode};});
 if(mobile){
  load.walkControlVisibleAtArrival=await page.locator('.joystick').isVisible();
  if(!load.walkControlVisibleAtArrival)await page.locator('[data-app-mode="design"]').click();
  load.section=await page.locator('.app').getAttribute('data-mode');
 }
 const result=await aisle(page,'baseline',mobile);
 const out=path.join(path.dirname(fileURLToPath(import.meta.url)),gpu==='discrete'?'observations-discrete':'observations',mobile?'fixed-touch-aisle.json':'fixed-aisle.json');
 fs.writeFileSync(out,JSON.stringify({browser:browser.version(),load,aisle:result},null,2));console.log('Matched 3 m aisle:',result.complete,result.metres);
 if(!result.complete)throw Error('Walk did not complete');
}finally{await browser.close();}
