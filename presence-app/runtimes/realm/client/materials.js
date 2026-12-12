import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const finishes = {
  wood: {color:0xc2a586,roughness:.53,clearcoat:.15,clearcoatRoughness:.5},
  marble: {color:0xffffff,roughness:.24,clearcoat:.28,clearcoatRoughness:.22},
  fabric: {color:0xaaa899,roughness:.91,sheen:.65,sheenColor:0xede7d5},
  linen: {color:0xe7ddc7,roughness:.84,sheen:.7,sheenRoughness:.81,sheenColor:0xe0d8c8},
  plaster: {color:0xc4b8a5,roughness:.94},
  brass: {color:0xc5a67c,metalness:.94,roughness:.31},
  black: {color:0x252927,roughness:.52,metalness:.23},
  glass: {color:0xe7f0e9,roughness:.075,metalness:0,transparent:true,opacity:.24,depthWrite:false,ior:1.49,thickness:.012,clearcoat:1}
};
export function createMaterials(invalidate) {
  const registry = new Map(), maps = new Map(), loader = new T.TextureLoader();
  function map(path, color) {
    if (!maps.has(path)) {
      const tex = loader.load('/assets/'+path, invalidate);
      tex.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4;
      maps.set(path,tex);
    }
    return maps.get(path);
  }
  function get(key) {
    if (registry.has(key)) return registry.get(key);
    const mat = new T.MeshPhysicalMaterial(finishes[key] ?? finishes.plaster);
    const id = {wood:'Wood051', marble:'Marble006', fabric:'Fabric025', linen:'linen'}[key];
    if (id) {
      mat.map = map(id+'-albedo.webp',true);
      mat.normalMap = map(id+'-normal.webp',false);
      mat.roughnessMap = map(id+'-roughness.webp',false);
      mat.normalScale.setScalar(key === 'marble' ? .13 : key === 'linen' ? .21 : .46);
      if(key==='linen')for(const tex of [mat.map,mat.normalMap,mat.roughnessMap])tex.repeat.setScalar(.65/.27);
    }
    mat.name = key;
    registry.set(key,mat);
    return mat;
  }
  get.dispose = () => {for(const mat of registry.values()) mat.dispose(); for(const tex of maps.values()) tex.dispose();};
  return get;
}

export async function loadEnvironment(scene, invalidated, signal) {
  const response=await fetch('/assets/studio.hdr',{signal});
  if(!response.ok)throw Error('The local lighting environment could not be read.');
  const texture=new HDRLoader().createDataTexture(await response.arrayBuffer());
  texture.mapping = T.EquirectangularReflectionMapping;
  scene.environment = texture;
  scene.environmentRotation.y = -.7;
  invalidated();
  return texture;
}
