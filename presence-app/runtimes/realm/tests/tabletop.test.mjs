import test from 'node:test';
import assert from 'node:assert/strict';
import {glassPositions,sidePlate} from '../integrations/gigos/model/tabletop.js';
import {drapedNapkin} from '../integrations/gigos/linen.js';

test('ten guest covers leave distinct footprints on a 1.8 m round',()=>{
  const radii={water:.04,wine:.044,flute:.034};
  const items=[['charger',0,0,.168],['plate',...sidePlate,.062],
    ...glassPositions.map(([key,x,z])=>[key,x,z,radii[key]])];
  const footprints=[];
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,c=Math.cos(a),s=Math.sin(a);
    for(const [name,x,z,r] of items){
      const px=x*c+(.67+z)*s,pz=(.67+z)*c-x*s;
      assert.ok(Math.hypot(px,pz)+r<.9);
      for(const other of footprints){
        assert.ok(Math.hypot(px-other.x,pz-other.z)>r+other.r,name+' overlaps '+other.name);
      }
      footprints.push({name,x:px,z:pz,r});
    }
  }
});

test('cloth variants clear both plate rims and follow the outside of the skirt',()=>{
  const ends=new Set();
  for(const bias of [-1,0,1]){
    const cloth=drapedNapkin(bias),p=cloth.attributes.position;
    let bottom=0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(Math.hypot(x,z)<=.105)assert.ok(y>.045);
      if(Math.hypot(x,z)<=.135)assert.ok(y>.032);
      if(y<0)assert.ok(z>.24);
      bottom=Math.min(y,bottom);
    }
    ends.add(bottom);cloth.dispose();
  }
  assert.equal(ends.size,3);
});
