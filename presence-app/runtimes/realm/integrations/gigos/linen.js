import {BufferGeometry,Float32BufferAttribute} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const turn=2*Math.PI;
export function drapedNapkin(bias=0){
  // The cover centre sits 0.67 m out on a 0.9 m round. Clear both ceramic
  // rims before following the outer envelope of the skirt's rising pleats.
  const smooth=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
  return sheet(22,44,(uu,v)=>{
    const u=1-uu,t=v*(.53+.029*bias)-.11+v*v*(u-.5)*.026*bias,edge=.243;
    const fall=Math.max(0,t-edge);
    const x=(u-.5)*(.132+fall*.11+.008*bias)+.004*Math.sin(turn*v+1.8*u)+bias*(.011*v+.07*fall);
    const radius=Math.hypot(x,t);
    const china=.013*(1-smooth(.168,.193,radius))+
      .019*(1-smooth(.136,.16,radius))+.014*(1-smooth(.107,.13,radius));
    const pleat=.5+.5*Math.cos((u*(2.65+.32*bias)+v*(.12+.33*bias))*turn);
    const y=.002+china+.008*pleat+.002*Math.cos(turn*u*5)*v*v+.002*smooth(.96,1,v)+.0025*Math.sin(Math.PI*u)-fall;
    const skirt=.168*Math.pow(fall/.737,.82);
    const z=Math.min(t,edge)+skirt+(.019*pleat+.003*Math.sin(8*v+3*u)+.003)*smooth(0,.033,fall);
    return [x,y,z,u*.132/.65,v*.53/.65];
  });
}
function sheet(columns,rows,vertex){
  const positions=[],uv=[],index=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const [x,y,z,s,t]=vertex(i/columns,j/rows);
    positions.push(x,y,z);uv.push(s,t);
    if(i<columns&&j<rows){
      const a=j*(columns+1)+i,b=a+columns+1;
      index.push(a,a+1,b,a+1,b+1,b);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
  return g;
}

// The radius is the tabletop radius, the origin is on the floor. Rings turn
// over the tabletop edge and back under the free hem in one continuous mesh.
export function tablecloth(radius=.9,height=.755,segments=112){
  const drop=height-.018;
  const rings=[
    [0,.0001,height,0], [0,.52,height,.52], [0,.91,height,.91],
    [0,.995,height-.001,.995], [0,1.006,height-.006,1.006],
    ...[.03,.09,.19,.32,.48,.65,.80,.91,.982,1].map(t=>[t,1.008,height-drop*t,1+t*drop/radius]),
    [1,1.004,height-drop-.002,1+drop/radius], [1,1.0,height-drop+.004,1+drop/radius]
  ];
  return sheet(segments,rings.length-1,(u,v)=>{
    const [t,base,y,rest]=rings[Math.round(v*(rings.length-1))];
    const a=u*turn;
    const drift=.56*Math.sin(a*3+.6)+.19*Math.sin(a*5-.7);
    const theta=18*a+drift+.47*t*Math.sin(2*a-.5);
    const gather=.7+.3*Math.cos(3*a+1.2);
    const fold=Math.cos(theta)+.27*Math.cos(2*theta-.85)+.16*Math.cos(7*a+.4);
    const fullness=Math.pow(t,.82);
    const radial=radius*base+fullness*(.035+.096*gather*fold);
    const pleat=a+fullness*.021*Math.sin(theta-.48);
    const hemLift=t*t*(.012+.010*Math.sin(theta-.22)+.004*Math.sin(3*a));
    // Metre coordinates of the uncut circular cloth keep the weave continuous
    // between the horizontal top, the shoulder and the falling pleats.
    return [Math.cos(pleat)*radial,y+hemLift,Math.sin(pleat)*radial,
      Math.cos(a)*rest*radius/.65,Math.sin(a)*rest*radius/.65];
  });
}

// The near-field napkin uses a gathered cross section and a turned fabric hem.
export function foldedNapkin(width=.15,length=.205){
  // A loose fan gathered through a ring. Unrestrained tails splay back onto the ceramic.
  const sections=30;
  function sample(u,v){
    const along=(v-.49)*2, pinch=Math.exp(-along*along*11), wing=1-pinch;
    const a=u*turn+1.83+along*.58+Math.sin(along*3)*.12;
    const breadth=(width*.44*wing+.020*pinch)*(1+.14*Math.sin(along*2.5));
    const crown=.018*pinch+.023*wing, fold=.0048*wing;
    const r=1+.23*wing*Math.sin(a*4+v*1.8);
    const x=breadth*r*Math.cos(a)+.010*Math.sin(along*4);
    const y=.003+(.5+.5*Math.sin(a))*crown*1.7+fold*(1+Math.cos(a*4+.4));
    const z=along*length*.62+wing*.011*Math.sin(2*a+.3)+.015*wing*Math.cos(a);
    return [x,y,z,u*width/.34,v*length/.34];
  }
  const body=sheet(32,sections,sample);
  const hems=[0,1].map(edge=>sheet(32,3,(u,v)=>{
    const p=sample(u,edge);p[0]*=1-.048*v;p[1]=.003+(p[1]-.003)*(1-.13*v);p[2]+=(edge?-1:1)*v*.002;return p;
  }));
  const result=mergeGeometries([body,...hems]);body.dispose();hems.forEach(g=>g.dispose());
  return result;
}
