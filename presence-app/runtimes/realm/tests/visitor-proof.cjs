// Run from presence-app/runtimes/realm with PLAYWRIGHT_MODULE set to the installed Playwright.
const assert=require('node:assert/strict');
const engine=process.env.REALM_BROWSER||'chromium',driver=require(process.env.PLAYWRIGHT_MODULE||'playwright')[engine],fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{once}=require('node:events');
const out=process.env.REALM_EVIDENCE,delay=ms=>new Promise(ok=>setTimeout(ok,ms)),result={sessions:[],errors:[]};
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'presence-qa-')),save=()=>fs.writeFileSync(path.join(out,'visitor.json'),JSON.stringify(result,null,2));
const invite=require('crypto').randomUUID();
assert.ok(out,'Set REALM_EVIDENCE');fs.mkdirSync(out,{recursive:true});
const stats=values=>{
 const sorted=values.toSorted((a,b)=>a-b);
 const q=p=>sorted[Math.ceil(p*values.length)-1];
 return {n:values.length,p50:q(.5),p95:q(.95),p99:q(.99)};
};
let server,browser,base;
async function start(port){
 server=spawn(process.execPath,['server/cli.mjs','--db',path.join(scratch,'qa.sqlite'),'--port',String(port)],{windowsHide:true,env:{...process.env,REALM_EDITOR_INVITE:invite},stdio:['ignore','pipe','pipe']});
 const [data]=await once(server.stdout,'data');base=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
}
async function stop(){if(server?.exitCode===null&&!server.killed){let done=once(server,'exit');server.kill();await done}}
async function visit(name,width,height,mobile){
 const m={name,width,height,mobile};result.sessions.push(m);
 const page=await browser.newPage({viewport:{width,height},isMobile:mobile&&engine!=='firefox',hasTouch:mobile,deviceScaleFactor:mobile?2:1,reducedMotion:mobile?'reduce':'no-preference'});
 page.on('pageerror',e=>result.errors.push([name,e.message]));page.setDefaultTimeout(18000);
 await page.goto(base+'/?capture=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.realm?.connected&&realm.place?.fullQualityFrame,null,{timeout:55000});
 await page.waitForFunction(()=>realm.place.layer.modelsLoaded&&!realm.place.changed&&performance.now()-realm.place.lastDraw>850);
 const count=await page.evaluate(()=>realm.place.draws);
 await delay(1000);
 m.idleDraws=await page.evaluate(()=>realm.place.draws)-count;
 Object.assign(m,await page.evaluate(()=>{
  const p=realm.place,g=p.renderer.getContext(),ext=g.getExtension('WEBGL_debug_renderer_info');
  return {profile:realm.profile,gpu:ext&&g.getParameter(ext.UNMASKED_RENDERER_WEBGL),firstDrawMs:p.firstFrame,fullDrawMs:p.fullQualityFrame,reduce:matchMedia('(prefers-reduced-motion:reduce)').matches,external:performance.getEntriesByType('resource').filter(r=>r.name.startsWith('http')&&!r.name.startsWith(location.origin)).length,bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),initialFocus:document.activeElement.tagName,overflow:document.documentElement.scrollWidth-innerWidth,nav:[...document.querySelectorAll('nav button:not([hidden])')].map(b=>[b.textContent,b.offsetHeight]),present:document.querySelector('#presence').innerText};
 }));
 assert.equal(m.external,0);assert.equal(m.overflow,0);assert.equal(m.idleDraws,0);
 const shot=label=>page.screenshot({path:path.join(out,name+'-'+label+'.jpg'),quality:90});
 await shot('entry');
 const pos=()=>page.evaluate(()=>realm.place.eye.toArray());const start=await pos();
 if(mobile&&engine==='chromium'){
  const {x,y,width:w,height:h}=await page.getByLabel('Walk forward').boundingBox(),cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+w/2,y:y+h/2}]});await delay(1700);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else{await page.locator('#scene canvas').focus();await page.keyboard.down('w');await delay(1700);await page.keyboard.up('w')}
 await delay(100);const finish=await pos();m.metres=Math.hypot(...finish.map((v,i)=>v-start[i]));
 m.timing=await page.evaluate(()=>{const values=realm.place.fps.slice(1).sort((a,b)=>a-b);const q=t=>values[Math.ceil(t*values.length)-1];return {n:values.length,p50:q(.5),p95:q(.95),p99:q(.99)}});
 if(mobile)await page.locator('#views').tap();else{await page.keyboard.press('Tab');m.firstTab=await page.evaluate(()=>document.activeElement.id);await page.keyboard.press('Tab');m.secondTab=await page.evaluate(()=>document.activeElement.id);await page.keyboard.press('Enter')}
 m.views=await page.locator('#panel').innerText().then(s=>s.slice(0,235));await shot('views');
 let chair=await page.evaluate(()=>realm.world.entities.find(e=>e.behavior==='seat')?.id);
 if(chair){await page.getByLabel('Objects in this place').selectOption(chair);const action=page.locator('#action');m.action=await action.innerText();if(mobile)await action.tap();else await page.keyboard.press('Enter');m.seated=await page.evaluate(()=>realm.place.seated);await shot('seat');if(mobile)await action.tap();else await page.keyboard.press('Enter');m.stood=!(await page.evaluate(()=>realm.place.seated));}
 await page.locator('#options').click();m.options=await page.locator('#panel').innerText();await page.keyboard.press('Escape');m.returnFocus=await page.evaluate(()=>document.activeElement.tagName);
 assert.ok(m.metres>1&&m.timing.n>0&&m.seated&&m.stood);
 assert.equal(m.returnFocus,'CANVAS');
 if(!mobile){assert.equal(m.firstTab,'lots');assert.equal(m.secondTab,'views');}
 save();return page;
}

