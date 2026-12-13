import * as T from "three";
import {glassPositions,sidePlate} from './model/tabletop.js';
import {whitePoint} from '../../client/lights.js';
import {opticalSurfaces} from '../../client/optical-surfaces.js';
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {Reflector} from "three/addons/objects/Reflector.js";
import {buildArchitecture} from "./model/architecture.js";
import {buildHouseChandeliers} from "./model/chandeliers.js";
import {buildVenue, defaultParams} from "./model/profile.js";
import {disposeTextures, glowTexture} from "./model/textures.js";
import {createVenueFinishes} from "./finishes.js";
import {createFurnishings, compose} from "./furnishings.js";
import {createCutFlowers} from './botanicals.js';
import {fitVenueLighting} from "./lighting.js";

function releaseTree(group,protectedMaterials=new Set()){
  const geometries=new Set(),materials=new Set();
  group.traverse(o=>{
    if(o.geometry)geometries.add(o.geometry);
    if(o.isInstancedMesh)o.dispose();
    for(const m of [].concat(o.material??[]))if(!protectedMaterials.has(m))materials.add(m);
  });
  group.removeFromParent();
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
}

export function createVenueLayer({scene,renderer,camera,world,profile,materials,invalidate}){
  const params={};
  for(const [key,initial] of Object.entries(defaultParams)){
    const value=world.architecture?.parameters?.[key];
    params[key]=Number.isFinite(value)&&value>0&&value<=Math.max(4,initial*3)?value:initial;
  }
  params.windowBays=Math.max(1,Math.round(params.windowBays));
  const profileData=buildVenue(params);
  const root=new T.Group();
  root.name="Hyde Park Ballroom";
  scene.add(root);
  const optics=opticalSurfaces(profile,camera);
  const finishes=createVenueFinishes(materials,invalidate);
  optics.decorate(finishes.material('crystalGlass'),'crystalGlass');
  const furnishings=createFurnishings(finishes.material);
  // Keep arrival interactive. Compile the reflection and display variants
  // from the same model set, independent of network / decoder ordering.
  const models=new T.LoadingManager();
  const modelReady=new Promise(resolve=>{models.onLoad=resolve;});
  const architecture=buildArchitecture(profileData,finishes,invalidate,models);
  root.add(architecture.root);
  const lightWindows=fitVenueLighting(root,finishes,glowTexture,profile);
  const day=new T.DirectionalLight(0xffe7c3,3);
  day.position.set(19,12,8);day.target.position.set(-3,0,-1);
  day.castShadow=profile!=="performance";
  day.shadow.mapSize.setScalar(profile==="high"?2048:1024);
  Object.assign(day.shadow.camera,{left:-23,right:23,top:14,bottom:-14,near:.2,far:70});
  day.shadow.camera.updateProjectionMatrix();day.shadow.normalBias=.018;day.shadow.bias=-.00018;
  const bounce=new T.HemisphereLight(0xffeedb,0x896f58,.8);
  const fill=new T.DirectionalLight(0xdce8ee,.6);fill.position.set(-4,2.5,-6);
  root.add(day,day.target,bounce,fill);
  const illumination=Array.from({length:profile==="high"?4:2},()=>{
    const lamp=new T.PointLight(0xffdfb3,0,10,2);root.add(lamp);return lamp;
  });
  const mirrors=[];
  const mirrorFrustum=new T.Frustum(),projectionView=new T.Matrix4();
  const towardMirror=new T.Vector3(),projectedMirror=new T.Vector3();
  let reflectionBusy=false,revision=0,nextMirrorRefresh=0;
  if(profile!=="performance"){
    for(const anchor of architecture.dynamic.mirrors){
      const reflective=new Reflector(new T.PlaneGeometry(anchor.width,anchor.height),{
        textureWidth:profile==="high"?1536:768,textureHeight:profile==="high"?1024:512,
        color:0xbdbdbb,clipBias:.004,multisample:0
      });
      reflective.position.fromArray(anchor.position);
      reflective.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...anchor.normal));
      const entry={reflective,anchor,normal:new T.Vector3(...anchor.normal),needsFinalRefresh:()=>false};
      reflective.visible=false;root.add(reflective);mirrors.push(entry);
      let lastRevision=-1;
      const lastPosition=new T.Vector3(Infinity,0,0),lastDirection=new T.Vector3(),facing=new T.Vector3();
      entry.needsFinalRefresh=()=>lastRevision>=0 && performance.now()>=nextMirrorRefresh &&
        (lastRevision!==revision || lastPosition.distanceToSquared(camera.position)>=.0064 || camera.getWorldDirection(facing).dot(lastDirection)<=.9993);
      const renderReflection=reflective.onBeforeRender;
      reflective.onBeforeRender=function(r,s,c,...rest){
        if(reflectionBusy || c!==camera)return;
        c.getWorldDirection(facing);
        const settled=lastPosition.distanceToSquared(c.position)<.0064 && facing.dot(lastDirection)>.9993;
        if(revision===lastRevision && settled)return;
        const now=performance.now();
        if(profile!=="high" && lastRevision>=0 && now<nextMirrorRefresh)return;
        nextMirrorRefresh=now+300;
        reflectionBusy=true;
        const hidden=[];
        try{
          for(const b of batches.values())if(b.visible && /setting|hem-|flowers|candles|contact|heliophila|rose|cut-/.test(b.name)){b.visible=false;hidden.push(b);}
          renderReflection.call(this,r,s,c,...rest);
          lastPosition.copy(c.position);lastDirection.copy(facing);lastRevision=revision;
        }finally{for(const b of hidden)b.visible=true;reflectionBusy=false;}
      };
    }
  }
  const batchGroup=new T.Group();batchGroup.name='Movable venue furniture';root.add(batchGroup);
  const batches=new Map(), chandelierSets=[];
  let lastFixtureKey, lastPlacementKey, lastLightingKey, lastDetailX=Infinity,lastDetailZ=Infinity;
  let pickBoxes=[],snapshot=world,destroyed=false,flowerMesh=null,roseMesh=null;
  const roseForms=[];
  let sharedFixtureMaterials=new Set([finishes.material("champagneGold")]);
  const contactMaterial=new T.MeshBasicMaterial({map:glowTexture("pool"),transparent:true,depthWrite:false,color:0x17130e,opacity:.44});
  const contactGeometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const contact=[{key:"contact",geo:contactGeometry,material:contactMaterial}];

  // The botanical is a licensed small Heliophila spray prepared offline.
  // Its owning table supplies placement and persistence. Slow media never
  // prevents a visitor from entering the room.
  function loadBotanical(path,accept){
    new GLTFLoader(models).load(path,gltf=>{
    let mesh;gltf.scene.traverse(n=>{if(n.isMesh&&!mesh)mesh=n;});
    if(!mesh)return;
    if(destroyed){mesh.material.map?.dispose();mesh.material.normalMap?.dispose();releaseTree(gltf.scene);return;}
    mesh.geometry.computeBoundingSphere();
    accept(mesh);
    updateBatches();invalidate();
      },undefined,()=>{});
  }
  const cuts=createCutFlowers(()=>{if(!destroyed){updateBatches();invalidate();}},models);
  loadBotanical("/assets/gigos-heliophila.glb",mesh=>flowerMesh=mesh);
  loadBotanical("/assets/gigos-white-rose.glb",mesh=>{
    roseMesh=mesh;roseForms.push(mesh.geometry);
    // Curl the petal cup around its stem. A tight bud and two open forms
    // keep the original texture coordinates and share the same atlas.
    for(const openness of [-.38,.27,.48]){
      const geometry=mesh.geometry.clone(),p=geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z);
        const flex=T.MathUtils.smoothstep(y,-.18,.9)*T.MathUtils.smoothstep(r,.04,.48);
        const angle=Math.atan2(z,x),f=1+openness*flex*(.84+.16*Math.cos(3*angle+.6));
        p.setXYZ(i,x*f,y-openness*flex*(r+.12),z*f);
      }
      geometry.computeVertexNormals();geometry.computeBoundingSphere();roseForms.push(geometry);
    }
  });

  function updateBatches(){
    const packets=new Map();
    const bloomTints=[0xfffcf2,0xffedcf,0xf4d1b9,0xfff4e1,0xecc4b9,0xffffff,0xf5e8d0,0xfff7df];
    const tint=new T.Color();
    const cameraPos=camera.position;
    function add(type,parts,matrix,entity,replaceFinish){
      for(const part of parts){
        const use=replaceFinish===part.key?finishes.material(entity.material):part.material;
        // Room cells let the renderer cull a whole bank of furniture that
        // falls behind the camera as someone traverses the ballroom.
        const cell=Math.floor((entity.position[2]+18)/9);
        const key=type+"|"+part.key+"|"+use.uuid+"|"+cell;
        if(!packets.has(key))packets.set(key,{geometry:part.geo,material:use,slots:[],tints:[]});
        const packet=packets.get(key);
        if(type.startsWith("rose-"))packet.tints.push(bloomTints[(packet.slots.length+cell*3)%bloomTints.length]);
        packet.slots.push(matrix);
      }
    }
    for(const e of snapshot.entities){
      if(!e.asset?.startsWith("gigos:"))continue;
      const [x,y,z]=e.position,[w,h,d]=e.size, yaw=e.rotation;
      const asset=e.asset.slice(6),dist=Math.hypot(x-cameraPos.x,z-cameraPos.z);
      const close=dist<(profile==="performance"?2.8:profile==="high"?7.5:4.4);
      const emit=(type,matrix=compose(x,y,z,yaw),replace)=>add(type,furnishings.template(type),matrix,e,replace);
      const shadow=(width,depth)=>add("contact",contact,compose(x,.006,z,yaw,width,1,depth),e);
      const foliage=(matrix)=>{if(flowerMesh)add("heliophila",[{key:"heliophila",geo:flowerMesh.geometry,material:flowerMesh.material}],matrix,e);};
      function roses(frame,count,rx,rz,baseHeight,density=1){
        if(!roseMesh)return;
        for(let i=0;i<count;i++){
          const a=i*2.39996+yaw+1.2+.31*Math.sin(x*14+z),rad=Math.sqrt((i+.4)/count);
          const form=Math.abs(i+Math.round(x*7+z*3))%roseForms.length;
          const scale=(.077+.016*Math.sin(7*a))*density*(form===1?.78:1.04);
          const q=new T.Quaternion().setFromEuler(new T.Euler(.08+rad*.96,a,.38*Math.sin(i*2.1),"YXZ"));
          const pos=new T.Vector3(rx*rad*Math.sin(a),baseHeight+.105*(1-rad*rad)+.036*Math.cos(3*a),rz*rad*Math.cos(a));
          const matrix=frame.clone().multiply(new T.Matrix4().compose(pos,q,new T.Vector3(scale,scale,scale)));
          add("rose-"+form,[{key:"rose",geo:roseForms[form],material:roseMesh.material}],matrix,e);
        }
      }
      if(asset==="chair"){
        const tier=close?"chair":"distant-chair";
        const matrix=compose(x,y,z,yaw,w/.42,h/.93,d/.45);
        if(e.material==="brass")emit(tier,matrix);
        else emit(tier,matrix,"champagneGold");
        shadow(w*1.6,d*1.55);
        if(close)for(const side of [-1,1]){
          for(const [dx,dz] of [[.18,.175],[.1836,-.2]]){
            add("contact",contact,matrix.clone().multiply(compose(dx*side,.005,dz,0,.14,1,.135)),e);
          }
        }
      }else if(asset.startsWith("table-")){
        const bridal=asset==="table-bridal-module", radius=w*.5;
        const base=compose(x,y,z,yaw, w/(bridal?2.4:1.8),h/.755,d/(bridal?.76:1.8));
        emit(bridal?"bridal":"round",base,"linen");shadow(w*1.23,d*1.21);
        const transform=(lx,ly,lz,angle=0,s=1)=>base.clone().multiply(compose(lx,ly,lz,angle,s,s,s));
        const covers=bridal?3:w>1.6?10:8;
        for(let i=0;i<covers;i++){
          const a=i*2*Math.PI/covers;
          const px=bridal?(i-1)*.76:Math.sin(a)*.67;
          const pz=bridal?-.18:Math.cos(a)*.67;
          if(e.variant!=='cleared'&&(close||dist<17)){
            const style=e.variant==='ringed'?'setting':'draped-setting';
            const setting=transform(px,.757,pz,bridal?Math.PI:a);
            emit(close?style:'distant-setting',setting);
            if(close){
              if(style==='draped-setting')emit('hem-'+((i+e.id.charCodeAt(e.id.length-1))%3),setting);
              const patch=(dx,dz,size)=>add("contact",contact,
                setting.clone().multiply(compose(dx,-.0005,dz,0,size,1,size)),e);
              patch(0,0,.455);
              patch(...sidePlate,.21);
              for(const [,dx,dz] of glassPositions)patch(dx,dz,.145);
            }
          }
        }
        if(close&&!bridal)add("contact",contact,base.clone().multiply(compose(0,.756,0,0,.36,1,.36)),e);
        if(bridal){
          if(dist<10 && cuts.ready){
            add("cut-garland",cuts.parts("garland"),transform(0,.769,.25),e);
            for(const offset of [-.64,.16])foliage(transform(offset,.765,.20,offset*4,.75));
            roses(transform(.17,.785,.20),1,.07,.05,.037,.73);
          }else emit("garland",transform(0,.775,.27));
        }else{
          const hero=dist<6.5 && cuts.ready;
          emit(hero?"compote":"flowers",transform(0,.756,0,yaw+.6,.94));
          if(hero){
            const turn=.3*Math.sin(e.id.length+e.id.charCodeAt(e.id.length-1));
            add("cut-guest",cuts.parts("guest"),transform(0,.814,0,turn),e);
            foliage(transform(.012,.849,.026,turn+.52,.76));
            roses(transform(.042,.82,-.054),1,.12,.13,.099,.81);
          }
        }
        if(dist<20||bridal)emit("candles",transform(0,.755,bridal?.1:0,1));
      }else if(asset==="botanical"){
        emit("vase");
        if(dist<10 && cuts.ready){
          const turn=yaw+(e.id.endsWith("2")?.65:-.25);
          add("cut-urn",cuts.parts("urn"),compose(x,y+.70,z,turn),e);
          for(const a of [1.15,3.5])foliage(compose(x+.07*Math.sin(a),y+.74,z+.08*Math.cos(a),a+turn,.97,1.09,.97));
          roses(compose(x+.035,y+.74,z-.06,turn),2,.15,.10,.087,.86);
        }else emit("floor-flowers",compose(x,y+.71,z,yaw,1.2,1.1,1.2));
        shadow(.7,.7);
      }else if(asset==="dance"){
        emit("dance",compose(x,y,z,yaw,w,h/.035,d),"wood");
      }
    }
    for(const [key,batch] of batches)if(!packets.has(key)){batch.removeFromParent();batch.dispose();batches.delete(key);}
    for(const [key,{geometry,material,slots,tints}] of packets){
      let batch=batches.get(key);
      if(!batch||batch.instanceMatrix.count<slots.length){
        if(batch){batch.removeFromParent();batch.dispose();}
        batch=new T.InstancedMesh(geometry,material,slots.length);
        batch.name="Venue "+key.split("|").slice(0,2).join(" ");
        batch.receiveShadow=material!==contactMaterial;
        batch.castShadow=/^(chair|distant-chair|bridal\||round\||flowers|bridal-flowers|vase)/.test(key);
        batchGroup.add(batch);batches.set(key,batch);
      }
      slots.forEach((m,i)=>batch.setMatrixAt(i,m));
      if(tints.length){tints.forEach((hex,i)=>batch.setColorAt(i,tint.setHex(hex)));batch.instanceColor.needsUpdate=true;}
      batch.count=slots.length;batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();
    }
    lastDetailX=cameraPos.x;lastDetailZ=cameraPos.z;
  }
  function syncFixtures(){
    const rows=snapshot.entities.filter(e=>e.asset?.startsWith("gigos:chandelier-"));
    const key=rows.map(e=>e.id+":"+e.active+":"+e.position.join(",")+":"+JSON.stringify(e.light)).join(";");
    if(key!==lastFixtureKey){
      for(const f of chandelierSets)releaseTree(f.group,sharedFixtureMaterials);
      chandelierSets.length=0;
      const looks=new Map();
      for(const row of rows){
        const style=[row.active,row.light?.emissivity,row.light?.kelvin].join(':');
        if(!looks.has(style))looks.set(style,[]);
        looks.get(style).push(row);
      }
      for(const lamps of looks.values()){
        const chandeliers=lamps.map(e=>({type:e.asset.split("-").at(-1),x:e.position[0],z:e.position[2]}));
        const f=buildHouseChandeliers({...profileData,chandeliers},{quality:profile==="high"?"high":"low",material:finishes.material,glowTexture});
        optics.decorate(f.crystal,'crystal');
        f.enabled=lamps[0].active;f.light=lamps[0].light;root.add(f.group);chandelierSets.push(f);
      }
      lastFixtureKey=key;
    }
    for(const f of chandelierSets)f.setLook({on:f.enabled,luminosity:snapshot.environment.fixture*.65*(f.light?.emissivity??1),sparkle:.38,tint:f.light?whitePoint(f.light.kelvin).toArray():[1,1,1]});
  }
  function localLights(){
    const env=snapshot.environment, eye=camera.position;
    const lit=snapshot.entities.filter(e=>e.asset?.startsWith("gigos:chandelier-")&&e.active)
      .sort((a,b)=>Math.hypot(a.position[0]-eye.x,a.position[2]-eye.z)-Math.hypot(b.position[0]-eye.x,b.position[2]-eye.z));
    for(let i=0;i<illumination.length;i++){
      const l=illumination[i];
      const e=i<2?lit[i]:lit.filter(item=>item.position[0]>-6.3).sort((a,b)=>
        Math.abs(a.position[2]-(i===2?-11:9))-Math.abs(b.position[2]-(i===2?-11:9)))[0];
      const diffusion=e?.light?.diffusion??env.diffusion;
      l.intensity=e?(env.preset==="day"?3.2:env.preset==="night"?12:16)*env.fixture*(.8+.4*diffusion)*(e.light?.output??1):0;
      l.color.set(env.preset==="day"?0xffeccf:0xffc68c);
      if(e?.light)l.color.copy(whitePoint(e.light.kelvin));
      if(e)l.position.set(e.position[0],e.position[1]+1.05,e.position[2]);
      l.distance=e?.light?.distance??(6+diffusion*7);l.decay=e?.light?.decay??2;
    }
  }
  function apply(next){
    snapshot=next;revision++;
    const env=next.environment,daylight=env.preset==="day",night=env.preset==="night";
    const lkey=JSON.stringify(env);
    if(lkey!==lastLightingKey){
      day.intensity=(daylight?3.2:night?.025:.19)*env.intensity;
      day.color.set(daylight?0xffe7c9:night?0x9ab3d9:0xf8b784);
      day.position.set(19,daylight?8.4:4.6,daylight?8:14);
      fill.intensity=(night?.06:daylight?.53:.13)*env.intensity;
      bounce.intensity=(night?.20:daylight?.40:.32)*env.intensity;
      scene.environmentIntensity=(daylight?.39:night?.115:.26)*env.intensity;
      renderer.toneMappingExposure=daylight?.86:night?.68:.77;
      architecture.backdrop.material.color.set(daylight?0xffffff:night?0x192236:0x777789);
      lightWindows(env);
      lastLightingKey=lkey;
    }
    syncFixtures();localLights();
    const owned=next.entities.filter(e=>e.asset?.startsWith("gigos:"));
    const fingerprint=owned.map(e=>[e.id,e.asset,e.position,e.rotation,e.size,e.material,e.variant].join(":")).join(";");
    if(fingerprint!==lastPlacementKey){
      updateBatches();
      const makeBounds=e=>{
        const inverse=compose(...e.position,e.rotation).invert();
        const [w,h,d]=e.size;
        return {id:e.id,inverse,box:new T.Box3(new T.Vector3(-w/2,0,-d/2),new T.Vector3(w/2,h,d/2))};
      };
      pickBoxes=owned.map(makeBounds);lastPlacementKey=fingerprint;
    }
    renderer.shadowMap.needsUpdate=true;
  }
  function tick(){
    let dirty=false;
    if(Math.hypot(camera.position.x-lastDetailX,camera.position.z-lastDetailZ)>2.5){updateBatches();localLights();dirty=true;}
    if(mirrors.length){
      projectionView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      mirrorFrustum.setFromProjectionMatrix(projectionView,T.WebGLCoordinateSystem,camera.reversedDepth);
    }
    for(const {reflective,anchor,normal,needsFinalRefresh} of mirrors){
      towardMirror.subVectors(camera.position,reflective.position);
      projectedMirror.copy(reflective.position).project(camera);
      // A culled mirror cannot consume a pending refresh in its render callback.
      const visible=towardMirror.dot(normal)>0 && projectedMirror.z<1 && projectedMirror.z>-1 &&
        Math.abs(projectedMirror.x)<1.34 && Math.abs(projectedMirror.y)<1.48 && mirrorFrustum.intersectsObject(reflective);
      if(visible&&needsFinalRefresh())dirty=true;
      if(visible!==reflective.visible){reflective.visible=visible;anchor.fallback.visible=!visible;dirty=true;}
    }
    return dirty;
  }
  function pickHit(raycaster){
    const ray=new T.Ray(),hit=new T.Vector3();let nearest=Infinity,id=null;
    for(const entry of pickBoxes){
      ray.copy(raycaster.ray).applyMatrix4(entry.inverse);
      if(ray.intersectBox(entry.box,hit)){
        const dist=hit.distanceTo(ray.origin);
        if(dist<nearest){nearest=dist;id=entry.id;}
      }
    }
    return id?{id,distance:nearest}:null;
  }
  function dispose(){
    destroyed=true;
    for(const {reflective} of mirrors){reflective.removeFromParent();reflective.geometry.dispose();reflective.dispose();}
    for(const obj of batches.values()){obj.removeFromParent();obj.dispose();}
    for(const f of chandelierSets)releaseTree(f.group,sharedFixtureMaterials);
    for(const mesh of [flowerMesh,roseMesh]){if(mesh){mesh.material.map?.dispose();mesh.material.normalMap?.dispose();mesh.material.dispose();mesh.geometry.dispose();}}
    cuts.dispose();
    for(const geometry of roseForms.slice(1))geometry.dispose();
    optics.dispose();contactMaterial.dispose();contactGeometry.dispose();furnishings.dispose();finishes.dispose();
    day.shadow.dispose();releaseTree(root);disposeTextures();
  }
  apply(world);
  return {modelReady,get modelsLoaded(){return !!(flowerMesh&&roseMesh&&cuts.ready&&architecture.outlook.getObjectByName("Jacaranda leafy crowns"));},apply,tick,pickHit,pick:ray=>pickHit(ray)?.id??null,reflectionTarget:mirrors[0]?.reflective.getRenderTarget(),dispose};
}
