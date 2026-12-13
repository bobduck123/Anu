// Turns parts into scene objects: one inspectable bicycle, or instanced display bicycles.
import * as T from 'three';
import {v,merge,plate,disc,pitch} from './shapes.js';
import {buildParts} from './parts.js';
import {components,paints,tapes,resolveBuild} from './spec.js';

const tapeNormal=()=>{ // overlapping wraps, 64 px = one 30 mm turn
  const n=64,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const t=((y+x)%n)/n,slope=t<.12?-.85:t<.2?.35:.06,i=(y*n+x)*4,len=Math.hypot(slope,1);
    data[i]=128;data[i+1]=Math.round((slope/len*.5+.5)*255);data[i+2]=Math.round((1/len*.5+.5)*255);data[i+3]=255;
  }
  const map=new T.DataTexture(data,n,n);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1,33);map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;return map;
};

/** Shared finishes. Paint and tape are per bicycle; everything else is reused by every bicycle in the place. */
export function createFinishes(){
  const std=(color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra}),tape=tapeNormal();
  const shared={
    chrome:std(0xd9dcde,1,.13),alloy:std(0xb9bdc0,1,.32),steel:std(0xa9adb0,1,.28),sprocket:std(0x9b9d9c,1,.38),rim:std(0xc3c6c8,1,.30),
    black:std(0x151618,.45,.42),rimblack:std(0x17181a,.5,.34),rimwhite:std(0xdedfda,0,.35),rubber:std(0x1c1c1c,0,.86),tan:std(0xa87743,0,.8),
    saddle:std(0x1a1a1b,0,.58),leather:std(0x8a5430,0,.5),brass:std(0xb8934e,1,.34),housing:std(0x18191b,0,.5),chain:std(0x8f8f8b,1,.4),
  };
  const own=[];
  const paint=id=>{const p=paints.find(q=>q.id===id)??paints[0],m=new T.MeshPhysicalMaterial({color:p.color,metalness:p.metal,roughness:.34,clearcoat:1,clearcoatRoughness:.08});own.push(m);return m;};
  const tapeFinish=id=>{const p=tapes.find(q=>q.id===id)??tapes[0],m=std(p.color,0,.74,{normalMap:tape,normalScale:new T.Vector2(.8,.8)});own.push(m);return m;};
  return {shared,paint,tape:tapeFinish,dispose(){tape.dispose();for(const m of [...Object.values(shared),...own])m.dispose();}};
}

// Which way each component leaves the frame, and when. Metres at full separation.
function separation(g){
  const up=g.down.clone().negate(),o=(x,y,z)=>v(x,y,z),along=(d,n)=>d.clone().multiplyScalar(n);
  return {
    frontwheel:[o(.46,-.02,0),0],rearwheel:[o(-.46,-.02,0),0],fittings:[o(-.10,.42,-.42),0],cables:[o(0,.34,-.46),.04],
    chain:[o(-.02,-.10,.52),.08],rearmech:[o(-.16,-.16,.40),.10],frontmech:[o(-.03,.06,.36),.12],cogs:[o(-.46,-.02,.20),.10],
    pedals:[o(0,0,.62),.10],'pedals:L':[o(0,0,-.40),.10],crankset:[o(0,0,.40),.16],'crankset:L':[o(0,0,-.26),.16],bottombracket:[o(0,-.14,.16),.24],
    frontbrake:[along(g.ahead,.24),.16],rearbrake:[o(-.20,.14,0),.16],fork:[along(g.down,.30),.24],headset:[along(up,.07),.30],
    levers:[along(up,.30).add(along(g.ahead,.26)),.16],grips:[along(up,.46),.20],handlebar:[along(up,.32),.24],stem:[along(up,.19),.28],
    saddle:[along(g.seatUp,.26),.20],seatpost:[along(g.seatUp,.13),.26],frame:[o(0,0,0),1],
  };
}
const smooth=t=>t*t*(3-2*t);

function chainLinks(g,material){
  const {path,links,step,zAt}=g.chain,half=pitch/2,shape=[];
  for(let i=0;i<=24;i++){const a=i/24*Math.PI*2,x=Math.cos(a)*half*1.62,w=.0042*(1-.26*Math.cos(a*2+Math.PI)*-.5-.13);shape.push([x,Math.sin(a)*w]);}
  const pair=(z,t)=>[plate(shape,z,z+t),plate(shape,-z-t,-z)],pins=r=>[-half,half].map(x=>disc(r,-.0036,.0036,v(x,0),8)),rollers=[-half,half].map(x=>disc(.00385,-.0011,.0011,v(x,0),12));
  const kinds=[merge([...pair(.0021,.0009),...pins(.0018)]),merge([...pair(.0011,.0009),...rollers])],meshes=kinds.map(k=>new T.InstancedMesh(k,material,links/2));
  const m=new T.Matrix4(),rot=new T.Quaternion(),one=v(1,1,1),axis=v(0,0,1);
  const lay=offset=>{
    for(let i=0;i<links;i++){
      const s=i*step+offset,a=path.at(s),b=path.at(s+step);rot.setFromAxisAngle(axis,Math.atan2(b[1]-a[1],b[0]-a[0]));
      m.compose(v((a[0]+b[0])/2,(a[1]+b[1])/2,(zAt(a[0])+zAt(b[0]))/2),rot,one);meshes[i%2].setMatrixAt(i>>1,m);
    }
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  };
  lay(0);for(const mesh of meshes)mesh.frustumCulled=false;
  return {meshes,lay};
}

