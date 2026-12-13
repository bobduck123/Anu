import {el} from './ui.js';

// A view of the active model, independent of the static recovery drawing.
export function venuePlan(world,eye){
  const panel=el('details');
  const [left,right,top,bottom]=world.bounds;
  const draw=(tag,attrs)=>{
    const shape=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))shape.setAttribute(k,v);
    return shape;
  };
  const map=draw('svg',{viewBox:[left-1,top-1,right-left+2,bottom-top+2].join(' '),width:'100%',height:196,
    role:'img','aria-label':'Provisional room plan with your position and the entrance'});
  map.append(draw('polygon',{points:world.footprint.map(p=>p.join(',')).join(' '),fill:'#1b2321',stroke:'#b5ab94','stroke-width':.18}));
  for(const item of world.entities.filter(e=>e.kind==='table')){
    const [cx,,cy]=item.position;
    map.append(draw('ellipse',{cx,cy,rx:item.size[0]/2,ry:item.size[2]/2,fill:'#8f8878',
      transform:'rotate('+(-item.rotation*180/Math.PI)+' '+cx+' '+cy+')'}));
  }
  const [x,,z]=world.spawn.position;
  map.append(draw('rect',{x:x-.85,y:z-.85,width:1.7,height:1.7,fill:'#faf3dc'}));
  const dot=draw('circle',{cx:eye.x,cy:eye.z,r:.78,fill:'#ffb43c',stroke:'#211806','stroke-width':.24});
  const text=el('p');
  const locate=()=>{
    dot.setAttribute('cx',eye.x);dot.setAttribute('cy',eye.z);
    text.textContent='Gold dot · You are about '+Math.round(Math.hypot(x-eye.x,z-eye.z))+' m from the entrance (square). Distances are provisional.';
  };
  map.append(dot);locate();panel.ontoggle=locate;
  panel.append(el('summary','Find yourself on the plan'),map,text);
  return panel;
}
