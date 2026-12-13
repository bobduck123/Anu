// Ported from GigOS Artist Room. Presence owns rendering, travel, input and teardown.
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";

import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {RectAreaLightUniformsLib} from "three/addons/lights/RectAreaLightUniformsLib.js";
import {HOUR, applyRoomBake, createRoomEnvironment, furnishArchitecture, loadBoothLight} from "./listening-architecture.js";
import {mountRecordJackets} from "./listening-collection.js";
function textureFromCanvas(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  paint(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export async function listening({scene,renderer,profile,invalidate:draw},state) {
  const lightTier=profile==='performance';
  renderer.toneMappingExposure=1.2;
  scene.background = new THREE.Color(0x171413);
  // One authored late-blue-hour environment, filtered once through PMREM. Materials
  // without their own envMap take indirect light and reflections from it. The
  // generator and its scene are disposed inside createRoomEnvironment.
  const environmentTarget = createRoomEnvironment(renderer);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = HOUR.intensity;
  RectAreaLightUniformsLib.init();
  const stage = new THREE.Group();
  const geometry = new Set();
  const material = new Set();
  const maps = new Set();
  const playingParts = [];
  scene.add(stage);

  function pbr(color, roughness = .76, metalness = 0, settings = {}) {
    const m = new THREE.MeshStandardMaterial({color, roughness, metalness, dithering: true, ...settings});
    material.add(m);
    return m;
  }
  function unlit(color, settings = {}) {
    const m = new THREE.MeshBasicMaterial({color, ...settings});
    material.add(m);
    return m;
  }
  const unit = new THREE.BoxGeometry(1,1,1), plane = new THREE.PlaneGeometry(1,1);
  geometry.add(unit);
  geometry.add(plane);
  function add(mesh, x, y, z, w = 1, h = 1, d = 1) {
    mesh.position.set(x,y,z); mesh.scale.set(w,h,d); stage.add(mesh);
    return mesh;
  }
  function box(x,y,z,w,h,d,m) {
    const o = add(new THREE.Mesh(unit,m),x,y,z,w,h,d);
    o.receiveShadow = true;
    return o;
  }
  function wallArt(x,y,z,w,h,m) {
    return add(new THREE.Mesh(plane,m),x,y,z,w,h);
  }
  const surfaceLoads = [];
  const textureLoader = new THREE.TextureLoader();
  function surface(name, repeatX = 1, repeatY = 1, data = false) {
    let ready, fail;
    surfaceLoads.push(new Promise((resolve, reject) => { ready = resolve; fail = reject; }));
    const map = textureLoader.load("/ballroom/rooms/listening/materials/"+name+".webp",ready,undefined,fail);
    map.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX,repeatY);
    map.anisotropy = Math.min(lightTier ? 4 : 8,renderer.capabilities.getMaxAnisotropy());
    maps.add(map);
    return map;
  }
  const veneerMap = surface("walnut");
  const veinFinish = surface("walnut-finish",1,1,true);
  const upholstery = surface("linen");
  const boucleMap = surface("boucle");
  const wood = pbr(0xb79b83,.76,0,{map:veneerMap});
  const plasterDetail = surface("plaster-detail",1,1,true);
  const oxblood = pbr(0x72645a,.94,0,{map:surface("plaster")});
  const rail = pbr(0x71634c,.56,.48);
  const black = pbr(0x201f1c,.88);
  const brass = pbr(0x92734d,.41,.78);
  const wool = pbr(0xc7bcb4,.96,0,{map:surface("rug")});
  // Plank floor and plaster are projected from room position at physical scale
  // (applyRoomBake): 2.88 x 1.44 m floor tile (boards run toward the booth),
  // 1.2 m plaster tile, 0.6 m trowel detail.
  const floorFinish = surface("oak-floor-finish",1,1,true);
  const floor = pbr(0xeadccd,1,0,{map:surface("oak-floor"),roughnessMap:floorFinish,bumpMap:floorFinish,bumpScale:.55});
  const wall = pbr(0xa69d92,1,0,{map:surface("plaster"),roughnessMap:plasterDetail,bumpMap:plasterDetail,bumpScale:.8});
  const irradiance = surface("courtyard-irradiance",1,1,true);
  applyRoomBake(wall,irradiance,"wall",{map:.83,detail:1.67});
  applyRoomBake(floor,irradiance,"floor",{map:[.3472,.6944],detail:[.3472,.6944]});
  applyRoomBake(wool,irradiance,"floor");
  applyRoomBake(oxblood,irradiance,"ceiling",{map:.83,detail:1.67});
  const track = geo => {geometry.add(geo);return geo;};
  // Long, low listening salon. The rear walls bound every legal view.
  box(0,-.10,-.02,7.1,.2,8.65,floor);
  box(0,3.30,-.03,7.10,.19,8.61,oxblood);
  box(0,1.63,-4.31,7.11,3.32,.18,wall);
  box(0,1.65,4.29,7.12,3.30,.20,wall);
  // Masonry around an actual opening, including the upper and lower reveals.
  for (const [z,length] of [[-3.55,1.48],[2.66,3.32]]) box(-3.55,1.64,z,.24,3.30,length,wall);
  box(-3.55,.466,-.91,.24,.932,3.86,wall);
  box(-3.55,3.06,-.91,.24,.50,3.86,wall);
  box(3.53,1.64,0,.16,3.30,8.58,wall);
  box(0,.125,-4.187,7.02,.25,.05,wood);
  box(-3.397,.125,0,.051,.25,8.48,wood);
  // Right skirting stops at the entrance architrave (door centred at z 3.35).
  box(3.397,.125,-.705,.051,.25,7.07,wood);
  box(3.397,.125,4.055,.051,.25,.37,wood);

  // Asymmetric stage recess keeps the eye on the booth while hinting at the rest of the room.
  const stageTimber = pbr(0xa29282,1,0,{map:surface("oak-floor"),roughnessMap:floorFinish,bumpMap:floorFinish,bumpScale:.5});
  applyRoomBake(stageTimber,irradiance,"stage",{map:[.3472,.6944],detail:[.3472,.6944]});
  box(.10,.079,-2.93,6.1,.16,2.55,stageTimber);
  box(.10,.135,-1.65,6.14,.046,.028,rail);
  box(.13,1.63,-4.15,5.67,2.46,.10,black);
  const woodSlats = new THREE.InstancedMesh(unit, wood, 46);
  const p = new THREE.Object3D();
  for (let i=0; i<46; i += 1) {
    p.position.set((i-22.5)*.117+.1,1.64,-4.056);
    p.scale.set(i%6===0 ? .064:.073,2.38,.16);
    p.updateMatrix(); woodSlats.setMatrixAt(i,p.matrix);
    woodSlats.setColorAt(i, new THREE.Color().setScalar(.69+(i%7)*.052));
  }
  woodSlats.receiveShadow=true;
  stage.add(woodSlats);
  box(.13,2.87,-4.07,5.85,.16,.30,wood);
  box(.13,.362,-4.02,5.70,.15,.24,wood);
  const makeTexture=(w,h,paint)=>{const map=textureFromCanvas(w,h,paint);maps.add(map);return map;};
  const windowGlass = furnishArchitecture({box,wallArt,add,pbr,unlit,track,surface,makeTexture,scene,wood,brass,black});
  box(0,.014,.89,2.83,.018,4.34,wool);
  for (const x of [-2.7,2.7]) box(x,3.15,-.3,.16,.11,7.9,wood);
  const raft = pbr(0x362f2b,.94);
  const ceilingRibs = new THREE.InstancedMesh(unit,wood,22);
  box(0,3.115,.03,4.86,.125,4.47,raft);
  box(0,3.032,-2.19,4.88,.045,.063,rail);
  box(0,3.032,2.25,4.88,.045,.063,rail);
  for (let i=0;i<22;i+=1) {
    p.position.set((i-10.5)*.213,3.018,.03);
    p.scale.set(.069,.084,4.38);
    p.updateMatrix();ceilingRibs.setMatrixAt(i,p.matrix);
    ceilingRibs.setColorAt(i,new THREE.Color().setScalar(.63+(i%5)*.058));
  }
  stage.add(ceilingRibs);
  const jackets = mountRecordJackets(stage,undefined,draw);
  const deckInk=textureFromCanvas(660,492,(ctx)=>{
    ctx.fillStyle="#dccfb7"; ctx.textBaseline="middle";
    ctx.font="600 11px sans-serif"; ctx.fillText("LANTERN AUDIO",19,29);
    ctx.font="10px monospace"; ctx.fillText("DIRECT DRIVE",18,45);
    ctx.fillText("PITCH ADJ.",526,250);ctx.fillText("START / STOP",15,467);
    ctx.fillStyle="#b1a99b";ctx.font="8px monospace";
    for(let i=0;i<5;i++) ctx.fillText(["−8","−4","0","+4","+8"][i],618,287+i*31);
    ctx.strokeStyle="#b1a99b";ctx.lineWidth=1;ctx.strokeRect(532,24,102,36);
    ctx.fillText("QUARTZ LOCK",541,38);ctx.fillText("SL  /  02",541,49);
  });
  deckInk.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());maps.add(deckInk);
  const deckLegend=unlit(0xc8ba9c,{map:deckInk,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  for(const x of [-.52,.52]) wallArt(x,1.3546,-2.35,.539,.402,deckLegend).rotation.x=-Math.PI/2;
  const decal = textureFromCanvas(512, 512, (ctx) => {
    ctx.fillStyle = "#e7dcbf";
    ctx.font = "600 19px monospace";
    ctx.fillText("LANTERN     M–04", 158, 30);
    ctx.font = "600 15px monospace";
    for (let i = 0; i < 4; i += 1) {
      const x = 93 + i * 101;
      ctx.fillText(["PHONO", "LINE", "LINE", "REC"][i], x - 19, 56);
      for (const [j, label] of ["GAIN", "HIGH", "MID", "LOW", "CUE"].entries()) {
        ctx.fillText(label, x - 21, 91 + j * 54);
        ctx.strokeStyle = "#c8b997ac";
        ctx.beginPath(); ctx.arc(x,106+j*54,21,.68*Math.PI,2.32*Math.PI); ctx.stroke();
      }
      ctx.fillText(String(i + 1).padStart(2, "0"), x - 6, 443);
      for (let j = 0; j < 8; j += 1) ctx.fillRect(x-14, 351+j*9, j%3===0?7:4, 1.3);
    }
    ctx.fillText("A", 146, 485); ctx.fillText("B", 359, 485);
  });
  decal.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  maps.add(decal);
  const controlDecal = wallArt(0,1.3578,-2.36,.353,.410,unlit(0xd6c6a9,{map:decal,transparent:true,alphaTest:.025,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  controlDecal.rotation.x=-Math.PI*.5;
  const noteInk = textureFromCanvas(512, 360, (ctx) => {
    ctx.fillStyle = "#d7c09a"; ctx.fillRect(0, 0, 512, 360);
    ctx.strokeStyle = "#7a8e8b42";
    for (let y = 56; y < 340; y += 28) {ctx.beginPath();ctx.moveTo(18,y);ctx.lineTo(503,y);ctx.stroke();}
    ctx.fillStyle = "#253a3d"; ctx.font = "italic 29px serif";
    ctx.fillText("Weather notes / Iris", 32, 52);
    ctx.font = "italic 23px serif";
    ["Open with Waterline", "Leave a little air before the drums", "Blue Hour — keep it low", "Rain stopped at 11:42"].forEach((line, index) => {
      ctx.fillText(line, 36 + (index%2)*7, 85+index*54);
    });
    ctx.strokeStyle = "#904f45b8";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(326,235,53,37,.2,0,Math.PI*2);ctx.stroke();
  });
  maps.add(noteInk);
  const notebook = wallArt(-1.13,.4247,1.43,.248,.17,pbr(0xede4ce,.94,0,{map:noteInk,polygonOffset:true,polygonOffsetFactor:-2}));
  notebook.rotation.set(-Math.PI/2,0,-.22);

  // Lighting hierarchy (late blue hour). Order of importance:
  //  1 window-key-sky / window-key-shadow: cool light entering the aperture
  //  2 interior-bounce-fill + scene.environment: restrained indirect light
  //  3 practical-*: warm local lamps (table and wall lamps live in listening-architecture.js)
  //  4 booth-ledge-accent, deck-grazing-accent, plaster-bounce-warm: selective depth
  //  5 booth-key-spot: the one warm shadow-casting key over the decks
  const fill = new THREE.HemisphereLight(0x8ea4c2,0x3b2f29,.35);
  fill.name = "interior-bounce-fill";
  scene.add(fill);
  const ledge = new THREE.SpotLight(0xffd9a8,5.2,4.6,1.10,.95,2);
  ledge.name = "booth-ledge-accent";
  ledge.position.set(.12,2.81,-3.60); ledge.target.position.set(.12,2.00,-4.02);
  scene.add(ledge,ledge.target);
  box(.12,2.83,-3.67,.46,.026,.039,brass);
  for(const x of [-.03,.27]) box(x,2.84,-3.81,.016,.018,.28,brass);
  // The window as a real area emitter: rectangular, sized to the glazing, no shadows.
  const windowKey = new THREE.RectAreaLight(0x9cbce6,3.6,3.9,1.9);
  windowKey.name = "window-key-sky";
  // Sits outside the glazing so the reveals and sill are not blown out at grazing range.
  windowKey.position.set(-3.95,1.88,-.91); windowKey.lookAt(-.4,.9,-.6);
  scene.add(windowKey);
  // RectAreaLight cannot cast shadows. A cool, wide spot sits in the aperture so
  // furniture, curtain and mullions throw one coherent window shadow. Shadow maps
  // are static (autoUpdate=false), so this costs one extra pass at load.
  if (!lightTier) {
    const windowShadow = new THREE.SpotLight(0xa4c0e8,10,12,1.0,1.0,2);
    windowShadow.name = "window-key-shadow";
    windowShadow.position.set(-3.30,1.95,-.91); windowShadow.target.position.set(.2,.15,.3);
    windowShadow.castShadow = true;
    windowShadow.shadow.mapSize.set(1024,1024); windowShadow.shadow.radius=5; windowShadow.shadow.normalBias=.02; windowShadow.shadow.bias=-.0004;
    scene.add(windowShadow,windowShadow.target);
  }
  // Diffuse warm return from the shelf-side plaster onto the walnut cabinet.
  const plasterBounce=new THREE.PointLight(0xe6b998,.9,3.1,2);
  plasterBounce.name = "plaster-bounce-warm";
  plasterBounce.position.set(2.98,1.59,-1.61);scene.add(plasterBounce);
  const grazing = new THREE.SpotLight(0xffd6a6,5.0,3,.57,.76,1.5);
  grazing.name = "deck-grazing-accent";
  grazing.position.set(-1.8,2.16,-1.86); grazing.target.position.set(-.1,1.34,-2.32);
  scene.add(grazing,grazing.target);
  const reflection = loadBoothLight(surfaceLoads);
  maps.add(reflection);
  windowGlass.envMap=reflection;windowGlass.envMapIntensity=.88;
  brass.envMap=reflection;brass.envMapIntensity=1.1;
  rail.envMap=reflection;rail.envMapIntensity=.9;
  const brushed = textureFromCanvas(256,256,(ctx,w,h)=>{
    ctx.fillStyle="#7b7b7b";ctx.fillRect(0,0,w,h);
    let seed=144;
    for (let y=0;y<h;y++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      ctx.fillStyle=`rgba(${seed%2?255:0},${seed%2?255:0},${seed%2?255:0},${.06+(seed%13)/100})`;
      ctx.fillRect(seed%23,y,w,1);
    }
  });
  brushed.colorSpace=THREE.NoColorSpace;
  maps.add(brushed);
  const grooveDirection = textureFromCanvas(128,256,(ctx,w,h)=>{
    const pixel=ctx.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const ax=x-w/2, ay=y%w-w/2, length=Math.hypot(ax,ay)||1;
      const at=4*(x+y*w);
      pixel.data[at]=128-126*ay/length; pixel.data[at+1]=128+126*ax/length;
      pixel.data[at+2]=220;pixel.data[at+3]=255;
    }
    ctx.putImageData(pixel,0,0);
  });
  grooveDirection.colorSpace=THREE.NoColorSpace;maps.add(grooveDirection);
  const key = new THREE.SpotLight(0xffd9ad,28,8,.82,.87,2);
  key.name = "booth-key-spot";
  key.position.set(-.74,3.13,-1.27); key.target.position.set(.05,.49,-2.51);
  key.castShadow = !lightTier;
  key.shadow.mapSize.set(2048,2048); key.shadow.radius=4; key.shadow.normalBias=.018;
  scene.add(key,key.target);

  const contactMap = textureFromCanvas(64,64,(ctx,w,h)=>{
    const shadow=ctx.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);
    shadow.addColorStop(0,"#100a08ab");
    shadow.addColorStop(.51,"#100a0851");
    shadow.addColorStop(1,"#100a0800");
    ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);
  });
  maps.add(contactMap);
  const contact = unlit(0x20130d,{map:contactMap,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  for (const [x,y,z,w,d] of [[0,.166,-2.28,3.6,1.88],[-2.07,.168,-2.62,1.54,1.17],[2.07,.168,-2.62,1.54,1.17],[-2.50,.003,1,1.7,2.7],[2.50,.004,1.30,1.7,2.7],[3.10,.006,-.91,.66,1.86],[-1.02,.026,1.42,.85,.71],[1.96,.004,2.8,.84,.72]]) {
    const shadow = add(new THREE.Mesh(plane,contact),x,y,z,w,d);
    shadow.rotation.x=-Math.PI*.5;
  }
  // Tight footprint occlusion where an object meets its support. These are
  // separate editable planes (never baked into the shell), so moving a prop means
  // moving its entry here. Kept faint: the architectural bake already darkens the
  // surrounding floor, and a hard black outline would read as a drop shadow.
  const footMargin=.13, footScale=64;
  function footprint(x,y,z,w,d,opacity=.5) {
    const iw=Math.round(footScale*w), ih=Math.round(footScale*d), m=Math.round(footScale*footMargin);
    const map=textureFromCanvas(iw+2*m,ih+2*m,(ctx)=>{
      ctx.shadowColor="rgba(10,6,4,1)"; ctx.shadowBlur=m*1.1;
      ctx.fillStyle="rgba(10,6,4,1)"; ctx.fillRect(m+2,m+2,iw-4,ih-4);
    });
    maps.add(map);
    const mesh=add(new THREE.Mesh(plane,unlit(0x0a0604,{map,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})),x,y,z,w+2*footMargin,d+2*footMargin);
    mesh.rotation.x=-Math.PI*.5;
  }
  footprint(0,.167,-2.40,2.68,.84,.6);             // listening console plinth on the stage
  footprint(-2.07,.167,-2.80,.80,.70,.6);           // speakers
  footprint(2.07,.167,-2.80,.80,.70,.6);
  footprint(-2.50,.006,1.00,1.04,2.10,.45);         // sofas (walnut tray on the floor)
  footprint(2.50,.006,1.30,1.04,2.10,.45);
  footprint(3.14,.007,-.91,.40,1.56,.4);            // record credenza sled
  footprint(-3.12,.006,3.20,.56,1.14,.3);           // writing desk
  footprint(-1.24,.368,1.31,.24,.24,.6);            // table lamp bases
  footprint(1.965,.368,2.80,.24,.24,.6);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelUrl='/ballroom/rooms/listening/system.glb';
  const modelReady = loader.loadAsync(modelUrl).then(({scene:model})=>{
    model.traverse(o=>{
      if (o.name.startsWith("Record_")) playingParts.push(o);
      if (!o.isMesh) return;
      geometry.add(o.geometry);
      if (o.material.name==="Moss wool boucle") {
        // Looped wool: sheen lobe; loop relief bumped from the albedo (its shading is
        // the loop height), 15 cm per repeat (UVs from the asset). No separate normal map.
        const original=o.material, wool=new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(wool,original);
        wool.map=boucleMap; wool.bumpMap=boucleMap; wool.bumpScale=4;
        wool.color.setHex(0xe2e4d4); wool.roughness=.93; wool.metalness=0;
        wool.sheen=.6; wool.sheenColor.setHex(0x8f9c6c); wool.sheenRoughness=.68;
        material.add(original); o.material=wool;
      }
      if (["Cut vinyl","Garnet velvet"].includes(o.material.name)) {
        const original=o.material, finish=new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(finish,original);
        finish.envMap=reflection;
        if(original.name==="Cut vinyl") {
          finish.envMapIntensity=.32;finish.color.setHex(0x93999c);
          finish.metalness=0;finish.ior=1.46;finish.specularIntensity=.23;
          finish.roughness=.29;finish.anisotropy=.28;finish.anisotropyMap=grooveDirection;
        } else {
          finish.color.setRGB(.235,.055,.049);finish.envMapIntensity=.88;
          finish.sheen=.68;finish.sheenColor.setHex(0xb08a80);finish.sheenRoughness=.84;
        }
        material.add(original);o.material=finish;
      }
      for (const m of Array.isArray(o.material)?o.material:[o.material]) {
        if (m.map) maps.add(m.map);
        material.add(m);
        if (m.name === "Dark stained American walnut") {
          m.map=veneerMap; m.bumpMap=veinFinish; m.bumpScale=.00085; m.roughnessMap=veinFinish;
          // Oiled walnut, not orange: cooler tint, satin figure, matte pores.
          m.roughness=.9; m.color.setHex(0x8e847f); m.envMap=reflection; m.envMapIntensity=.29; m.needsUpdate=true;
          applyRoomBake(m,irradiance,"worktop");
        }
        if (m.name === "Ebonised walnut") {
          m.map=veneerMap; m.color.setHex(0x3b2d25); m.roughness=.74; m.needsUpdate=true;
        }
        if (m.name === "Blackened steel") {
          m.metalness=.75; m.roughness=.5; m.roughnessMap=brushed; m.envMap=reflection; m.envMapIntensity=.7; m.needsUpdate=true;
        }
        if (m.name === "Lit meter face") {
          // The only lit object in the console: two warm VU faces. Its own texture is the emissive.
          m.emissiveMap=m.map; m.emissive.setHex(0xffc98a); m.emissiveIntensity=1.5; m.roughness=.5; m.needsUpdate=true;
        }
        if (m.name === "Engraved legend") {
          m.transparent=true; m.depthWrite=false; m.polygonOffset=true; m.polygonOffsetFactor=-2; m.roughness=.6; m.needsUpdate=true;
        }
        if(m.name==="Garnet velvet") {
          m.map=upholstery;m.bumpMap=upholstery;m.bumpScale=.00055;
          m.roughness=.97;m.needsUpdate=true;
        }
        if (["Brushed aluminium","Nickel contact","Darkened bronze"].includes(m.name)) {
          m.metalness=1; m.color.setHex(m.name==="Darkened bronze"?0xb98b54:0xbec6c9);
          m.envMap=reflection; m.envMapIntensity=1.35;
          m.roughnessMap=brushed; m.roughness=.57; m.needsUpdate=true;
        }
      }
      o.castShadow=true; o.receiveShadow=true;
    });
    // Furniture and the raised stage equipment already use room coordinates.
    stage.add(model);
    renderer.shadowMap.needsUpdate=true;
  });
  function disposeResources() {
    environmentTarget.dispose();
    for (const g of geometry) g.dispose();
    for (const m of material) m.dispose();
    for (const t of maps) t.dispose();
  }
  function dispose(){ jackets.dispose(); scene.traverse(o=>o.shadow?.dispose()); disposeResources(); }
  const loads=await Promise.allSettled([modelReady,jackets.ready,...surfaceLoads]);
  const failed=loads.find(r=>r.status==='rejected');
  if(failed){dispose();throw failed.reason;}
  return {dispose,tick(dt){
    if(!state.playing || matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
    for(const part of playingParts)part.rotation.y-=dt*3.49;
    return true;
  }};
}
