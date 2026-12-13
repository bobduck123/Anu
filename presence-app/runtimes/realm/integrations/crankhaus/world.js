// The Crankhaus place as Presence world data: where a visitor can walk, what is solid and what can be selected.
import {platform,solids} from './layout.js';
import {inside} from '../../client/motion.js';

/** Stations. `box` is the pick volume [x0,x1,y0,y1,z0,z1]; `view` is where a visitor stands to use it. */
export const stations=[
  {id:'bicycle',label:'Bicycle on the stand',short:'Inspect this bicycle',mark:[1.72,1.62,-1.15],box:[1.35,2.5,.45,1.95,-2.0,-.25],view:{position:[-.35,1.6,-2.15],target:[1.8,1.05,-1.2]}},
  {id:'display',label:'Raised display',short:'Browse bicycles',mark:[3.6,1.72,-5.0],box:[2.55,4.6,.3,1.6,-6.2,-4.4],view:{position:[2.62,1.6,-3.72],target:[3.75,1.0,-5.4]}},
  {id:'service',label:'Workbench',short:'Ask about a service',mark:[5.0,1.42,-2.3],box:[4.62,5.32,.7,2.35,-3.9,-.45],view:{position:[2.7,1.6,-2.15],target:[5.2,1.35,-2.1]}},
  {id:'restoration',label:'Second workbench',short:'Restorations and builds',mark:[-4.75,1.45,-5.3],box:[-5.15,-2.95,.5,2.3,-6.45,-4.6],view:{position:[-2.75,1.6,-4.25],target:[-4.8,1.35,-5.7]}},
  {id:'community',label:'Coffee counter',short:'Rides and workshops',mark:[-2.55,1.72,-2.4],box:[-3.0,-2.1,0,1.75,-3.2,-.6],view:{position:[-.75,1.6,-2.6],target:[-2.7,1.2,-2.0]}},
  {id:'artwork',label:'Poster wall',short:'Look at the posters',mark:[5.2,2.95,-3.3],box:[5.1,5.32,1.15,2.95,-4.95,-2.7],view:{position:[2.75,1.6,-3.7],target:[5.3,2.0,-3.45]}},
];
export const views={
  forecourt:{position:[2.35,1.64,8.35],target:[-.35,3.0,0]},
  entrance:{position:[.1,1.6,1.0],target:[.2,1.45,-5]},
  workshop:{position:[-.75,1.6,-.75],target:[2.9,1.25,-2.9]},
  floor:{position:[-.9,1.6,-1.9],target:[2.0,1.15,-2.2]},
};
const centre=([x0,x1,y0,y1,z0,z1])=>({position:[(x0+x1)/2,y0,(z0+z1)/2],size:[x1-x0,y1-y0,z1-z0]});

export const world={
  id:'crankhaus',name:'Crankhaus',spawn:views.forecourt,
  bounds:[-7.4,5.72,-6.4,9.9],
  // Street, entrance and interior. The stockroom beyond the raised display is outside the walkable area.
  footprint:[[-7.4,9.9],[5.72,9.9],[5.72,.3],[1.66,.3],[1.66,-.42],[5.3,-.42],[5.3,-6.2],[2.5,-6.2],[2.5,-6.4],[-5.1,-6.4],[-5.1,-.42],[-1.66,-.42],[-1.66,.3],[-7.4,.3]],
  environment:{preset:'afternoon',intensity:1},
  entities:[
    ...solids.map(([id,x0,x1,z0,z1,h])=>({id:`solid:${id}`,kind:'solid',solid:true,behavior:'none',rotation:0,...centre([x0,x1,0,h,z0,z1])})),
    ...stations.map(s=>({id:s.id,kind:'station',solid:false,behavior:'open',rotation:0,...centre(s.box)})),
  ],
};
/** Floor height under a visitor. The display is one step up. */
export const floorAt=(x,z)=>x>platform.x0&&z<platform.z1?platform.y:0;
export const indoors=(x,z)=>z<-.2&&x>-5.3&&x<5.4;
/** How far a camera can back away from a point before it meets furniture or a wall. The stand itself is ignored. */
export function clearance(from,direction,distance){
  for(let d=.3;d<distance;d+=.06){
    const x=from.x+direction.x*d,y=from.y+direction.y*d,z=from.z+direction.z*d;
    if(y>2.7&&z<0||!inside(world.footprint,x,z))return d-.18;
    if(solids.some(([id,x0,x1,z0,z1,h])=>id!=='repair stand'&&x>x0-.14&&x<x1+.14&&z>z0-.14&&z<z1+.14&&y<(id==='counter'?1.5:h)+.12))return Math.max(.3,d-.12);
  }
  return distance;
}