async function joined(pages){
 await Promise.all(pages.map(p=>p.waitForFunction(()=>realm.connected&&realm.peers.length===1&&realm.place.peers.size===1)));
 const rows=await Promise.all(pages.map(p=>p.evaluate(()=>({actor:realm.actor.id,other:realm.peers[0].id,avatar:[...realm.place.peers.keys()][0]}))));
 assert.notEqual(rows[0].actor,rows[1].actor);
 rows.forEach((r,i)=>{assert.equal(r.other,rows[1-i].actor);assert.equal(r.avatar,r.other);});
 return rows.map(r=>r.actor);
}
async function paced(pages,work){
 await Promise.all(pages.map(async p=>{
   await p.locator('#scene canvas').focus();
   await p.evaluate(()=>realm.place.fps.length=0);
   await p.keyboard.down('ArrowRight');
 }));
 try{await work();}finally{await Promise.all(pages.map(p=>p.keyboard.up('ArrowRight')));}
 const times=await Promise.all(pages.map(p=>p.evaluate(()=>realm.place.fps.slice(1))));
 for(const t of times)assert.ok(t.length>0,'Expected movement frames from both clients');
 return times.map(stats);
}
async function run(){
 result.engine=engine;await start(0);
 browser=await driver.launch({args:engine==='chromium'?['--use-angle=d3d11','--ignore-gpu-blocklist']:[]});
 result.browser=browser.version();
 const a=await visit('desktop',1440,900,false);await a.close();
 if(engine!=='chromium')return;
 const b=await visit('touch',390,844,true);
 const c=await browser.newPage({viewport:{width:960,height:600}});
 c.on('pageerror',e=>result.errors.push(['second',e.name]));
 const pages=[b,c];
 await c.goto(base+'/?capture=1&profile=performance');
 await c.waitForFunction(()=>window.realm?.place?.fullQualityFrame);
 const ids=await joined(pages);
 result.twoClientTurns=await paced(pages,()=>delay(2400));
 const port=new URL(base).port;
 result.rejoins=[];
 for(let i=0;i<3;i++){
   await stop();await delay(20000);
   result.interruption=await b.locator('#presence').innerText();
   assert.match(result.interruption,/Reconnecting/);
   await start(port);
   const t=Date.now();
   try{
     const returned=await joined(pages);
     result.reconnectedMs=Date.now()-t;
     assert.deepEqual(returned,ids);
     result.identitiesRetained=true;result.otherAvatarsPerPage=1;
     await delay(400);
     assert.deepEqual(await joined(pages),ids);
     result.rejoins.push(result.reconnectedMs);save();
   }catch(error){
     result.states=await Promise.all(pages.map(p=>p.evaluate(()=>({
       connected:realm.connected,peers:realm.peers.length,avatars:realm.place?.peers.size,
       status:document.querySelector('#presence').innerText
     }))));
     throw error;
   }
 }
 // Separate editor sessions, private design. World events reach the second
 // browser without a poll. Only timings and counts go to the report.
 for(const p of pages){
   await p.goto(base+'/?capture=1&lot=doltone-design&profile=standard#invite='+invite,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>window.realm?.permissions?.edit);
   await p.reload({waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>window.realm?.permissions?.edit&&realm.world.id==='doltone-design'&&realm.place?.fullQualityFrame);
 }
 await joined(pages);
 const latencies=[];
 result.editTurns=await paced(pages,async()=>{
   for(let i=0;i<20;i++){
     const start=performance.now();
     const revision=await b.evaluate(async i=>{
       const rev=realm.revision;
       const ok=await realm.commit([{type:'environment',patch:{intensity:i%2===0?.94:1}}],rev,'Lighting adjusted.');
       if(!ok)throw Error('Edit rejected');
       return rev+1;
     },i);
     await c.waitForFunction(r=>realm.revision===r&&!realm.place.changed,revision);
     latencies.push(performance.now()-start);
     await delay(90);
   }
 });
 result.editThroughPeerDrawMs=stats(latencies);
 result.editRevisions=await Promise.all(pages.map(p=>p.evaluate(()=>realm.revision)));
 assert.deepEqual(result.editRevisions,[21,21]);await joined(pages);
}
run().then(()=>assert.deepEqual(result.errors,[])).catch(e=>{
 result.exception=String(e.message).replaceAll(invite,'[redacted]');process.exitCode=1;
}).finally(async()=>{
 save();await browser?.close();await stop();
 fs.rmSync(scratch,{recursive:true,force:true});
 console.log(JSON.stringify(result));
});
