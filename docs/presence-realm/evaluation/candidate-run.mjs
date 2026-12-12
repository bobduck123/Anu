import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
process.env.PLAYWRIGHT_BROWSERS_PATH ??= 'C:/Users/emadh/AppData/Local/ms-playwright';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'C:/Dev/presence-sydney-rail/presence-app/node_modules/playwright');
const here=path.dirname(fileURLToPath(import.meta.url));
const [revision,scenario='screens',adapter='integrated']=process.argv.slice(2);
const copy=path.join(here,revision), runtime=path.join(copy,'presence-app/runtimes/realm');
const out=path.join(copy,scenario==='screens'?'screens':scenario+'-'+adapter);
fs.mkdirSync(out,{recursive:true});
const invite=randomBytes(32).toString('base64url');
let server, url, browser;
async function startServer(){
  const dbScenario=scenario==='reopen'?'drag':scenario;
  server=spawn(process.execPath,[path.join(runtime,'server/cli.mjs'),'--db',path.join(copy,dbScenario+'-'+adapter+'-local.sqlite'),'--port','0'],{cwd:runtime,env:{...process.env,REALM_EDITOR_INVITE:invite},stdio:['ignore','pipe','pipe'],windowsHide:true});
  url=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('server startup timeout')),15000);server.stdout.on('data',d=>{const match=String(d).match(/Presence realm on (http:\/\/\S+)/);if(match){clearTimeout(timer);ok(match[1]);}});server.once('exit',n=>{clearTimeout(timer);no(Error('server exit '+n));});server.stderr.on('data',d=>process.stderr.write(String(d)));});
}
const data={scenario,adapter,revision,utc:new Date().toISOString(),runs:[],errors:[]};
const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(data,null,2));
function assetState(){
 const p=window.realm?.place;
 if(!p?.fullQualityFrame)return null;
 const materials=new Set(), cuts=new Set(), linen=new Set();let trees=0;
 p.scene.traverse(node=>{
   if(node.name==='Jacaranda leafy crowns'&&node.count>0)trees+=node.count;
   if(node.name?.startsWith('Venue cut-')&&node.count>0&&node.material?.map?.image?.width)cuts.add(node.name);
   for(const material of [].concat(node.material??[]))materials.add(material);
 });
 for(const m of materials)for(const tex of [m.map,m.normalMap,m.roughnessMap]){
   const img=tex?.image;
   if(img?.width&&img.src?.includes('/assets/linen-'))linen.add(img.src.split('/').pop());
 }
 return {firstFrame:Math.round(p.firstFrame),fullQualityFrame:Math.round(p.fullQualityFrame),cuts:[...cuts],trees,linen:[...linen],valid:trees>0&&cuts.size>0&&linen.size===3};
}
async function readyForReview(page){
 if(!['candidate-06','candidate-07'].includes(revision))return null;
 await page.waitForFunction(()=>realm.place?.fullQualityFrame,null,{timeout:90000});
 const stop=Date.now()+30000;
 do{const proof=await page.evaluate(assetState);if(proof?.valid)return proof;await page.waitForTimeout(120);}while(Date.now()<stop);
 throw Error('Asset check '+JSON.stringify(await page.evaluate(assetState)));
}
async function open(width,height,mobile,role,profile,video){
 const context=await browser.newContext({viewport:{width,height}, ...(mobile?{deviceScaleFactor:2,isMobile:true,hasTouch:true}:{deviceScaleFactor:1}),...(video?{recordVideo:{dir:out,size:{width,height}}}:{})});
 const page=await context.newPage();
 page.on('pageerror',e=>data.errors.push(String(e)));
 const start=Date.now();
 await page.goto(url+'/?lot=doltone&capture=1&profile='+profile+(role==='editor'?'#invite='+invite:''),{waitUntil:'domcontentloaded'});
 if(scenario==='arrival'){
   await page.waitForFunction(()=>window.realm?.place?.canvas?.isConnected,null,{timeout:90000});
   await page.evaluate(()=>{
    const p=realm.place, start=p.eye.clone();
    window.earlyInput={start:start.toArray(),keydown:null,firstMotion:null};
    p.canvas.addEventListener('keydown',e=>{if(e.key==='w')earlyInput.keydown=performance.now();},{once:true});
    function sample(){
      if(p.eye.distanceTo(start)>.01){earlyInput.firstMotion={at:performance.now(),position:p.eye.toArray(),full:!!p.fullQualityFrame,first:p.firstFrame,draws:p.draws};}
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
   });
   await page.locator('canvas').first().focus();await page.keyboard.down('w');
   try{await page.waitForFunction(()=>window.earlyInput.firstMotion,null,{timeout:30000});}
   finally{await page.keyboard.up('w');}
   data.early=await page.evaluate(()=>earlyInput);
 }
 await page.waitForFunction(()=>window.realm?.place?.firstFrame&&window.realm?.connected,null,{timeout:90000});
 const proof=await readyForReview(page);
 const load=await page.evaluate(()=>{
  const p=window.realm.place,gl=p.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {firstFrame:Math.round(p.firstFrame),gpu:gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),dpr:p.renderer.getPixelRatio(),profile:p.profile,drawCalls:p.renderer.info.render.calls,triangles:p.renderer.info.render.triangles,spawn:p.eye.toArray(),bindings:window.realm.world.entities.length};
 });
 load.observedReadyMs=Date.now()-start;
 if(proof)load.full=proof;
 return {context,page,load};
}
async function lighting(page,value){
 await page.getByRole('button',{name:'Experience settings'}).click();
 await page.getByRole('button',{name:'Lighting',exact:true}).click();
 await page.getByLabel('Time of day').selectOption(value);
 await page.waitForFunction(v=>realm.world.environment.preset===v,value);
 await page.keyboard.press('Escape');
}
async function privateDesign(page){
 const canEnter=await page.evaluate(()=>!!realm.permissions.designLot&&!realm.permissions.edit);
 if(!canEnter)return;
 await page.locator('#build').click();
 await page.getByRole('button',{name:'Enter private design'}).click();
 await page.waitForFunction(()=>realm.permissions.edit&&realm.connected&&realm.place?.firstFrame,null,{timeout:60000});
}
async function screens(){
 const views=JSON.parse(fs.readFileSync(path.join(here,'baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/benchmark.json'))).results;
 for(const v of views.toSorted((a,b)=>Number(b.ui)-Number(a.ui))){
  if(v.ui && revision==='candidate-01'){
    const setup=await open(480,320,false,'editor','performance',false);
    if(await setup.page.evaluate(()=>realm.world.environment.preset)!=='day')await lighting(setup.page,'day');
    await setup.context.close();
  }
  if(process.env.REALM_ONLY_CAPTURE && process.env.REALM_ONLY_CAPTURE!==v.name)continue;
  const standard=v.ui;const mobile=!!v.mobile;
  const {context,page,load}=await open(mobile?390:1600,mobile?844:1000,mobile,standard?'public':'editor',standard?(mobile?'performance':'standard'):'high',false);
  if(!v.ui) {
    await privateDesign(page);
    const val=v.query.includes('evening-dinner')?'dusk':'day';
    if(await page.evaluate(()=>realm.world.environment.preset)!==val)await lighting(page,val);
    await page.evaluate(v=>{
      realm.place.pose({position:v.pose.p,target:v.pose.t});
      for(const node of document.querySelectorAll('header,footer,#touch,#feedback,#panel'))node.hidden=true;
    },v);
  }
  await page.waitForTimeout(2600);
  const ready=await readyForReview(page);
  await page.screenshot({path:path.join(out,v.name+'.jpg'),type:'jpeg',quality:90});
  const row={name:v.name,pose:v.pose,preset:await page.evaluate(()=>realm.world.environment.preset),lot:await page.evaluate(()=>realm.world.id),load,ready};
  if(process.env.REALM_ONLY_CAPTURE){const prior=JSON.parse(fs.readFileSync(path.join(out,'results.json')));data.runs=prior.runs.map(x=>x.name===v.name?row:x);}
  else data.runs.push(row);
  await context.close();save();console.log('Captured',v.name);
 }
}
try{
 await startServer();
 browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu-rasterization','--ignore-gpu-blocklist',...(adapter==='discrete'?['--force_high_performance_gpu']:[])]});
 data.browser=browser.version();
 if(scenario==='screens')await screens();
 else if(scenario==='arrival'){
   const client=await open(1440,900,false,'public','standard',false);data.load=client.load;save();await client.context.close();
 }
 else if(scenario==='aisle'||scenario==='aisle-repeat'||scenario==='mobile'){
   const mobile=scenario==='mobile';
   const {aisle}=await import('./aisle.mjs');const scene=await open(mobile?390:1440,mobile?844:900,mobile,'public',mobile?'performance':'standard',false);
   data.load=scene.load;data.aisle=await aisle(scene.page,'candidate',mobile);save();await scene.context.close();
   if(!data.aisle.complete)throw Error('Walk did not complete');
 }
 else if(scenario==='arrange'||scenario==='arrange-repeat'){const {arrange}=await import('./arrange.mjs');await arrange({open,data,out,save});}
 else if(scenario==='drag'){const {inspectDrag}=await import('./candidate-drag.mjs');await inspectDrag({open,lighting,privateDesign,data,out,save});}
 else if(scenario==='tour'||scenario==='walkthrough'){const {tour}=await import('./tour.mjs');await tour({open,lighting,privateDesign,data,out,save});}
 else if(scenario==='reopen'){
  const prior=JSON.parse(fs.readFileSync(path.join(copy,'drag-'+adapter,'results.json')));
  const client=await open(800,600,false,'editor','performance',false);
  const read=()=>client.page.evaluate(()=>({rev:realm.revision,lot:realm.world.id,preset:realm.world.environment.preset,pos:realm.world.entities.find(e=>e.id==='wed-t1').position}));
  data.reopenedPublic=await read();await privateDesign(client.page);data.reopenedPrivate=await read();
  data.matches=JSON.stringify(data.reopenedPublic)===JSON.stringify(prior.publicAfter)&&JSON.stringify(data.reopenedPrivate)===JSON.stringify(prior.undone);
  save();await client.context.close();if(!data.matches)throw Error('Persisted revisions or values changed across restart');
 }
 else {const {exercise}=await import('./candidate-exercise.mjs'); await exercise({open,lighting,privateDesign,data,out,save,server,url,invite,browser});}
}catch(e){data.failure=String(e).replaceAll(invite,'[redacted]');save();console.error(data.failure);process.exitCode=1;}
finally{if(browser)await browser.close();if(server?.exitCode===null){server.kill();await once(server,'exit');}}
