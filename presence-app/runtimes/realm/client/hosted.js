import {createClient} from '@supabase/supabase-js';

// Visitor-only preview. No database writes, login session or saved movement.
const actor={id:crypto.randomUUID(),name:'Visitor'};
let client,channelPrefix;
async function read(name){
  const response=await fetch('/realm/'+name);
  if(!response.ok)throw Error('Could not load the realm.');
  return response.json();
}
export async function api(path){
  if(path==='/api/session'){
    const {url,key,room}=await read('connection.json');
    channelPrefix=room;
    client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    return {actor,authority:'visitor',connections:true};
  }
  if(path==='/api/worlds')return read('places.json');
  const id=path.match(/^\/api\/worlds\/([a-z0-9-]+)$/)?.[1];
  if(!id)throw Error('Visitor access only.');
  return {world:await read(id+'.json'),actor,revision:1,permissions:{edit:false}};
}

export function subscribe(app,id,place){
  const channel=client.channel(channelPrefix+'-'+id);
  const peers=new Map();
  let closed=false,last={position:place.eye.toArray(),yaw:place.yaw};
  function refresh(){
    app.peers=[...peers.values()];
    place.setPeers(app.peers,actor.id);
    app.updateStatus();
  }
  function send(event){
    if(!closed&&app.connected)void channel.send({type:'broadcast',event,payload:{id:actor.id,...last}});
  }
  channel.on('broadcast',{event:'pose'},({payload:p})=>{
    if(closed||typeof p?.id!=='string'||!/^[a-f0-9-]{36}$/.test(p.id)||p.id===actor.id||
       !Array.isArray(p.position)||p.position.length!==3||!p.position.every(v=>Number.isFinite(v)&&Math.abs(v)<100000)||
       !Number.isFinite(p.yaw)||(!peers.has(p.id)&&peers.size>=48))return;
    peers.set(p.id,{id:p.id,position:p.position,yaw:p.yaw,seen:Date.now()});
    refresh();
  }).on('broadcast',{event:'leave'},({payload})=>{
    if(!closed&&peers.delete(payload?.id))refresh();
  }).subscribe(status=>{
    if(closed)return;
    app.connected=status==='SUBSCRIBED';
    if(!app.connected)peers.clear();
    refresh();
    send('pose');
  });
  const timer=setInterval(()=>{
    for(const [key,p] of peers)if(Date.now()-p.seen>9000)peers.delete(key);
    if(peers.size!==app.peers.length)refresh();
    send('pose');
  },3000);
  return {
    pose(position,yaw){last={position,yaw};send('pose');},
    close(){
      if(closed)return;
      send('leave');closed=true;clearInterval(timer);
      void client.removeChannel(channel);
    }
  };
}
