import * as T from 'three';
import { CapsuleGeometry } from 'three';
export function avatar(id){
  let seed=0; for(const c of id)seed=(seed*31+c.charCodeAt(0))>>>0;
  const cloth=new T.MeshStandardMaterial({color:[0x667565,0x6e5867,0x656d81,0x987554][seed%4],roughness:.9});
  const hair=new T.MeshStandardMaterial({color:0x342e2a,roughness:.9});
  const skin=new T.MeshStandardMaterial({color:[0xb58a71,0x8b6454,0xcdab90][seed%3],roughness:.8});
  const trousers=new T.MeshStandardMaterial({color:0x343b38,roughness:.89});
  const root=new T.Group(); const limbs=[];
  function limb(parent,geo,mat,x,y,z,sx=1,sy=1,sz=1){const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;parent.add(mesh);return mesh;}
  limb(root,new CapsuleGeometry(.19,.23,4,10),cloth,0,1.16,0,1.10,1,.73);
  limb(root,new T.SphereGeometry(.132,16,12),skin,0,1.58,0,.86,1.23,.92);
  limb(root,new T.SphereGeometry(.135,16,10,0,Math.PI*2,0,1.64),hair,0,1.60,.012,.88,1.18,.96);
  for(const sign of [-1,1]){
    const leg=new T.Group();leg.position.set(.095*sign,.93,0);root.add(leg);
    limb(leg,new CapsuleGeometry(.071,.65,4,8),trousers,0,-.42,0);
    limb(leg,new T.SphereGeometry(.083,10,8),hair,0,-.85,-.046,1,.64,1.62);
    const arm=new T.Group();arm.position.set(.204*sign,1.37,0);root.add(arm);
    limb(arm,new CapsuleGeometry(.055,.36,4,8),cloth,sign*.025,-.22,0);
    limb(arm,new T.SphereGeometry(.047,10,8),skin,sign*.027,-.476,0,.85,1.25,1);
    limbs.push({leg,arm,sign});
  }
  root.userData.animate=(t,speed)=>{for(const {leg,arm,sign} of limbs){leg.rotation.x=Math.sin(t*8)*.46*speed*sign;arm.rotation.x=-leg.rotation.x*.72;}};
  root.userData.release=()=>{root.traverse(o=>o.geometry?.dispose());for(const m of [cloth,hair,skin,trousers])m.dispose();root.removeFromParent();};
  return root;
}
