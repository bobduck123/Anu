// Audio leaves the browser only after the person explicitly joins voice.
export class SpatialVoice {
  constructor(self,send,notice){this.self=self;this.send=send;this.notice=notice;this.links=new Map();this.blocked=new Set();this.peers=[];this.head=[0,0,0];this.epoch=0;}
  async enable(){
    const epoch=++this.epoch;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
    if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());return;}
    try{
      this.ctx=new AudioContext();await this.ctx.resume();this.stream=stream;
      await this.send('voice',{enabled:true});this.update(this.peers);
    }catch(err){await this.stop(false);throw err;}
  }
  async stop(notify=true){
    this.epoch++;
    const had=this.stream;
    this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;
    for(const [id] of this.links)this.drop(id);
    if(this.ctx){await this.ctx.close().catch(()=>{});this.ctx=null;}
    if(had&&notify)await this.send('voice',{enabled:false}).catch(()=>{});
  }
  drop(id){const link=this.links.get(id);if(!link)return;link.pc.close();link.source?.disconnect();link.pan?.disconnect();if(link.audio)link.audio.srcObject=null;this.links.delete(id);}
  mute(id){if(this.blocked.has(id))this.blocked.delete(id);else this.blocked.add(id);this.update(this.peers);}
  update(peers){
    this.peers=peers;
    for(const [id] of this.links)if(!peers.some(p=>p.id===id&&p.voice))this.drop(id);
    if(!this.stream)return;
    for(const peer of peers.filter(p=>p.voice)){
      if(!this.links.has(peer.id)&&this.self<peer.id){
        const link=this.connection(peer.id);link.pc.createOffer().then(async offer=>{
          await link.pc.setLocalDescription(offer);await this.send('signal',{to:peer.id,description:link.pc.localDescription.toJSON()});
        }).catch(()=>this.drop(peer.id));
      }
      const link=this.links.get(peer.id);
      if(link?.pan){link.pan.setPosition(...peer.position);link.volume.gain.value=this.blocked.has(peer.id)?0:1;}
    }
  }
  pose(position,yaw){
    this.head=position;const listener=this.ctx?.listener;
    listener?.setPosition?.(...position);listener?.setOrientation?.(-Math.sin(yaw),0,-Math.cos(yaw),0,1,0);
  }
  connection(id){
    let link=this.links.get(id);if(link)return link;
    const pc=new RTCPeerConnection({iceServers:[]});link={pc,pending:[]};this.links.set(id,link);
    for(const track of this.stream.getTracks())pc.addTrack(track,this.stream);
    pc.onicecandidate=e=>{if(e.candidate)this.send('signal',{to:id,candidate:e.candidate.toJSON()}).catch(()=>{});};
    pc.ontrack=e=>{
      if(!this.ctx)return;
      const audio=new Audio();audio.srcObject=e.streams[0];audio.muted=true;void audio.play().catch(()=>{});link.audio=audio;
      link.source=this.ctx.createMediaStreamSource(e.streams[0]);link.pan=this.ctx.createPanner();link.pan.panningModel='HRTF';link.pan.refDistance=2;link.pan.maxDistance=30;
      link.volume=this.ctx.createGain();link.source.connect(link.pan).connect(link.volume).connect(this.ctx.destination);this.update(this.peers);
    };
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')this.drop(id);};
    return link;
  }
  async receive({from,description,candidate}){
    if(!this.stream)return;
    const link=this.connection(from),pc=link.pc;
    if(description){
      await pc.setRemoteDescription(description);
      for(const ice of link.pending)await pc.addIceCandidate(ice);link.pending=[];
      if(description.type==='offer'){
        await pc.setLocalDescription(await pc.createAnswer());await this.send('signal',{to:from,description:pc.localDescription.toJSON()});
      }
    }else if(candidate){if(pc.remoteDescription)await pc.addIceCandidate(candidate);else if(link.pending.length<32)link.pending.push(candidate);}
  }
}
