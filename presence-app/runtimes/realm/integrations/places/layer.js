import {Box3,Vector3} from 'three';

// Presence owns the camera, renderer, collision, selection and session.
export async function destinationLayer(place,room){
  const layer=await room.mount(place);
  const targets=place.world.entities.filter(e=>e.behavior!=='none').map(e=>{
    const center=new Vector3(...e.position);center.y+=e.size[1]/2;
    return {id:e.id,box:new Box3().setFromCenterAndSize(center,new Vector3(...e.size))};
  });
  const hit=new Vector3();
  return {
    ...layer,apply(){place.invalidate();},
    pickHit({ray}){
      let closest;
      for(const {id,box} of targets){
        if(!ray.intersectBox(box,hit))continue;
        const distance=hit.distanceTo(ray.origin);
        if(!closest||distance<closest.distance)closest={id,distance};
      }
      return closest;
    }
  };
}
