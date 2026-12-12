import * as T from "three";

const kinds = new Set(["table","artwork","screen"]);
export function availableSurfaces(world) {
  return world.entities.filter(e=>kinds.has(e.kind)).map(({id,label})=>({id,label}));
}

// This short-lived display belongs to one private browser scene. The world store and
// editing command path never receive either the source media ID or its pixels.
export function privatePhotoDisplay(app,isDeskOpen) {
  let shown, lease=0, epoch=0, timer;
  const permitted=()=>app.permissions?.edit && app.world?.capability==="gigos.venue" &&
    app.world.visibility==="private" && app.connected && app.place && !app.place.dead && isDeskOpen();
  function clear() {
    epoch++;clearInterval(timer);
    if(!shown)return;
    const {root,texture,image,place}=shown;shown=null;
    root.removeFromParent();
    root.traverse(object=>{object.geometry?.dispose();object.material?.dispose();});
    texture.dispose();image.close();
    if(!place.dead)place.invalidate();
  }
  function sync() {
    if(!shown)return;
    const {root,place,id}=shown;
    if(!permitted()||app.place!==place||Date.now()>lease)return clear();
    const e=app.world.entities.find(item=>item.id===id && kinds.has(item.kind));
    if(!e)return clear();
    const [w,h,d]=e.size;
    const height=e.kind==="table"?.29:Math.min(h*.78,1.5);
    const s=Math.min(height,.8*w/shown.aspect);
    const edge=e.kind==="table"?Math.min(.55,d*.28):d*.51+.012;
    const x=e.position[0]+Math.sin(e.rotation)*edge,z=e.position[2]+Math.cos(e.rotation)*edge;
    const y=e.position[1]+(e.kind==="table"?h+s*.54:h*.5);
    const signature=[x,y,z,s,e.rotation].join(",");
    if(signature===shown.signature)return;
    root.position.set(x,y,z);root.rotation.set(e.kind==="table"?-.13:0,e.rotation,0,"YXZ");
    root.scale.setScalar(s);shown.signature=signature;place.invalidate();
  }
  async function checkAccess(generation) {
    try {
      const id=app.world.id;
      const result=await fetch("/api/worlds/"+encodeURIComponent(id)+"/access",{credentials:"same-origin",cache:"no-store"});
      if(!result.ok || !(await result.json()).permissions?.edit || !permitted() || id!==app.world.id)return false;
      return generation===epoch;
    } catch {return false;}
  }
  return {
    clear,
    async handle(data) {
      if(data.type==="gigos.photo.clear"){clear();return;}
      if(data.type==="gigos.photo.renew"){
        const generation=epoch;
        if(shown?.id===data.surface && await checkAccess(generation))lease=Date.now()+6000;
        else if(generation===epoch)clear();
        return;
      }
      if(data.type!=="gigos.photo.preview")return;
      clear();const generation=epoch,image=data.image;
      if(!(image instanceof ImageBitmap))return;
      if(!permitted() || !image.width || !image.height || Math.max(image.width,image.height)>768 ||
         !app.world.entities.some(e=>e.id===data.surface && kinds.has(e.kind)) || !await checkAccess(generation)){image.close();return;}
      const aspect=image.width/image.height;
      const root=new T.Group();root.name="Private event photograph";
      const frame=new T.Mesh(new T.BoxGeometry(aspect+.065,1.07,.045),
        new T.MeshStandardMaterial({color:0xaa8965,metalness:.67,roughness:.36}));
      const texture=new T.Texture(image);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
      const print=new T.Mesh(new T.PlaneGeometry(aspect,1),new T.MeshStandardMaterial({map:texture,roughness:.59,metalness:0}));
      print.position.z=.024;root.add(frame,print);app.place.scene.add(root);
      shown={place:app.place,root,image,texture,aspect,id:data.surface,signature:null};lease=Date.now()+6000;
      sync();timer=setInterval(sync,180);
      app.notice("Approved photo placed in this private walkthrough.");
    }
  };
}
