// Writes the bicycle component library, and the placed display bicycles used as occluders in the light bake.
//   node source/export-bicycles.mjs <output directory>
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createFinishes,displayGeometry,inspectable} from '../bicycle/assembly.js';
import {standard} from '../bicycle/spec.js';
import {fleet,fleetBuilds,hero} from '../layout.js';
import {placement} from '../placement.js';
globalThis.FileReader??=class{ // the exporter only needs these two reads
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}
  async readAsDataURL(blob){this.result=`data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;this.onloadend?.();}
};
const out=process.argv[2];if(!out)throw new Error('Give an output directory.');mkdirSync(out,{recursive:true});
const finishes=createFinishes(),tape=finishes.tape;finishes.tape=id=>{const m=tape(id);m.normalMap=null;return m;};
for(const [k,m] of Object.entries(finishes.shared))m.name=k;
const save=async(scene,name)=>{const data=await new GLTFExporter().parseAsync(scene,{binary:true});writeFileSync(join(out,name),Buffer.from(data));console.log(name,(data.byteLength/1e6).toFixed(1)+' MB');};

const placed=new T.Scene(),cache=new Map();
for(const item of [...fleet,{...hero,inspect:true}]){
  const key=item.inspect?'hero':item.build;if(!cache.has(key))cache.set(key,displayGeometry(item.inspect?item.build:fleetBuilds[item.build]));
  const {build,finishes:list}=cache.get(key),group=new T.Group();group.name=`bicycle-${key}`;
  for(const [k,geometry] of Object.entries(list)){const m=k==='paint'?finishes.paint(build.paint):k==='tape'?finishes.tape(build.tape):finishes.shared[k];m.name||=`${k}-${build[k]}`;group.add(new T.Mesh(geometry,m));}
  group.applyMatrix4(placement(item));placed.add(group);
}
await save(placed,'fleet.glb');

const library=new T.Scene();let x=0;
for(const [name,input] of Object.entries(standard)){
  const bicycle=inspectable(input,finishes);bicycle.group.name=`bicycle-${name}`;
  for(const mesh of bicycle.meshes())if(mesh.isInstancedMesh){ // plain nodes open in every editor
    const holder=mesh.parent,m=new T.Matrix4();holder.remove(mesh);
    for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);const link=new T.Mesh(mesh.geometry,mesh.material);link.applyMatrix4(m);holder.add(link);}
  }
  bicycle.group.position.x=x;x+=2.2;library.add(bicycle.group);
}
await save(library,'bicycle-library.glb');

// One file for each sample listing picture. demo-pictures.py renders them.
const samples={
  track:{frame:'track',paint:'mint',tape:'tan',wheels:'white',saddle:'tan',drivetrain:'single'},road:{frame:'road',paint:'cobalt',tape:'tan',wheels:'classic',tyres:'tan28'},
  commuter:{frame:'commuter',paint:'heritage',fittings:'tour',tyres:'city35'},'restoration-before':{frame:'road',paint:'raw',tape:'black',wheels:'classic'},
  'restoration-after':{frame:'road',paint:'red',tape:'white',wheels:'classic'},custom:{frame:'commuter',paint:'ochre',tyres:'all35',fittings:'guards',saddle:'tan'},
};
for(const [name,input] of Object.entries(samples)){
  const {build,finishes:list}=displayGeometry(input),scene=new T.Scene();
  for(const [k,geometry] of Object.entries(list)){const m=(k==='paint'?finishes.paint(build.paint):k==='tape'?finishes.tape(build.tape):finishes.shared[k]).clone();m.name=k;scene.add(new T.Mesh(geometry,m));}
  await save(scene,`sample-${name}.glb`);
}
