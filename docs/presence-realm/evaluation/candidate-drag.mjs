import path from 'node:path';
const read=page=>page.evaluate(()=>({rev:realm.revision,lot:realm.world.id,preset:realm.world.environment.preset,pos:realm.world.entities.find(e=>e.id==='wed-t1').position}));
export async function inspectDrag({open,privateDesign,lighting,out,data,save}){
 const main=await open(1440,900,false,'editor','standard',true);
 const reviewer=await open(800,600,false,'editor','standard',false);
 const visitor=await open(480,420,false,'public','performance',false);
 await privateDesign(main.page);await privateDesign(reviewer.page);
 const p=main.page,remote=reviewer.page,publicView=visitor.page;
 await p.waitForFunction(()=>realm.place.peers.size===1);
 const publicStart=await read(publicView);
 const before=await read(p);await lighting(p,before.preset==='day'?'dusk':'day');
 await remote.waitForFunction(v=>realm.world.environment.preset!==v,before.preset);
 data.publicStart=publicStart;data.before=await read(p);data.sharedLight=await read(remote);save();
 await p.locator('#build').click();
 await p.evaluate(()=>realm.place.pose({position:[-4,3.5,.8],target:[-4,.70,-2.6]}));
 await p.waitForTimeout(500);
 const screen=await p.evaluate(()=>{
  const place=realm.place, target=realm.world.entities.find(e=>e.id==='wed-t1');
  const rect=place.canvas.getBoundingClientRect();
  const point=place.eye.clone().set(target.position[0],.7,target.position[2]).project(place.camera);
  const cx=rect.left+(point.x+1)*rect.width/2,cy=rect.top+(1-point.y)*rect.height/2;
  for(const dy of [0,15,-15,30,-30])for(const dx of [0,15,-15,30,-30]){
   const x=cx+dx,y=cy+dy;
   if(document.elementFromPoint(x,y)===place.canvas&&place.pickId(x,y)==='wed-t1')return {x,y};
  }
  return null;
 });
 if(!screen)throw Error('Ray through the rendered tabletop did not select wed-t1');
 await p.evaluate(()=>{
   const place=realm.place,renderer=place.renderer,gl=renderer.getContext(),pixel=new Uint8Array(4);
   const original=renderer.render.bind(renderer);
   window.dragMeter={cost:[],starts:[],active:true,peerCount:place.peers.size};
   let nested=false;
   renderer.render=(...args)=>{
    if(nested||!dragMeter.active)return original(...args);
    const t=performance.now();nested=true;
    try{original(...args);}finally{nested=false;}
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    dragMeter.starts.push(t);dragMeter.cost.push(performance.now()-t);
   };
 });
 await p.bringToFront();await p.mouse.move(screen.x,screen.y);
 await p.mouse.down();const dragId=await p.evaluate(()=>realm.place.drag?.entity.id);
 if(dragId!=='wed-t1')throw Error('Unexpected table from real pointerdown: '+dragId);
 await p.mouse.move(screen.x+40,screen.y,{steps:14});
 const preview=await p.evaluate(()=>({ghost:!!realm.place.ghost,target:realm.place.drag.target}));
 const commit=p.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().method()==='POST',{timeout:9000});
 await p.mouse.up();const response=await commit;
 const meter=await p.evaluate(()=>{dragMeter.active=false;return dragMeter;});
 const summary=values=>{const sorted=[...values].sort((a,b)=>a-b);const q=x=>sorted[Math.ceil(sorted.length*x)-1];return {n:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),values};};
 data.dragWithPeer={peerCount:meter.peerCount,cost:summary(meter.cost),interval:summary(meter.starts.slice(1).map((x,i)=>x-meter.starts[i])),note:'Recorded while Playwright encoded a walkthrough; diagnostic only.'};
 await p.waitForFunction(()=>!realm.busy);
 const after=await read(p);data.drag={screen,dragId,preview,http:response.status(),feedback:await p.locator('#feedback').textContent(),after};
 if(!response.ok())throw Error('Direct drag refused: '+data.drag.feedback);
 await remote.waitForFunction(rev=>realm.revision===rev,after.rev);
 data.remoteAfterDrag=await read(remote);
 const unchanged=await read(publicView);
 data.publicAfter=unchanged;
 if(JSON.stringify(unchanged)!==JSON.stringify(publicStart))throw Error('Private change reached public exploration');
 await p.getByRole('button',{name:'Undo',exact:true}).click();await p.waitForFunction(rev=>realm.revision>rev,after.rev);
 data.undone=await read(p);
 if(JSON.stringify(data.before.pos)!==JSON.stringify(data.undone.pos))throw Error('Undo did not restore table');
 await p.keyboard.press('Escape');
 await remote.evaluate(()=>{const t=[...realm.place.peers.values()][0].userData.target;realm.place.pose({position:[t.x+1.5,1.6,t.z-2.2],target:[t.x,1.25,t.z]});});
 await remote.waitForTimeout(700);await remote.screenshot({path:path.join(out,'private-peer.jpg'),type:'jpeg',quality:90});
 await p.waitForTimeout(600);const video=p.video();await visitor.context.close();await reviewer.context.close();await main.context.close();await video.saveAs(path.join(out,'grouped-table-drag.webm'));await video.delete();save();
}
