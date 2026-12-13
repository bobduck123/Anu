import * as THREE from "three";

// Four roughness levels of the booth's actual window, lights and cabinetry.
// Cube-root RGB keeps highlights up to six times diffuse white in an 8-bit
// atlas. Decode once; the visitor's GPU only has to sample the filtered faces.
export function loadBoothLight(surfaceLoads) {
  const cube=new THREE.CubeTexture();
  cube.type=THREE.HalfFloatType;cube.format=THREE.RGBAFormat;
  cube.colorSpace=THREE.LinearSRGBColorSpace;cube.isPMREMTexture=true;
  cube.generateMipmaps=false;cube.minFilter=THREE.LinearMipmapLinearFilter;
  const levels=[64,32,16,8].map(size=>Array.from({length:6},()=>new THREE.DataTexture(
    new Uint16Array(size*size*4),size,size,THREE.RGBAFormat,THREE.HalfFloatType)));
  cube.image=levels[0];cube.mipmaps=levels.slice(1).map(image=>({image}));
  const ready=new THREE.ImageLoader().loadAsync("/ballroom/rooms/listening/materials/booth-light.webp").then(image=>{
    const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const decode=Array.from({length:256},(_,i)=>THREE.DataUtils.toHalfFloat(6*(i/255)**3));
    let top=0;
    for(const faces of levels) {
      const size=faces[0].image.width;
      faces.forEach((face,column)=>{
        const pixels=face.image.data;
        for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
          const src=4*((top+y)*canvas.width+column*size+x),dst=4*(y*size+x);
          for(let c=0;c<3;c++) pixels[dst+c]=decode[data[src+c]];
          pixels[dst+3]=15360; // IEEE binary16 1.0
        }
      });
      top+=size;
    }
    cube.needsUpdate=true;
  });
  surfaceLoads.push(ready);
  return cube;
}


// Late-blue-hour environment authored in room coordinates (window looks down -X).
// Rendered once through PMREM so every un-overridden material receives believable
// indirect light and reflections: cool sky through the aperture, warm practicals
// at their real positions, dim warm plaster and timber everywhere else.
// Radiance values above 1 are intentional (HalfFloat target). Retune HOUR here.
export const HOUR = {
  skyColor: [1.45, 2.05, 3.05],   // linear radiance of the window, cool
  lampColor: [7.5, 3.9, 1.5],     // linear radiance of warm practicals
  wall: [.085, .066, .052], floor: [.048, .033, .024], ceiling: [.022, .017, .014],
  intensity: .95,                 // scene.environmentIntensity
};
export function createRoomEnvironment(renderer) {
  const envScene=new THREE.Scene();
  const owned=[];
  const mat=(rgb)=>{const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false});m.color.setRGB(rgb[0],rgb[1],rgb[2],THREE.LinearSRGBColorSpace);owned.push(m);return m;};
  const quad=new THREE.PlaneGeometry(1,1), sphere=new THREE.SphereGeometry(1,12,8), boxGeo=new THREE.BoxGeometry(1,1,1);
  owned.push(quad,sphere,boxGeo);
  const put=(geo,rgb,x,y,z,sx,sy,sz,ry=0)=>{const m=new THREE.Mesh(geo,mat(rgb));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.y=ry;envScene.add(m);return m;};
  // Shell: walls, floor, ceiling as separate faces so each has its own radiance.
  put(quad,HOUR.floor,0,0,0,7.1,8.65,1).rotation.x=-Math.PI/2;
  put(quad,HOUR.ceiling,0,3.3,0,7.1,8.65,1).rotation.x=Math.PI/2;
  put(quad,HOUR.wall,0,1.65,-4.3,7.1,3.3,1);
  put(quad,HOUR.wall,0,1.65,4.3,7.1,3.3,1);
  put(quad,HOUR.wall,3.53,1.65,0,8.65,3.3,1).rotation.y=-Math.PI/2;
  put(quad,HOUR.wall,-3.53,1.65,0,8.65,3.3,1).rotation.y=Math.PI/2;
  // The aperture: window-sized sky panel, plus a dimmer sill-level ground bounce.
  put(quad,HOUR.skyColor,-3.50,1.88,-.91,3.76,1.8,1).rotation.y=Math.PI/2;
  put(quad,HOUR.skyColor.map(v=>v*.18),-3.49,.62,-.91,3.76,.5,1).rotation.y=Math.PI/2;
  // Warm practicals: two table lamps, two wall lamps, ledge strip over the booth.
  for(const [x,y,z] of [[-1.24,.72,1.31],[1.965,.72,2.80]]) put(sphere,HOUR.lampColor,x,y,z,.11,.11,.11);
  for(const [x,y,z] of [[-2.94,2.38,-3.90],[3.08,1.88,-.91]]) put(sphere,HOUR.lampColor.map(v=>v*.8),x,y,z,.09,.09,.09);
  put(boxGeo,HOUR.lampColor.map(v=>v*.55),.12,2.83,-3.67,.46,.03,.04);
  // Lit booth plaster and timber slats behind the decks, warmed by the ledge spot.
  put(quad,[.22,.13,.075],.13,1.6,-4.12,5.6,2.3,1);
  // Warm lampshade-lit pool on the rug, so reflections off glossy parts are not dead.
  put(quad,[.24,.15,.09],-1.1,.03,1.3,1.6,1.6,1).rotation.x=-Math.PI/2;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const target=pmrem.fromScene(envScene,.035,.1,30,{size:128,position:new THREE.Vector3(0,1.4,.6)});
  pmrem.dispose();
  for(const o of owned) o.dispose();
  return target;
}

