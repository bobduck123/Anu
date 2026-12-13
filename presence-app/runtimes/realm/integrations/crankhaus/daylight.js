// Late-afternoon sun and sky. The sun direction comes from shadows in the reference photographs.
import * as T from 'three';

// What can throw or catch a visible shadow: forecourt and floor, the building, the terrace opposite.
const reach=[[-9.5,7,0,0,-6.5,8],[-6,6.6,0,10.2,-1,6.5],[-9,12,0,7,21,23.5]];

export function sunlight(direction,quality){
  const sun=new T.DirectionalLight(new T.Color(1,.80,.57),7.5),d=new T.Vector3(...direction).normalize(),right=new T.Vector3(0,1,0).cross(d).normalize(),up=d.clone().cross(right);
  // Fit the single static shadow map tightly around those volumes, seen from the sun.
  const pts=[];for(const [x0,x1,y0,y1,z0,z1] of reach)for(const x of [x0,x1])for(const y of [y0,y1])for(const z of [z0,z1])pts.push(new T.Vector3(x,y,z));
  const span=axis=>{const l=pts.map(p=>p.dot(axis));return [Math.min(...l),Math.max(...l)];},[a0,a1]=span(right),[b0,b1]=span(up),[n0,n1]=span(d),w=(a1-a0)/2+.1,h=(b1-b0)/2+.1;
  sun.target.position.copy(right).multiplyScalar((a0+a1)/2).addScaledVector(up,(b0+b1)/2);sun.position.copy(sun.target.position).addScaledVector(d,n1+6);
  const c=sun.shadow.camera;Object.assign(c,{left:-w,right:w,top:h,bottom:-h,near:.5,far:n1-n0+7});c.updateProjectionMatrix();
  sun.castShadow=true;sun.shadow.mapSize.setScalar({performance:2048,standard:3072}[quality]??4096);sun.shadow.bias=-.00025;sun.shadow.normalBias=.022;sun.shadow.radius=1.6;
  return sun;
}

export function sky(){
  const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 vDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 d=normalize(vDir);float h=max(d.y,0.);
        vec3 c=mix(vec3(.80,.86,.92),vec3(.24,.50,1.0),smoothstep(0.,.20,h));c=mix(c,vec3(.04,.16,.66),smoothstep(.12,.95,h));
        vec2 p=d.xz/(d.y+.12)*1.3;float f=noise(p)*.5+noise(p*2.1)*.27+noise(p*4.3)*.15+noise(p*9.)*.08;
        c=mix(c,vec3(1.25,1.2,1.12),smoothstep(.60,.86,f)*smoothstep(.04,.3,h)*.28);
        gl_FragColor=vec4(c*1.5,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(120,32,20),material);mesh.frustumCulled=false;mesh.renderOrder=-5;mesh.name='sky';return mesh;
}
