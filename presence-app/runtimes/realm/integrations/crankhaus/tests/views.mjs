// Captures the place from the solved photo cameras, and measures frame times on a fixed route.
//   node tests/views.mjs match <page url> <out folder> [quality] [ch47,ch05,...]
//   node tests/views.mjs bench <page url> <out folder> [quality,quality]
// Both use window.crankhaus, which the page sets once the place is ready.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(new URL('../../../../../package.json',import.meta.url))('playwright');
const [mode,url,out,quality='high',names='ch47,ch54,ch55,ch03,ch05,ch07,ch11,ch27,ch41,ch19']=process.argv.slice(2);mkdirSync(out,{recursive:true});
const cameras=JSON.parse(readFileSync(new URL('../docs/photo-cameras.json',import.meta.url)));
const args=['--use-angle=d3d11','--ignore-gpu-blocklist','--force_high_performance_gpu'];
const browser=await chromium.launch({headless:mode!=='bench',args:mode==='bench'?[...args,'--disable-frame-rate-limit','--disable-gpu-vsync']:args});
const open=async(level,viewport,scale=1)=>{
  const page=await browser.newPage({viewport,deviceScaleFactor:scale}),problems=[];page.on('pageerror',e=>problems.push(String(e)));page.on('console',m=>{if(m.type()==='error')problems.push(m.text());});
  const began=Date.now();await page.goto(`${url}?quality=${level}`);await page.getByRole('button',{name:'Walk in'}).waitFor({timeout:120000});return {page,problems,ready:Date.now()-began};
};
if(mode==='match'){
  const {page,problems}=await open(quality,{width:1200,height:900});
  console.log(await page.evaluate(()=>{const g=window.crankhaus.place.renderer.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'unknown';}));
  await page.addStyleTag({content:'header,section,main>p,[aria-label^="Things"],nextjs-portal{display:none!important}'});
  for(const name of names.split(',')){
    const c=cameras[name];if(!c){console.log('no solved camera for',name);continue;}
    const width=1200,height=Math.round(1200*c.h/c.w);await page.setViewportSize({width,height});await page.waitForTimeout(400);
    await page.evaluate(c=>{
      const place=window.crankhaus.place,k=place.camera;place.updateCamera=()=>{};place.eye.set(c.position[0],1.6,c.position[2]);
      k.position.fromArray(c.position);k.fov=2*Math.atan(c.h/2/c.f)*180/Math.PI;k.aspect=c.w/c.h;k.near=.03;k.updateProjectionMatrix();
      const r=c.right,d=c.down,f=c.forward;k.matrix.set(r[0],-d[0],-f[0],0,r[1],-d[1],-f[1],0,r[2],-d[2],-f[2],0,0,0,0,1);k.quaternion.setFromRotationMatrix(k.matrix);k.updateMatrixWorld();
      const until=performance.now()+2200,tick=()=>{place.invalidate();if(performance.now()<until)requestAnimationFrame(tick);};tick();
    },c);
    await page.waitForTimeout(2600);await page.screenshot({path:join(out,`${name}.png`)});console.log(name);
  }
  if(problems.length)console.log('problems',problems);
}else{
  const report=[];
  for(const entry of quality.split(',')){ // high@2 measures a dense display
    const [level,scale='1']=entry.split('@'),{page,problems,ready}=await open(level,{width:1920,height:1080},Number(scale));
    // Animation callbacks can outrun the graphics card, so each frame here is drawn and then read back.
    // The read waits until the card has finished. This slightly understates the real frame rate.
    const sample=(label,ms=5000)=>page.evaluate(async({label,ms})=>{
      const place=window.crankhaus.place,gl=place.renderer.getContext(),pixel=new Uint8Array(4),times=[],from=place.renderer.info.render.frame;let last=performance.now();const end=last+ms;
      await new Promise(done=>{const tick=now=>{gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);const t=performance.now();times.push(t-last);last=t;place.invalidate();t<end?requestAnimationFrame(tick):done();};place.invalidate();requestAnimationFrame(tick);});
      const sorted=times.slice(5).sort((a,b)=>a-b),at=q=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*q))];
      return {label,frames:sorted.length,drawn:place.renderer.info.render.frame-from,fps:+(1000*sorted.length/sorted.reduce((a,b)=>a+b,0)).toFixed(1),median:+at(.5).toFixed(2),p95:+at(.95).toFixed(2),p99:+at(.99).toFixed(2),worst:+sorted.at(-1).toFixed(1)};
    },{label,ms});
    // The card's own timer: the true cost of one drawn frame.
    const cost=()=>page.evaluate(async()=>{
      const place=window.crankhaus.place,gl=place.renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(!ext)return null;
      const draw=place.layer.draw,open=[],times=[];
      place.layer.draw=()=>{const q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);draw();gl.endQuery(ext.TIME_ELAPSED_EXT);open.push(q);};
      for(let i=0;i<260;i++){place.invalidate();await new Promise(requestAnimationFrame);while(open.length&&gl.getQueryParameter(open[0],gl.QUERY_RESULT_AVAILABLE)){const q=open.shift();if(!gl.getParameter(ext.GPU_DISJOINT_EXT))times.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);}}
      place.layer.draw=draw;times.sort((x,y)=>x-y);return times.length?{samples:times.length,medianMs:+times[times.length>>1].toFixed(2),p95Ms:+times[Math.floor(times.length*.95)].toFixed(2)}:null;
    });
    const rows=[];await page.waitForTimeout(3000);rows.push(await sample('forecourt, still'));const gpuFrame={forecourt:await cost()};
    await page.getByRole('button',{name:'Walk in'}).click();rows.push(await sample('walking in',4500));await page.waitForTimeout(1500);
    rows.push(await sample('workshop, still'));gpuFrame.workshop=await cost();const stats=await page.evaluate(()=>window.crankhaus?.stats());
    await page.getByRole('button',{name:'Inspect a bicycle'}).click();await page.waitForTimeout(1500);await page.getByRole('button',{name:'Turn the pedals'}).click();rows.push(await sample('inspection, pedals turning'));gpuFrame.inspection=await cost();
    await page.getByRole('button',{name:'Take fully apart'}).click();rows.push(await sample('taking apart',3000));await page.screenshot({path:join(out,`bench-${level}-${scale}.png`)});
    const gpu=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(x.UNMASKED_RENDERER_WEBGL);});
    const bytes=await page.evaluate(()=>performance.getEntriesByType('resource').reduce((a,r)=>a+(r.transferSize||0),0));
    report.push({quality:level,viewport:'1920x1080',displayScale:Number(scale),gpu,readyMs:ready,transferredMB:+(bytes/1e6).toFixed(1),stats,gpuFrame,rows,problems});console.log(JSON.stringify(report.at(-1),null,1));await page.close();
  }
  writeFileSync(join(out,'benchmark.json'),JSON.stringify({date:new Date().toISOString().slice(0,10),note:'Headed Chromium, production build, frame limit and vertical sync off. Rows wait for each frame to finish and read it back, so their frame rate is a floor. gpuFrame is the graphics timer.',report},null,2)+'\n');
}
await browser.close();
