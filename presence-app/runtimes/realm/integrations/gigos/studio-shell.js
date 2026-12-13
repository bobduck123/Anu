import {bindWalkthrough} from '../../client/walkthrough.js';
import {api,button,el} from '../../client/ui.js';
import {publicLayout,applyToPrivateDesign} from './layout.js';

let connections=false;
export async function sharedSetting(){
  connections=(await api('/api/session',{})).connections;
  const data=await api('/api/worlds/doltone');
  if(data.world.id!=='doltone'||data.world.visibility!=='public')throw Error('Venue unavailable');
  return publicLayout(data.world);
}

export function startDesign(initial,layout,params){
  if(!layout||params.has('share')||params.has('design')||initial.presetId!=='wedding')return initial;
  return applyToPrivateDesign(initial,layout).design;
}

function requestButton(container){
  const open=button('Request a walkthrough',()=>{});
  open.id='walkthrough';open.setAttribute('aria-haspopup','dialog');
  container.append(open);
  bindWalkthrough({closePanel(){}});
}

function returnToRoom(id='doltone'){
  location.assign('/?lot='+encodeURIComponent(id));
}

export function mountStudio({ctx,store,saveDesign,openPanel,modeNav}){
  const loading=el('div','Setting the tables…',{role:'status',class:'venue-loading'});
  document.body.append(loading);
  const ready=()=>{document.body.dataset.stage='ready';loading.remove();};
  if(ctx.viewer.firstFrame)ready();
  else ctx.viewer.addEventListener('firstframe',ready,{once:true});
  const disclosure=document.querySelector('.exp-disclosure');
  document.querySelector('.exp-top').append(disclosure);
  const brand=document.querySelector('.wordmark');
  brand.querySelector('.wm-name').textContent='Presence';
  brand.querySelector('.wm-sub').textContent='Hyde Park Ballroom';
  const travel=id=>{
    const depart=()=>returnToRoom(id);
    if(!store.dirty||store.readOnly)return depart();
    const dialog=el('dialog',null,{class:'leave-studio','aria-labelledby':'leave-title'});
    const cancel=button('Keep editing',()=>dialog.close());
    dialog.append(el('h2','Leave this event?',{id:'leave-title'}),el('p','Your latest changes are only in this tab.'));
    if(ctx.server&&ctx.user?.role==='client')dialog.append(button('Save and return',async()=>{
      dialog.close();
      if(await saveDesign(ctx))depart();
    }));
    dialog.append(button('Leave without saving',depart),cancel);
    document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();cancel.focus();
  };
  const shared=button('Shared room',()=>travel('doltone'));
  shared.className='mode-tab shared-return';modeNav.prepend(shared);
  if(connections)addPlaces(document.querySelector('.mast-right'),travel);
  requestButton(document.querySelector('.exp-tools'));
  const pane=new URLSearchParams(location.search).get('panel');
  if(ctx.appMode==='design'&&['lighting','materials','photos','timeline','seating','versions','studio','catalogue','presets','collections','list'].includes(pane))openPanel(pane);
  const roles=document.querySelector('.role-select');
  roles.addEventListener('change',()=>sessionStorage.removeItem('presence-event-id'));
  const reopen=()=>{
    if(!store.saved.id||store.readOnly||store.dirty||ctx.user?.role!=='client')return;
    // Keep the pointer in this tab only. GigOS checks access on every design read.
    sessionStorage.setItem('presence-event-id',store.saved.id);
  };
  store.addEventListener('change',reopen);
  window.addEventListener('pagehide',reopen);
  document.querySelector('.stage canvas')?.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    const notice=el('dialog',null,{'aria-labelledby':'lost-heading',class:'leave-studio'});
    notice.append(el('h2','3D interrupted',{id:'lost-heading'}),el('p','Save your event before leaving. The floor plan and viewing request are still available.'));
    if(store.dirty&&!store.readOnly&&ctx.user?.role==='client')notice.append(button('Save changes',async()=>{if(await saveDesign(ctx))notice.close();}));
    notice.append(button('Open floor plan',()=>location.assign('./fallback.html')),button('Stay here',()=>notice.close()));
    document.body.append(notice);notice.showModal();
  },{once:true});
}

export async function mountPlan(){
  const nav=el('nav',null,{'aria-label':'Presence',class:'plan-actions'});
  nav.append(button('Shared room',()=>returnToRoom()));
  document.body.prepend(nav);
  try{
    const session=await api('/api/session',{});
    requestButton(nav);
    if(session.connections)addPlaces(nav,returnToRoom);
  }
  catch{nav.append(el('span','Viewing requests are offline.'));}
}

function addPlaces(container,returnToShared){
  const open=button('Places',async()=>{
    const {showPlaces}=await import('/ballroom/doors.js');
    await showPlaces({returnToShared});
  });
  open.className='studio-places';
  open.setAttribute('aria-haspopup','dialog');
  container.prepend(open);
}
