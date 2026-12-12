const idPattern=/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const venueId='doltone-hyde-park-ballroom';
const round=value=>Number(value.toFixed(5));
function record(id,assetId,position,rotation){
  if(!idPattern.test(id)||!idPattern.test(assetId)||!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||!Number.isFinite(rotation))throw Error('Invalid venue placement.');
  return {id,assetId,position,rotation};
}
export function publicLayout(world){
  if((world.sourceLotId??world.id)!=='doltone'||world.capability!=='gigos.venue')throw Error('Choose the Hyde Park world.');
  return {format:'presence.gigos-layout/1',venueId,items:world.entities.filter(e=>e.editable&&e.asset?.startsWith('gigos:'))
    .map(e=>record(e.id,e.asset.slice(6),e.position,e.rotation))};
}
export function privateDesignLayout(design){
  if(design?.schema!=='gigos.event-design/1'||design.venueId!==venueId||design.venueRevision!==1||!Array.isArray(design.instances))throw Error('Choose a Hyde Park design at venue revision 1.');
  return {format:'presence.gigos-layout/1',venueId,items:design.instances.map(i=>record(i.id,i.assetId,[i.x,i.y??0,i.z],i.heading*Math.PI/180))};
}
function checked(layout){
  if(layout?.format!=='presence.gigos-layout/1'||layout.venueId!==venueId||!Array.isArray(layout.items)||layout.items.length>2500)throw Error('This layout has an unsupported format.');
  const items=new Map();
  for(const data of layout.items){const rec=record(data.id,data.assetId,data.position,data.rotation);if(items.has(rec.id))throw Error('Repeated item ID.');items.set(rec.id,rec);}
  return items;
}
// Keep seating, media, cues, prices and revisions inside the event owner's document.
export function applyToPrivateDesign(design,layout){
  privateDesignLayout(design);const items=checked(layout), next=structuredClone(design);let count=0;
  for(const i of next.instances){
    const p=items.get(i.id);if(!p||p.assetId!==i.assetId)continue;
    [i.x,i.y,i.z]=p.position.map(round);i.heading=round(((p.rotation*180/Math.PI)%360+360)%360);count++;
  }
  return {design:next,count};
}
export function venueLayoutCommands(world,layout){
  const items=checked(layout),changes=[];
  for(const e of world.entities){
    const p=items.get(e.id);
    if(!e.editable||!p||e.asset!=='gigos:'+p.assetId)continue;
    if(e.position.some((v,i)=>Math.abs(v-p.position[i])>.0001))changes.push({type:'move',id:e.id,position:p.position.map(round)});
    if(Math.abs(Math.sin((e.rotation-p.rotation)/2))>.0001)changes.push({type:'rotate',id:e.id,rotation:round(p.rotation)});
  }
  return changes;
}
