import * as T from "three";
import {leatherGrain} from './surfaces.js';
import {carpetTexture,quiltedMaps} from "./model/textures.js";

// Venue-specific finishes inherit the shared physically based material maps.
export function createVenueFinishes(shared, invalidate) {
  const cache = new Map();
  const grain=leatherGrain();
  const texture = new T.TextureLoader().load("/assets/gigos-park.webp", invalidate);
  texture.colorSpace = T.SRGBColorSpace;
  const swatches = {
    blackLacquer:["wood",0x514641,.35,.06], blackMatte:["black",0x171818,.8,0],
    blackCeiling:["plaster",0x34302d,.91,0], softBlack:["black",0x36332e,.62,.04],
    gold:["brass",0xbd9e66,.32,.88], goldDark:["brass",0x8b7149,.4,.85],
    bronzePanel:["brass",0x8b704c,.38,.86], champagneGold:["brass",0xb19870,.34,.87],
    chargerChampagne:["brass",0xc4ac7d,.26,.62],
    silverPlate:["brass",0xc6c8c4,.18,.76], chrome:["brass",0xbcbfc0,.18,.96],
    sandstone:["plaster",0xafa38e,.68,.02], quilted:["fabric",0xe2cbb0,.72,0],
    quiltedDark:["fabric",0x211e1d,.81,0], wovenDark:["plaster",0x292622,.86,0],
    wovenGrey:["plaster",0x292623,.89,0], speakerGrille:["black",0x212121,.84,.04],
    porcelain:["plaster",0xfffaf1,.13,0], napkin:["linen",0xa8ae98,.86,0],
    candleWax:["plaster",0xf7e8c8,.61,0], blackwood:["wood",0x624836,.44,0],
    cushion:["linen",0xece0cb,.83,0], mirror:["brass",0xd9ddd8,.045,1],
    windowGlass:["glass",0xc5d7df,.06,.03], crystalGlass:["glass",0xe4e8e3,.07,.1],
    crystal:["glass",0xe1e2d8,.085,.36], floral:["plaster",0xffffff,.75,0]
  };
  const emit={emitterWarm:0xebcfaa,exitGreen:0x32745e,flame:0xffda8b};
  function material(key) {
    if (cache.has(key)) return cache.get(key);
    let mat;
    if(Object.hasOwn(emit,key)) mat=new T.MeshBasicMaterial({color:emit[key]});
    else {
      const [base,color,roughness,metalness]=swatches[key] ?? [key,0xffffff,null,null];
      mat=shared(base).clone();
      if(swatches[key]) {mat.color.setHex(color); mat.roughness=roughness; mat.metalness=metalness;}
      if(key==="quilted"||key==="quiltedDark"){
        const maps=quiltedMaps(key==="quilted"?{color:"#c7ab82",dark:"#7c694a",size:384}:{color:"#34302c",dark:"#161416",size:384});
        mat.map=maps.map;mat.normalMap=maps.normalMap;mat.normalScale.setScalar(.82);mat.color.setHex(0xffffff);
        mat.sheen=key==="quilted"?.18:.055;
      }
      if(key==="crystal"){mat.transparent=true;mat.opacity=.33;mat.clearcoat=1;mat.metalness=.11;mat.flatShading=true;}
      if(key==="crystalGlass"){mat.opacity=.10;mat.side=T.FrontSide;mat.clearcoat=1;
        mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\nfloat rim = pow(1.0-abs(dot(normalize(normal),normalize(vViewPosition))),2.5); diffuseColor.a = mix(.055,.74,rim);");};
      }
      if(key==="windowGlass"){mat.opacity=.065;mat.side=T.DoubleSide;}
      if(key==="floral"){mat.vertexColors=true;mat.side=T.DoubleSide;}
      if(key==="porcelain"){mat.clearcoat=1;mat.clearcoatRoughness=.065;mat.ior=1.54;mat.envMapIntensity=1.35;}
      if(key==="cushion"){mat.normalMap=grain;mat.normalScale.setScalar(.24);mat.map=null;mat.roughnessMap=null;mat.roughness=.59;mat.clearcoat=.18;mat.clearcoatRoughness=.55;mat.sheen=.17;mat.color.setHex(0xdccbb3);}
      if(key==="napkin"){mat.normalScale.setScalar(.44);mat.sheen=.72;mat.sheenRoughness=.68;}
      if(key==="linen"){mat.normalScale.setScalar(.31);mat.sheen=.34;mat.sheenRoughness=.89;}
      if(key==="silverPlate"){mat.side=T.DoubleSide;mat.envMapIntensity=1.6;mat.anisotropy=.22;}
      if(key==="linen"||key==="cushion"||key==="napkin")mat.side=T.DoubleSide;
    }
    mat.name=key;
    cache.set(key,mat);
    return mat;
  }
  const carpetMap=new T.CanvasTexture(carpetTexture({base:"#302e2b",core:"#36332f",lines:"#8e8170"}));
  carpetMap.colorSpace=T.SRGBColorSpace;
  carpetMap.wrapS=carpetMap.wrapT=T.RepeatWrapping;
  carpetMap.anisotropy=8;
  return {material,parkBackdrop:texture,carpetMaps:()=>({map:carpetMap,roughnessMap:null,normalMap:null}),
    dispose(){grain.dispose();carpetMap.dispose(); texture.dispose(); for(const mat of cache.values())mat.dispose();}};
}
