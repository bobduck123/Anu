import {byId,button,el} from '../../client/ui.js';

// The track and DriveGame stay local. Only the usual pedestrian pose is
// shared with the garage. Neither the vehicle state nor the run is posted.
export function practice({app,place,world,apex,state}){
  const scene=byId('place');
  const cams=['chase','cockpit','nose','onboard'];
  const scenario={
    kind:'scenario',id:'local-practice',title:'Silverstone practice',discipline:'practice',
    circuit:'silverstone',weather:'dry',hour:15,airC:19,trackC:29,laps:1,
    you:{number:1,code:'YOU',color:'#da2920',compound:'MEDIUM',age:0,distance:0,lateral:0,speedKmh:0,paceS:0},
    others:[],faithful:[],approximate:[]
  };
  const frame=new Float32Array(apex.FRAME_FIELDS);
  const held=new Set();
  let track,car,game,controls,audio,hud,meters,pauseButton,viewButton,paused=false,elapsed=0;
  let cam=0,top=0,atStart=0;
  function setup(){
    track??=apex.activateCircuit(world.circuit);
    game=new apex.DriveGame(track,scenario,{
      assist:'assisted',autoGears:true,opponentPace:.93,start:'solo',setup:{...state.tune}
    });
    game.start();
    top=0;atStart=game.you.distance;
    car??=world.addCar(apex.HOUSE_LIVERY);
    car.root.visible=true;
    car.state.tyre='MEDIUM';
    world.clearMarks();
    world.rig.set(cams[cam]);world.rig.cut();
    place.invalidate();
  }
  function clear(){
    held.clear();controls?.clear();place.keys.clear();
  }
  function pause(on){
    if(!place.driving)return;
    paused=on;clear();pauseButton.textContent=on?'Resume':'Pause';
    if(on){audio?.dispose();audio=null;}
    else{enableAudio();place.canvas.focus();}
    place.invalidate();
  }
  function enableAudio(){
    if(!state.sound)return;
    try{audio=new apex.RaceAudio();audio.start();}
    catch{audio=null;app.notice('Audio unavailable');}
  }
  function leave(){
    if(!place.driving)return;
    state.last='Last run · '+Math.round(game.you.distance-atStart)+' m · '+Math.round(top)+' km/h peak';
    pause(true);controls.dispose();controls=null;game=null;
    car.root.visible=false;world.guide.mesh.visible=false;
    world.rig.set('free');
    hud.remove();scene.classList.remove('at-speed');place.driving=false;
    place.last=0;place.invalidate();
  }
  function switchCamera(){
    cam=(cam+1)%cams.length;
    world.rig.set(cams[cam]);world.rig.cut();
    viewButton.textContent='View · '+cams[cam];place.invalidate();place.canvas.focus();
  }
  function makeHUD(){
    hud=el('section',null,{class:'practice','aria-label':'Silverstone practice'});
    const bar=el('div',null,{class:'practice-bar'});
    pauseButton=button('Pause',()=>pause(!paused));
    viewButton=button('View · '+cams[cam],switchCamera);
    const sound=button(state.sound?'Mute':'Sound',()=>{
      state.sound=!state.sound;sound.textContent=state.sound?'Mute':'Sound';
      if(!state.sound){audio?.dispose();audio=null;}else if(!paused)enableAudio();
      place.canvas.focus();
    });
    bar.append(viewButton,pauseButton,sound,button('Restart',()=>{clear();setup();pause(false);}),
      button('Back to garage',()=>{leave();app.show('room');}));
    meters=el('div',null,{class:'practice-speed'});
    const pedals=el('div',null,{class:'pedals'});
    for(const [name,text] of [['left','Left'],['right','Right'],['brake','Brake'],['gas','Gas']]){
      const b=button(text,()=>{});
      b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.add(name);};
      b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>held.delete(name);
      b.onkeydown=e=>{if([' ','Enter'].includes(e.key))held.add(name);};
      b.onkeyup=b.onblur=()=>held.delete(name);
      pedals.append(b);
    }
    hud.append(bar,meters,pedals);scene.append(hud);
  }
  place.listen(window,'blur',()=>pause(true));
  place.listen(document,'visibilitychange',()=>{if(document.hidden)pause(true);});
  place.listen(window,'keydown',e=>{
    if(!place.driving||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause(!paused);}
    if(e.code==='KeyC')switchCamera();
  });
  return {
    start(){
      setup();app.closePanel();app.select(null);clear();
      place.driving=true;place.pointer=null;paused=false;
      scene.classList.add('at-speed');makeHUD();place.canvas.focus();
      controls=new apex.Controls(window,()=>place.driving&&!paused&&document.activeElement===place.canvas);
      enableAudio();
    },
    tick(dt){
      if(!place.driving)return false;
      elapsed=paused?0:dt;
      if(!paused){
        const input=controls.read(dt);
        if(held.has('gas'))input.throttle=1;
        if(held.has('brake'))input.brake=1;
        if(held.has('right')||held.has('left'))input.steer=Number(held.has('right'))-Number(held.has('left'));
        game.step(dt,input);game.drain();
      }
      return !paused;
    },
    draw(){
      // Same frame channels and racing line as Apex Experience.placeDrive.
      apex.writeFrame(game.you,frame,0);
      const s=car.state;
      s.position.fromArray(frame);s.quaternion.fromArray(frame,3);
      s.speed=frame[7];s.steer=frame[8];s.throttle=frame[9];s.brake=frame[10];
      s.rpm=frame[11];s.gear=frame[12];s.flap=frame[13];
      const slip=Math.min(1,frame[14]);
      s.slip=[slip*.6,slip*.6,slip,slip];
      const kmh=s.speed*3.6;top=Math.max(top,kmh);
      const metres=Math.round(game.you.distance-atStart);
      const lap=game.laps.length+1;
      meters.textContent=(paused?'Paused · ':'')+Math.round(kmh)+' km/h  ·  '+(s.gear||'N')+'  ·  '+metres+' m  ·  Lap '+lap;
      meters.dataset.speed=String(Math.round(kmh));meters.dataset.distance=String(metres);
      meters.dataset.steer=String(s.steer);
      meters.dataset.brake=String(s.brake);
      meters.dataset.throttle=String(s.throttle);
      car.dash({gear:s.gear,kmh,battery:game.you.car.telemetry.ersBatteryPercent,rev:Math.min(1,Math.max(0,(s.rpm-7800)/4300)),lap:'L'+lap,delta:''});
      world.guide.mesh.visible=true;
      world.guide.update(frame[15],Math.max(0,s.speed),v=>9.81*.82*(2.2+1.7*Math.min(1,v/300)**1.4));
      world.render(elapsed,car,{cameraDt:Math.max(.016,elapsed)});
      audio?.update({...s,slip,deploy:s.throttle,distance:3,pan:0,closing:0},[],world.rig.current,.45,0,!paused);
    },
    dispose:leave
  };
}
