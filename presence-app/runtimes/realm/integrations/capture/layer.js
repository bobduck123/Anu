import {captureAnchor,relief,verifyCapture} from './catalog.js';

export async function createCaptureLayer({scene,renderer,world,key,invalidate,notice,signal}){
  if(!captureAnchor(key,world))throw Error('This capture is unavailable in this lot.');
  signal?.throwIfAborted();
  const response=await fetch(relief.url,{signal,credentials:'same-origin',mode:'same-origin',redirect:'error'});
  if(!response.ok)throw Error('The local capture could not be read.');
  const bytes=await response.arrayBuffer();
  await verifyCapture(bytes);
  signal?.throwIfAborted();
  const {SparkRenderer,SplatMesh}=await import('@sparkjsdev/spark');
  signal?.throwIfAborted();
  const mesh=new SplatMesh({fileBytes:bytes,fileType:'ply',fileName:'synthetic-relief.ply',enableLod:false,raycastable:false});
  mesh.name=relief.title;
  mesh.userData.captureKey=key;
  // The original cabinet remains the editable object, inventory interaction and collider.
  // Sorting and GPU input use the same Three renderer and scene as the regular mesh.
  let spark,disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    signal?.removeEventListener('abort',dispose);
    mesh.removeFromParent();
    spark?.removeFromParent();
    mesh.dispose();
    spark?.dispose();
    invalidate();
  }
  function apply(next){
    if(disposed)return;
    const transform=captureAnchor(key,next);
    mesh.visible=!!transform;
    if(transform){
      mesh.position.fromArray(transform.position);
      mesh.rotation.y=transform.yaw;
      mesh.scale.setScalar(transform.scale);
      mesh.updateMatrixWorld();
    }
    invalidate();
  }
  try{
    await mesh.initialized;
    signal?.throwIfAborted();
    if(mesh.numSplats!==relief.count)throw Error('Unexpected Gaussian count.');
    spark=new SparkRenderer({renderer,onDirty:()=>{if(!disposed)invalidate();},enableLod:false,minSortIntervalMs:50});
    spark.name='Gaussian capture renderer';
    scene.add(spark,mesh);
    signal?.addEventListener('abort',dispose,{once:true});
    apply(world);
    notice?.('Synthetic brass relief loaded on the service sideboard.');
    return {apply,dispose};
  }catch(err){dispose();throw err;}
}
