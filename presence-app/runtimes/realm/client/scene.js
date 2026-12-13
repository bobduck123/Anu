import * as T from 'three';
import {createMaterials,loadEnvironment} from './materials.js';
import {makeEntity,releaseEntity} from './geometry.js';
import {avatar} from './avatar.js';
import {move,orientation,walkable} from './motion.js';
import {progressiveArrival} from './arrival.js';

export const profiles={performance:{dpr:.8,shadows:false},standard:{dpr:1,shadows:true},high:{dpr:1.6,shadows:true},preview:{dpr:1,shadows:true}};
export class Place {
  constructor(host,world,profile,events){
    this.world=world;this.host=host;this.events=events;this.profile=profile;
    events.measure?.('Place creation');
    this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    events.measure?.('WebGL context ready');
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled=profiles[profile].shadows;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.scene=new T.Scene();this.scene.background=new T.Color(0x303a36);
    this.camera=new T.PerspectiveCamera(58,1,.045,160);
    this.eye=new T.Vector3();this.ray=new T.Raycaster();
    this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');this.keys=new Set();this.entities=new Map();this.peers=new Map();this.dead=false;
    this.changed=true;this.walking=false;this.positionDirty=true;this.fps=[];this.draws=0;
    this.materials=createMaterials(()=>this.invalidate());
    this.canvas=this.renderer.domElement;this.canvas.tabIndex=0;this.canvas.setAttribute('aria-label','Explore the world. Walk with W A S D. Drag to look or select an object.');host.replaceChildren(this.canvas);
    this.controller=new AbortController();this.listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal:this.controller.signal});
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);
    this.resize();this.pose(world.spawn);this.input();
  }
  async initialize(){
    const environment=this.events.room ? Promise.resolve() : loadEnvironment(this.scene,()=>this.invalidate(),this.controller.signal).then(texture=>{if(this.dead)texture.dispose();else this.hdr=texture;}).catch(error=>{if(!this.dead)this.events.notice(error.message);});
    if(this.events.room){
      const {destinationLayer}=await import('../integrations/places/layer.js');
      if(this.dead)return;
      this.layer=await destinationLayer(this,this.events.room);
    }else if(this.world.capability==='gigos.venue'){
      const {createVenueLayer}=await import('../integrations/gigos/venue.js');
      this.events.measure?.('Venue module loaded');
      if(this.dead)return;
      this.layer=await createVenueLayer({scene:this.scene,renderer:this.renderer,camera:this.camera,world:this.world,profile:this.profile,materials:this.materials,invalidate:()=>this.invalidate()});
      this.events.measure?.('Venue geometry ready');
      if(!this.events.baking&&['standard','high'].includes(this.profile)){
        if(this.profile==='standard'){
          this.localProbe=new T.LightProbe();this.localProbe.intensity=0;this.scene.add(this.localProbe);
        }
        void this.loadBakedLighting();
      }
    }else {
      const hemi=new T.HemisphereLight(0xfff1d8,0x584a43,.72);
      this.sun=new T.DirectionalLight(0xffe3b8,2.8);this.sun.position.set(-3.2,4.5,1.4);this.sun.castShadow=true;
      this.sun.shadow.mapSize.setScalar(this.profile==='high'?2048:1024);
      Object.assign(this.sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:28});this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.normalBias=.018;this.sun.shadow.bias=-.00015;
      this.scene.add(hemi,this.sun);this.fill=hemi;
    }
    if(this.dead){this.layer?.dispose();return;}
    this.apply(this.world);
    this.events.measure?.('World state applied');
    if(this.profile==='high'&&!this.layer?.draw){
      const {fidelity}=await import('./fidelity.js');
      if(this.dead)return;
      this.fidelity=fidelity(this.renderer,this.scene,this.camera);this.resize();
    }
    if(this.layer && !this.events.room && !this.events.baking){
      this.arrival=progressiveArrival(this.renderer,this.scene,this.camera);
      this.compileEntry=async()=>{
        await Promise.all([environment,this.layer.modelReady]);
        this.events.measure?.('Venue models settled');
        if(this.dead)return;
        try{
          const target=this.layer?.reflectionTarget;
          if(target){
            let reflectionPrograms;
            this.renderer.setRenderTarget(target);
            try{reflectionPrograms=this.renderer.compileAsync(this.scene,this.camera);}
            finally{this.renderer.setRenderTarget(null);}
            await reflectionPrograms;
          }
          if(!this.dead)await this.renderer.compileAsync(this.scene,this.camera);
        }
        finally{if(!this.dead){this.arrival?.dispose();this.arrival=null;this.invalidate();}}
      };
    }
    this.frame=now=>this.loop(now);this.raf=requestAnimationFrame(this.frame);
    void environment;
  }
  pose({position,target}){
    this.eye.fromArray(position);Object.assign(this,orientation(position,target));this.positionDirty=true;this.updateCamera();this.invalidate();
  }
  resize(){
    const w=this.host.clientWidth||1,h=this.host.clientHeight||1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,profiles[this.profile].dpr));
    this.renderer.setSize(w,h,false);this.fidelity?.resize(w,h);this.layer?.resize?.(w,h);this.camera.aspect=w/h;this.camera.fov=w<h?70:58;this.camera.updateProjectionMatrix();this.invalidate();
  }
  invalidate(){if(this.dead)return;this.changed=true;if(this.preview){this.preview.dispose();this.preview=null;}this.previewEpoch=(this.previewEpoch??0)+1;}
  async loadBakedLighting(){
    try{
      const {installBakedVolume}=await import('./probe-volume.js');
      const volume=await installBakedVolume(this.scene,'/assets/gigos-irradiance.json',this.controller.signal,this.localProbe);
      if(this.dead)volume.dispose();else{this.bakedLighting=volume;volume.apply(this.world);this.invalidate();}
    }catch(error){if(!this.dead)this.events.notice(error.message);}
  }
  async loadCapture(){
    const key=this.events.overlay;
    if(key!=='synthetic-relief'||this.world.id!=='doltone')return;
    try{
      const {createCaptureLayer}=await import('../integrations/capture/layer.js');
      if(this.dead)return;
      const layer=await createCaptureLayer({scene:this.scene,renderer:this.renderer,world:this.world,key,signal:this.controller.signal,
        invalidate:()=>this.invalidate(),notice:message=>this.events.notice(message)});
      if(this.dead)layer?.dispose();else{this.capture=layer;layer?.apply(this.world);this.invalidate();}
    }catch(error){if(!this.dead)this.events.notice('Capture unavailable. '+error.message);}
  }
  apply(world){
    this.world=world;this.layer?.apply(world);this.capture?.apply(world);this.bakedLighting?.apply(world);
    const seen=new Set();
    for(const e of world.entities){if(this.events.room || e.asset?.startsWith('gigos:'))continue;
      seen.add(e.id);const signature=JSON.stringify(e);const prev=this.entities.get(e.id);
      if(prev?.signature===signature)continue;
      if(prev)releaseEntity(prev.object);
      const object=makeEntity(e,this.materials,()=>this.invalidate());this.entities.set(e.id,{signature,object});this.scene.add(object);
    }
    for(const [id,entry] of this.entities)if(!seen.has(id)){releaseEntity(entry.object);this.entities.delete(id);}
    const env=world.environment;
    if(this.sun){
      const day=env.preset==='day',night=env.preset==='night';
      this.sun.intensity=(night?.12:day?2.7:1.4)*env.intensity;
      this.sun.color.set(night?0xb3c6ee:day?0xffecd2:0xffc38e);
      this.fill.intensity=(night?.18:.68)*env.intensity;
      this.scene.environmentIntensity=(night?.20:.44)*env.intensity;
    }
    this.renderer.shadowMap.needsUpdate=true;this.invalidate();
  }
  setPeers(peers,self){
    const rest=new Set();let dirty=false;
    for(const p of peers){
      if(p.id===self || !Array.isArray(p.position))continue;rest.add(p.id);
      let o=this.peers.get(p.id);const target=new T.Vector3(...p.position);target.y=0;
      if(!o){o=avatar(p.id);this.scene.add(o);this.peers.set(p.id,o);o.position.copy(target);dirty=true;}
      if(!o.userData.target?.equals(target) || o.userData.yaw!==p.yaw)dirty=true;
      o.userData.target=target;o.userData.yaw=p.yaw;
    }
    for(const [id,o] of this.peers)if(!rest.has(id)){o.userData.release();this.peers.delete(id);dirty=true;}
    if(dirty)this.invalidate();
  }
  input(){
    const c=this.canvas;
    const inputTag=el=>el?.matches?.('input,select,textarea,[contenteditable=true]');
    this.listen(window,'keydown',e=>{if(this.driving||document.querySelector('dialog[open]')||inputTag(e.target)||e.ctrlKey||e.metaKey||e.altKey)return;
      const key=e.key.toLowerCase();
      if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(key)){
        if(e.target!==c&&e.target!==document.body)return;e.preventDefault();this.keys.add(key);
      }else if(key==='e'&&e.target===c)this.events.act();
    });
    this.listen(window,'keyup',e=>this.keys.delete(e.key.toLowerCase()));
    this.listen(window,'blur',()=>this.keys.clear());this.listen(document,'visibilitychange',()=>{this.keys.clear();this.last=0;});
    this.listen(c,'pointerdown',e=>{
      if(this.driving||e.button!==0)return;c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);
      this.pointer={x:e.clientX,y:e.clientY,dx:0,dy:0};
      if(this.events.isEditing?.()){
        const id=this.pickId(e.clientX,e.clientY), start=this.floorAt(e.clientX,e.clientY);
        const picked=this.world.entities.find(item=>item.id===id&&item.editable);
        const entity=this.events.dragEntity?this.events.dragEntity(picked):picked;
        if(entity&&start){this.drag={entity,start,target:entity.position,revision:this.events.revision()};this.events.select(id);}
      }
    });
    this.listen(c,'pointermove',e=>{const p=this.pointer;if(!p)return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;p.dx+=Math.abs(dx);p.dy+=Math.abs(dy);p.x=e.clientX;p.y=e.clientY;
      if(p.dx+p.dy>3 && this.drag){
        const point=this.floorAt(e.clientX,e.clientY);if(!point)return;
        const {entity,start}=this.drag;this.drag.target=entity.position.map((v,i)=>i===1?v:v+point[i]-start[i]);
        if(!this.ghost){this.ghost=new T.Box3Helper(new T.Box3(),0xecc47b);this.scene.add(this.ghost);}
        const size=new T.Vector3(...entity.size),center=new T.Vector3(...this.drag.target);center.y+=size.y/2;
        this.ghost.box.setFromCenterAndSize(center,size);this.invalidate();return;
      }
      if(p.dx+p.dy>3){this.yaw-=dx*.0032;this.pitch=T.MathUtils.clamp(this.pitch-dy*.0032,-1.28,1.28);this.positionDirty=true;this.updateCamera();this.invalidate();}
    });
    const finish=()=>{if(this.ghost){this.ghost.removeFromParent();this.ghost.dispose();this.ghost=null;}this.pointer=null;this.drag=null;this.invalidate();};
    this.listen(c,'pointercancel',finish);
    this.listen(c,'pointerup',e=>{
      if(this.pointer&&this.pointer.dx+this.pointer.dy<7)this.select(e.clientX,e.clientY);
      else if(this.drag)this.events.drop(this.drag);
      finish();
    });
  }
  floorAt(clientX,clientY){
    this.cast(clientX,clientY);
    return this.ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())?.toArray();
  }
  cast(x,y){const rect=this.canvas.getBoundingClientRect();this.camera.updateMatrixWorld();this.ray.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1),this.camera);}
  pickId(x,y){
    this.cast(x,y);
    const venueHit=this.layer?.pickHit(this.ray);
    const hits=this.ray.intersectObjects([...this.entities.values()].map(e=>e.object),true);
    let o=hits[0]?.object;while(o&&!o.userData.entityId)o=o.parent;
    if(venueHit && (!o || venueHit.distance<hits[0].distance))return venueHit.id;
    return o?.userData.entityId??null;
  }
  select(x,y){
    if(!this.events.placeAt?.(this.floorAt(x,y)))this.events.select(this.pickId(x,y));
  }
  updateCamera(){
    this.camera.position.copy(this.eye);
    this.camera.rotation.order='YXZ';this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');
    if(this.third){
      this.localAvatar.position.set(this.eye.x,0,this.eye.z);this.localAvatar.rotation.y=this.yaw;
      const dest=this.eye.clone().add(new T.Vector3(Math.sin(this.yaw)*2.1,.66,Math.cos(this.yaw)*2.1));
      for(let i=1;i<=8;i++){const point=this.eye.clone().lerp(dest,i/8);if(!walkable(this.world,point.x,point.z,.08))break;this.camera.position.copy(point);}
      this.camera.lookAt(this.eye.x-Math.sin(this.yaw)*2,this.eye.y+.2+this.pitch,this.eye.z-Math.cos(this.yaw)*2);
    }
    this.camera.updateMatrixWorld();
  }
  toggleThird(){
    if(!this.localAvatar){this.localAvatar=avatar(this.events.avatarId??'visitor');this.scene.add(this.localAvatar);}
    this.third=!this.third;this.localAvatar.visible=this.third;this.updateCamera();this.invalidate();return this.third;
  }
  loop(now){
    if(this.dead)return;
    this.raf=requestAnimationFrame(this.frame);
    if(document.hidden)return;
    const dt=Math.min((now-(this.last||now))/1000,.1);this.last=now;
    if(this.driving)this.keys.clear();
    const k=this.keys,f=Number(k.has('w')||k.has('arrowup'))-Number(k.has('s')||k.has('arrowdown')),s=Number(k.has('d'))-Number(k.has('a'));
    const turn=Number(k.has('arrowleft'))-Number(k.has('arrowright'));
    const moving=move(this.world,this.eye,this.yaw,f,s,dt*(k.has('shift')?3.4:1.75));
    if(turn)this.yaw+=turn*dt*1.5;
    if(moving||turn){this.seated=false;this.eye.y=1.6;this.positionDirty=true;this.updateCamera();this.invalidate();}
    if(this.localAvatar?.visible&&!this.reducedMotion.matches)this.localAvatar.userData.animate(now*.001,moving?1:0);
    for(const peer of this.peers.values()){
      if(!peer.userData.target)continue;
      const dist=peer.position.distanceTo(peer.userData.target);
      const angular=Math.atan2(Math.sin(peer.userData.yaw-peer.rotation.y),Math.cos(peer.userData.yaw-peer.rotation.y));
      if(dist>.004||Math.abs(angular)>.006){const blend=this.reducedMotion.matches?1:1-Math.exp(-dt*15);peer.position.lerp(peer.userData.target,blend);peer.rotation.y+=angular*blend;if(!this.reducedMotion.matches)peer.userData.animate(now*.001,Math.min(1,dist*8));this.changed=true;}
    }
    if(this.positionDirty&&now-(this.poseSent??0)>140){this.poseSent=now;this.positionDirty=false;this.events.pose(this.eye.toArray(),this.yaw);}
    if(this.layer?.tick(dt)===true)this.changed=true;
    if(this.changed)this.bakedLighting?.tick?.(this.eye);
    if(!this.arrival&&!this.events.room&&this.profile==='preview'&&now>(this.stillSince??now)+750&&!this.preview&&!this.preparing&&!this.failedPreview){
      this.preparing=true;const epoch=this.previewEpoch;
      import('./preview.js').then(m=>m.makePreview(this.renderer,this.scene,this.camera)).then(p=>{
        if(this.dead||this.previewEpoch!==epoch)p.dispose();else{this.preview=p;this.events.notice(p.label);this.changed=true;}
      }).catch(err=>{this.failedPreview=true;this.events.notice('Preview unavailable. You can continue exploring the room.');}).finally(()=>{this.preparing=false;});
    }
    if(!this.changed && (!this.preview || this.preview.done?.() || this.preview.samples()>=64))return;
    if(this.changed)this.stillSince=now;
    if(this.layer?.draw)this.layer.draw();else if(this.arrival)this.arrival.draw();else if(this.preview)this.preview.draw();else if(this.fidelity)this.fidelity.render();else this.renderer.render(this.scene,this.camera);
    if(this.profile==='preview'&&!this.events.room){
      const count=Math.floor(this.preview?.samples()??0);
      const text=this.failedPreview?'':this.preview?.done?.()?'8 samples · Raster':this.preview?
        count+' / 64 samples · Path traced':'Hold still to refine';
      if(text!==this.progressText){this.progressText=text;this.events.progress?.(text);}
    }
    this.draws++;this.changed=false;
    if(!this.firstFrame){
      this.firstFrame=performance.now();this.events.measure?.('First scene draw');
      if(this.events.overlay)void this.loadCapture();
      if(this.compileEntry)requestAnimationFrame(()=>{void this.compileEntry().catch(error=>{if(!this.dead)this.events.notice(error.message);});});
    }
    if(!this.arrival && !this.fullQualityFrame){this.fullQualityFrame=performance.now();this.events.measure?.('Full profile drawn');}
    if(this.lastDraw&&(moving||turn)){this.fps.push(now-this.lastDraw);if(this.fps.length>500)this.fps.shift();}
    this.lastDraw=now;
  }
  destroy(){
    if(this.dead)return;
    this.dead=true;cancelAnimationFrame(this.raf);this.controller.abort();this.resizeObserver.disconnect();this.keys.clear();this.arrival?.dispose();this.preview?.dispose();this.capture?.dispose();this.bakedLighting?.dispose();this.layer?.dispose();
    for(const e of this.entities.values())releaseEntity(e.object);
    for(const a of this.peers.values())a.userData.release();
    this.localAvatar?.userData.release();this.hdr?.dispose();this.fidelity?.dispose();this.materials.dispose();this.renderer.dispose();if(!this.renderer.getContext().isContextLost())this.renderer.forceContextLoss();this.canvas.remove();
  }
}
