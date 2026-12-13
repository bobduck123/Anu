// Runtime materials for the baked premises. Geometry arrives with finish names only; materials.json defines them.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import definitions from './materials.json' with {type:'json'};

const atlas=new Set(['interior','exterior','context']);
/** Typical baked brightness per zone: reflections fade where a surface receives much less light than this. */
const typical={interior:.30,small:.30,stand:.30,exterior:.42,context:.6,foliage:.6};
/** Phone photographs lift a dark room against the street. The same lift, and a neutral white balance, for indoor baked light. */
const indoor=new Set(['interior','small','stand']),lift='vec3( 3.0, 3.3, 3.85 )';
const maps=T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );','');
if(maps===T.ShaderChunk.lights_fragment_maps)throw new Error('The renderer lighting code changed. Review the Crankhaus surface patch.');

export async function loadSurfaces({assets,renderer,quality,signal,onProgress=()=>{}}){
  const manager=new T.LoadingManager();manager.onProgress=(_,done,total)=>onProgress(done/total);
  const texture=new T.TextureLoader(manager),draco=new DRACOLoader(manager).setDecoderPath(`${assets}/draco/`),gltf=new GLTFLoader(manager).setDRACOLoader(draco),hdr=new HDRLoader(manager);
  const textures=new Map(),materials=new Map(),pending=[],dim={value:1};
  const aniso=Math.min(quality==='performance'?2:8,renderer.capabilities.getMaxAnisotropy());
  const map=(name,colour,repeat)=>{
    const key=`${name}|${repeat??''}`;if(textures.has(key))return textures.get(key);
    let t;pending.push(new Promise(done=>{t=texture.load(`${assets}/tex/${name}.webp`,done,undefined,done);}));t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=aniso;if(colour)t.colorSpace=T.SRGBColorSpace;if(repeat)t.repeat.set(...repeat);textures.set(key,t);return t;
  };
  const light=await fetch(`${assets}/light.json`,{signal}).then(r=>{if(!r.ok)throw new Error('The Crankhaus light data is missing.');return r.json();});
  const [model,inside,outside,...baked]=await Promise.all([
    gltf.loadAsync(`${assets}/premises.glb`),hdr.loadAsync(`${assets}/env-inside.hdr`),hdr.loadAsync(`${assets}/env-outside.hdr`),
    ...[...atlas].map(z=>texture.loadAsync(`${assets}/light-${z}.webp`).then(t=>{t.flipY=false;t.channel=1;t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;return [z,t];})),
  ]);
  const lightmaps=Object.fromEntries(baked),pmrem=new T.PMREMGenerator(renderer);
  const env=Object.fromEntries([['inside',inside],['outside',outside]].map(([k,t])=>{t.mapping=T.EquirectangularReflectionMapping;const target=pmrem.fromEquirectangular(t);t.dispose();return [k,target];}));
  pmrem.dispose();draco.dispose();

  function finish(zone,name){
    const key=`${zone}|${name}`;if(materials.has(key))return materials.get(key);
    const d=definitions[name];if(!d)throw new Error(`Unknown finish ${name}`);
    const outer=['exterior','context','foliage'].includes(zone),envMap=env[outer||d.glass&&!d.block?'outside':'inside'].texture;let m;
    if(d.glass){
      // A clean pane adds its reflection and removes very little of what is behind it.
      m=new T.MeshStandardMaterial({color:d.block?0x5d7068:0x05080a,roughness:d.roughness,metalness:0,envMap,envMapIntensity:d.block?.8:1,transparent:true,depthWrite:false,
        blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,opacity:d.block?.42:.10});
      if(d.block&&quality!=='performance'){m.normalMap=map('tile-nor',false,[9,9]);m.normalScale.set(.7,.7);}
    }else{
      m=new T.MeshStandardMaterial({color:d.color??'#ffffff',roughness:d.roughness??.8,metalness:d.metalness??0,envMap,envMapIntensity:outer?1:2});
      if(d.map)m.map=map(d.map,true);
      if(d.normal&&quality!=='performance'){m.normalMap=map(d.normal,false,d.normalRepeat);m.normalScale.set(d.normalScale??1,-(d.normalScale??1));}
      if(d.roughnessMap)m.roughnessMap=map(d.roughnessMap,false);
      if(d.emissive){m.emissive=new T.Color(d.emissiveColor??'#ffffff');m.emissiveIntensity=d.emissive;if(d.emissiveMap)m.emissiveMap=map(d.emissiveMap,true);}
      if(d.double){m.side=T.DoubleSide;m.shadowSide=T.DoubleSide;}
      const peak=light.peak[zone]*Math.PI,level=(1/(typical[zone]*Math.PI)).toFixed(4);
      if(atlas.has(zone)){m.lightMap=lightmaps[zone];m.lightMapIntensity=peak;}else m.vertexColors=true;
      m.onBeforeCompile=s=>{
        s.uniforms.placeDim=dim;
        s.vertexShader=s.vertexShader.replace('void main() {','varying float vPlaceZ;\nvoid main() {').replace('#include <project_vertex>','#include <project_vertex>\nvPlaceZ = ( modelMatrix * vec4( transformed, 1.0 ) ).z;');
        s.fragmentShader=s.fragmentShader.replace('void main() {','uniform float placeDim;\nvarying float vPlaceZ;\nvoid main() {').replace('#include <color_fragment>','')
          .replace('#include <lights_fragment_maps>',`${atlas.has(zone)?'':`irradiance += vColor.rgb * ${peak.toFixed(4)};`}\n${maps}\n${indoor.has(zone)?`irradiance *= mix( vec3( 1.0 ), ${lift}, smoothstep( .1, -.4, vPlaceZ ) );`:''}\nradiance *= clamp( dot( irradiance, vec3( .2126, .7152, .0722 ) ) * ${level}, 0.04, 1.0 );`)
          .replace('#include <opaque_fragment>','outgoingLight *= placeDim;\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey=()=>`crankhaus-${zone}`;
    }
    m.name=name;materials.set(key,m);return m;
  }
  const zones={};
  for(const root of [...model.scene.children]){
    const zone=root.name;zones[zone]=root;
    root.traverse(o=>{
      if(!o.isMesh)return;const name=o.material.name,glass=definitions[name]?.glass;o.material.dispose();o.material=finish(zone,name);
      o.castShadow=!glass;o.receiveShadow=!glass;o.userData.finish=name;if(glass)o.renderOrder=3;
    });
  }
  await Promise.all(pending); // an unfinished texture draws black
  return {
    group:model.scene,zones,env,dim,light,
    dispose(){
      for(const list of [materials,textures])for(const m of list.values())m.dispose();
      for(const t of [...Object.values(lightmaps),...Object.values(env)])t.dispose();model.scene.traverse(o=>o.geometry?.dispose());
    },
  };
}
