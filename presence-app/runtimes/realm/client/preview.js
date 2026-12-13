import * as T from 'three';

// Bound the optional BVH allocation independently from interactive entry.
function sceneCost(scene){
  let count=0;
  scene.traverseVisible(o=>{if(o.isMesh)count+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3*(o.isInstancedMesh?o.count:1);});
  return count;
}
function flattenInstances(mesh){
  const src=mesh.geometry,p=src.attributes.position,count=mesh.count;
  const positions=new Float32Array(count*p.count*3),normals=new Float32Array(positions.length);
  const uvs=new Float32Array(count*p.count*2),indices=[];
  const colors=mesh.instanceColor?new Float32Array(positions.length):null,tint=new T.Color();
  const matrix=new T.Matrix4(),normalMatrix=new T.Matrix3(),v=new T.Vector3();
  for(let i=0;i<count;i++){
    mesh.getMatrixAt(i,matrix);normalMatrix.getNormalMatrix(matrix);
    if(colors)mesh.getColorAt(i,tint);
    const start=i*p.count;
    for(let j=0;j<p.count;j++){
      v.fromBufferAttribute(p,j).applyMatrix4(matrix).toArray(positions,(start+j)*3);
      if(src.attributes.normal)v.fromBufferAttribute(src.attributes.normal,j).applyNormalMatrix(normalMatrix).toArray(normals,(start+j)*3);
      if(src.attributes.uv){uvs[(start+j)*2]=src.attributes.uv.getX(j);uvs[(start+j)*2+1]=src.attributes.uv.getY(j);}
      if(colors)tint.toArray(colors,(start+j)*3);
    }
    for(let j=0;j<(src.index?.count??p.count);j++)indices.push(start+(src.index?src.index.getX(j):j));
  }
  const out=new T.BufferGeometry();out.setIndex(indices);
  out.setAttribute('position',new T.BufferAttribute(positions,3));out.setAttribute('normal',new T.BufferAttribute(normals,3));
  out.setAttribute('uv',new T.BufferAttribute(uvs,2));
  if(colors)out.setAttribute('color',new T.BufferAttribute(colors,3));
  return out;
}
function traceScene(scene) {
  const result=new T.Scene(),owned=[];
  scene.updateMatrixWorld(true);
  result.environment=scene.environment;result.environmentIntensity=scene.environmentIntensity;
  result.background=scene.background;result.environmentRotation.copy(scene.environmentRotation);
  scene.traverseVisible(o=>{
    if(o.isLight){if(o.isLightProbe||o.isLightProbeGrid)return;const copy=o.clone(false);copy.matrix.copy(o.matrixWorld);copy.matrixAutoUpdate=false;result.add(copy);return;}
    if(!o.isMesh || o.userData.previewExcluded || (o.isInstancedMesh&&!o.count))return;
    const geometry=o.isInstancedMesh?flattenInstances(o):o.geometry;
    if(o.isInstancedMesh)owned.push(geometry);
    let material=o.material;
    if(o.isReflector)material=new T.MeshPhysicalMaterial({color:0xe7e7e4,roughness:.035,metalness:1});
    else if(o.instanceColor){material=o.material.clone();material.vertexColors=true;}
    else if(['windowGlass','crystalGlass','crystal'].includes(material.name)){
      material=material.clone();material.transparent=false;material.opacity=1;material.transmission=.97;
      material.thickness=.0016;material.ior=1.5;material.metalness=0;material.side=T.DoubleSide;
    }
    if(material!==o.material)owned.push(material);
    const mesh=new T.Mesh(geometry,material);mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(o.matrixWorld);result.add(mesh);
  });
  return {scene:result,dispose:()=>owned.forEach(x=>x.dispose())};
}
export async function makePreview(renderer,scene,camera) {
  const triangleCount=sceneCost(scene);
  if(triangleCount<3000000 && renderer.capabilities.maxTextureSize>=8192){
    const {WebGLPathTracer}=await import('three-gpu-pathtracer');
    // This worker stalls a Next production build, so Turbopack skips it. The realm's own build still bundles it.
    const {GenerateMeshBVHWorker}=await import(/* turbopackIgnore: true */ 'three-mesh-bvh/worker');
    const tracer=new WebGLPathTracer(renderer),worker=new GenerateMeshBVHWorker();
    const snapshot=traceScene(scene);
    try {
      tracer.renderScale=.7;tracer.tiles.set(2,2);tracer.bounces=4;
      tracer.textureSize.set(512,512);tracer.renderDelay=0;tracer.fadeDuration=0;tracer.minSamples=1;
      tracer.setBVHWorker(worker);
      await tracer.setSceneAsync(snapshot.scene,camera);
      return {label:'Path traced',draw:()=>tracer.renderSample(),samples:()=>tracer.samples,dispose:()=>{tracer.dispose();snapshot.dispose();}};
    } catch(err){snapshot.dispose();tracer.dispose();throw err;}finally{worker.dispose();}
  }
  const {SSAARenderPass}=await import('three/addons/postprocessing/SSAARenderPass.js');
  const {EffectComposer}=await import('three/addons/postprocessing/EffectComposer.js');
  const {OutputPass}=await import('three/addons/postprocessing/OutputPass.js');
  const composer=new EffectComposer(renderer);
  const pass=new SSAARenderPass(scene,camera);pass.sampleLevel=3;composer.addPass(pass);
  const out=new OutputPass();composer.addPass(out);
  let count=0;
  return {label:'Architectural · 8-sample raster',draw:()=>{composer.render();count=8;},samples:()=>count,done:()=>count>=8,dispose:()=>{pass.dispose();out.dispose();composer.dispose();}};
}
