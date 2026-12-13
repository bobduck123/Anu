// Inspection camera. One target decides everything; the live camera eases toward it.
import {Vector3,MathUtils} from 'three';
import {clearance} from './world.js';

const clamp=MathUtils.clamp,TAU=Math.PI*2,nearest=(a,b)=>a+Math.round((b-a)/TAU)*TAU;
const state=()=>({centre:new Vector3(),yaw:0,pitch:.12,distance:2});

export function inspectionCamera(place,{home}){
  const goal=state(),live=state(),limits={near:.32,far:3.0,low:-.10,high:1.25};
  const pointers=new Map(),eye=new Vector3(),abort=new AbortController(),canvas=place.canvas;
  let active=false,settled=true,moved=0,onTap=null,pan={right:0,bottom:0},room=9;
  const on=(type,fn,o={})=>canvas.addEventListener(type,fn,{...o,signal:abort.signal});
  const wake=()=>{settled=false;place.invalidate();};
  const zoom=k=>{goal.distance=clamp(goal.distance*k,limits.near,limits.far);wake();};
  const turn=(yaw,pitch=0)=>{goal.yaw+=yaw;goal.pitch=clamp(goal.pitch+pitch,limits.low,limits.high);wake();};
  const fit=()=>{const a=place.camera.aspect;return a<1?1.12:1;}; // a narrow screen gets a wider lens, because the room has no space to step back
  on('pointerdown',e=>{if(!active||e.button>0)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===1)moved=0;});
  on('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!active||!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];
    if(pointers.size===1)turn(-dx*.0062,dy*.0046);
    else{
      const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)[1],before=Math.hypot(p[0]-other[0],p[1]-other[1]),after=Math.hypot(e.clientX-other[0],e.clientY-other[1]);
      if(before>8&&after>8)zoom(before/after);
    }
    moved+=Math.abs(dx)+Math.abs(dy);pointers.set(e.pointerId,[e.clientX,e.clientY]);
  });
  on('pointerup',e=>{if(active&&pointers.size===1&&moved<7)onTap?.(e.clientX,e.clientY);pointers.delete(e.pointerId);});
  on('pointercancel',e=>pointers.delete(e.pointerId));
  on('wheel',e=>{if(!active)return;e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-120,120)*.0011));},{passive:false});
  on('keydown',e=>{
    if(!active)return;const step={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,.10],ArrowDown:[0,-.10]}[e.key];
    if(step)turn(...step);else if(e.key==='+'||e.key==='=')zoom(.88);else if(e.key==='-')zoom(1.14);else return;
    e.preventDefault();
  });
  const lens=wide=>{const c=place.camera,fov=c.aspect<1?(wide?86:70):58;if(c.fov!==fov){c.fov=fov;c.updateProjectionMatrix();}};
  const api={
    turn,zoom,
    get active(){return active;},set onTap(fn){onTap=fn;},
    /** Start from wherever the visitor stands, so the first move reads as walking up to the bicycle. */
    enter(){
      active=true;room=9;place.driving=true;canvas.style.touchAction='none';
      live.centre.copy(home().centre);const d=place.eye.clone().sub(live.centre),l=d.length();
      live.distance=l/fit();live.yaw=Math.atan2(d.x,d.z);live.pitch=Math.asin(clamp(d.y/l,-1,1));api.reset();
    },
    leave(){active=false;place.driving=false;pointers.clear();lens(0);api.offset(0,0);},
    reset(){api.frame(home());},
    /** centre: Vector3, yaw and pitch in radians, distance in metres at landscape aspect. */
    frame({centre,yaw,pitch,distance}){
      goal.centre.copy(centre);if(yaw!=null)goal.yaw=nearest(yaw,live.yaw);if(pitch!=null)goal.pitch=clamp(pitch,limits.low,limits.high);
      if(distance!=null)goal.distance=clamp(distance,limits.near,limits.far);wake();
    },
    /** Keep the bicycle centred in the part of the screen the panel leaves free. Pixels. */
    offset(right,bottom){pan={right,bottom};api.resize();},
    resize(){
      const c=place.camera,w=place.host.clientWidth||1,h=place.host.clientHeight||1;
      if(active&&(pan.right||pan.bottom))c.setViewOffset(w,h,pan.right/2,pan.bottom/2,w,h);else c.clearViewOffset();place.invalidate();
    },
    tick(dt){
      if(!active)return false;const k=place.reducedMotion.matches?1:1-Math.exp(-dt*7);
      live.centre.lerp(goal.centre,k);for(const key of ['yaw','pitch','distance'])live[key]+=(goal[key]-live[key])*k;
      const rest=live.centre.distanceTo(goal.centre)+Math.abs(goal.yaw-live.yaw)+Math.abs(goal.pitch-live.pitch)+Math.abs(goal.distance-live.distance),c=place.camera;
      eye.set(Math.sin(live.yaw)*Math.cos(live.pitch),Math.sin(live.pitch),Math.cos(live.yaw)*Math.cos(live.pitch));
      const wanted=live.distance*fit(),open=clearance(live.centre,eye,wanted);room=open<room?open:room+(open-room)*k;
      lens(1);eye.multiplyScalar(Math.min(wanted,room)).add(live.centre);
      eye.y=Math.max(.12,eye.y);c.position.copy(eye);c.lookAt(live.centre);c.updateMatrixWorld();
      if(rest<.0006){if(settled)return false;settled=true;}else settled=false;
      return true;
    },
    dispose(){abort.abort();},
  };
  return api;
}
