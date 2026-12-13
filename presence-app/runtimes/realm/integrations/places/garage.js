import {practice} from './practice.js';
import * as THREE from 'three';
import {el,button,field} from '../../client/ui.js';

export function garage(app,state){
  let world,drive;
  state.tune??={frontPsi:19,rearPsi:18,bias:56,wing:0,springs:0,gearing:0};
  return {
    label:'Garage',
    async mount(place){
      place.events.progress('Loading Silverstone…');
      const {bind}=await import('/ballroom/apex.js');
      const apex=bind(THREE);
      const assets='/ballroom/silverstone';
      const circuit=await apex.loadCircuit('silverstone',apex.fetchCircuitFile(assets+'/circuits/silverstone'));
      if(place.dead)return {dispose(){}};
      place.renderer.shadowMap.autoUpdate=true;
      world=await apex.RaceWorld.create({renderer:place.renderer,assets,circuit,profile:'performance',
        onProgress:(done,total,label)=>place.events.progress('Loading '+label+' · '+done+'/'+total)});
      if(place.dead){world.dispose();return {dispose(){}};}
      place.events.progress('');
      drive=practice({app,place,world,apex,state});
      const parked=world.addCar(apex.HOUSE_LIVERY);
      world.bay.park(parked);
      world.rig.set('free');
      world.resize(place.host.clientWidth,place.host.clientHeight);
      // Realm coordinates are metres local to the Wing. Peers stay in the bay
      // even though Silverstone scenery and the rig use circuit coordinates.
      const avatars=new THREE.Group();
      world.bay.root.add(avatars);
      const syncPeers=()=>{
        const list=[...place.peers.values(),place.localAvatar].filter(Boolean);
        for(const peer of [...avatars.children])if(!list.includes(peer))peer.removeFromParent();
        for(const peer of list)if(peer.parent!==avatars)avatars.add(peer);
      };
      return {
        resize:(w,h)=>world.resize(w,h),
        tick:dt=>drive.tick(dt),
        draw(){
          if(place.driving){drive.draw();return;}
          syncPeers();
          Object.assign(world.bay.view,{x:place.eye.x,z:place.eye.z,yaw:place.yaw,pitch:place.pitch});
          world.bay.walk(world.rig,0);
          world.render(0,parked,{hold:true});
        },
        dispose(){drive.dispose();avatars.clear();world.dispose();world=null;}
      };
    },
    render(panel){
      panel.append(el('h2','Silverstone Wing'));
      const length=world?.circuit.track.metadata.lengthMeters;
      panel.append(el('p',length?'Pit lane · '+(length/1000).toFixed(3)+' km circuit':'Explore the plan. The circuit needs 3D.'));
      const start=button('Drive Silverstone',()=>drive.start());
      start.disabled=!world||!drive;
      start.className='begin-practice';
      panel.append(start,el('p',world?'Flying start · W A S D or arrows. Automatic gears. C changes camera. Esc pauses. F2004 body with AL26 handling.':'Driving requires WebGL.'));
      if(state.last)panel.append(el('p',state.last));
      for(const v of app.world.cameras){
        const b=button(v.label,()=>{app.place.pose(v);app.closePanel();app.returnFocus();});
        b.disabled=!world;panel.append(b);
      }
      panel.append(el('h3','Car setup'));
      for(const [id,label,min,max] of [['frontPsi','Front tyres · psi',17,23],['rearPsi','Rear tyres · psi',16,22],['bias','Front brake bias · %',50,62]]){
        const input=el('input',null,{type:'range',min,max,step:'.5'});
        input.value=state.tune[id];
        const reading=el('output',input.value);
        input.oninput=()=>{reading.textContent=input.value;state.tune[id]=input.valueAsNumber;};
        panel.append(field(label,input),reading);
      }
    }
  };
}