// Each atlas cell is baked against the actual equipment, aperture and shell.
// Its channels give short-range ambient visibility, window sky and soft-key
// visibility. World projection keeps the light in place across unrelated UVs.
// projection: optional {map, detail} world scales (repeats per metre). Shell boxes
// are unit cubes scaled to room size, so their own UVs stretch any texture. When
// given, the colour map and the detail map (R relief, G roughness) are projected
// from room position on the face's dominant axis at a fixed physical scale.
export function applyRoomBake(material, map, surface, projection) {
  if (material.userData.bakedSurface === surface) return;
  material.userData.bakedSurface=surface;
  const scale = value => {const [u,v]=[].concat(value ?? 1); return `vec2(${u.toFixed(4)},${(v ?? u).toFixed(4)})`;};
  const project = projection ? `
      vec3 roomAxis=abs(normalize(mat3(modelMatrix)*objectNormal));
      vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
      vec2 planar=roomAxis.y>.5 ? wp.zx : roomAxis.x>.5 ? vec2(wp.z,wp.y) : wp.xy;
      roomMapUv=planar*${scale(projection.map)};
      roomDetailUv=planar*${scale(projection.detail)}+vec2(.37,.11);` : "";
  const samples={
    floor:   "vec3(0., p.x/7.1+.5, p.z/8.64+.5)",
    wall:    "abs(p.x)>3.38 ? vec3(p.x<0.?1.:2.,p.z/8.64+.5,p.y/3.22) : vec3(p.z<0.?3.:7.,p.x/7.1+.5,p.y/3.22)",
    ceiling: "vec3(4.,p.x/7.1+.5,p.z/8.64+.5)",
    stage:   "vec3(5.,p.x/7.1+.5,p.z/8.64+.5)",
    worktop: "vec3(6.,p.x/2.84+.5,(p.z+2.36)/1.01+.5)",
  };
  material.customProgramCacheKey=()=>"room-bake-"+surface+(projection?"-projected":"");
  material.onBeforeCompile=shader=>{
    shader.uniforms.roomVisibility={value:map};
    const varyings="varying vec3 roomPosition;\n"+(projection?"varying vec2 roomMapUv; varying vec2 roomDetailUv;\n":"");
    shader.vertexShader=varyings+shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nroomPosition=(modelMatrix*vec4(transformed,1.)).xyz;"+project);
    if (projection) {
      shader.fragmentShader=shader.fragmentShader
        .replace("#include <map_fragment>",THREE.ShaderChunk.map_fragment.replaceAll("vMapUv","roomMapUv"))
        .replace("#include <roughnessmap_fragment>",THREE.ShaderChunk.roughnessmap_fragment.replaceAll("vRoughnessMapUv","roomDetailUv"))
        .replace("#include <bumpmap_pars_fragment>",THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll("vBumpMapUv","roomDetailUv"));
    }
    shader.fragmentShader=varyings+"uniform sampler2D roomVisibility;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 p=roomPosition;
      vec3 cell=${samples[surface]};
      vec2 uv=(vec2(mod(cell.x,3.),floor(cell.x/3.))+clamp(cell.yz,.006,.994))/3.;
      vec3 visibility=texture2D(roomVisibility,uv).rgb;
      float amount=${surface==="worktop" ? "smoothstep(1.245,1.254,p.y)*(1.-smoothstep(1.26,1.28,p.y))" : "1."};
      vec3 lit=outgoingLight*mix(.25,1.,pow(visibility.r,1.36))*mix(.78,1.,visibility.b)
               +diffuseColor.rgb*vec3(.12,.18,.25)*visibility.g;
      outgoingLight=mix(outgoingLight,lit,amount);
      #include <opaque_fragment>`);
  };
  material.needsUpdate=true;
}

