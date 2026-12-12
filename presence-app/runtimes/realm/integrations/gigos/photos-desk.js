// Runs on the GigOS origin. Photo IDs, event IDs and owner cookies stay here.
const INTERVAL = 1800;
const mediaId = /^m-[a-f0-9]{16}$/;
export function approvedPhotoRows(rows) {
  return rows.filter(row=>mediaId.test(row.id) && row.status==="approved" && row.consent===true && ["image/jpeg","image/png"].includes(row.mime));
}
export function photoDesk({api,origin,opener,notice}) {
  const el=id=>document.getElementById(id);
  const section=el("presentation"),photos=el("approved"),surface=el("surface"),show=el("preview-photo");
  let channel, selected, timer, run=0, refreshCount=0;
  const send=(message,transfer=[])=>opener?.postMessage({...message,channel},origin,transfer);
  function clear(notify=true) {
    selected=null;run++;clearInterval(timer);
    if(notify && channel)send({type:"gigos.photo.clear"});
  }
  async function list(event) {
    const result=await api("designs/"+encodeURIComponent(event)+"/media?status=approved");
    return approvedPhotoRows(result.media);
  }
  async function refresh() {
    clear();
    const generation=++refreshCount, event=el("events").value;
    show.disabled=true;photos.replaceChildren();
    if(!event || !channel || !surface.value)return;
    try {
      const rows=await list(event);
      if(generation!==refreshCount || event!==el("events").value)return;
      rows.forEach((row,i)=>photos.add(new Option(`Approved photo ${i+1} · ${row.width} × ${row.height}`,row.id)));
      if(!rows.length)photos.add(new Option("No approved photos",""));
      show.disabled=!rows.length;
    } catch(err){notice(err.message);}
  }
  function configure(data) {
    clear();channel=data.channel;
    surface.replaceChildren();
    for(const item of data.surfaces??[])surface.add(new Option(item.label,item.id));
    section.hidden=!channel;void refresh();
  }
  async function authorized(current) {
    if(!current || el("events").value!==current.event || !channel || opener?.closed)return false;
    return (await list(current.event)).some(photo=>photo.id===current.photo);
  }
  show.onclick=async()=>{
    clear();
    const current={event:el("events").value,photo:photos.value,surface:surface.value},generation=run;
    if(!current.event || !current.surface || !mediaId.test(current.photo))return;
    let bitmap;
    try {
      if(!await authorized(current))throw Error("This photo is unavailable for presentation.");
      const response=await fetch("/api/media/"+current.photo,{cache:"no-store",credentials:"same-origin"});
      if(!response.ok || !["image/jpeg","image/png"].includes(response.headers.get("content-type")))throw Error("The photo could not be opened.");
      const source=await createImageBitmap(await response.blob());
      try {
        const scale=Math.min(1,768/Math.max(source.width,source.height));
        const small=new OffscreenCanvas(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
        small.getContext("2d").drawImage(source,0,0,small.width,small.height);
        bitmap=await createImageBitmap(small,{imageOrientation:"flipY"});
      } finally {source.close();}
      if(generation!==run || !await authorized(current) || generation!==run)throw Error("The selected photo or event changed.");
      selected=current;
      send({type:"gigos.photo.preview",surface:current.surface,image:bitmap},[bitmap]);bitmap=null;
      notice("Photo placed in the private ballroom. Keep the event desk open during presentation.");
      let checking=false;
      timer=setInterval(async()=>{
        if(checking)return;
        checking=true;
        try {
          if(selected!==current)return;
          const ok=await authorized(current);
          if(selected!==current)return;
          if(!ok)throw Error("Photo approval or access changed.");
          send({type:"gigos.photo.renew",surface:current.surface});
        } catch(err){if(selected===current){clear();notice(err.message);void refresh();}}
        finally {checking=false;}
      },INTERVAL);
    } catch(err){bitmap?.close();if(generation===run){clear();notice(err.message);}}
  };
  el("clear-photo").onclick=()=>{clear();notice("Private presentation cleared.");};
  el("refresh-photos").onclick=()=>void refresh();
  surface.onchange=photos.onchange=()=>clear();
  window.addEventListener("pagehide",()=>clear());
  return {configure,refresh};
}
