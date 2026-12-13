import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Each specimen contains the source plant's photographed petals, leaves or
// flower buttons. Positions locate the cut ends inside the bowl or vessel.
// Rotations spread the stems across the opening and allow trailing branches.
const stems={
  guest:[
    ['pink-tall',.018,.045,-.035,.72,1.7,-.49,.87],
    ['pink-spray',-.035,.055,-.002,-.25,2.7,.78,1.19],
    ['button-tall',-.055,.085,.041,.54,-1.1,.31,1.03],
    ['button-low',.063,.099,.033,-.21,-2.6,-.40,.76],
    ['daisy-stem',-.024,.081,.019,.36,1.2,.58,.77],
    ['pink-spray',.019,.085,.046,-.72,-.85,.32,.86],
  ],
  urn:[
    ['pink-tall',-.095,.018,-.046,.42,1.7,.82,1.26],
    ['pink-tall',.062,.033,-.091,-.22,-.7,-.37,1.18],
    ['pink-spray',.126,.006,-.032,.14,2.45,-1.04,1.40],
    ['pink-spray',-.022,.083,.068,.82,1.1,.31,1.23],
    ['pink-spray',-.110,.036,.020,-.15,-2.4,1.06,1.36],
    ['button-tall',-.016,.044,.025,.25,2.3,.64,1.40],
    ['button-tall',.126,.023,.065,.71,-2.6,-.22,1.06],
    ['button-low',-.116,.019,.083,.65,.6,.37,1.21],
    ['daisy-stem',.048,.085,.006,-.39,1.2,-.42,1.02],
    ['daisy-low',-.05,.102,.052,.61,2,.48,.92],
    ['daisy-stem',-.047,.155,.009,-.42,-1,.31,1.17],
    ['button-low',-.041,.061,-.09,-.25,1.4,.68,1.03],
  ],
  garland:[
    ['pink-tall',-.83,.024,-.016,.62,1.75,.99,.89],
    ['button-low',-.91,.024,.028,.65,2,.17,.72],
    ['pink-spray',-.57,.013,.026,1.26,.27,-.33,.83],
    ['daisy-low',-.34,.016,-.012,.06,1.1,.29,.71],
    ['pink-spray',-.13,.019,.038,.65,-1.2,-.64,.86],
    ['button-tall',.066,.012,-.02,.44,2.65,-.20,1.18],
    ['pink-tall',.36,.021,.013,.64,-.72,-1.02,.81],
    ['pink-spray',.67,.032,.023,1.44,.28,.39,.88],
    ['daisy-stem',.82,.015,-.022,.35,-2,.78,.70],
    ['button-low',.96,.025,.006,.37,-.43,-.60,.73],
    ['pink-spray',-.74,.027,-.04,-.21,2,-1.10,.98],
    ['button-low',-.46,.024,.041,.81,1.11,.48,.91],
    ['daisy-stem',-.22,.029,.035,.94,-.62,.48,.87],
    ['button-low',.28,.029,.007,.44,1.65,-.41,1.03],
    ['pink-spray',.54,.022,.061,1.25,-1.3,.84,1.11],
  ]
};

function physicalGeometry(node){
  // glTF quantization may store positions and normals as normalized integers.
  // Expand them before combining independent stems in their metre frame.
  const src=node.geometry,geometry=new T.BufferGeometry();
  for(const [name,count] of [['position',3],['normal',3],['uv',2]]){
    const input=src.getAttribute(name),a=new Float32Array(input.count*count);
    for(let i=0;i<input.count;i++){
      a[count*i]=input.getX(i);a[count*i+1]=input.getY(i);
      if(count===3)a[count*i+2]=input.getZ(i);
    }
    geometry.setAttribute(name,new T.BufferAttribute(a,count));
  }
  geometry.setIndex(src.getIndex().clone());
  return geometry.applyMatrix4(node.matrixWorld);
}

export function createCutFlowers(onReady,manager){
  const arrangements=new Map();
  let disposed=false,material,atlas;
  new GLTFLoader(manager).load('/assets/gigos-cut-botanicals.glb',asset=>{
    const specimens=new Map();
    asset.scene.updateMatrixWorld(true);
    asset.scene.traverse(node=>{
      if(!node.isMesh)return;
      material=node.material;atlas=material.map;
      if(!disposed)specimens.set(node.name,physicalGeometry(node));
      node.geometry.dispose();
    });
    if(disposed){atlas?.dispose();material?.dispose();return;}
    const stand=new T.Object3D();
    for(const [kind,layout] of Object.entries(stems)){
      const components=layout.map(([name,x,y,z,rx,ry,rz,scale])=>{
        const g=specimens.get(name).clone();
        stand.position.set(x,y,z);stand.rotation.set(rx,ry,rz,'YXZ');
        stand.scale.setScalar(scale);stand.updateMatrix();
        return g.applyMatrix4(stand.matrix);
      });
      const combined=mergeGeometries(components);
      for(const part of components)part.dispose();
      arrangements.set(kind,[{key:'cut-flowers',geo:combined,material}]);
    }
    for(const source of specimens.values())source.dispose();
    onReady();
  },undefined,()=>{});
  return {
    get ready(){return arrangements.size>0;},
    parts:kind=>arrangements.get(kind),
    dispose(){disposed=true;for(const parts of arrangements.values())parts[0].geo.dispose();atlas?.dispose();material?.dispose();}
  };
}
