// Same real keyboard operation, route, GPU fence, FOV, browser, viewport and endpoint.
// The two products own different rendering pipelines, so fence their respective final render.
export async function aisle(page,kind,touch=false){
 const canonical={position:[-2,1.6,16.5],target:[-2,1.6,-14]};
 await page.evaluate(({kind,canonical})=>{
  const baseline=kind==='baseline';
  const v=baseline?window.hp.viewer:realm.place;
  if(baseline)v.flyTo(canonical.position,canonical.target,{animate:false});else v.pose(canonical);
 },{kind,canonical});
 await page.locator('canvas').first().focus();await page.waitForTimeout(1200);
 await page.evaluate(kind=>{
  const baseline=kind==='baseline';
  const v=baseline?window.hp.viewer:realm.place;
  const pipeline=baseline?v.composer:v.renderer;
  const gl=v.renderer.getContext(),px=new Uint8Array(4);
  const original=pipeline.render.bind(pipeline);
  const eye=baseline?v.camera.position:v.eye;
  window.routeMeter={start:eye.toArray(),cost:[],starts:[],end:null,armed:false,done:false};
  window.addEventListener('keydown',e=>{if(e.key==='w')routeMeter.armed=true;},{once:true});
  document.querySelector(baseline?'.joystick':'[data-walk="w"]')?.addEventListener('pointerdown',()=>{routeMeter.armed=true;},{once:true});
  let rendering=false;
  pipeline.render=(...args)=>{
   if(rendering)return original(...args);
   const t=performance.now();rendering=true;
   try {original(...args);}finally{rendering=false;}
   const meter=routeMeter;
   if(!meter.armed||meter.done)return;
   gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
   meter.starts.push(t);meter.cost.push(performance.now()-t);
   const pos=eye.toArray();
   if(meter.start[2]-pos[2]>=3||meter.starts.length>=400){
    meter.done=true;meter.end=pos;
   }
  };
 },kind);
 let touchscreen;
 if(touch){
  const baseline=kind==='baseline';
  const rect=await (baseline?page.locator('.joystick'):page.getByRole('button',{name:'Walk forward'})).boundingBox();
  if(!rect)throw Error('Walk forward control is unavailable on this viewport');
  touchscreen=await page.context().newCDPSession(page);
  const point={x:rect.x+rect.width/2,y:rect.y+rect.height*(baseline ? .05 : .5)};
  await touchscreen.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 }else await page.keyboard.down('w');
 try{await page.waitForFunction(()=>routeMeter.done,null,{timeout:35000});}catch{}
 finally{
  if(touchscreen){await touchscreen.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touchscreen.detach();}
  else await page.keyboard.up('w');
 }
 const m=await page.evaluate(()=>routeMeter);
 const summary=(values)=>{
  const sorted=[...values].sort((a,b)=>a-b), p=f=>sorted[Math.ceil(f*sorted.length)-1];
  return {n:values.length,p50:p(.5),p95:p(.95),p99:p(.99),raw:values};
 };
 return {route:canonical,start:m.start,end:m.end,metres:m.end?m.start[2]-m.end[2]:null,complete:m.end&&m.start[2]-m.end[2]>=3,cost:summary(m.cost),interval:summary(m.starts.slice(1).map((t,i)=>t-m.starts[i]))};
}
