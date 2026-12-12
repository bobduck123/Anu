import path from 'node:path';
function stats(values){
 const sorted=[...values].sort((a,b)=>a-b), p=f=>sorted[Math.ceil(f*sorted.length)-1];
 return {n:values.length,p50:p(.5),p95:p(.95),p99:p(.99),raw:values};
}
async function walk(page){
 await page.locator('canvas').focus();
 await page.evaluate(()=>{
  const p=realm.place,gl=p.renderer.getContext(),pixel=new Uint8Array(4),render=p.renderer.render.bind(p.renderer);
  p.pose({position:[-.9,1.58,16.2],target:[.1,1.7,-4]});
  window.meter={cost:[],began:[],eye:p.eye.toArray()};
  p.renderer.render=(...args)=>{
    const start=performance.now();render(...args);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    meter.cost.push(performance.now()-start);meter.began.push(start);
  };
 });
 await page.keyboard.down('w');
 const full=await page.waitForFunction(()=>meter.cost.length>=40,null,{timeout:10000}).then(()=>true).catch(()=>false);
 await page.keyboard.up('w');
 const observed=await page.evaluate(()=>({eye:meter.eye,end:realm.place.eye.toArray(),cost:meter.cost,cadence:meter.began.slice(1).map((t,i)=>t-meter.began[i])}));
 return {fortyFrames:full,eye:observed.eye,end:observed.end,metres:Math.hypot(...observed.end.map((v,i)=>v-observed.eye[i])),frameCost:stats(observed.cost),frameInterval:stats(observed.cadence)};
}
async function edit(page,peer){
 await page.locator('#build').click();
 await page.locator('#panel select:has(option[value="wed-t1"])').first().selectOption('wed-t1');
 const inspect=()=>page.evaluate(()=>({revision:realm.revision,position:realm.world.entities.find(x=>x.id==='wed-t1').position,environment:realm.world.environment.preset}));
 const original=await inspect();
 const attempts=[];
 for(const dx of [2.25,.25,-.25]){
  await page.getByLabel('X (m)',{exact:true}).fill(String(original.position[0]+dx));
  const t=Date.now();
  const response=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().method()==='POST',{timeout:7000});
  await page.getByRole('button',{name:'Move',exact:true}).click();
  const result=await response;
  await page.waitForFunction(()=>!realm.busy);
  const after=await inspect();
  attempts.push({dx,revision:after.revision,position:after.position,ms:Date.now()-t,http:result.status(),feedback:await page.locator('#feedback').textContent()});
  if(result.ok() && after.position[0]!==original.position[0])break;
 }
 const after=await inspect();
 if(after.position[0]===original.position[0])return {original,attempts,after};
 await peer.waitForFunction(rev=>realm.revision===rev,after.revision,{timeout:6000});
 const remote=await peer.evaluate(()=>realm.world.entities.find(x=>x.id==='wed-t1').position);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await page.waitForFunction(r=>realm.revision>r,after.revision);
 const undone=await inspect();
 return {original,attempts,remote,after,undone};
}
export async function exercise({open,lighting,data,out,save}){
 const timed=await open(1440,900,false,'editor','standard',false);
 data.load=timed.load;data.walk=await walk(timed.page);save();await timed.context.close();
 const first=await open(1440,900,false,'editor','standard',true);
 const second=await open(1040,740,false,'public','standard',false);
 const p=first.page,peer=second.page;
 await p.waitForFunction(()=>realm.peers.length===1&&realm.place.peers.size===1);
 await peer.waitForFunction(()=>realm.peers.length===1&&realm.place.peers.size===1);
 const before=await peer.evaluate(()=>[...realm.place.peers.values()][0].userData.target.toArray());
 await p.bringToFront();await p.locator('canvas').focus();
 await p.keyboard.down('s');await p.waitForTimeout(650);await p.keyboard.up('s');
 await peer.waitForFunction(before=>{const t=[...realm.place.peers.values()][0]?.userData.target?.toArray();return t&&Math.hypot(t[0]-before[0],t[2]-before[2])>.02;},before,{timeout:6000});
 const target=await peer.evaluate(()=>[...realm.place.peers.values()][0].userData.target.toArray());
 data.peers={before,target,visitorBuildVisible:await peer.locator('#build').isVisible(),designerBuildVisible:await p.locator('#build').isVisible()};
 await lighting(p,'dusk');
 await peer.waitForFunction(()=>realm.world.environment.preset==='dusk');
 data.sharedEnvironment=await peer.evaluate(()=>realm.world.environment.preset);save();
 data.edit=await edit(p,peer);save();
 await p.keyboard.press('Escape');
 await peer.evaluate(()=>{
    const avatar=[...realm.place.peers.values()][0],centre=avatar.userData.target;
    realm.place.pose({position:[centre.x+1.6,1.6,centre.z-2.1],target:[centre.x,1.25,centre.z]});
 });
 await peer.waitForTimeout(500);
 await peer.screenshot({path:path.join(out,'visitor.jpg'),quality:90,type:'jpeg'});
 const clip=p.video();await second.context.close();await first.context.close();await clip.saveAs(path.join(out,'walk-light-two-clients-edit.webm'));await clip.delete();
 console.log('Walk, edit and two-client evidence saved.');
}
