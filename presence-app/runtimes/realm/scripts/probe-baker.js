import {CubeCamera,WebGLCubeRenderTarget,HalfFloatType,LinearSRGBColorSpace} from 'three';
import {LightProbeGenerator} from 'three/addons/lights/LightProbeGenerator.js';

export async function bake(place){
  const origin=[0,2.15,0],extent=[12,4,34],resolution=[2,2,5];
  const [nx,ny,nz]=resolution,scene=place.scene,renderer=place.renderer;
  const target=new WebGLCubeRenderTarget(24,{type:HalfFloatType,colorSpace:LinearSRGBColorSpace});
  const camera=new CubeCamera(.07,80,target);
  const world=place.world, presets={};
  const previous=new Map();
  scene.traverse(o=>{if(o.isReflector||o.name==='Movable venue furniture'){previous.set(o,o.visible);o.visible=false;}});
  try{
    for(const preset of ['day','dusk','night']){
      place.apply({...world,environment:{...world.environment,preset}});const coeffs=[];
      for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        camera.position.fromArray([x,y,z].map((v,i)=>origin[i]+extent[i]*((v+.5)/resolution[i]-.5)));
        camera.update(renderer,scene);
        const probe=await LightProbeGenerator.fromCubeRenderTarget(renderer,target);
        coeffs.push(probe.sh.toArray().map(v=>Number(v.toFixed(5))));probe.dispose();
      }
      presets[preset]=coeffs;
    }
    return {version:1,origin,extent,resolution,presets};
  }finally{target.dispose();for(const [o,visible] of previous)o.visible=visible;place.apply(world);}
}
