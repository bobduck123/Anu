// Crankhaus as a Presence room: the shared Place renderer mounts this, and this supplies light, surfaces and bicycles.
import * as T from 'three';
import {Place} from '../../client/scene.js';
import {loadSurfaces} from './surfaces.js';
import {inspectionCamera} from './inspection.js';
import {sunlight,sky} from './daylight.js';
import {createFinishes,inspectable,displayGroup} from './bicycle/assembly.js';
import {fleet,fleetBuilds,hero} from './layout.js';
import {placement} from './placement.js';
import {world,stations,views,floorAt,indoors} from './world.js';

const exposure={outside:.62,inside:1.2,inspect:1.3};
/** Where the stand is wheeled to for inspection: clear floor with room to walk all the way round. */
const bay=new T.Vector3(-1.35,0,-.95);
const frontParts=new Set(['frontbrake','headset','fork','stem','handlebar','grips','levers','frontwheel']);
const highParts=new Set(['saddle','headset','stem','levers','grips','handlebar']);

/** options: assets (public folder), build (initial bicycle), onProgress(0..1), onFrame(marks). */
export function crankhausRoom({assets='/presence/crankhaus',build=hero.build,onProgress,onFrame}={}){
  return {mount:place=>mount(place,{assets,build,onProgress,onFrame})};
}

