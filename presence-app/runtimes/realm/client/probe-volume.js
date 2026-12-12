import {Data3DTexture,RGBAFormat,HalfFloatType,LinearFilter,DataUtils} from 'three';
import {LightProbeGridWebGL} from 'three/addons/lighting/LightProbeGridWebGL.js';

// Each probe stores the RGB coefficients of the nine real spherical harmonics.
// The WebGL renderer samples seven packed RGBA volumes with trilinear filtering.
function atlas(rows,[nx,ny,nz],gain){
  const depth=7*(nz+2),data=new Uint16Array(nx*ny*depth*4);
  for(let part=0;part<7;part++)for(let k=0;k<nz+2;k++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const z=Math.max(0,Math.min(nz-1,k-1)),row=rows[x+nx*(y+ny*z)];
    const at=(x+nx*(y+ny*(k+part*(nz+2))))*4;
    for(let n=0;n<4;n++)data[at+n]=DataUtils.toHalfFloat((row[part*4+n]??0)*gain);
  }
  const texture=new Data3DTexture(data,nx,ny,depth);
  texture.format=RGBAFormat;texture.type=HalfFloatType;texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;return texture;
}
// Standard interpolates the same L2 field at the observer for nearby objects.
// High fidelity interpolates at each shaded point in the volume.
function localVolume(probe,doc){
  let preset,scale,previous='';
  function tick(eye){
    if(!preset||!probe.visible)return;
    const [nx,ny,nz]=doc.resolution;
    const coords=[eye.x,eye.y,eye.z].map((p,i)=>Math.max(0,Math.min(doc.resolution[i]-1,((p-doc.origin[i])/doc.extent[i]+.5)*doc.resolution[i]-.5)));
    const key=preset+':'+scale+':'+coords.map(c=>Math.round(c*12)).join(',');
    if(previous===key)return;previous=key;
    const lower=coords.map(Math.floor),fraction=coords.map((n,i)=>n-lower[i]);
    const result=new Float32Array(27),rows=doc.presets[preset];
    for(let mask=0;mask<8;mask++){
      let weight=1;
      const [x,y,z]=lower.map((lo,i)=>{
        const upper=(mask>>i)&1;weight*=upper?fraction[i]:1-fraction[i];
        return Math.min(lo+upper,doc.resolution[i]-1);
      });
      const row=rows[x+nx*(y+ny*z)];
      for(let i=0;i<27;i++)result[i]+=row[i]*weight;
    }
    probe.sh.fromArray(result);probe.intensity=scale;
  }
  return {apply(world){preset=world.environment.preset;scale=.50*Math.min(1.5,world.environment.intensity);probe.visible=!world.entities.some(e=>e.kind==='wall'&&!e.asset);},tick,dispose(){probe.removeFromParent();probe.dispose();}};
}
export async function installBakedVolume(scene,url,signal,localProbe){
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('The baked lighting file could not be loaded.');
  const doc=await response.json(),{extent,origin,resolution}=doc;
  const count=resolution.reduce((a,b)=>a*b);
  if(doc.version!==1||count>256||!Object.values(doc.presets).every(rows=>rows.length===count&&rows.every(row=>row.length===27&&row.every(Number.isFinite))))throw Error('Invalid baked lighting volume.');
  if(localProbe)return localVolume(localProbe,doc);
  const probe=new LightProbeGridWebGL(...extent,...resolution);probe.position.fromArray(origin);probe.updateBoundingBox();
  let current;scene.add(probe);
  return {apply(world){
    const env=world.environment;
    const scale=Math.min(1.5,env.intensity)*.50;
    const key=env.preset+'-'+scale;
    probe.visible=!world.entities.some(e=>e.kind==='wall'&&!e.asset);
    if(key===current)return;
    probe.texture?.dispose();probe.texture=atlas(doc.presets[env.preset],resolution,scale);current=key;
  },dispose(){probe.removeFromParent();probe.texture?.dispose();probe.dispose();}};
}
