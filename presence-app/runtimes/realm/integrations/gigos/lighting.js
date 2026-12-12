import * as T from "three";
import {RectAreaLightUniformsLib} from "three/addons/lights/RectAreaLightUniformsLib.js";

// Wide invisible emitters face into the room from the east windows and
// maintain the highlight shape on porcelain, metal and glass. The smaller
// opal wall fixtures can be read at a distance down the west wall.
export function fitVenueLighting(root,finishes,glow,profile){
  RectAreaLightUniformsLib.init();
  const east=[];
  // The stage wash lights the vertical upholstered panels and puts a broad
  // readable highlight in the glassware when the exterior contribution falls.
  const stage=new T.RectAreaLight(0xffd7ae,1,7.8,.74);
  stage.position.set(0,3.8,-13);stage.lookAt(0,1.5,-17.5);root.add(stage);
  for(const z of profile === "high" ? [-12,0,12] : [0]){
    const window=new T.RectAreaLight(0xfff2dd,1,profile === "high" ? 8 : 32,2.8);
    window.position.set(5.97,2.55,z);window.lookAt(-2,1.35,z-1);
    root.add(window);east.push(window);
  }
  const shell=new T.MeshStandardMaterial({color:0xe6d7bd,roughness:.32,emissive:0xffcf91,emissiveIntensity:.3});
  const lampGeo=new T.CapsuleGeometry(.047,.48,4,12);
  const lampMaterial=finishes.material("goldDark");
  const bodyGeo=new T.BoxGeometry(.055,.19,.25);
  const shaftGeo=new T.CylinderGeometry(.045,.042,.085,12);
  const shaftMat=finishes.material("champagneGold");
  const positions=[-2.3,4,8.1,16.5];
  const sources=new T.InstancedMesh(lampGeo,shell,positions.length*2);
  const bases=new T.InstancedMesh(bodyGeo,lampMaterial,positions.length);
  const shafts=new T.InstancedMesh(shaftGeo,shaftMat,positions.length*2);
  const gradient=new T.MeshBasicMaterial({map:glow("pool"),color:0xffbf72,
    opacity:.12,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const washes=new T.InstancedMesh(new T.PlaneGeometry(1,1),gradient,positions.length);
  const o=new T.Object3D();
  positions.forEach((z,i)=>{
    o.scale.set(1,1,1);o.rotation.set(0,0,0);o.position.set(-6.17,2.02,z);o.updateMatrix();bases.setMatrixAt(i,o.matrix);
    for(const [j,offset] of [-.092,.092].entries()){
      o.position.set(-6.095,2.18+(j?.1:0),z+offset);o.updateMatrix();sources.setMatrixAt(i*2+j,o.matrix);
      o.position.y-=.30;o.updateMatrix();shafts.setMatrixAt(i*2+j,o.matrix);
    }
    o.position.set(-6.175,2.40,z);o.scale.set(1.9,3.4,1);o.rotation.y=Math.PI/2;o.updateMatrix();washes.setMatrixAt(i,o.matrix);
  });
  root.add(sources,bases,shafts,washes);
  return function update(env){
    const night=env.preset==="night",day=env.preset==="day";
    for(const l of east){l.intensity=(day?3.3:night?.12:.85)*env.intensity;l.color.set(day?0xfff2d9:night?0x94b3de:0xffc198);}
    stage.intensity=(day?.65:night?1.4:2.4)*env.fixture;
    stage.color.set(day?0xfff4dc:0xffd8bb);
    gradient.opacity=(day?.06:night?.15:.24)*env.fixture;
    shell.emissiveIntensity=.08+env.fixture*(day?.25:1.2);
  };
}
