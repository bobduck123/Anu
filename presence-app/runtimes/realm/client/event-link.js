import {publicLayout,venueLayoutCommands} from '../integrations/gigos/layout.js';
import {el,button,group} from './ui.js';
import {availableSurfaces,privatePhotoDisplay} from '../integrations/gigos/photos-venue.js';
export function eventLink(app,eventPort=4399){
  const origin='http://127.0.0.1:'+eventPort;
  let desk, revision, channel;
  const photos=privatePhotoDisplay(app,()=>desk&&!desk.closed);
  window.addEventListener('pagehide',()=>photos.clear());
  window.addEventListener('message',event=>{
    if(event.origin!==origin||!desk||event.source!==desk||app.world?.capability!=='gigos.venue'||!app.permissions.edit)return;
    if(event.data?.type==='gigos.ready'){
      revision=app.revision;desk.postMessage({type:'presence.layout',layout:publicLayout(app.world)},origin);
      photos.clear();channel=crypto.randomUUID();
      if(app.world.visibility==='private')desk.postMessage({type:'presence.photo.surfaces',channel,surfaces:availableSurfaces(app.world)},origin);
    }
    if(event.data?.type?.startsWith('gigos.photo.') && channel && event.data.channel===channel)void photos.handle(event.data);
    if(event.data?.type==='gigos.layout'){
      try{
        const changes=venueLayoutCommands(app.world,event.data.layout);
        if(app.revision!==revision){app.notice('The ballroom changed. Reopen the event desk to compare the current layout.');return;}
        if(!changes.length){app.notice('Furniture positions already match.');return;}
        if(changes.length>64){app.notice('The event layout exceeds the atomic edit limit.');return;}
        const panel=document.getElementById('panel');app.show('options');panel.replaceChildren(el('h2','Apply event positions?'),el('p',changes.length+' placement edits from the private event will be visible in the shared ballroom.'),group(button('Apply',()=>app.commit(changes,revision,'Event positions saved.')),button('Cancel',()=>app.closePanel())));
      }catch(e){app.notice(e.message);}
    }
  });
  return ()=>{photos.clear();channel=null;desk=window.open(origin+'/presence-event','presence-local-event');if(!desk)app.notice('Allow the event desk to open in a second window.');};
}
