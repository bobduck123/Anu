// Event studio uses its existing leave guard. The realm has its own lot picker.
export async function showPlaces({returnToShared}){
  if(document.querySelector('dialog[open]'))return;
  const dialog=document.createElement('dialog');
  dialog.className='presence-network';
  dialog.setAttribute('aria-label','Presence places');
  const style=document.createElement('link');
  style.rel='stylesheet';style.href='/ballroom/places.css';
  const label=document.createElement('h2');
  label.textContent='Places';
  const close=document.createElement('button');
  close.textContent='Keep editing here';close.onclick=()=>dialog.close();
  dialog.append(label,close);document.body.append(style,dialog);
  dialog.onclose=()=>{dialog.remove();style.remove();};
  dialog.showModal();
  try{
    const response=await fetch('/api/worlds',{cache:'no-store'});
    if(!response.ok)throw Error();
    const {worlds}=await response.json();
    for(const lot of worlds.filter(l=>l.visibility==='public')){
      const choice=document.createElement('button');
      choice.textContent=lot.title;choice.dataset.lot=lot.id;
      choice.onclick=()=>{dialog.close();returnToShared(lot.id);};
      dialog.insertBefore(choice,close);
    }
  }catch{label.textContent='Places are offline';}
}
