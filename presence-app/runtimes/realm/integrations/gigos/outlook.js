import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// The windows look over an illustrative park. Tree positions are independent
// of the camera, so the near crowns, far limbs and horizon move in parallax.
export function createParkOutlook(outlook,halfWidth,texture,invalidate,manager){
  const backdrop=new T.Mesh(new T.SphereGeometry(70,40,20),
    new T.MeshBasicMaterial({map:texture,side:T.BackSide,toneMapped:true,depthWrite:false}));
  backdrop.name='Distant park sky and treeline';
  backdrop.rotation.y=-.9;
  backdrop.position.set(0,1.5,0);
  // Draw beyond the opaque hall and tree depth so only window pixels shade the sky.
  backdrop.renderOrder=50;
  outlook.add(backdrop);

  // Use the same park canopy in multiple orientations and sizes. Coordinates
  // are metres from the outer wall at the provisional ballroom elevation.
  const trees=[
    [9,-5.1,-20,.55,-.64],[17,-7.1,-7,.66,2.92],[10,-5.25,10,.55,-1.95],
    [21,-6.9,25,.72,1.35],[29,-6.2,-34,.72,.52],[30,-8.2,-14,.79,-1.45],
    [27,-6.4,5,.67,2.45],[32,-6.2,27,.8,-2.85],
  ];
  const far=trees.slice(4),near=trees.slice(0,4);
  const cardMap=new T.TextureLoader().load('/assets/gigos-jacaranda-distant.webp',invalidate);
  cardMap.colorSpace=T.SRGBColorSpace;
  const cardMaterial=new T.MeshLambertMaterial({map:cardMap,alphaTest:.22,side:T.DoubleSide,color:0xd4d9ca,emissive:0x2d392c});
  const cardGeo=new T.PlaneGeometry(28,28);
  const cards=new T.InstancedMesh(cardGeo,cardMaterial,far.length);
  cards.name='Distant jacarandas from original tree geometry';
  cards.renderOrder=5;
  const silhouette=new T.Object3D();
  far.forEach(([x,y,z,scale,yaw],i)=>{
    silhouette.position.set(halfWidth+x,y+9.8*scale,z);
    silhouette.scale.set(scale,scale*[.79,1.05,.85,1.14][i],scale);
    silhouette.rotation.y=-Math.PI/2+.13*Math.sin(yaw);
    silhouette.updateMatrix();cards.setMatrixAt(i,silhouette.matrix);
  });
  cards.computeBoundingSphere();outlook.add(cards);
  cardGeo.addEventListener('dispose',()=>cardMap.dispose());
  const loader=new GLTFLoader(manager);
  loader.load('/assets/gigos-jacaranda.glb',gltf=>{
    const imported=[],textures=new Set();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o=>{
      if(o.isMesh){
        imported.push(o);
        for(const m of [].concat(o.material))for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
      }
    });
    let top=outlook;
    while(top.parent)top=top.parent;
    if(!top.isScene){
      for(const m of imported){m.geometry.dispose();m.material.dispose();}
      for(const tex of textures)tex.dispose();
      return;
    }
    const placement=new T.Object3D(),matrix=new T.Matrix4();
    for(const piece of imported){
      // A canopy beyond a window needs diffuse light and alpha-cut leaf edges.
      // Local specular reflection targets are reserved for the objects inside.
      const leaves=!!piece.material.map;
      const material=new T.MeshLambertMaterial({color:leaves?0xc3cbb3:0x6b6559,
        map:piece.material.map,alphaTest:leaves?.31:0,side:leaves?T.DoubleSide:T.FrontSide,
        vertexColors:!!piece.geometry.getAttribute('color'),
        emissive:leaves?0x344430:0x24251b,emissiveIntensity:.72});
      piece.material.dispose();
      const tree=new T.InstancedMesh(piece.geometry,material,near.length);
      tree.name=leaves?'Jacaranda leafy crowns':'Jacaranda trunks and branches';
      tree.renderOrder=leaves?4:3;
      near.forEach(([x,y,z,scale,yaw],i)=>{
        placement.position.set(halfWidth+x,y,z);placement.scale.set(scale*[.87,1.17,1.08,.9][i],scale,scale*[1.12,.87,.77,1.11][i]);
        placement.rotation.set([.04,-.07,.06,.02][i],yaw,0);
        if(leaves)tree.setColorAt(i,new T.Color([0xf6f4cf,0xb6c9c0,0xddeabd,0xc7d4df][i]));
        placement.updateMatrix();matrix.multiplyMatrices(placement.matrix,piece.matrixWorld);tree.setMatrixAt(i,matrix);
      });
      tree.computeBoundingSphere();outlook.add(tree);
    }
    // Venue disposal releases each geometry and material. These imported maps
    // have a single owner and are released with the last geometry.
    imported.at(-1)?.geometry.addEventListener('dispose',()=>{for(const tex of textures)tex.dispose();});
    invalidate?.();
  },undefined,()=>{});
  return backdrop;
}
