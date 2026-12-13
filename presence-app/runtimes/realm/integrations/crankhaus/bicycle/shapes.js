// Small geometry kit for the bicycle components. Metres throughout.
// Bicycle space: +x is forward, +y is up, +z is the drive side.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const v=(x,y,z=0)=>new T.Vector3(x,y,z);
export const lerp=(a,b,t)=>a+(b-a)*t;
const indexed=g=>{
  if(!g.index)g.setIndex([...Array(g.attributes.position.count).keys()]);
  for(const name of Object.keys(g.attributes))if(!['position','normal','uv'].includes(name))g.deleteAttribute(name);
  return g;
};
export const merge=list=>{const ready=list.flat(9).filter(Boolean).map(indexed);return ready.length===1?ready[0]:mergeGeometries(ready);};

/** Sweep an ellipse along a polyline. radius: number or t=>r or t=>[r across the plane, r along z]. uv.y is length in metres. */
export function sweep(points,radius,{radial=12,caps=true,hint=v(0,0,1)}={}){
  const n=points.length,pos=[],nor=[],uv=[],idx=[];let side=hint.clone(),length=0;
  const read=t=>{const r=typeof radius==='function'?radius(t):radius;return Array.isArray(r)?r:[r,r];};
  const rings=[];
  for(let i=0;i<n;i++){
    const tangent=points[Math.min(i+1,n-1)].clone().sub(points[Math.max(i-1,0)]).normalize();
    side=side.clone().addScaledVector(tangent,-side.dot(tangent));
    if(side.lengthSq()<1e-8)side=Math.abs(tangent.y)<.9?v(0,1,0).cross(tangent):v(1,0,0).cross(tangent);
    side.normalize();const up=tangent.clone().cross(side).normalize();
    if(i)length+=points[i].distanceTo(points[i-1]);
    const [ru,rs]=read(n>1?i/(n-1):0);rings.push({tangent,side:side.clone(),up});
    for(let j=0;j<=radial;j++){
      const a=j/radial*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const normal=side.clone().multiplyScalar(c/Math.max(rs,1e-5)).addScaledVector(up,s/Math.max(ru,1e-5)).normalize();
      const p=points[i].clone().addScaledVector(side,c*rs).addScaledVector(up,s*ru);
      pos.push(p.x,p.y,p.z);nor.push(normal.x,normal.y,normal.z);uv.push(j/radial,length);
    }
  }
  const w=radial+1;
  for(let i=0;i<n-1;i++)for(let j=0;j<radial;j++){const a=i*w+j,b=a+w;idx.push(a,b+1,b,a,a+1,b+1);}
  if(caps)for(const end of [0,n-1]){
    const base=pos.length/3,dir=rings[end].tangent.clone().multiplyScalar(end?1:-1),p=points[end];
    pos.push(p.x,p.y,p.z);nor.push(dir.x,dir.y,dir.z);uv.push(.5,0);
    for(let j=0;j<=radial;j++){const k=(end*w+j)*3;pos.push(pos[k],pos[k+1],pos[k+2]);nor.push(dir.x,dir.y,dir.z);uv.push(j/radial,0);}
    for(let j=0;j<radial;j++)end?idx.push(base,base+1+j,base+2+j):idx.push(base,base+2+j,base+1+j);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  return g;
}
export const tube=(a,b,r0,r1=r0,options={})=>sweep([a,b],t=>Array.isArray(r0)?[lerp(r0[0],r1[0],t),lerp(r0[1],r1[1],t)]:lerp(r0,r1,t),options);
export const curve=(points,count=24,tension=.5)=>new T.CatmullRomCurve3(points,false,'catmullrom',tension).getPoints(count);

/** Revolve [radius, z] pairs around the z axis. */
export function lathe(profile,segments=32,centre=v(0,0,0)){
  const g=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(Math.max(r,1e-5),z)),segments);
  g.rotateX(Math.PI/2);g.translate(centre.x,centre.y,centre.z);return g;
}
/** Closed cylinder along z with a small bevel, the shape of nearly every cap, cup and bolt on a bicycle. */
export const disc=(radius,z0,z1,centre=v(0,0,0),segments=24,bevel=Math.min(.0012,(z1-z0)*.25,radius*.2))=>
  lathe([[0,z0],[radius-bevel,z0],[radius,z0+bevel],[radius,z1-bevel],[radius-bevel,z1],[0,z1]],segments,centre);
