import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {emitter,whitePoint} from './lights.js';
import {fixtureConfig} from '../shared/light.js';

const up = new T.Vector3(0,1,0);
export function makeEntity(e, materials, invalidate) {
  const group = new T.Group();
  const mat = materials(e.material);
  const [w,h,d] = e.size;
  function part(geometry, material, x,y,z,parent=group) {
    const mesh = new T.Mesh(geometry,material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  }
  function box(width,height,depth,x,y,z,material=mat,radius=.012,parent=group){
    const radiusM = Math.min(radius, Math.min(width,height,depth)*.3);
    const geo = radiusM > .001 ? new RoundedBoxGeometry(width,height,depth,1,radiusM) : new T.BoxGeometry(width,height,depth);
    // Box UVs are dimensionless. Project the physical span onto each planar face.
    const p=geo.attributes.position, n=geo.attributes.normal, uv=geo.attributes.uv;
    for(let i=0;i<p.count;i++){
      const nx=Math.abs(n.getX(i)), ny=Math.abs(n.getY(i)), nz=Math.abs(n.getZ(i));
      uv.setXY(i,(nx>ny && nx>nz?p.getZ(i):p.getX(i))/.8,(ny>nx && ny>nz?p.getZ(i):p.getY(i))/.8);
    }
    return part(geo,material,x,y,z,parent);
  }
  function cylinder(r1,r2,height,x,y,z,m=mat,segments=24){
    return part(new T.CylinderGeometry(r1,r2,height,segments),m,x,y,z);
  }
  const brass=()=>materials('brass'),dark=()=>materials('black');
  if (e.kind==='table' || e.kind==='stage' || e.kind==='bench' || e.kind==='chair') {
    const seat=e.kind==='chair', top=seat?h*.49:h;
    box(w,.08,d,0,top-.04,0,mat,.025);
    for(const x of [-1,1]) for(const z of [-1,1]) {
      const leg=cylinder(.021,.015,top-.06,x*(w/2-.074),(top-.06)/2,z*(d/2-.074),dark(),12);
      leg.rotation.z=-x*.045;
    }
    if(seat) {
      for(const x of [-1,1]) box(.032,h*.50,.034,x*(w/2-.06),h*.70,-d*.42,dark());
      box(w*.91,h*.21,.055,0,h*.88,-d*.42,mat,.025);
    }
  } else if (e.kind==='door' || e.kind==='portal') {
    for(const x of [-1,1])box(.065,h,.1,x*(w/2-.0325),h/2,0,dark());
    box(w,.065,.1,0,h-.0325,0,dark());
    const hinge=new T.Group();hinge.position.x=-w/2+.065;group.add(hinge);
    box(w-.14,h-.09,d,(w-.14)/2,(h-.09)/2,0,mat,.013,hinge);
    box(.15,.023,.04,w-.27,h*.46,d*.5+.029,brass(),.008,hinge);
    hinge.rotation.y=e.active?-1.42:0;
  } else if(e.kind==='window') {
    for(const x of [-1,0,1]) box(.038,h,d,x*(w/2-.02),h/2,0,dark());
    for(const y of [.02,h-.02]) box(w,.04,d,0,y,0,dark());
    box(w-.08,h-.08,.012,0,h/2,0,materials('glass'));
  } else if(e.kind==='lamp' || e.kind==='light' || e.kind==='fixture'){
    if(e.kind!=='light'){
      cylinder(w*.30,w*.38,.04,0,.02,0,brass());
      cylinder(.018,.025,h*.81,0,h*.405,0,brass());
      const config=fixtureConfig(e);
      const shade=new T.MeshPhysicalMaterial({color:0xe4d7bd,side:T.DoubleSide,roughness:.81,emissive:whitePoint(config.kelvin),emissiveIntensity:e.active?.58*config.emissivity:.05});
      shade.userData.owned=true;
      part(new T.CylinderGeometry(w*.36,w*.5,h*.21,36,1,true),shade,0,h*.89,0);
    }
    emitter(e,group,invalidate);
  } else if (e.kind==='artwork'||e.kind==='screen'){
    box(w,h,d,0,h/2,0,dark(),.016);
    for(const x of [-1,1])box(.017,h,d+.015,x*(w/2-.009),h/2,.008,brass());
    for(const y of [.009,h-.009])box(w,.017,d+.015,0,y,.008,brass());
    box(w-.055,h-.055,.015,0,h/2,d/2+.005,mat);
  } else if(e.kind==='deck'){
    box(w,h*.50,d,0,h*.25,0,mat,.025);
    const r=Math.min(w*.32,d*.42);
    cylinder(r,r,.038,-w*.13,h*.56,0,brass(),64);
    cylinder(r*.97,r*.97,.012,-w*.13,h*.59+.015,0,dark(),64);
    cylinder(r*.30,r*.30,.004,-w*.13,h*.59+.023,0,materials('linen'),48);
    const arm=box(.014,.014,d*.59,w*.34,h*.69,0,brass());arm.rotation.y=-.19;
  } else if (e.kind==='cabinet'){
    box(w,h,d,0,h/2,0,mat);
    for(const x of [-.25,.25]){
      const panel=box(w*.49,h*.8,.025,x*w,h*.5,d*.5+(e.active?.20:0),mat);
      box(.09,.015,.032,panel.position.x,h*.66,panel.position.z+.02,brass());
    }
  } else {box(w,h,d,0,h/2,0,mat,e.kind==='floor' || e.kind==='ceiling'?0:.009);}
  group.position.fromArray(e.position);
  group.quaternion.setFromAxisAngle(up,e.rotation);
  group.userData.entityId=e.id;
  return group;
}

export function releaseEntity(group){
  group.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material.userData?.owned)o.material.dispose();}});
  group.removeFromParent();
}