/** One bicycle that can be taken apart, inspected and turned over. */
export function inspectable(input,finishes){
  const {build,changed}=resolveBuild(input),{geometry:g,parts}=buildParts(build,1),group=new T.Group(),pieces=new Map(),own={paint:finishes.paint(build.paint),tape:finishes.tape(build.tape)};
  const moves=separation(g);let spread=0,crank=0;
  for(const [name,mats] of Object.entries(parts)){
    const holder=new T.Group(),spin=new T.Group(),id=name.split(':')[0],centre=name==='frontwheel'?g.front:['rearwheel','cogs'].includes(name)?g.rear:['crankset','pedals'].includes(id)?g.bb:v(0,0);
    holder.userData.component=id;holder.name=name;spin.position.copy(centre);holder.add(spin);group.add(holder);
    let turning=spin;
    if(id==='pedals'){ // pedals stay level while the crank goes round
      turning=new T.Group();const s=name==='pedals'?1:-1;turning.position.set(s*.170,0,0);spin.add(turning);holder.userData.level=turning;
    }
    for(const [key,geometry] of Object.entries(mats)){
      const origin=centre.clone().add(turning===spin?v(0,0):turning.position);geometry.translate(-origin.x,-origin.y,0);geometry.computeBoundingSphere();geometry.computeBoundingBox();
      const mesh=new T.Mesh(geometry,own[key]??finishes.shared[key]);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.component=id;mesh.userData.material=key;turning.add(mesh);
    }
    pieces.set(name,{holder,spin,id});
  }
  const chain=chainLinks(g,finishes.shared.chain),holder=new T.Group();holder.userData.component='chain';holder.name='chain';
  for(const mesh of chain.meshes){mesh.castShadow=true;mesh.userData.component='chain';holder.add(mesh);}
  group.add(holder);pieces.set('chain',{holder,id:'chain'});
  const api={
    group,build,changed,geometry:g,components:[...new Set([...pieces.values()].map(p=>p.id))].filter(id=>components[id]),
    /** 0 assembled, 1 fully separated. */
    explode(t){
      spread=t;
      for(const [name,{holder,spin}] of pieces){
        const [offset,delay]=moves[name]??[v(0,0),0],k=delay>=1?0:smooth(Math.max(0,Math.min(1,(t-delay)/(1-delay))));
        holder.position.copy(offset).multiplyScalar(k);
        if(name.endsWith('wheel'))for(const mesh of spin.children)if(['rubber','tan'].includes(mesh.userData.material))mesh.position.z=-.15*smooth(Math.max(0,(t-.45)/.55));
      }
    },
    /** Turn the drivetrain by an angle in radians; the wheel and chain follow the gear ratio. */
    pedal(angle){
      crank=angle;const c=g.chain,ratio=c.ring/c.cog;
      for(const [name,{holder,spin,id}] of pieces){
        if(id==='crankset'||id==='pedals'){spin.rotation.z=-angle;if(holder.userData.level)holder.userData.level.rotation.z=angle;}
        else if(name==='rearwheel'||name==='cogs')spin.rotation.z=-angle*ratio;
      }
      chain.lay(((angle/(Math.PI*2)*c.ring)%2)*-c.step);
    },
    get spread(){return spread;},get crank(){return crank;},
    centre(id){const box=new T.Box3();for(const p of pieces.values())if(p.id===id)box.expandByObject(p.holder);return box.isEmpty()?null:{centre:box.getCenter(v(0,0)),size:box.getSize(v(0,0))};},
    meshes(){const list=[];group.traverse(o=>{if(o.isMesh)list.push(o);});return list;},
    dispose(){group.removeFromParent();group.traverse(o=>{if(o.isMesh)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();});own.paint.dispose();own.tape.dispose();},
  };
  return api;
}

/** All geometry of a display bicycle joined by finish: about nine draws, shared by every placement. */
export function displayGeometry(input){
  const {build}=resolveBuild(input),{parts,geometry}=buildParts(build,0),byFinish={};
  for(const mats of Object.values(parts))for(const [key,g] of Object.entries(mats))(byFinish[key]??=[]).push(g);
  return {build,geometry,finishes:Object.fromEntries(Object.entries(byFinish).map(([k,list])=>[k,merge(list)]))};
}
/** Instances of one build. places: Matrix4[]. */
export function displayGroup(input,places,finishes){
  const {build,finishes:list}=displayGeometry(input),group=new T.Group();
  for(const [key,geometry] of Object.entries(list)){
    const mesh=new T.InstancedMesh(geometry,key==='paint'?finishes.paint(build.paint):key==='tape'?finishes.tape(build.tape):finishes.shared[key],places.length);
    places.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
  }
  return group;
}
