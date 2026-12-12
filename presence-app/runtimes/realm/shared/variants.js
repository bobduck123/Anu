const tableSets=['draped','ringed','cleared'];
export function variantsFor(world,entity){
  if(world.capability==='gigos.venue' && entity.kind==='table' && entity.asset?.startsWith('gigos:table-'))return tableSets;
  return [];
}