async function mount(place,{assets,build,onProgress,onFrame}){
  const {scene,renderer}=place,quality=place.profile,signal=place.controller.signal;
  renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=exposure.outside;renderer.shadowMap.enabled=true;scene.background=null;
  const surfaces=await loadSurfaces({assets,renderer,quality,signal,onProgress});
  if(place.dead){surfaces.dispose();return {tick(){},dispose(){}};}
  const sun=sunlight(surfaces.light.sun,quality),dome=sky();
  scene.add(surfaces.group,dome,sun,sun.target);scene.environment=surfaces.env.inside.texture;

  // Bicycles: one set of finishes for the workshop, one for the street, so that each reflects its own surroundings.
  const finishes={inside:createFinishes(),outside:createFinishes()},strength={inside:1.9,outside:.62},places=['inside','outside'];
  const tune=(m,where)=>{m.envMap=surfaces.env[where].texture;m.envMapIntensity=strength[where];return m;};
  for(const where of places){
    for(const m of Object.values(finishes[where].shared))tune(m,where);
    for(const key of ['paint','tape']){const make=finishes[where][key];finishes[where][key]=id=>tune(make(id),where);}
  }
  const bikes=new T.Group();bikes.name='display bicycles';scene.add(bikes);
  for(const [name,spec] of Object.entries(fleetBuilds))for(const where of places){
    const at=fleet.filter(b=>b.build===name&&(b.position[2]<0)===(where==='inside')).map(placement);
    if(at.length)bikes.add(displayGroup(spec,at,finishes[where]));
  }

  // The stand and the bicycle in it move together.
  const rig=new T.Group(),cradle=new T.Group(),standMesh=surfaces.zones.stand;rig.name='repair stand';scene.add(rig);if(standMesh)rig.add(standMesh);
  cradle.applyMatrix4(placement(hero));rig.add(cradle);
  let bike=null,selected=null,hover=null,out=0,outGoal=0,spread=0,spreadGoal=0,crank=0,spinning=false,dim=1,dimGoal=1,light=exposure.outside,route=null,floor=0,markClock=0;
  const glow=new Map(),reduced=()=>place.reducedMotion.matches;
  const castAgain=()=>{renderer.shadowMap.needsUpdate=true;place.invalidate();};
  const clearGlow=()=>{for(const [mesh,m] of glow){mesh.material.dispose();mesh.material=m;}glow.clear();};
  function showSelection(){
    clearGlow();
    for(const id of [selected,hover])for(const mesh of id?bike.meshes():[]){
      if(mesh.userData.component!==id||glow.has(mesh))continue;
      const m=mesh.material.clone();m.emissive=new T.Color(id===selected?0xffa94a:0x7fb8a4);m.emissiveIntensity=id===selected?.20:.12;glow.set(mesh,mesh.material);mesh.material=m;
    }
    place.invalidate();
  }
  function fit(input){
    const was=bike&&{spread:bike.spread,crank:bike.crank};clearGlow();bike?.dispose();
    bike=inspectable(input,finishes.inside);cradle.add(bike.group);if(was){bike.explode(was.spread);bike.pedal(was.crank);}
    if(selected&&!bike.components.includes(selected))selected=null;
    showSelection();castAgain();return {build:bike.build,changed:bike.changed,components:bike.components};
  }
  fit(build);

  const facing=()=>{const f=new T.Vector3(0,0,1).transformDirection(cradle.matrixWorld);return Math.atan2(f.x,f.z);}; // yaw of the drive side
  /** Run fn with the rig already where it is heading, so framing lands while things still move. */
  const settled=fn=>{
    const at=rig.position.clone(),was=bike.spread;rig.position.copy(bay).multiplyScalar(outGoal);bike.explode(spreadGoal);rig.updateWorldMatrix(true,true);
    const result=fn();rig.position.copy(at);bike.explode(was);rig.updateWorldMatrix(true,true);return result;
  };
  const home=()=>settled(()=>({centre:new T.Vector3(.09,.50+spreadGoal*.06,0).applyMatrix4(cradle.matrixWorld),yaw:facing()+.30,pitch:.10,distance:1.95+spreadGoal*.75}));
  const camera=inspectionCamera(place,{home});
  const pick=(x,y)=>{place.cast(x,y);return place.ray.intersectObjects(bike.meshes(),false)[0]?.object.userData.component??null;};
  camera.onTap=(x,y)=>{const id=pick(x,y);if(id){api.select(id,false);place.events.component?.(id);}};

  // Station labels are DOM buttons. This reports where they are and whether a wall is in the way.
  const walls=[],probe=new T.Raycaster(),clear=new Map();for(const z of ['interior','exterior'])surfaces.zones[z]?.traverse(o=>{if(o.isMesh)walls.push(o);});
  function marks(){
    if(!onFrame)return;
    const list=[],p=new T.Vector3(),from=place.camera.position,w=place.host.clientWidth,h=place.host.clientHeight,now=performance.now(),again=now-markClock>220;if(again)markClock=now;
    for(const s of stations){
      p.fromArray(s.mark);const distance=p.distanceTo(from);let visible=!camera.active&&!route&&distance<7.2&&distance>.7&&indoors(place.eye.x,place.eye.z-1.3);
      if(visible){
        if(again||!clear.has(s.id)){probe.set(from,p.clone().sub(from).normalize());probe.far=distance-.25;clear.set(s.id,!probe.intersectObjects(walls,false).length);}
        visible=clear.get(s.id);
      }
      p.project(place.camera);visible=visible&&p.z<1&&Math.abs(p.x)<.94&&Math.abs(p.y)<.9;
      list.push({id:s.id,visible,x:(p.x*.5+.5)*w,y:(-p.y*.5+.5)*h,distance});
    }
    onFrame(list);
  }

  const api={
    place,stations,views,fit,pick,
    get bicycle(){return {build:bike.build,components:bike.components,spread:spreadGoal,selected};},
    get inspecting(){return camera.active;},
    enterInspection(){if(camera.active)return;route?.done();route=null;outGoal=1;dimGoal=.42;camera.enter();place.invalidate();},
    leaveInspection(){
      if(!camera.active)return;selected=hover=null;showSelection();spreadGoal=0;spinning=false;outGoal=0;dimGoal=1;camera.leave();
      place.pose({position:views.floor.position,target:[2.0,1.05,-1.3]});
    },
    /** Select a component by id. move: also bring the camera to it. */
    select(id,move=true){
      selected=id&&bike.components.includes(id)?id:null;showSelection();if(!camera.active||!move&&selected)return;
      const b=selected&&settled(()=>bike.centre(selected));if(!b){camera.reset();return;}
      camera.frame({centre:b.centre,yaw:facing()+(frontParts.has(selected)?.75:selected==='rearbrake'?-.7:['cogs','rearmech'].includes(selected)?-.42:.22),
        pitch:highParts.has(selected)?.42:.14,distance:T.MathUtils.clamp(b.size.length()*1.45+.28,.5,2.1)});
    },
    hover(id){if(hover!==id){hover=id;showSelection();}},
    explode(t){spreadGoal=T.MathUtils.clamp(t,0,1);if(camera.active&&!selected)camera.reset();place.invalidate();},
    spin(on){spinning=on&&!reduced();place.invalidate();},
    turn:camera.turn,zoom:camera.zoom,reset(){api.select(null);},offset:camera.offset,
    /** Walk a visitor to a view, through the entrance when needed. */
    go(view){
      if(camera.active)api.leaveInspection();route?.done();route=null;
      const from=place.eye.clone().setY(1.6),to=new T.Vector3(...view.position).setY(1.6),pts=[from];
      if((from.z>.2)!==(to.z>.2)){const s=from.z>.2?1:-1;pts.push(new T.Vector3(.15,1.6,1.1*s),new T.Vector3(.1,1.6,-1.1*s));}
      pts.push(to);const curve=new T.CatmullRomCurve3(pts,false,'centripetal',.4),length=curve.getLength();
      if(reduced()||length<.05){place.pose(view);return Promise.resolve();}
      const d=new T.Vector3(...view.target).sub(to),turn=Math.atan2(-d.x,-d.z)-place.yaw;
      return new Promise(done=>{
        route={curve,t:0,time:T.MathUtils.clamp(length/2.6,.9,4.2),yaw:place.yaw,turn:Math.atan2(Math.sin(turn),Math.cos(turn)),pitch:[place.pitch,Math.atan2(d.y,Math.hypot(d.x,d.z))],done};
        place.driving=true;place.invalidate();
      });
    },
    stats(){const i=renderer.info;return {calls:i.render.calls,triangles:i.render.triangles,geometries:i.memory.geometries,textures:i.memory.textures,programs:i.programs?.length,quality,pixelRatio:renderer.getPixelRatio()};},
  };
  // High quality draws more pixels than an ordinary display has, for clean spokes and mouldings.
  const sharpen=()=>{if(quality==='high'&&renderer.getPixelRatio()<1.6)renderer.setPixelRatio(1.6);};
  sharpen();place.crankhaus=api;castAgain();

  const smooth=t=>t*t*(3-2*t);
  return {
    tick(dt){
      let busy=false;const ease=(a,b,k)=>reduced()||Math.abs(b-a)<.0008?b:a+(b-a)*(1-Math.exp(-dt*k));
      if(route){
        const r=route;r.t=Math.min(1,r.t+dt/r.time);const s=smooth(r.t),look=smooth(Math.min(1,s*1.15));
        place.eye.copy(r.curve.getPointAt(s));place.yaw=r.yaw+r.turn*look;place.pitch=T.MathUtils.lerp(...r.pitch,look);place.positionDirty=true;busy=true;
        if(r.t===1){route=null;place.driving=false;r.done();}
      }
      if(!camera.active){
        const next=ease(floor,floorAt(place.eye.x,place.eye.z),12);if(next!==floor){floor=next;busy=true;}
        place.eye.y=1.6+floor;if(busy||place.camera.position.distanceToSquared(place.eye)>1e-8)place.updateCamera();
      }
      if(out!==outGoal){out=ease(out,outGoal,4.2);rig.position.copy(bay).multiplyScalar(out);renderer.shadowMap.needsUpdate=true;busy=true;}
      if(spread!==spreadGoal){spread=ease(spread,spreadGoal,3.6);bike.explode(spread);if(standMesh)standMesh.visible=spread<.04;renderer.shadowMap.needsUpdate=true;busy=true;}
      if(spinning){crank+=dt*2.1;bike.pedal(crank);busy=true;}
      if(dim!==dimGoal){dim=ease(dim,dimGoal,4);surfaces.dim.value=dim;busy=true;}
      const inside=T.MathUtils.smoothstep(1.2-place.eye.z,0,2.6),wanted=camera.active?exposure.inspect:T.MathUtils.lerp(exposure.outside,exposure.inside,inside);
      if(light!==wanted){light=ease(light,wanted,2.4);renderer.toneMappingExposure=light;busy=true;}
      if(camera.tick(dt))busy=true;if(busy||place.changed)marks();return busy;
    },
    // The bake already holds contact shadows, so the shared screen-space occlusion pass would darken them twice.
    draw(){renderer.render(scene,place.camera);},
    resize(){sharpen();camera.resize();},
    dispose(){
      camera.dispose();route?.done();clearGlow();bike.dispose();bikes.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.dispose?.();}});
      finishes.inside.dispose();finishes.outside.dispose();surfaces.dispose();dome.geometry.dispose();dome.material.dispose();sun.shadow.map?.dispose();
    },
  };
}

/** Open the place in a host element. events: select, act, notice, component, pose, measure. */
export function openCrankhaus(host,{quality='standard',view,build,assets,onProgress,onFrame,...events}={}){
  const idle=()=>{},room=crankhausRoom({assets,build,onProgress,onFrame});
  const place=new Place(host,{...world,spawn:view??world.spawn},quality,{notice:idle,select:idle,act:idle,pose:idle,drop:idle,...events,room});
  place.canvas.setAttribute('aria-label','Crankhaus workshop. Walk with W A S D or the arrow keys. Drag to look. Select an object to use it.');
  return {place,ready:place.initialize().then(()=>{if(place.dead)throw new Error('closed');return place.crankhaus;})};
}