export const boltHead=(p,radius=.004,height=.004)=>disc(radius,p.z,p.z+height,v(p.x,p.y),6,.0004);

export function plate(outline,z0,z1,holes=[],bevel=0){
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  for(const hole of holes)shape.holes.push(Array.isArray(hole)?new T.Path(hole.map(([x,y])=>new T.Vector2(x,y))):new T.Path().absarc(hole.x,hole.y,hole.r,0,Math.PI*2,true));
  const g=new T.ExtrudeGeometry(shape,{depth:z1-z0-2*bevel,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:10});
  g.translate(0,0,z0+bevel);return g;
}
export const block=(w,h,d,centre)=>{const g=new T.BoxGeometry(w,h,d);g.translate(centre.x,centre.y,centre.z);return g;};
export const aimed=(geometry,from,to)=>{ // geometry modelled along +y, moved so its base is at from and it points at to
  geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),to.clone().sub(from).normalize()));geometry.translate(from.x,from.y,from.z);return geometry;
};

export const pitch=.0127;
export const pitchRadius=teeth=>pitch/(2*Math.sin(Math.PI/teeth));
/** Sprocket outline with a seat for every roller. `phase` is the angle of one roller seat. */
export function sprocketOutline(teeth,phase=0){
  const r=pitchRadius(teeth),out=[];
  for(let i=0;i<teeth;i++)for(const [f,h] of [[0,-.0042],[.2,-.0026],[.36,.0012],[.45,.0034],[.55,.0034],[.64,.0012],[.8,-.0026]]){
    const a=phase+(i+f)/teeth*Math.PI*2;out.push([Math.cos(a)*(r+h),Math.sin(a)*(r+h)]);
  }
  return out;
}

/** Path of a belt around circles {x,y,r,cw}. Returns {length,at(s)} with s wrapping, so a chain can be laid along it and moved. */
export function belt(circles){
  const n=circles.length,lines=[];
  for(let i=0;i<n;i++){
    const a=circles[i],b=circles[(i+1)%n],sa=a.cw?1:-1,sb=b.cw?1:-1,dx=b.x-a.x,dy=b.y-a.y;
    const u=Math.atan2(dy,dx)-Math.asin(-(sb*b.r-sa*a.r)/Math.hypot(dx,dy)),left=[-Math.sin(u),Math.cos(u)];
    lines.push({from:[a.x+sa*a.r*left[0],a.y+sa*a.r*left[1]],to:[b.x+sb*b.r*left[0],b.y+sb*b.r*left[1]]});
  }
  const parts=[];let length=0;
  for(let i=0;i<n;i++){
    const c=circles[i],enter=lines[(i+n-1)%n].to,leave=lines[i].from;
    const a0=Math.atan2(enter[1]-c.y,enter[0]-c.x);let sweepAngle=Math.atan2(leave[1]-c.y,leave[0]-c.x)-a0;
    if(c.cw)while(sweepAngle>0)sweepAngle-=Math.PI*2;else while(sweepAngle<0)sweepAngle+=Math.PI*2;
    const arc=Math.abs(sweepAngle)*c.r;parts.push({start:length,length:arc,c,a0,sweepAngle});length+=arc;
    const {from,to}=lines[i],run=Math.hypot(to[0]-from[0],to[1]-from[1]);parts.push({start:length,length:run,from,to});length+=run;
  }
  return {length,at(s){
    s=((s%length)+length)%length;const p=parts.find(q=>s<=q.start+q.length)??parts.at(-1),t=p.length?(s-p.start)/p.length:0;
    if(p.c){const a=p.a0+p.sweepAngle*t;return [p.c.x+Math.cos(a)*p.c.r,p.c.y+Math.sin(a)*p.c.r];}
    return [lerp(p.from[0],p.to[0],t),lerp(p.from[1],p.to[1],t)];
  }};
}
