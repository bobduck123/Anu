import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash,randomBytes} from 'node:crypto';
import {copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const scratch=mkdtempSync(path.join(tmpdir(),'realm-gpu-lifecycle-')),invite=randomBytes(24).toString('hex');
const evidence=process.env.REALM_EVIDENCE||scratch;mkdirSync(evidence,{recursive:true});
const staticRoot=path.join(scratch,'static'),worlds=path.join(scratch,'worlds');
cpSync(path.join(root,'dist'),staticRoot,{recursive:true});mkdirSync(worlds);
copyFileSync(path.join(root,'worlds/doltone.json'),path.join(worlds,'doltone.json'));
const summary={appSha256:createHash('sha256').update(readFileSync(path.join(staticRoot,'app.js'))).digest('hex'),profiles:{},errors:[]};
const save=()=>writeFileSync(path.join(evidence,'lifecycle.json'),JSON.stringify(summary,null,2));
const child=spawn(process.execPath,['server/cli.mjs','--port','0','--db',path.join(scratch,'state.sqlite'),'--static',staticRoot,'--worlds',worlds],{
  cwd:root,env:{...process.env,REALM_EDITOR_INVITE:invite},stdio:['ignore','pipe','pipe'],windowsHide:true});
let browser;
try{
  const reader=createInterface({input:child.stdout});let stderr='';child.stderr.on('data',chunk=>stderr+=String(chunk));
  const origin=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('Local world startup timeout')),15000);
    reader.on('line',line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);ok(m[0]);}});
    child.once('exit',()=>{clearTimeout(timer);no(Error(stderr.slice(-900)));});
  });
  browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu-rasterization','--ignore-gpu-blocklist']});
  summary.browser=browser.version();
  for(const profile of (process.env.REALM_PROFILE?[process.env.REALM_PROFILE]:['performance','standard'])){
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
    const page=await context.newPage(),cdp=await context.newCDPSession(page);
    const measurements=summary.profiles[profile]={samples:[],errors:[]};
    page.on('pageerror',err=>measurements.errors.push(err.message));
    await page.addInitScript(()=>{
      const state=window.renderAudit={contexts:[],places:[],frameCallbacks:0};
      const created=new WeakSet(),original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(...args){
        const context=original.apply(this,args);
        if((args[0]==='webgl2'||args[0]==='webgl')&&context&&!created.has(context)){
          created.add(context);const record={canvas:new WeakRef(this),lost:false};state.contexts.push(record);
          this.addEventListener('webglcontextlost',()=>{record.lost=true;},{once:true});
        }
        return context;
      };
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>raf(t=>{state.frameCallbacks++;cb(t);});
    });
    await page.goto(origin+'/?lot=doltone&capture=1&profile='+profile+'#invite='+invite);
    async function sample(stage,lot,newPlace=true){
      await page.waitForFunction(id=>window.realm?.world?.id===id&&realm.connected&&realm.place?.firstFrame,lot,{timeout:60000});
      if(newPlace)await page.evaluate(()=>renderAudit.places.push(new WeakRef(realm.place)));
      const settled=await page.waitForFunction(()=>{
        const p=realm.place;let rose=false;
        p.scene.traverse(o=>{if(o.isInstancedMesh&&/rose/.test(o.name)&&o.material?.map?.image?.width)rose=true;});
        return rose&&p.fullQualityFrame&&p.hdr&&p.layer.modelsLoaded&&(p.profile!=='standard'||p.bakedLighting)&&!p.changed&&performance.now()-p.lastDraw>850;
      },null,{timeout:11000}).then(()=>true,error=>{if(error.name!=='TimeoutError')throw error;return false;});
      await cdp.send('HeapProfiler.collectGarbage');
      const result=await page.evaluate(async()=>{
        const p=realm.place,r=p.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        const materials=new Map(),pending=[];
        p.scene.traverse(object=>{
          for(const m of [object.material].flat().filter(Boolean)){
            const owner=[object.name||object.type,m.name||m.type,m.map?.name||'',m.normalMap?.name||''].join('/');
            for(const key of r.properties.get(m).programs?.keys()||[]){
              if(!materials.has(key))materials.set(key,new Set());
              materials.get(key).add(owner);
            }
            if(m.map&&!m.map.image?.width)pending.push(owner);
          }
        });
        const shaders=r.info.programs.map(program=>({
          key:program.cacheKey,uses:program.usedTimes,owners:[...(materials.get(program.cacheKey)||[])].sort()
        })).sort((a,b)=>a.key.localeCompare(b.key));
        for(const [i,program] of r.info.programs.entries()){
          const source=[program.vertexShader,program.fragmentShader].map(s=>gl.getShaderSource(s)).join('\n');
          const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
          const signature=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
          shaders.find(s=>s.key===program.cacheKey).signature=signature;
        }
        const begin=performance.now(),frames=p.draws,renderPass=r.info.render.frame,callbacks=renderAudit.frameCallbacks;
        await new Promise(ok=>setTimeout(ok,1800));
        return {shaders,pose:[...p.eye.toArray(),p.yaw,p.pitch],light:realm.world.environment.preset,
          hdr:!!p.hdr,probe:!!p.bakedLighting,full:!!p.fullQualityFrame,pending:[...new Set(pending)],
          visibility:document.visibilityState,elapsedMs:Math.round(performance.now()-begin),drawnFrames:p.draws-frames,
          rendererPasses:r.info.render.frame-renderPass,animationFrameCallbacks:renderAudit.frameCallbacks-callbacks,
          geometry:r.info.memory.geometries,textures:r.info.memory.textures,programs:r.info.programs.length,
          dpr:r.getPixelRatio(),adapter:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
          contextsCreated:renderAudit.contexts.length,contextsLost:renderAudit.contexts.filter(c=>c.lost).length,
          attachedCanvases:document.querySelectorAll('#scene canvas').length,detachedPlacesAlive:renderAudit.places.filter(w=>w.deref()&&w.deref()!==p).length};
      });
      const heap=await cdp.send('Runtime.getHeapUsage');
      if(!settled)result.detail=await page.evaluate(()=>{
        const p=realm.place,mirrors=[];
        p.scene.traverse(o=>{if(o.isReflector){
          const center=o.position.clone().project(p.camera);
          mirrors.push({center:center.toArray(),visible:o.visible});
        }});
        return {mirrors,layerRequestsDraw:p.layer.tick(0),hasBakedLight:!!p.bakedLighting,changed:p.changed,lastDrawAge:performance.now()-p.lastDraw};
      });
      await page.locator('#scene canvas').screenshot({path:path.join(evidence,profile+'-'+stage+'.png'),style:'#place > :not(#scene){visibility:hidden!important}'});
      measurements.samples.push({stage,settled,...result,jsHeapUsedAfterGc:heap.usedSize});
      save();
      assert.ok(settled,stage+' assets or draw queue not settled');assert.deepEqual(result.pending,[]);
      assert.equal(result.visibility,'visible');assert.equal(result.drawnFrames,0);
      assert.equal(result.rendererPasses,0);assert.equal(result.contextsCreated-result.contextsLost,1);
      assert.equal(result.attachedCanvases,1);assert.equal(result.detachedPlacesAlive,0);
    }
    async function chooseLot(id){
      await page.locator('#lots').click();
      const title=await page.evaluate(id=>realm.lots.find(w=>w.id===id).title,id);
      await page.getByRole('button',{name:title,exact:true}).click();
    }
    await sample('initial walkthrough','doltone');
    // Optional exact replay of the independent evaluator's frozen benchmark.
    if(profile==='performance'&&process.env.REALM_AISLE_MODULE&&process.env.REALM_BASELINE_AISLE){
      const baseline=JSON.parse(readFileSync(process.env.REALM_BASELINE_AISLE,'utf8'));
      const {aisle}=await import(pathToFileURL(process.env.REALM_AISLE_MODULE).href);
      const sample=measurements.samples[0],current=await aisle(page,'candidate');
      assert.equal(summary.browser,baseline.browser);assert.equal(sample.adapter,baseline.load.gpu);
      assert.equal(sample.dpr,baseline.load.dpr);assert.deepEqual(current.route,baseline.aisle.route);
      assert.ok(current.complete&&baseline.aisle.complete);
      measurements.matchedRoute={baselineFile:path.basename(process.env.REALM_BASELINE_AISLE),effectiveDpr:sample.dpr,
        frozenBaseline:baseline.aisle,current,costP50Ratio:baseline.aisle.cost.p50/current.cost.p50,
        costP95Ratio:baseline.aisle.cost.p95/current.cost.p95,note:'Fixed 3m walk, same browser, GPU, 1440×900, DPR, route and GPU fence. Renderer configurations differ.'};save();
    }
    for(let cycle=1;cycle<=3;cycle++){
      await chooseLot('doltone-design');
      await sample('private entry '+cycle,'doltone-design');
      await page.locator('#arrange').click();
      await page.getByRole('button',{name:'Move table 25 cm east'}).click();
      await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent.includes('chairs moved.'));
      await page.getByRole('button',{name:'Undo',exact:true}).click();
      await page.waitForFunction(()=>!realm.busy&&document.querySelector('#feedback').textContent==='Change undone.');
      await sample('after edit and undo '+cycle,'doltone-design',false);
      await chooseLot('doltone');
      await sample('return to walkthrough '+cycle,'doltone');
    }
    const footprint=s=>[s.geometry,s.textures,s.programs,s.pose,s.light,s.hdr,s.probe,s.full,
      // Custom shader ids are renderer-local. Include stable source fingerprints.
      s.shaders.map(x=>x.signature).sort()];
    for(const label of ['private entry','after edit','return']){
      const list=measurements.samples.filter(s=>s.stage.startsWith(label)).map(footprint);
      assert.deepEqual(list[0],list[1]);assert.deepEqual(list[1],list[2]);
    }
    assert.deepEqual(measurements.errors,[]);
    await context.close();
  }
  const footprintSummary=({shaders,...metrics})=>metrics;
  save();console.log(JSON.stringify(Object.fromEntries(Object.entries(summary.profiles).map(([k,v])=>[k,{samples:v.samples.length,last:footprintSummary(v.samples.at(-1)),costP50Ratio:v.matchedRoute?.costP50Ratio}]))));
}catch(error){summary.errors.push(error.message);save();throw error;}
finally{
  await browser?.close();
  if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}
  rmSync(scratch,{recursive:true,force:true});
}
