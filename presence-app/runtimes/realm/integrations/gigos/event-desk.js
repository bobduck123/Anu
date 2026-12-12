import {privateDesignLayout,applyToPrivateDesign} from '/layout.js';
import {photoDesk} from '/photos-desk.js';
import {realmOrigin as origin} from '/realm-origin.js';
const parent=window.opener;
const at=id=>document.getElementById(id),status=m=>at('status').textContent=m;
async function api(path,method='GET',data){
  const response=await fetch('/api/'+path,{method,headers:{'x-gigos-demo':'1','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const result=await response.json();if(!response.ok)throw Error(result.error??'Event request failed.');return result;
}
let layout;
const photos=photoDesk({api,origin,opener:parent,notice:status});
async function refresh(id){
  const picker=at('events'),{designs}=await api('designs');picker.replaceChildren(new Option('New wedding event',''));
  designs.forEach(d=>picker.add(new Option(d.title+' · v'+d.version,d.id)));picker.value=id??'';
  at('studio').href=picker.value?'/?design='+encodeURIComponent(picker.value):'/';
  await photos.refresh();
}
async function design(){
  const id=at('events').value;if(!id)return {doc:(await api('presets/wedding')).design};
  return api('designs/'+encodeURIComponent(id));
}
window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==origin)return;
  if(e.data?.type==='presence.photo.surfaces'){photos.configure(e.data);return;}
  if(e.data?.type!=='presence.layout')return;
  layout=e.data.layout;at('receive').disabled=false;at('send').disabled=false;status('Ballroom connected.');
});
at('events').onchange=()=>refresh(at('events').value).catch(e=>status(e.message));
at('receive').onclick=async()=>{try{
  const current=await design(),next=applyToPrivateDesign(current.doc,layout),id=at('events').value;
  const result=id?await api('designs/'+id,'PUT',{design:next.design,baseVersion:current.design.version,note:'Furniture position handoff from Presence'}):
    await api('designs','POST',{design:next.design,note:'Furniture position handoff from Presence'});
  await refresh(result.design.id);status(next.count+' matching objects saved. Private event version '+result.design.version+'.');
}catch(e){status(e.message);}};
at('send').onclick=async()=>{try{const current=await design();parent?.postMessage({type:'gigos.layout',layout:privateDesignLayout(current.doc)},origin);status('Review the proposed edits in the ballroom.');}catch(e){status(e.message);}};
try{if(!(await api('me')).user)await api('session','POST',{userId:'u-client'});await refresh();
  status(parent?'Connecting to the ballroom…':'Open this desk from the ballroom to exchange a layout.');
  parent?.postMessage({type:'gigos.ready'},origin);
}catch(e){status(e.message);}
