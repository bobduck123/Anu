// Explicit preview only. Serve just the reviewed assets, never a checkout.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const local=name=>readFile(new URL('./'+name,import.meta.url));
export async function installPlaces(assets){
  for(const file of ['doors.js','places.css'])assets.set('/'+file,await local(file));
  // Heavy models are read on demand, so a missing optional asset can
  // fall back to the room plan without preventing the venue from starting.
  assets.set('/rooms/kitchen.glb',()=>local('kitchen.glb').catch(()=>local('kitchen-lite.glb')));
  const listening=process.env.GIGOS_LISTENING||'C:/Dev/gig-os-visual/dist-listening/rooms/listening';
  for(const [name,digest] of Object.entries(JSON.parse(await local('listening-assets.json')))){
    const bytes=await readFile(path.join(listening,name));
    if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Listening asset changed: '+name);
    assets.set('/rooms/listening/'+name,bytes);
  }
}
