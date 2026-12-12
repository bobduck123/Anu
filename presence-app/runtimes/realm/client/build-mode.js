import {fixtureConfig} from '../shared/light.js';
import {variantsFor} from '../shared/variants.js';
export const materials=['linen','wood','marble','fabric','brass','plaster','glass','black'];
export const catalogue={
  chair:[[.5,.88,.5],'wood','seat'],table:[[1.5,.76,.85],'wood','none'],
  bench:[[1.7,.45,.54],'fabric','seat'],lamp:[[.34,1.5,.34],'brass','switch'],
  light:[[.18,1.7,.18],'brass','switch'],wall:[[2.8,2.65,.14],'plaster','none'],
  floor:[[2.8,.055,2.8],'wood','none'],ceiling:[[2.8,.09,2.8],'plaster','none'],
  door:[[1.05,2.18,.09],'wood','door'],window:[[1.4,1.24,.11],'glass','none'],
  cabinet:[[1.2,1,.46],'wood','inventory'],deck:[[.48,.14,.36],'black','media'],
  stage:[[2.4,.32,1.8],'wood','none'],artwork:[[.85,1.1,.085],'brass','art']
};
export const newId=()=>crypto.randomUUID();
export function newEntity(kind,at){
  const [size,material,behavior]=catalogue[kind];
  return {id:newId(),label:kind[0].toUpperCase()+kind.slice(1),kind,position:[...at],rotation:0,size:[...size],material,editable:true,
    solid:!['floor','ceiling','light','artwork'].includes(kind),behavior,active:['light','lamp'].includes(kind)};
}
export function snapped(position,spacing){return spacing?position.map(n=>Math.round(n/spacing)*spacing):position;}
export function snapChanged(position,original,spacing){
  return snapped(position,spacing).map((n,i)=>Math.abs(position[i]-original[i])<.0006?original[i]:n);
}
export function moveSet(world,e,next,includeGroup){
  return world.entities.filter(peer=>peer.id===e.id || (includeGroup && e.group && peer.group===e.group))
    .map(peer=>({type:'move',id:peer.id,position:peer.position.map((n,i)=>Number((n+next[i]-e.position[i]).toFixed(4)))}));
}
export function roomKit(at){
  const [x,y,z]=at, group=newId(),w=3.2,d=3.0,h=2.6,t=.12;
  const parts=[['floor',[x,y-.04,z],[w,.04,d],0],['ceiling',[x,y+h,z],[w,.06,d],0],
    ['wall',[x,y,z-d/2],[w,h,t],0],['wall',[x-w/2,y,z],[d-t*2,h,t],Math.PI/2],
    ['wall',[x+w/2,y,z],[d-t*2,h,t],Math.PI/2],
    ['wall',[x-.99,y,z+d/2],[1.22,h,t],0],['wall',[x+.99,y,z+d/2],[1.22,h,t],0],
    ['door',[x,y,z+d/2],[.75,2.18,t],0],['wall',[x,y+2.18,z+d/2],[.75,h-2.18,t],0]];
  return parts.map(([kind,position,size,rotation])=>({type:'add',entity:{...newEntity(kind,position),size,rotation,group}}));
}
export function designChanges(world,doc){
  if(doc?.schemaVersion!==1 || doc.id!==world.id || doc.realmId!==world.realmId || !Array.isArray(doc.entities))throw Error('Choose an exported document for this lot.');
  const keyed=new Map(doc.entities.map(e=>[e.id,e]));
  if(keyed.size!==doc.entities.length)throw Error('An object ID occurs twice.');
  const former=new Map(world.entities.map(e=>[e.id,e]));
  const changes=[];
  for(const e of world.entities)if(!keyed.has(e.id)&&e.editable)changes.push({type:'remove',id:e.id});
  for(const e of doc.entities){
    const old=former.get(e.id);
    if(!old){changes.push({type:'add',entity:e});continue;}
    if(old.behavior==='switch' && JSON.stringify(fixtureConfig(old))!==JSON.stringify(fixtureConfig(e)))changes.push({type:'lighting',id:e.id,light:fixtureConfig(e)});
    if(old.active!==e.active && ['switch','door','media','inventory','art'].includes(old.behavior))changes.push({type:'interact',id:e.id});
    if(!old.editable)continue;
    const options=variantsFor(world,old);
    if(options.length&&(old.variant??options[0])!==(e.variant??options[0]))changes.push({type:'style',id:e.id,variant:e.variant??options[0]});
    for(const [k,type] of Object.entries({position:'move',rotation:'rotate',size:'resize',material:'material',group:'group'})){
      if(JSON.stringify(old[k]??null)!==JSON.stringify(e[k]??null))changes.push({type,id:e.id,[k]:e[k]??null});
    }
  }
  if(JSON.stringify(world.environment)!==JSON.stringify(doc.environment))changes.push({type:'environment',patch:doc.environment});
  return changes;
}
