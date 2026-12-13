import {FramebufferTexture,LinearFilter,ShaderChunk,Vector2} from 'three';

// Standard samples the room's opaque colour at the current viewpoint. The
// transmitted image is offset by the view-space normal and the optical depth.
// High uses three's physical transmission pass. Preview traces actual glass.
export function opticalSurfaces(profile,viewCamera){
  const size=new Vector2(),resolution={value:new Vector2(1,1)},screen={value:null},active={value:0};
  let frame=-1;
  function bind(renderer,scene,camera){
    active.value=0;
    if(camera!==viewCamera || renderer.getRenderTarget())return;
    renderer.getDrawingBufferSize(size);
    if(!screen.value || !size.equals(resolution.value)){
      screen.value?.dispose();const t=new FramebufferTexture(size.x,size.y);
      t.minFilter=t.magFilter=LinearFilter;
      screen.value=t;resolution.value.copy(size);frame=-1;
    }
    if(frame!==renderer.info.render.frame){
      renderer.copyFramebufferToTexture(screen.value);frame=renderer.info.render.frame;
    }
    active.value=1;
  }
  function decorate(mat,key){
    const gem=key==='crystal';
    mat.roughness=gem?.012:.006;mat.metalness=0;mat.clearcoat=0;
    mat.ior=gem?1.64:1.51;
    if(!gem)mat.envMapIntensity=1.43;
    if(profile==='high'){
      mat.transmission=.98;mat.thickness=gem?.029:.0016;
      mat.opacity=1;mat.transparent=false;mat.attenuationDistance=gem?.65:2.2;
      // Three adds the derivative of the surface normal to specular
      // roughness. On a narrow stem this also blurs transmitted detail as
      // if etched. Retain specular antialiasing and use the glass finish
      // alone to select the transmission mip.
      mat.onBeforeCompile=shader=>{
        const transmission=ShaderChunk.transmission_fragment.replace('n, v, material.roughness,','n, v, roughness,');
        shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_fragment>',transmission);
      };
      mat.customProgramCacheKey=()=>'polished-transmission-v1';
      return mat;
    }
    if(profile!=='standard')return mat;
    mat.transparent=true;mat.depthWrite=false;mat.opacity=.92;
    mat.onBeforeRender=bind;
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{roomPixels:screen,roomSize:resolution,useRoomPixels:active,opticalDepth:{value:gem?.064:.015}});
      shader.fragmentShader='uniform sampler2D roomPixels; uniform vec2 roomSize; uniform float useRoomPixels; uniform float opticalDepth;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
        if(useRoomPixels>0.5){
          vec3 V=normalize(vViewPosition);
          vec3 incident=refract(-V,normal,0.657);
          vec2 uv=gl_FragCoord.xy/roomSize;
          vec2 offset=(incident.xy+V.xy)*opticalDepth*roomSize.y/roomSize;
          offset/=max(0.7,vViewPosition.z*0.32);
          vec3 behind=texture2D(roomPixels,clamp(uv+offset,vec2(.001),vec2(.999))).rgb;
          float fresnel=.040+(.960)*pow(1.-abs(dot(V,normal)),5.);
          vec3 highlight=gl_FragColor.rgb;
          gl_FragColor.rgb=mix(behind*vec3(.982,.994,.992),highlight,fresnel)+highlight*0.055;
          gl_FragColor.a=.95;
        }`);
    };
    mat.customProgramCacheKey=()=>gem?'crystal-room-refract-v1':'glass-room-refract-v1';
    return mat;
  }
  return {decorate,dispose:()=>screen.value?.dispose()};
}
