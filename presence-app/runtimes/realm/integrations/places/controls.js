import {garage} from './garage.js';
import {kitchen} from './kitchen.js';
import {button,el,field} from '../../client/ui.js';
import {defaultFavourites,jacketURL} from './records.js';

export function destination(app,visits){
  const id=app.world.id;
  const state=visits[id]??={};
  if(id==='pantry-kitchen')return kitchen(app,state);
  if(id==='apex-garage')return garage(app,state);
  if(id==='signal-room')return recordPlayer(app,state);
}

function recordPlayer(app,state){
  state.index??=0;
  let audio;
  function stop(){
    state.playing=false;
    if(audio)void audio.close();
    audio=null;
  }
  // A locally synthesised listening test. No track fetches or artist audio.
  function play(){
    stop();
    audio=new AudioContext();
    const loop=audio.createBuffer(1,8*audio.sampleRate,audio.sampleRate);
    const data=loop.getChannelData(0);
    const roots=[[48,45,41,43],[41,43,45,40],[45,48,43,41]][state.index];
    function note(start,midi,gain,decay){
      const freq=440*2**((midi-69)/12);
      const phase=2*Math.PI*freq;
      for(let i=0;i<audio.sampleRate*2;i++){
        const t=i/audio.sampleRate;
        const a=Math.min(1,t*90,(2-t)*14)*Math.exp(-decay*t);
        data[(Math.floor(start*audio.sampleRate)+i)%data.length]+=gain*a*(Math.sin(phase*t)+.18*Math.sin(phase*t*2.01));
      }
    }
    roots.forEach((key,i)=>{
      note(i*2,key-12,.18,2);
      [0,7,14,19].forEach((step,j)=>note(i*2+j*.25,key+step,.09,3.4));
      note(i*2+1.5,key+12,.06,5);
    });
    const node=audio.createBufferSource();node.buffer=loop;node.loop=true;
    node.connect(audio.destination);node.start();state.playing=true;
  }
  return {label:'Records',stop,
    mount:async place=>(await import('./listening.js')).listening({...place,invalidate:()=>place.invalidate()},state),
    render(panel){
      const record=defaultFavourites[state.index];
      panel.append(el('h2','Record shelf'),el('img',null,{src:jacketURL(record).replace('.webp','-inspect.webp'),alt:record.title+' jacket',width:'144',height:'144'}),
        el('p',record.artist+' · '+record.edition));
      const toggle=button(state.playing?'Pause study':'Play study',()=>{
        try{if(state.playing)stop();else play();}
        catch{stop();app.notice('Audio unavailable on this device.');}
        toggle.textContent=state.playing?'Pause study':'Play study';
      });
      panel.append(toggle,el('p','Each sleeve cues an original synthesised study for this preview.'));
      for(const [i,r] of defaultFavourites.entries()){
        const pick=button(r.title,()=>{
          const resume=state.playing;stop();state.index=i;
          if(resume)play();
          app.renderPanel();panel.querySelector('[aria-pressed=true]').focus();
        });
        pick.setAttribute('aria-pressed',String(state.index===i));panel.append(pick);
      }
      const note=el('textarea',null,{maxlength:'240',rows:'2',placeholder:'A sound to remember…'});
      note.value=state[record.id]??'';note.oninput=()=>{state[record.id]=note.value;};
      panel.append(field('Listening note · this visit only',note));
      if(app.selected==='desk')queueMicrotask(()=>note.focus());
    }
  };
}
