import * as T from 'three';
import {fixtureConfig} from '../shared/light.js';
let areaLuts;

// Approximate a blackbody white point in sRGB before three converts it to linear space.
const byte=value=>Math.max(0,Math.min(255,Math.round(value)));
export function whitePoint(kelvin){
  const t=kelvin/100;
  const r=t<=66?255:329.698727446*(t-60)**-.1332047592;
  const g=t<=66?99.4708025861*Math.log(t)-161.1195681661:288.1221695283*(t-60)**-.0755148492;
  const b=t>=66?255:t<=19?0:138.5177312231*Math.log(t-10)-305.0447927307;
  return new T.Color((byte(r)<<16)|(byte(g)<<8)|byte(b));
}

// Integrate single scattering through the finite portion of a spotlight.
// Opaque depth tests the proxy surface. An interior occluder does not cast a volume shadow.
function spotlightHaze(light,config,tint){
  const reach=config.distance,angle=light.angle;
  const outline=[];
  for(let i=0;i<=8;i++){
    const a=angle*i/8;
    outline.push(new T.Vector2(reach*Math.sin(a),-reach*Math.cos(a)));
  }
  outline.push(new T.Vector2(0,0));
  const geometry=new T.LatheGeometry(outline,40);
  const material=new T.ShaderMaterial({
    name:'Spotlight haze',transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{tint:{value:tint},reach:{value:reach},outerCos:{value:Math.cos(angle)},
      innerCos:{value:Math.cos(angle*(1-config.diffusion))},decay:{value:config.decay},
      density:{value:config.haze},outputPower:{value:config.output}},
    vertexShader:`
      varying vec3 localPoint;
      varying vec3 localEye;
      void main(){
        localPoint=position;
        localEye=(inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec3 localPoint;
      varying vec3 localEye;
      uniform vec3 tint;
      uniform float reach,outerCos,innerCos,decay,density,outputPower;
      void main(){
        bool inside=length(localEye)<reach && -localEye.y>outerCos*length(localEye);
        if(gl_FrontFacing==inside)discard;
        vec3 dir=normalize(localPoint-localEye);
        vec3 from=inside?localEye:(localPoint+.0001*dir);
        float projected=dot(from,dir);
        float segment=-projected+sqrt(max(0.0,projected*projected+reach*reach-dot(from,from)));
        if(inside)segment=length(localPoint-localEye);
        else{
          // Intersect the cone's side as well as the spherical range limit.
          float k=outerCos*outerCos;
          float a=dir.y*dir.y-k,b=from.y*dir.y-k*projected,c=from.y*from.y-k*dot(from,from);
          float discriminant=b*b-a*c;
          float side=-1.0;
          if(abs(a)>.00001 && discriminant>=0.0)side=(-b-sqrt(discriminant))/a;
          else if(abs(a)<=.00001 && b<-.00001)side=-c/(2.0*b);
          if(side>0.0)segment=min(segment,side);
          if(dir.y>.00001)segment=min(segment,-from.y/dir.y);
        }
        if(segment<=0.0)discard;
        float stepSize=segment/16.0,scattering=0.0;
        for(int i=0;i<16;i++){
          vec3 p=from+dir*((float(i)+.5)*stepSize);
          float d=max(length(p),.002);
          float rim=smoothstep(outerCos,max(outerCos+.00001,innerCos),-p.y/d);
          float falloff=max(0.0,1.0-pow(d/reach,4.0));
          scattering+=rim*falloff*falloff/(1.0+pow(d,decay));
        }
        float alpha=1.0-exp(-density*outputPower*2.4*scattering*stepSize);
        gl_FragColor=vec4(tint,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.userData.owned=true;
  const volume=new T.Mesh(geometry,material);volume.name='Spotlight haze';volume.raycast=()=>{};
  light.add(volume);
}
export function emitter(entity,group,invalidate){
  const config=fixtureConfig(entity), tint=whitePoint(config.kelvin);
  const [width,height,depth]=entity.size;
  const strength=entity.active?config.output:0;
  let light;
  switch(config.type){
    case 'area':
      areaLuts??=import('three/addons/lights/RectAreaLightUniformsLib.js').then(m=>m.RectAreaLightUniformsLib.init());
      areaLuts.then(invalidate);
      light=new T.RectAreaLight(tint,18*strength,width,depth);
      light.rotation.x=-Math.PI/2;
      break;
    case 'spot':
      light=new T.SpotLight(tint,16*strength,config.distance,config.spread*Math.PI/360,config.diffusion,config.decay);
      light.target.position.set(0,-.4,0);group.add(light.target);
      if(strength>0 && config.haze>0)spotlightHaze(light,config,tint);
      break;
    case 'directional':
      light=new T.DirectionalLight(tint,1.1*strength);
      light.target.position.set(0,0,-.5);group.add(light.target);
      break;
    default:
      light=new T.PointLight(tint,10*strength,config.distance,config.decay);
  }
  light.position.y=height*.84;group.add(light);
  return light;
}
