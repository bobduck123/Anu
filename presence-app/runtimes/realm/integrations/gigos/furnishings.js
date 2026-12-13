import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {spindleChair, rectLinen} from "./model/furniture.js";
import {tablecloth,foldedNapkin,drapedNapkin} from "./linen.js";
import {lathe} from "./model/geom.js";
import {compote, garland, mound} from "./model/florals.js";
import {placeSetting, candleGroup} from "./model/tabletop.js";

const vertical=new T.Vector3(0,1,0);
export function compose(x,y,z,yaw=0,sx=1,sy=1,sz=1) {
  return new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromAxisAngle(vertical,yaw),new T.Vector3(sx,sy,sz));
}
export function createFurnishings(surface) {
  const pool=new Map();
  function template(id) {
    if(pool.has(id))return pool.get(id);
    let parts=[];
    const add=(key,geo)=>parts.push({key,geo});
    if(id==="chair") parts=spindleChair("champagneGold","cushion");
    if(id==="distant-chair"){
      const seat=new T.BoxGeometry(.395,.06,.387);
      add("cushion",seat.translate(0,.48,0));
      for (const x of [-.174,.174])for(const z of [-.175,.175]){
        const h=z<0?.91:.45;
        add("champagneGold",new T.CylinderGeometry(.013,.009,h,5).translate(x,h/2,z));
      }
      for(const y of [.55,.71,.89])add("champagneGold",new T.BoxGeometry(.365,.028,.027).translate(0,y,-.175));
      for(const x of [-.11,0,.11])add("champagneGold",new T.CylinderGeometry(.007,.007,.32,4).translate(x,.72,-.175));
    }
    if(id.startsWith("hem-"))add("napkin",drapedNapkin(Number(id.at(-1))-1));
    if(id==="round")add("linen",tablecloth(.9,.755));
    if(id==="bridal")parts=rectLinen(2.4,.76,"linen");
    if(id==="setting"||id==="draped-setting"){
      placeSetting(parts,{charger:"champagne"});
      const napkin=parts.find(p=>p.key==="napkin");
      napkin.geo.dispose();
      if(id==="draped-setting")parts.splice(parts.indexOf(napkin),1);
      else{
        napkin.geo=foldedNapkin(.15,.195).rotateY(-.24).translate(0,.037,0);
        const collar=new T.CylinderGeometry(.024,.024,.020,32,1,true);
        collar.rotateX(Math.PI/2);collar.scale(1,.83,1);collar.rotateY(-.24);
        add("silverPlate",collar.translate(0,.055,0));
      }
    }
    if(id==="distant-setting") {
      add("porcelain",lathe([[0,.001],[.123,.001],[.143,.011],[.144,.019],[.09,.011],[0,.011]],18));
      add("napkin",new T.BoxGeometry(.125,.009,.18).translate(0,.019,0));
      add("crystalGlass",lathe([[0,0],[.028,.003],[.004,.008],[.003,.065],[.031,.089],[.033,.132],[.026,.148]],10).translate(.14,0,-.12));
    }
    if(id==="compote")add("champagneGold",compote(.135,.15));
    if(id==="flowers"||id==="bridal-flowers"){
      const bridal=id==="bridal-flowers";
      add("champagneGold",compote(.135,.15));
      add("floral",mound({rx:bridal?.26:.19,ry:bridal?.14:.12,rz:.15,cy:.21,blooms:bridal?8:4,
        sprays:3,leaves:7,sprigs:2,minSize:.052,maxSize:.083,detail:.26,seed:bridal?19:24}));
    }
    if(id==="candles")parts=candleGroup("taper",[[-.221,-.041,.29],[.186,.11,.19],[.175,-.121,.35]]);
    if(id==="garland")add("floral",garland({length:2.35,width:.29,height:.16,seed:19,detail:.45,density:.95}));
    if(id==="dance"){
      add("wood",new T.BoxGeometry(1,.028,1).translate(0,.014,0));
      const rim=.009;
      for(const x of [-.5,.5])add("champagneGold",new T.BoxGeometry(rim,.002,1).translate(x,.03,0));
      for(const z of [-.5,.5])add("champagneGold",new T.BoxGeometry(1,.002,rim).translate(0,.03,z));
    }
    if(id==="vase"){
      const body=lathe([[0,0],[.19,0],[.195,.025],[.14,.12],[.115,.45],[.22,.69],[.223,.71],[.208,.71],[.20,.68]],96);
      const p=body.attributes.position;
      for(let i=0;i<p.count;i++){
        const a=Math.atan2(p.getZ(i),p.getX(i)), f=1+.045*Math.cos(24*a);
        p.setXYZ(i,p.getX(i)*f,p.getY(i),p.getZ(i)*f);
      }
      body.computeVertexNormals();add("porcelain",body);
    }
    if(id==="floor-flowers"){
      add("floral",mound({palette:"blush",rx:.37,rz:.29,ry:.21,cy:.05,blooms:32,sprays:7,leaves:16,sprigs:8,
        minSize:.05,maxSize:.095,detail:.54,seed:57,cap:-.7,droop:1.15}));
    }
    const byKey=new Map();
    for(const {key,geo} of parts){
      if(!byKey.has(key))byKey.set(key,[]);
      byKey.get(key).push(geo);
    }
    const result=[];
    for(const [key,geos] of byKey) {
      // Keep the vertex cache effective on the many repeated place settings.
      // Imported non-indexed faces retain their individual normals and UVs.
      for(const g of geos)if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
      const geo=mergeGeometries(geos);
      for (const g of geos)g.dispose();
      if(geo)result.push({key,geo,material:surface(key)});
    }
    pool.set(id,result);
    return result;
  }
  return {template,dispose(){for(const parts of pool.values())for(const p of parts)p.geo.dispose();}};
}
