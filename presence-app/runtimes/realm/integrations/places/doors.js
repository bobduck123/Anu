// Served only when the operator explicitly starts the hidden connections preview.
// Opening a room keeps the underlying renderer, camera and event document mounted.
export async function showPlaces({app,returnToShared}){
  if(document.querySelector('dialog[open]'))return;
  const trigger=document.activeElement;
  app?.place?.keys.clear();
  const dialog=document.createElement('dialog');
  dialog.className='presence-network';
  dialog.setAttribute('aria-label','Presence places');
  const host=document.createElement('div');
  const shadow=host.attachShadow({mode:'open'});
  const root=document.createElement('div');
  const css=document.createElement('link');
  css.rel='stylesheet';css.href='/ballroom/places.css';
  const ready=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject;});
  shadow.append(css,root);dialog.append(host);
  const status=document.createElement('p');
  status.textContent='Opening places…';status.setAttribute('role','status');dialog.append(status);
  document.body.append(dialog);dialog.showModal();
  const previous=location.href;
  let cleanup,closing=false;
  history.pushState(null,'',previous);
  function leave(viaBack=false){
    if(closing)return;
    closing=true;
    window.removeEventListener('popstate',back);
    cleanup?.();dialog.close();dialog.remove();
    if(!viaBack)history.back();
    trigger?.focus({preventScroll:true});
  }
  const back=()=>leave(true);
  window.addEventListener('popstate',back);
  dialog.oncancel=e=>{e.preventDefault();leave();};
  try{
    const load=async path=>{
      const response=await fetch(path,{cache:'no-store'});
      if(!response.ok)throw Error('Directory unavailable');
      return response.json();
    };
    const [module,directory,venue]=await Promise.all([import('/ballroom/places.js'),load('/api/worlds'),load('/api/worlds/doltone'),ready]);
    if(closing)return;
    const lots=directory.worlds.filter(l=>l.visibility==='public');
    if(venue.world.visibility!=='public'||!lots.some(l=>l.id===venue.world.id))throw Error('Room unavailable');
    status.remove();
    const travel=id=>{
      if(!lots.some(l=>l.id===id))return;
      // Resolve through the authenticated lot chooser again after travel.
      window.addEventListener('popstate',()=>{
        if(app){
          if(app.world.id===id){app.closePanel();app.returnFocus();}
          else void app.openLot(id);
        }else returnToShared(id);
      },{once:true});
      leave();
    };
    cleanup=module.mount(root,{rooms,lots,venue:venue.world,travel,leave:()=>leave(),active:app?.world.id});
  }catch{
    if(closing)return;
    status.textContent='The directory is offline. Your place is unchanged.';
    const button=document.createElement('button');button.textContent='Return to the ballroom';
    button.onclick=()=>leave();dialog.append(button);button.focus();
  }
}
