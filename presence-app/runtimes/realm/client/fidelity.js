import {HalfFloatType,Vector2,WebGLRenderTarget} from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

export function fidelity(renderer,scene,camera){
  const size=new Vector2();renderer.getDrawingBufferSize(size);
  const target=new WebGLRenderTarget(size.x,size.y,{type:HalfFloatType,samples:2});
  const composer=new EffectComposer(renderer,target);
  const beauty=new RenderPass(scene,camera),ao=new GTAOPass(scene,camera,size.x,size.y);
  ao.updateGtaoMaterial({radius:.19,thickness:.09,distanceExponent:1.3,samples:8,scale:.85});
  ao.blendIntensity=.42;
  ao.updatePdMaterial({lumaPhi:8,depthPhi:2,normalPhi:3,radius:3,rings:2,samples:8});
  // Glassware, suspended crystals and planar silver mirrors have no opaque
  // silhouette in the occlusion buffer. The colour pass still draws them.
  const original=ao.render.bind(ao);
  ao.render=(...args)=>{
    const hidden=[];
    scene.traverseVisible(o=>{if(o.isMesh&&(o.isReflector||o.material?.transparent||o.material?.alphaTest>.01||o.material?.depthWrite===false)){hidden.push(o);o.visible=false;}});
    try{original(...args);}finally{for(const o of hidden)o.visible=true;}
  };
  const output=new OutputPass();composer.addPass(beauty);composer.addPass(ao);composer.addPass(output);
  function resize(width,height){
    composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(width,height);
    renderer.getDrawingBufferSize(size);ao.setSize(Math.ceil(size.x*.65),Math.ceil(size.y*.65));
  }
  return {resize,render:()=>composer.render(),dispose:()=>{ao.dispose();output.dispose();beauty.dispose();composer.dispose();}};
}