// Local axes follow the room: the window looks down -X and the booth faces +Z.
export function furnishArchitecture({box, wallArt, add, pbr, unlit, track, surface, makeTexture, scene, wood, brass, black}) {
  const metal = pbr(0x343a36,.48,.58);
  const putty = pbr(0x544f41,.91);
  const limestone = pbr(0xa39b8b,.84);
  const cloth = pbr(0xc8a98d,.96,0,{side:THREE.DoubleSide,map:surface("linen",2.2,4),emissive:0x332e2a,emissiveIntensity:.44});
  const outside = surface(matchMedia("(max-width: 680px)").matches?"courtyard-mobile":"courtyard");
  const photo = unlit(0xffffff,{map:outside,side:THREE.DoubleSide,toneMapped:false});
  // Sample the original camera ray at each fragment. Interpolating UVs across
  // mixed-depth triangles makes straight photographed cornices appear stepped.
  photo.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 courtyardPosition;\n"+shader.vertexShader
      .replace("#include <project_vertex>","#include <project_vertex>\ncourtyardPosition=transformed;");
    shader.fragmentShader="varying vec3 courtyardPosition;\n"+shader.fragmentShader
      .replace("#include <map_fragment>",`
        vec3 ray=courtyardPosition-vec3(-3.66,1.69,-.8);
        float heading=atan(ray.z,-ray.x);
        float elevation=atan(ray.y,length(ray.xz));
        vec2 photoUv=vec2(clamp((.425-heading/(3.14159265*1.86)-.22)/.73,.001,.999),
                         clamp(1.-((.5-elevation/3.14159265)*1024.-242.)/440.,.001,.999));
        // Blue-hour grade in linear light (see HOUR). The plate is an overcast
        // daytime photograph: pull saturation, drop exposure well below the interior
        // practicals, cool the shadows and let the paved yard fall away to dusk.
        vec3 plate=texture2D(map,photoUv).rgb;
        float luma=dot(plate,vec3(.2126,.7152,.0722));
        float yard=smoothstep(.02,-.14,elevation);
        vec3 dusk=mix(vec3(luma),plate,.50)*vec3(.70,.90,1.30);
        dusk*=mix(.27,.095,yard)*mix(1.,.72,smoothstep(.10,.55,elevation));
        dusk+=vec3(.004,.010,.024)*(1.-yard);
        diffuseColor.rgb*=dusk;`);
  };
  // Survey the wall/paving junction in the equirectangular photograph. Rays
  // below that line hit the yard floor; rays above it hit the corresponding
  // building. The near wing, opposite door and paving move at different depths.
  const positions=[], uvs=[], indices=[];
  const junction=[[0,222],[.06,228],[.15,231],[.24,231],[.32,227],[.365,222],
    [.391,225],[.412,226],[.426,226],[.439,218],[.452,211],[.47,210],[.53,210],[.592,211],
    [.597,218],[.67,230],[.78,239],[.88,244],[.96,241],[1,235]];
  const wallFoot=u=>{
    const i=junction.findIndex(([at])=>at>=u);
    if(i<=0) return junction[i===0?0:junction.length-1][1]/324;
    const [a,y]=junction[i-1], [b,z]=junction[i];
    return THREE.MathUtils.lerp(y,z,(u-a)/(b-a))/324;
  };
  const elevation=imageY=>Math.PI*(.5-(242+440*imageY)/1024);
  const eye=1.69,paving=-.42;
  const bearings=Array.from({length:189},(_,col)=>(col/188-.5)*Math.PI*1.64);
  const baseRows=[0,.14,.28,.42,.50,.55,.59,.63,.67,.71,.76,.82,.90,1];
  const stride=baseRows.length+1;
  for(const heading of bearings) {
    const u=THREE.MathUtils.clamp((.425-heading/(Math.PI*1.86)-.22)/.73,.001,.999);
    const foot=wallFoot(u);
    const wallRange=(paving-eye)/Math.tan(elevation(foot));
    for(const imageY of [...baseRows,foot].sort((a,b)=>b-a)) {
      const slope=Math.tan(elevation(imageY));
      const distance=imageY>foot?(paving-eye)/slope:wallRange;
      positions.push(-3.66-distance*Math.cos(heading),eye+distance*slope,-.8+distance*Math.sin(heading));
      uvs.push(u,1-imageY);
    }
  }
  for(let col=0;col<bearings.length-1;col++) for(let row=0;row<stride-1;row++) {
    const a=col*stride+row,b=a+stride; indices.push(a,a+1,b,b,a+1,b+1);
  }
  const exterior=track(new THREE.BufferGeometry());
  exterior.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  exterior.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  exterior.setIndex(indices);
  add(new THREE.Mesh(exterior,photo),0,0,0);
  for(const z of [-2.83,1.01]) box(-3.52,1.875,z,.34,1.91,.095,limestone);
  for(const y of [.95,2.81]) box(-3.54,y,-.91,.31,.065,3.9,limestone);
  box(-3.42,.94,-.91,.46,.045,4.02,wood);
  box(-3.24,.912,-.91,.025,.028,4.02,wood);
  const moisture=makeTexture(768,384,(ctx,w,h)=>{
    ctx.fillStyle="#8080ff";ctx.fillRect(0,0,w,h);
    let seed=7304;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<1800;i++) {
      const x=rand()*w, y=h*(1-rand()**1.35),r=.28+rand()**3*1.8;
      const lens=ctx.createLinearGradient(x-r,y-r,x+r,y+r);
      lens.addColorStop(0,"#6873e2");lens.addColorStop(.48,"#8792ff");lens.addColorStop(1,"#a299e4");
      ctx.fillStyle=lens;ctx.beginPath();ctx.ellipse(x,y,r,r*(1.08+rand()*.42),0,0,Math.PI*2);ctx.fill();
    }
  });
  moisture.colorSpace=THREE.NoColorSpace;
  const glass = pbr(0x91b1bc,.16,.20,{normalMap:moisture,normalScale:new THREE.Vector2(1.9,1.9),transparent:true,opacity:.13,depthWrite:false});
  const glassPane=wallArt(-3.57,1.88,-.91,3.76,1.8,glass);
  glassPane.rotation.y=Math.PI/2;
  for(const z of [-2.78,-1.52,-.26,.96]) {
    box(-3.50,1.88,z,.094,1.84,.046,metal);
    box(-3.55,1.88,z+.028,.016,1.75,.012,putty);
  }
  for(const y of [1.00,2.35,2.76]) box(-3.51,y,-.91,.078,.039,3.80,metal);
  for(const z of [-1.56,.91]) {
    box(-3.445,1.57,z,.014,.11,.035,brass);
    box(-3.413,1.59,z,.058,.015,.019,brass);
    box(-3.382,1.561,z+.028,.020,.015,.075,brass).rotation.x=.38;
  }
  // A flashed outside sill and downpipe turn the photograph into a view past
  // a near wall. Both change their relationship to the distant building on foot.
  box(-3.84,.90,-.91,.53,.048,4.02,metal);
  box(-4.1,.85,-.91,.026,.094,4.02,metal);
  const pipe=track(new THREE.CylinderGeometry(.045,.045,3.9,14));
  add(new THREE.Mesh(pipe,metal),-4.07,1.63,-2.54);
  // The first storey looks over an adjacent landing. Rails and the outer jamb
  // sit in front of the photographed buildings at an independently visible depth.
  const galvanized=pbr(0x666f72,.57,.63);
  for(const z of [-4.6,-2.66,-.72,1.22,3.16,5.1]) box(-6.3,.29,z,.042,1.42,.042,galvanized);
  for(const y of [.35,.96]) box(-6.3,y,.25,.038,.040,9.75,galvanized);
  box(-5.15,-.43,.25,2.35,.11,9.9,limestone);

  // A sewn linen panel hangs from gathered headings. The hem flares and sags
  // between hooks; the surface normals follow the fabric around each fold.
  const curve=(points,radius,mat)=>{
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    return add(new THREE.Mesh(track(new THREE.TubeGeometry(path,24,radius,7,false)),mat),0,0,0);
  };
  const drape=track(new THREE.PlaneGeometry(1,1,96,56));
  const vertex=drape.attributes.position;
  // Centre lines at the heading, tie and hem. Some of the fullness shifts
  // to the leading edge as it descends; the back two pleats partly close.
  const tucks=[
    [.035,.092,.065,.060,.095,-.065],
    [.205,.278,.222,.042,.073,.058],
    [.454,.462,.365,.078,.115,-.032],
    [.698,.636,.671,.046,.060,.072],
    [.918,.887,.928,.065,.104,-.047],
  ];
  const bell=x=>Math.exp(-x*x);
  const tieHeight=u=>.472+.010*(u-.50);
  function fabric(u,v) {
    const tie=tieHeight(u), upper=v>=tie;
    const t=upper?(v-tie)/(1-tie):(tie-v)/tie;
    const spread=t*t*(3-2*t), bow=Math.sin(Math.PI*t);
    const width=.190+spread*(upper?.625:.827);
    const centre=1.67-spread*(upper?.408:.30)-(upper?.086:.026)*bow;
    let x=-3.139+.041*spread+.030*bow*(1-u);
    let z=centre+(u-.5)*width;
    for(const [hook,bundle,hem,flank,fullness,drift] of tucks) {
      const peak=bundle+((upper?hook:hem)-bundle)*spread+drift*bow*(upper?1:-.63);
      const p=(u-peak)/flank;
      const fullnessHere=fullness*(.16+.86*t/Math.sqrt(t+.05))*(upper?1:1.12);
      // The deep face rolls into a narrow return and then opens onto a long
      // slack panel. A lateral return lets its edge obscure the recess.
      x+=fullnessHere*(bell(p)-.65*bell((p-.97)*1.27));
      z+=fullnessHere*(.20*bell(p+.5)-.33*bell(p-.33));
    }
    // Bias creases fan from the tied edge. Their short shoulders peter out
    // across the panel while the opposite selvedge hangs under tension.
    const free=1-u, sweep=free**1.42;
    const shoulder=upper?v-tie-.047-.19*sweep:tie-v-.055-.14*sweep;
    const ripple=bell(shoulder/.026)-.48*bell((shoulder-.036)/.033);
    x+=(upper?.059:.041)*ripple*free**.68;
    x+=.038*bell((v-tie-.12-.28*sweep)/.043)*free;
    x+=.017*(bell(u/.031)-.6*bell((1-u)/.044))*spread;
    const hemDrop=(1-v)**4*(.033*Math.sin(12*u+.3)-.046*bell((u-.79)/.16)+.028*(u-.5));
    const headerSag=.020*(1-Math.cos(12*Math.PI*u))*bell((1-v)/.062);
    const lowerLip=.028*(1-v)**6*bell((u-.25)/.27);
    return [x+lowerLip,.091+2.707*v+hemDrop-headerSag,z];
  }
  for(let n=0;n<vertex.count;n++) {
    const u=vertex.getX(n)+.5,v=vertex.getY(n)+.5;
    vertex.setXYZ(n,...fabric(u,v));
  }
  drape.computeVertexNormals();
  const panel=add(new THREE.Mesh(drape,cloth),0,0,0); panel.receiveShadow=true;panel.castShadow=true;
  curve([[-3.10,2.85,.70],[-3.10,2.85,1.27],[-3.10,2.85,1.85]],.012,brass);
  for(let i=0;i<7;i++) {
    const [x,y,z]=fabric(i/6,1);
    const ring=add(new THREE.Mesh(track(new THREE.TorusGeometry(.026,.003,6,18)),brass),-3.1,2.837,z);
    ring.rotation.y=Math.PI*.5;
    curve([[x,y-.009,z],[-3.10,2.81,z],[-3.1,2.82,z]],.003,metal);
  }
  // Stitched facing under the heading and a turned bottom hem travel with
  // the cloth, with their weave sampled at the same scale as the panel.
  function sewnFacing(v0,v1) {
    const facing=track(new THREE.PlaneGeometry(1,1,96,3));
    const points=facing.attributes.position, uv=facing.attributes.uv;
    for(let i=0;i<points.count;i++) {
      const u=points.getX(i)+.5,v=v0+(points.getY(i)+.5)*(v1-v0);
      const [x,y,z]=fabric(u,v);
      points.setXYZ(i,x+.0022,y,z);uv.setXY(i,u,v);
    }
    facing.computeVertexNormals();
    return facing;
  }
  const hemTape=pbr(0xbda38c,.95,0,{side:THREE.DoubleSide,map:cloth.map,
    emissive:0x302b26,emissiveIntensity:.42});
  add(new THREE.Mesh(sewnFacing(.976,.988),hemTape),0,0,0);
  add(new THREE.Mesh(sewnFacing(.013,.019),hemTape),0,0,0);
  // The webbing spans the valleys under compression and turns behind the
  // gathered bundle. Measure the waist so that the binding stays in contact.
  const cross=[-.018,0,.018].flatMap(offset=>
    Array.from({length:97},(_,i)=>fabric(i/96,tieHeight(i/96)+offset)));
  const xs=cross.map(p=>p[0]),zs=cross.map(p=>p[2]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const band=track(new THREE.PlaneGeometry(1,1,52,3));
  const seam=band.attributes.position;
  for(let i=0;i<seam.count;i++) {
    const a=(seam.getX(i)+.5)*Math.PI*2, h=seam.getY(i);
    const ca=Math.cos(a),sa=Math.sin(a);
    const x=(minX+maxX)/2+Math.sign(ca)*Math.abs(ca)**.38*((maxX-minX)/2+.004);
    const z=(minZ+maxZ)/2+Math.sign(sa)*Math.abs(sa)**.38*((maxZ-minZ)/2+.004);
    const u=(z-minZ)/(maxZ-minZ);
    seam.setXYZ(i,x,.091+2.707*tieHeight(u)+h*.034,z);
  }
  band.computeVertexNormals();
  add(new THREE.Mesh(band,pbr(0xb39979,.93,0,{side:THREE.DoubleSide,map:cloth.map,
    emissive:0x29221b,emissiveIntensity:.43})),0,0,0);

  const frame = pbr(0x44392b,.50,.25);
  const mount = pbr(0xc8bda7,.92);
  const print = pbr(0xf2ede3,.82,0,{map:surface("atkins")});
  // Visible rebate, backing, cut mat and narrow face rails around the print.
  const fx=.12,fy=2.18,fz=-3.91,fw=.82,fh=1.05;
  box(fx,fy,fz-.027,fw,fh,.06,black);
  wallArt(fx,fy,fz+.008,fw-.03,fh-.03,mount);
  wallArt(fx,fy+.016,fz+.011,.584,.768,print);
  for(const x of [-1,1]) box(fx+x*(fw-.019)/2,fy,fz+.015,.019,fh,.044,frame);
  for(const y of [-1,1]) box(fx,fy+y*(fh-.019)/2,fz+.015,fw,.019,.044,frame);

  function lathe(profile,material,x,y,z) {
    const geo=track(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),48));
    return add(new THREE.Mesh(geo,material),x,y,z);
  }
  const spun=pbr(0x655544,.37,.75,{side:THREE.DoubleSide});
  const porcelain=pbr(0xe2d8c2,.44,.02);
  const inner=pbr(0xffdeb0,.74,0,{side:THREE.DoubleSide,emissive:0xffbb70,emissiveIntensity:.48});
  const shade=pbr(0xf1ddc2,.91,0,{side:THREE.DoubleSide,emissive:0xf9b976,emissiveIntensity:.21,map:cloth.map});
  // A weighted spun base, neck, lampholder, diffuser, inner lining and rolled
  // shade rims have distinct materials. No directly visible featureless bulbs.
  for(const [x,z] of [[-1.24,1.31],[1.965,2.80]]) {
    lathe([[.01,0],[.09,.004],[.096,.011],[.085,.024],[.037,.031],[.018,.052],[.009,.057],[.009,.249],[.024,.255],[.026,.278]],spun,x,.366,z);
    lathe([[.023,0],[.028,.014],[.031,.037],[.014,.054]],porcelain,x,.641,z);
    const shadeGeo=track(new THREE.CylinderGeometry(.077,.132,.15,96,6,true));
    const vs=shadeGeo.attributes.position, colours=[];
    for(let i=0;i<vs.count;i++) {
      const a=Math.atan2(vs.getX(i),vs.getZ(i)), crease=Math.cos(48*a),y=vs.getY(i)/.15+.5;
      const r=1+.025*crease;
      vs.setXYZ(i,vs.getX(i)*r,vs.getY(i),vs.getZ(i)*r);
      const transmission=(.68+.16*Math.sin(Math.PI*y)+.09*crease);
      colours.push(transmission,transmission*.96,transmission*.89);
    }
    shadeGeo.setAttribute("color",new THREE.Float32BufferAttribute(colours,3));shadeGeo.computeVertexNormals();
    shade.vertexColors=true;
    add(new THREE.Mesh(shadeGeo,shade),x,.698,z);
    lathe([[.123,.009],[.068,.144]],inner,x,.622,z);
    for(const [r,y] of [[.132,.623],[.078,.773]]) lathe([[r-.002,-.002],[r,.001],[r-.001,.003]],spun,x,y,z);
    for (const angle of [0,Math.PI/3,2*Math.PI/3]) box(x,.748,z,.144,.0015,.002,spun).rotation.y=angle;
    // Practical: warm point source inside the shade, strong enough to pool on the
    // table, rug and sofa arm. Distance cut-off keeps it local.
    const lamp=new THREE.PointLight(0xffb674,1.8,3.4,2); lamp.name="practical-table-lamp"; lamp.position.set(x,.62,z);scene.add(lamp);
  }
  // Two small enamel wall lamps with domes, an arm and ceramic fitting. A
  // separately aimed light throws a pool down the plaster behind each shade.
  const enamel=pbr(0x304039,.32,.28,{side:THREE.DoubleSide});
  for(const [x,y,z,sideWall] of [[-2.94,2.31,-3.90,false],[3.08,1.81,-.91,true]]) {
    const plate=lathe([[.001,0],[.057,0],[.061,.007],[.055,.020],[.023,.023]],spun,
      sideWall?3.454:x,y+.045,sideWall?z:-4.226);
    if(sideWall) plate.rotation.z=Math.PI/2;else plate.rotation.x=Math.PI/2;
    const start=sideWall?[3.43,y+.045,z]:[x,y+.045,-4.20];
    const bend=sideWall?[3.29,y+.13,z]:[x,y+.13,-4.07];
    curve([start,bend,[x,y+.14,z],[x,y+.06,z]],.009,spun);
    lathe([[.024,0],[.024,.092],[.015,.107]],porcelain,x,y+.048,z);
    lathe([[.125,-.02],[.125,-.006],[.112,.014],[.086,.047],[.047,.064],[.027,.069]],enamel,x,y,z);
    lathe([[.119,-.018],[.099,.002],[.067,.031],[.022,.049]],inner,x,y,z);
    const light=new THREE.SpotLight(0xffbf80,sideWall?7.8:5.1,3.6,.91,.99,2); light.name="practical-wall-lamp";
    light.position.set(x,y-.025,z+.012);
    light.target.position.set(sideWall?3.14:x+.15,sideWall?.92:1.20,sideWall?-.9:-4.08);
    scene.add(light,light.target);
  }
  return glass;
}
