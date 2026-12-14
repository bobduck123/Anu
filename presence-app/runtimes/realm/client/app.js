import {venuePlan} from './venue-plan.js';
import {bindWalkthrough} from './walkthrough.js';
import {Place,profiles} from './scene.js';
import {byId,el,button,field,select,api as localApi,group} from './ui.js';
import {renderEditor} from './editor.js';
import {SpatialVoice} from './voice.js';
import {eventLink} from './event-link.js';
import {moveSet,snapChanged} from './build-mode.js';
import {lightControls} from './light-controls.js';
import {available as canArrange,openArranger,selectedTable,moveTable,renderArranger} from '../integrations/gigos/arranger.js';

const panel=byId('panel'), action=byId('action'), feed=byId('feedback');
const fallback=byId('fallback');
const visits=Object.create(null);
const planDescription=byId('recovery').nextElementSibling;
const originalPlan=[planDescription.textContent,byId('schematic').alt];
const params=new URLSearchParams(location.search);
const hosted=typeof REALM_VISITOR_PREVIEW!=='undefined' && REALM_VISITOR_PREVIEW;
let api=localApi,visitor;
const app={
  grid:.25, selected:null, activePanel:null, peers:[], revision:0, epoch:0,
  notice(message){feed.textContent=message;clearTimeout(this.messageTimer);this.messageTimer=setTimeout(()=>feed.textContent='',4300);},
  api(action,data){return api('/api/worlds/'+encodeURIComponent(this.world.id)+'/'+action,data);},
  async commit(operations,revision,message){
    if(this.busy)return;this.busy=true;
    const request={requestId:crypto.randomUUID(),expectedRevision:revision,operations};const path='/api/worlds/'+encodeURIComponent(this.world.id)+'/commands';
    try{
      let data;try{data=await api(path,request);}catch(error){if(!(error instanceof TypeError))throw error;data=await api(path,request);}
      if(this.world.id!==data.world.id)return;
      this.sync(data);this.renderPanel();this.notice(message);return true;
    }catch(error){this.notice(error.message);if(error.code==='VERSION_CONFLICT')this.renderPanel();return false;}finally{this.busy=false;}
  },
  sync({world,revision}){
    if(!this.place||world.id!==this.world.id||revision<=this.revision)return;
    this.world=world;this.revision=revision;this.place.apply(world);this.updateAction();this.updateStatus();
    if(this.activePanel==='arrange'){
      const label=panel.querySelector('[data-arranger-revision]');if(label)label.textContent='Private design · Revision '+revision;
      if(this.selected&&!selectedTable(world,this.selected))this.select(null);
    }
  },
  updateStatus(){
    const count=1+this.peers.length;
    byId('presence').textContent=this.connected?(count===1?'Here alone':count+' people here')+(this.permissions?.edit?' · Designer':' · Visitor'):'Reconnecting…';
  },
  select(id){
    if(this.activePanel==='arrange')id=selectedTable(this.world,id)?.id??(id?this.selected:null);
    this.selected=id||null;this.updateAction();if(this.activePanel==='build'||this.activePanel==='arrange')this.renderPanel();
  },
  entity(){return this.world?.entities.find(e=>e.id===this.selected);},
  updateAction(){
    if(!this.place||this.activePanel==='arrange'){action.hidden=true;return;}
    const e=this.entity();const verbs={switch:'Lighting',door:e?.active?'Close':'Open',seat:this.place?.seated?'Stand':'Sit',portal:'Enter',media:this.audio&&!this.audio.paused?'Pause':'Play',art:'View',inventory:'Look inside'};
    const verb=verbs[e?.behavior]??(this.permissions?.edit&&e?.editable?'Edit':null);
    action.hidden=!verb;action.textContent=verb&&e?verb+' · '+e.label:'';
  },
  act(){
    if(this.activePanel==='arrange')return;
    const e=this.entity();if(!e)return;
    if(this.room&&e.behavior==='inventory'){this.show('room');return;}
    switch(e.behavior){
      case 'seat':{
        if(this.place.seated){this.place.pose(this.beforeSeat);this.place.seated=false;}
        else{
          const eye=this.place.eye;this.beforeSeat={position:eye.toArray(),target:[eye.x-Math.sin(this.place.yaw),eye.y,eye.z-Math.cos(this.place.yaw)]};
          const [x,y,z]=e.position;this.place.pose({position:[x,y+1.16,z],target:[x+Math.sin(e.rotation)*2,y+1.12,z+Math.cos(e.rotation)*2]});this.place.seated=true;
        }
        this.closePanel();this.updateAction();break;
      }
      case 'portal':{const lot=this.lots.find(l=>l.id===e.targetLot);if(lot)this.openLot(lot.id);else this.notice('This destination is unavailable.');break;}
      case 'media':this.play(e);break;
      case 'door':if(this.permissions.edit)void this.commit([{type:'interact',id:e.id}],this.revision,e.active?'Door closed.':'Door opened.');else this.notice('A designer controls this shared door.');break;
      case 'switch':this.show('lighting');break;
      case 'inventory':case 'art':this.show('inspect');break;
      default:if(this.permissions.edit)this.show('build');
    }
  },
  async play(entity){
    const recording=this.world.media?.find(m=>m.entityId===entity.id);
    if(!recording||!/^\/assets\/[a-z0-9_-]+\.(mp3|ogg|wav)$/.test(recording.src)){this.notice('No recording is attached to this object.');return;}
    if(!this.audio||this.audio.dataset.recording!==recording.src){
      this.audio?.pause();this.audio=new Audio(recording.src);this.audio.dataset.recording=recording.src;this.audio.onended=()=>this.updateAction();
    }
    try{if(this.audio.paused)await this.audio.play();else this.audio.pause();this.updateAction();this.notice((this.audio.paused?'Paused · ':'Playing · ')+recording.title);}
    catch(err){this.notice('Audio could not start. '+err.message);}
  },
  closePanel(){this.activePanel=null;panel.hidden=true;panel.replaceChildren();this.updateAction();for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-expanded','false');},
  returnFocus(){(this.place?.canvas??byId('plan-title')).focus({preventScroll:true});},
  show(id){this.activePanel=id;this.placement=null;this.updateAction();for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-expanded',String(b.id===id));this.renderPanel();panel.querySelector('button:enabled,select:enabled,input:enabled')?.focus({preventScroll:true});},
  beginPlacement(action){this.closePanel();this.placement=action;this.notice('Select a position on the floor. Escape cancels.');},
  renderPanel(){
    if(!this.activePanel)return;panel.hidden=false;panel.dataset.panel=this.activePanel;panel.replaceChildren();
    const w=this.world,close=button('Close',()=>{this.closePanel();this.returnFocus();});
    if(this.activePanel==='room'&&this.room){
      this.room.render(panel);panel.append(close);return;
    }
    if(!this.place){
      panel.append(el('h2',({views:'Views',lots:'Places',options:'Experience settings'})[this.activePanel]??'Floor plan'));
      if(this.activePanel==='views'){
        panel.append(el('p',this.room?'Camera views need 3D. Room controls are still available.':'Camera views need 3D. The plan shows the long axis from the entrance to the stage.'));
        for(const v of w?.cameras??[]){const choice=button(v.label,()=>{});choice.disabled=true;panel.append(choice);}
      }else if(this.activePanel==='lots'){
        for(const lot of this.lots){const choice=button(lot.title,()=>this.openLot(lot.id));choice.disabled=lot.id===w?.id;panel.append(choice);}
      }else panel.append(el('p','You can zoom the floor plan in your browser. Retry 3D to use camera and lighting controls.'));
      panel.append(close);return;
    }
    if(this.activePanel==='arrange'&&this.permissions.edit)renderArranger(this,panel);
    if(this.activePanel==='build'&&this.permissions.edit)renderEditor(this,panel);
    if(this.activePanel==='build'&&!this.permissions.edit&&this.permissions.designLot){
      panel.append(el('h2','Event design'),el('p','Furniture and lighting edits are private until a designer approves a revision.'),button('Enter private design',()=>this.openLot(this.permissions.designLot)));
    }
    if(this.activePanel==='build'&&this.approval){
      panel.append(el('h3','Public walkthrough'),button('Approve this configuration…',()=>this.approve('approve')));
      if(this.approval.canRevert)panel.append(button('Restore previous walkthrough…',()=>this.approve('revert')));
    }
    if(this.activePanel==='lots'){
      panel.append(el('h2','Places'));
      for(const lot of this.lots){const b=button(lot.title,()=>this.openLot(lot.id));b.disabled=lot.id===w.id;panel.append(b);}
    }
    if(this.activePanel==='views'){
      panel.append(el('h2','Views'));
      const {x,z}=this.place.eye;
      const distance=e=>Math.hypot(e.position[0]-x,e.position[2]-z);
      const nearest=w.entities.filter(e=>e.behavior==='seat').sort((a,b)=>distance(a)-distance(b))[0];
      if(nearest)panel.append(button(this.place.seated?'Return to standing':'Take the nearest seat',()=>{
        this.select(nearest.id);this.act();this.returnFocus();
      }));
      for(const v of [{id:'entry',label:'At the door',...w.spawn},...(w.cameras??[])]){
        panel.append(button(v.label,()=>{this.place.seated=false;this.place.pose(v);this.closePanel();this.place.canvas.focus();}));
      }
      if(w.capability==='gigos.venue'&&w.footprint?.length)panel.append(venuePlan(w,this.place.eye));
      const interactive=w.entities.filter(e=>e.behavior!=='none');
      const totals=new Map(),counts=new Map();
      for(const e of interactive)totals.set(e.label,(totals.get(e.label)??0)+1);
      const choices=interactive.map(e=>{
        const n=(counts.get(e.label)??0)+1;counts.set(e.label,n);
        return [e.id,totals.get(e.label)>1?e.label+' '+n:e.label];
      });
      panel.append(field('Objects in this place',select([['','Choose an object'],...choices],this.selected,id=>{this.select(id);this.closePanel();action.focus();})));
    }
    if(this.activePanel==='lighting'){
      const entity=this.entity(),rev=this.revision,can=this.permissions.edit;
      panel.append(el('h2',entity?.label??'Lighting'));
      if(!can)panel.append(el('p','A designer can change lighting for everyone here.'));
      if(entity?.behavior==='switch'&&can)panel.append(button(entity.active?'Turn fixture off':'Turn fixture on',()=>this.commit([{type:'interact',id:entity.id}],rev,'Fixture updated.')));
      if(entity?.behavior==='switch'&&can)panel.append(lightControls(entity,light=>this.commit([{type:'lighting',id:entity.id,light}],rev,'Fixture settings saved.')));
      const preset=select(['day','dusk','night'],w.environment.preset,v=>this.commit([{type:'environment',patch:{preset:v}}],rev,'Lighting changed.'));preset.disabled=!can;panel.append(field('Time of day',preset));
      for(const [key,label,max] of [['intensity','Environment',2],['fixture','Fixture output',2],['diffusion','Diffusion',1]]){
        const control=el('input',null,{type:'range',min:'0',max,step:'.05'});control.value=w.environment[key];control.disabled=!can;
        control.onchange=()=>this.commit([{type:'environment',patch:{[key]:Number(control.value)}}],rev,'Lighting changed.');
        panel.append(field(label,control));
      }
    }
    if(this.activePanel==='inspect'){
      const e=this.entity();panel.append(el('h2',e?.label??'Object'));
      const info=w.interpretation?.[e?.id];if(info)panel.append(el('p',info));
      const contents=w.inventory?.[e?.id];if(contents)for(const entry of contents)panel.append(el('p',entry));
      if(e?.behavior==='inventory'&&this.permissions.edit)panel.append(button(e.active?'Close cabinet':'Open cabinet',()=>this.commit([{type:'interact',id:e.id}],this.revision,'Cabinet updated.')));
    }
    if(this.activePanel==='options'){
      panel.append(el('h2','Experience settings'),el('p',matchMedia('(pointer:coarse)').matches?'Hold an arrow to walk or step sideways. Drag to look around. Tap an object to see its action.':'Walk with W A S D or the arrows. Drag to look. Select an object and use its action, or press E.'));
      panel.append(field('Rendering',select(Object.entries({performance:'Performance',standard:'Standard',high:'High fidelity',preview:'Architectural preview'}),this.profile,p=>{
        const url=new URL(location.href);url.searchParams.set('profile',p);location.assign(url);
      })));
      panel.append(group(button(this.place.third?'First person':'Third person',()=>{this.place.toggleThird();this.renderPanel();}),button('Lighting',()=>this.show('lighting'))));
      if(!hosted&&navigator.mediaDevices?.getUserMedia)panel.append(button(this.voice.stream?'Leave spatial voice':'Join spatial voice',async()=>{
        try{if(this.voice.stream)await this.voice.stop();else await this.voice.enable();this.renderPanel();}catch(e){this.notice(e.message);}
      }));
      for(const p of this.peers.filter(p=>p.voice))panel.append(button((this.voice.blocked.has(p.id)?'Unmute ':'Mute ')+p.name,()=>{this.voice.mute(p.id);this.renderPanel();}));
      if(w.capability==='gigos.venue'){
        if(this.permissions.edit)panel.append(button('Open GigOS event desk',this.openEventDesk));
        else if(this.permissions.designLot)panel.append(button('Enter private design',()=>this.openLot(this.permissions.designLot)));
        panel.append(el('p','Hyde Park is a provisional spatial model. The park planting, flower selection and season are illustrative.'));
      }
      if(this.authority==='anu'&&!this.permissions.edit){
        const token=el('input',null,{type:'password',autocomplete:'off'});
        panel.append(field('ANU access token',token),button('Connect ANU account',async()=>{
          const value=token.value.trim();token.value='';
          try{await api('/api/session',{}, {headers:{Authorization:'Bearer '+value}});location.reload();}
          catch(err){this.notice(err.message);}
        }));
      }
    }
    panel.append(close);
  },
  async approve(action){
    const description=action==='approve'?'Make this private layout visible in the local public walkthrough?':'Restore the previous approved local walkthrough?';
    if(!this.approval||!confirm(description))return;
    try{
      const result=await this.api('promote',{requestId:crypto.randomUUID(),expectedRevision:this.revision,expectedPublicRevision:this.approval.publicRevision,action});
      this.approval.publicRevision=result.publicRevision;this.approval.canRevert=result.canRevert;this.renderPanel();this.notice('Local walkthrough revision '+result.publicRevision+' is available.');
    }catch(err){this.notice(err.message);const fresh=await api('/api/worlds/'+encodeURIComponent(this.world.id));this.approval=fresh.approval;this.renderPanel();}
  },
  subscribe(id,epoch,place){
    if(hosted)return visitor.subscribe(this,id,place);
    // A failed EventSource may stop reconnecting. Own a single retry
    // schedule per active visit and never replay an edit or resume voice.
    let source,timer,closed=false,delay=1200;
    const cancel=new AbortController();
    const active=()=>!closed&&epoch===this.epoch;
    const close=()=>{
      closed=true;clearTimeout(timer);source?.close();cancel.abort();
    };
    const schedule=()=>{
      if(!active())return;
      clearTimeout(timer);
      timer=setTimeout(check,delay);
      delay=Math.min(4000,delay*2);
    };
    const check=async()=>{
      try{
        const signal=AbortSignal.any([cancel.signal,AbortSignal.timeout(4000)]);
        const data=await api('/api/worlds/'+encodeURIComponent(id),undefined,{signal,cache:'no-store'});
        if(!active())return;
        if(data.actor.id!==this.actor.id||data.permissions.edit!==this.permissions.edit||
           data.permissions.designLot!==this.permissions.designLot){
          this.recover(id,epoch,true);return;
        }
        connect();
      }catch(error){
        if(!active())return;
        if([401,403,404].includes(error.status)){this.recover(id,epoch,true);return;}
        schedule();
      }
    };
    const connect=()=>{
      const stream=new EventSource('/api/worlds/'+encodeURIComponent(id)+'/events');
      source=stream;
      const current=()=>active()&&source===stream;
      const lost=()=>{
        if(!current())return;
        stream.close();source=null;this.connected=false;this.peers=[];
        place.setPeers([],this.actor.id);void this.voice.stop(false);this.updateStatus();
        schedule();
      };
      timer=setTimeout(lost,8000);
      stream.onerror=lost;
      stream.onopen=()=>{
        if(!current())return;
        clearTimeout(timer);delay=1200;this.connected=true;place.positionDirty=true;this.updateStatus();
      };
      stream.addEventListener('world',event=>{if(current())this.sync(JSON.parse(event.data));});
      stream.addEventListener('peers',event=>{
        if(!current())return;
        this.peers=JSON.parse(event.data).peers;place.setPeers(this.peers,this.actor.id);
        this.voice.update(this.peers);this.updateStatus();
      });
      stream.addEventListener('signal',event=>{
        if(current())void this.voice.receive(JSON.parse(event.data)).catch(()=>this.notice('Voice connection interrupted.'));
      });
    };
    connect();return {close};
  },
  recover(id,epoch,readFailed=false){
    if(epoch!==this.epoch)return;
    ++this.epoch;
    this.stream?.close();this.connected=false;void this.voice?.stop(false);this.audio?.pause();
    this.place?.destroy();this.place=null;this.closePanel();byId('samples').textContent='';
    for(const name of ['build','arrange','touch'])byId(name).hidden=true;
    this.room?.stop?.();
    if(readFailed){byId('walkthrough').hidden=byId('room').hidden=true;this.room=null;}
    byId('presence').textContent=readFailed?'Place unavailable':'Floor plan view';
    byId('plan-title').textContent=readFailed?'Connection interrupted':this.room?this.world.title+' · floor plan':'Ballroom floor plan';
    planDescription.textContent=this.room?'Use '+this.room.label+' to explore the room or Places to travel.':originalPlan[0];
    byId('schematic').alt=this.room?this.world.title+' with '+this.world.entities.filter(e=>e.behavior!=='none').map(e=>e.label).join(', '):originalPlan[1];
    for(const item of [byId('plan'),byId('schematic'),byId('recovery').nextElementSibling])item.hidden=readFailed;
    byId('retry').textContent=readFailed?'Reconnect':'Retry 3D';
    byId('plan').href=hosted?'/realm/'+id+'.svg':'/api/worlds/'+encodeURIComponent(id)+'/fallback.svg';
    if(!readFailed){
      const schematic=byId('schematic');
      schematic.onerror=()=>{schematic.hidden=true;byId('plan').hidden=true;byId('recovery').textContent='The plan is unavailable. Check your connection and try again.';};
      schematic.src=byId('plan').href;
    }
    byId('recovery').textContent=readFailed?'Check your connection and try again.':'The 3D view couldn’t open. Explore the plan here or try again.';
    byId('retry').disabled=false;
    byId('retry').onclick=()=>this.openLot(id);
    fallback.hidden=false;
    if(!document.querySelector('dialog[open]'))this.returnFocus();
  },
  async openLot(id){
    this.room?.stop?.();this.room=null;byId('room').hidden=true;
    const epoch=++this.epoch;this.stream?.close();await this.voice?.stop(false);if(epoch!==this.epoch)return;this.place?.destroy();this.place=null;this.audio?.pause();this.audio=null;
    byId('event-modes').hidden=true;
    byId('walkthrough').hidden=true;
    byId('retry').disabled=true;byId('recovery').textContent='Trying the 3D view…';
    byId('build').hidden=byId('arrange').hidden=true;
    this.connected=false;this.peers=[];this.selected=null;this.arrangeName='';this.savedTable=null;byId('samples').textContent='';this.placement=null;this.closePanel();action.hidden=true;
    let readFailed=true;
    try{
      const data=await api('/api/worlds/'+encodeURIComponent(id));if(epoch!==this.epoch)return;
      readFailed=false;
      byId('walkthrough').hidden=!data.walkthrough;
      byId('event-modes').hidden=!this.eventStudio||id!=='doltone';
      Object.assign(this,{world:data.world,revision:data.revision,permissions:data.permissions,approval:data.approval??null});
      this.room=this.destination?.(this,visits);
      if(this.room){byId('room').textContent=this.room.label;byId('room').hidden=false;}
      const url=new URL(location.href);url.searchParams.set('lot',id);history.replaceState(null,'',url);
      byId('title').textContent=this.world.title;document.title=this.world.title+' · Presence';
      byId('provenance').textContent=this.world.capability==='gigos.venue'?'Provisional venue model':'';
      this.voice=new SpatialVoice(this.actor.id,(type,d)=>this.api(type,d),m=>this.notice(m));
      const place=new Place(byId('scene'),this.world,this.profile,{
        room:this.room,avatarId:this.actor.id,overlay:params.get('overlay'),baking:params.has('capture')&&params.has('bake'),measure:params.has('capture')?name=>performance.mark(name):undefined,
        progress:text=>{if(this.epoch===epoch)byId('samples').textContent=text;},
        notice:m=>this.notice(m),select:id=>this.select(id),act:()=>this.act(),
        isEditing:()=>this.permissions.edit&&['build','arrange'].includes(this.activePanel),revision:()=>this.revision,
        dragEntity:entity=>this.activePanel==='arrange'?selectedTable(this.world,entity?.id):entity,
        drop:({entity,target,revision})=>this.activePanel==='arrange'?moveTable(this,entity,target,revision):this.commit(moveSet(this.world,entity,snapChanged(target,entity.position,this.grid),this.followGroup),revision,'Position saved.'),
        placeAt:point=>{if(!this.placement||!point)return false;const fn=this.placement;this.placement=null;void fn(point);return true;},
        pose:(position,yaw)=>{if(hosted)return this.stream?.pose?.(position,yaw);this.voice.pose(position,yaw);if(this.connected)void this.api('pose',{position,yaw}).catch(()=>{});}
      });
      this.place=place;
      place.listen(place.canvas,'webglcontextlost',event=>{
        event.preventDefault();this.recover(id,epoch);
      });
      await place.initialize();if(epoch!==this.epoch)return;
      fallback.hidden=true;byId('touch').hidden=false;this.closePanel();
      // Do not expose an editor that initialization can immediately close.
      byId('build').hidden=!(data.permissions.edit||data.permissions.designLot);
      byId('arrange').hidden=!canArrange(this.world,this.permissions);
      this.stream=this.subscribe(id,epoch,place);
      if(!document.querySelector('dialog[open]'))place.canvas.focus();
      this.updateStatus();
    }catch(error){if(params.has('capture'))console.warn('Room load failed',error);this.recover(id,epoch,readFailed);}
  }
};
for(const id of ['views','lots','room','options','build'])byId(id).onclick=()=>{if(!app.world)return;if(app.activePanel===id)app.closePanel();else app.show(id);};
byId('arrange').onclick=()=>{if(app.activePanel==='arrange')app.closePanel();else void openArranger(app);};
bindWalkthrough(app);
action.onclick=()=>app.act();
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){app.placement=null;app.closePanel();app.returnFocus();}});
for(const b of document.querySelectorAll('[data-walk]')){
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);app.place?.keys.add(b.dataset.walk);};
  b.onlostpointercapture=()=>app.place?.keys.delete(b.dataset.walk);
  // Enter, Space and assistive activation produce a click without a pointer.
  // Give a single press a short movement step and never repeat pointer taps.
  let step;
  b.onclick=e=>{
    const place=app.place;
    if(e.detail!==0||!place)return;
    clearTimeout(step);
    place.keys.add(b.dataset.walk);
    step=setTimeout(()=>place.keys.delete(b.dataset.walk),180);
  };
  b.onblur=()=>{clearTimeout(step);app.place?.keys.delete(b.dataset.walk);};
}
window.addEventListener('pagehide',()=>{app.room?.stop?.();app.stream?.close();app.voice?.stop(false);app.place?.destroy();});
window.addEventListener('pageshow',e=>{if(e.persisted&&app.world&&fallback.hidden)void app.openLot(app.world.id);});
async function boot(){
  if(hosted){visitor=await import('./hosted.js');api=visitor.api;}
  const invite=new URLSearchParams(location.hash.slice(1)).get('invite');
  if(invite)history.replaceState(null,'',location.pathname+location.search);
  const session=await api('/api/session',invite?{invite}:{});
  app.eventStudio=session.eventStudio;
  if(session.connections){
    app.destination=(await import('../integrations/places/controls.js')).destination;
  }
  if(app.eventStudio){
    const saved=sessionStorage.getItem('presence-event-id');
    if(saved&&/^[a-zA-Z0-9_-]{1,100}$/.test(saved)){
      const link=el('a','Resume event',{href:'/ballroom/?view=design&design='+encodeURIComponent(saved)});
      byId('event-modes').append(link);
    }
  }
  app.actor=session.actor;app.authority=session.authority;app.openEventDesk=hosted?null:eventLink(app,session.eventPort);app.lots=(await api('/api/worlds')).worlds;
  app.profile=Object.hasOwn(profiles,params.get('profile'))?params.get('profile'):(matchMedia('(pointer:coarse)').matches?'performance':'standard');
  if(!app.lots.length)throw Error('There are no accessible lots in this realm.');
  await app.openLot(app.lots.find(l=>l.id===params.get('lot'))?.id??app.lots[0].id);
}
if(params.has('capture'))window.realm=app;
boot().catch(err=>{byId('presence').textContent='Connection failed';app.notice(err.message);});
