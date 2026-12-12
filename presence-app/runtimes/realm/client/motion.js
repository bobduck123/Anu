const TAU=Math.PI*2;
export function inside(poly,x,z){
  let result=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ax,az]=poly[i], [bx,bz]=poly[j];
    if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)result=!result;
  }
  return result;
}
export function walkable(world,x,z,r=.19){
  const [xmin,xmax,zmin,zmax]=world.bounds;
  if(x<xmin+r||x>xmax-r||z<zmin+r||z>zmax-r)return false;
  if(world.footprint && [[r,0],[-r,0],[0,r],[0,-r]].some(([dx,dz])=>!inside(world.footprint,x+dx,z+dz)))return false;
  return !world.entities.some(e=>{
    if(!e.solid || ['floor','ceiling'].includes(e.kind) || e.position[1]>=1.8 || e.position[1]+e.size[1]<.14 || (e.kind==='door'&&e.active))return false;
    const dx=x-e.position[0], dz=z-e.position[2], c=Math.cos(e.rotation), s=Math.sin(e.rotation);
    const a=Math.max(0,Math.abs(c*dx-s*dz)-e.size[0]/2);
    const b=Math.max(0,Math.abs(s*dx+c*dz)-e.size[2]/2);
    return a*a+b*b<r*r;
  });
}
export function move(world,pos,yaw,forward,side,step){
  const len=Math.hypot(forward,side);
  if(!len)return false;
  const dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*step/len;
  const dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*step/len;
  let changed=false;
  if(walkable(world,pos.x+dx,pos.z)){pos.x+=dx;changed=true;}
  if(walkable(world,pos.x,pos.z+dz)){pos.z+=dz;changed=true;}
  return changed;
}
export function orientation(position,target){
  const dx=target[0]-position[0],dy=target[1]-position[1],dz=target[2]-position[2];
  return {yaw:Math.atan2(-dx,-dz)%TAU,pitch:Math.atan2(dy,Math.hypot(dx,dz))};
}
