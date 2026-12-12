import * as T from 'three';

// Render the actual lot with vertex-lit materials while the full material
// programs compile. Meshes, camera, object selection and navigation stay live.
export function progressiveArrival(renderer,scene,camera){
  const cache=new Map();
  const sky=new T.HemisphereLight(0xfff4de,0x706458,1.35);
  const key=new T.DirectionalLight(0xffecd2,1.55);key.position.set(5,6,2);
  function simple(material){
    if(cache.has(material))return cache.get(material);
    let m;
    if(material.isMeshBasicMaterial||material.isLineBasicMaterial||material.isSpriteMaterial)m=material;
    else if(material.isShaderMaterial)m=new T.MeshBasicMaterial({color:0xc0b398,transparent:true,opacity:.22,depthWrite:false});
    else m=new T.MeshLambertMaterial({
      color:material.color??0xd6cdbd,map:material.map??null,side:material.side,
      vertexColors:material.vertexColors,transparent:material.transparent||material.transmission>0,
      opacity:material.transmission>0?.22:material.opacity,alphaTest:material.alphaTest,
      emissive:material.emissive??0x000000,emissiveIntensity:material.emissiveIntensity??0,
      depthWrite:material.depthWrite
    });
    cache.set(material,m);return m;
  }
  return {draw(){
    const hidden=[],replaced=[];const shadow=renderer.shadowMap.enabled;
    scene.traverseVisible(o=>{
      if(o.isLight||o.isReflector){hidden.push(o);o.visible=false;return;}
      if(!o.isMesh||!o.material)return;
      replaced.push([o,o.material]);o.material=Array.isArray(o.material)?o.material.map(simple):simple(o.material);
    });
    renderer.shadowMap.enabled=false;scene.add(sky,key);
    try{renderer.render(scene,camera);}finally{
      sky.removeFromParent();key.removeFromParent();renderer.shadowMap.enabled=shadow;
      for(const [o,m] of replaced)o.material=m;
      for(const o of hidden)o.visible=true;
    }
  },dispose(){for(const [original,m] of cache)if(m!==original)m.dispose();cache.clear();sky.dispose();key.dispose();}};
}
