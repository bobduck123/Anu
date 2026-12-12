// Both Chromium contexts use generated audio as their only microphone input.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {createInterface} from "node:readline";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {once} from "node:events";

const root=fileURLToPath(new URL("../",import.meta.url));
const chromium=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright").chromium;
const scratch=mkdtempSync(path.join(tmpdir(),"realm-voice-test-"));
const sampleFile=path.join(scratch,"reference.wav");
const samples=48000*3,pcm=Buffer.alloc(44+samples*2);
pcm.write("RIFF",0);pcm.writeUInt32LE(36+samples*2,4);pcm.write("WAVEfmt ",8);
pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(48000,24);
pcm.writeUInt32LE(96000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write("data",36);pcm.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++)pcm.writeInt16LE(Math.round(7000*Math.sin(i*2*Math.PI*440/48000)),44+i*2);
writeFileSync(sampleFile,pcm);
const child=spawn(process.execPath,["server/cli.mjs","--port","0","--db",path.join(scratch,"state.sqlite")],{
  cwd:root,env:{...process.env,REALM_EDITOR_INVITE:"local-voice-proof"},stdio:["ignore","pipe","pipe"],windowsHide:true});
let browser;
try{
  const lines=createInterface({input:child.stdout});let stderr="";child.stderr.on("data",c=>stderr+=String(c));
  const origin=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error("Realm startup timeout")),10000);
    child.once("exit",()=>{clearTimeout(timer);no(Error(stderr.slice(-1000)));});
    lines.on("line",line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);ok(m[0]);}});
  });
  browser=await chromium.launch({args:["--use-angle=d3d11","--ignore-gpu-blocklist","--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream","--use-file-for-fake-audio-capture="+sampleFile,"--autoplay-policy=no-user-gesture-required",
    "--disable-background-timer-throttling","--disable-renderer-backgrounding"]});
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({viewport:{width:760,height:450},permissions:["microphone"]})));
  const [a,b]=await Promise.all(contexts.map(c=>c.newPage()));
  const errors=[];
  for(const p of [a,b])p.on("pageerror",e=>errors.push(e.message));
  await Promise.all([a,b].map(p=>p.goto(origin+"/?lot=doltone&profile=performance&capture=1")));
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.realm?.peers.length===1,{},{timeout:90000})));
  const flower=await a.evaluate(async()=>{
    const layers=window.realm.place.scene;
    function textureInfo(){
      let found;
      layers.traverse(o=>{if(o.isInstancedMesh && /rose/.test(o.name) && o.material?.map?.image?.width)found={drawnInstances:o.count,embeddedImageWidth:o.material.map.image.width};});
      return found;
    }
    for(let i=0;i<35;i++){const result=textureInfo();if(result)return result;await new Promise(ok=>setTimeout(ok,200));}
    return null;
  });
  assert.ok(flower?.drawnInstances>0,"Expected a loaded textured GLB in the actual venue layer");
  for(const p of [a,b]){
    assert.equal(await p.evaluate(()=>window.realm.voice.links.size),0);
    await p.getByRole("button",{name:"Experience settings"}).click();
  }
  await a.getByRole("button",{name:"Join spatial voice"}).click();
  await a.waitForFunction(()=>window.realm.voice.stream?.active);
  assert.equal(await b.evaluate(()=>Boolean(window.realm.voice.stream)),false);
  assert.equal(await a.evaluate(()=>window.realm.voice.links.size),0);
  await b.getByRole("button",{name:"Join spatial voice"}).click();
  const audioReady=async p=>{
    await p.waitForFunction(()=>[...window.realm.voice.links.values()].some(link=>link.pc.connectionState==="connected" && link.pan),{},{timeout:25000});
    for(let attempt=0;attempt<50;attempt++){
      const active=await p.evaluate(async()=>{
        const link=[...window.realm.voice.links.values()][0];
        if(!link)return false;
        if(!window.proofAnalyser){
          window.proofAnalyser=window.realm.voice.ctx.createAnalyser();
          link.source.connect(window.proofAnalyser);
        }
        const pcm=new Float32Array(window.proofAnalyser.fftSize);
        window.proofAnalyser.getFloatTimeDomainData(pcm);
        window.proofPeak=Math.max(window.proofPeak??0,...pcm.map(Math.abs));
        const reports=[...(await link.pc.getStats()).values()];
        return reports.some(r=>r.type==="inbound-rtp" && r.kind==="audio" && r.packetsReceived>8) && window.proofPeak>.0002;
      });
      if(active)return;
      await new Promise(ok=>setTimeout(ok,200));
    }
    const diagnostic=await p.evaluate(async()=>{
      const link=[...window.realm.voice.links.values()][0];
      const reports=[...(await link.pc.getStats()).values()].filter(r=>["inbound-rtp","outbound-rtp","media-source"].includes(r.type));
      return {peak:window.proofPeak,ctx:window.realm.voice.ctx.state,track:link.pc.getReceivers()[0]?.track?.muted,reports:reports.map(({kind,type,audioLevel,totalAudioEnergy,packetsReceived,packetsSent,totalSamplesReceived,totalSamplesDuration,bytesReceived})=>
        ({kind,type,audioLevel,totalAudioEnergy,packetsReceived,packetsSent,totalSamplesReceived,totalSamplesDuration,bytesReceived}))};
    });
    throw Error("Synthetic audio energy did not reach the remote stream. "+JSON.stringify(diagnostic));
  };
  await Promise.all([audioReady(a),audioReady(b)]);
  const results=await Promise.all([a,b].map(p=>p.evaluate(async()=>{
    const link=[...window.realm.voice.links.values()][0],stats=[...(await link.pc.getStats()).values()];
    const incoming=stats.find(r=>r.type==="inbound-rtp"&&r.kind==="audio");
    const outgoing=stats.find(r=>r.type==="outbound-rtp"&&r.kind==="audio");
    const transport=stats.find(r=>r.type==="transport"),selected=stats.find(r=>r.id===transport?.selectedCandidatePairId);
    const candidate=stats.find(r=>r.id===selected?.localCandidateId);
    return {remoteAudioPackets:incoming.packetsReceived,sentAudioPackets:outgoing.packetsSent,receivedAudioEnergy:incoming.totalAudioEnergy,receivedPcmPeak:window.proofPeak,
      panning:link.pan.panningModel,audioContext:window.realm.voice.ctx.state,iceServers:link.pc.getConfiguration().iceServers.length,candidateType:candidate?.candidateType};
  })));
  assert.ok(results.every(r=>r.iceServers===0 && r.remoteAudioPackets>0 && r.panning==="HRTF"));
  // Refresh contextual peer controls after the remote consent event.
  await a.getByRole("button",{name:"Experience settings"}).click();await a.getByRole("button",{name:"Experience settings"}).click();
  await a.getByRole("button",{name:/^Mute /}).click();
  assert.equal(await a.evaluate(()=>[...window.realm.voice.links.values()][0].volume.gain.value),0);
  await a.getByRole("button",{name:/^Unmute /}).click();
  assert.equal(await a.evaluate(()=>[...window.realm.voice.links.values()][0].volume.gain.value),1);
  await a.getByRole("button",{name:"Leave spatial voice"}).click();
  await b.waitForFunction(()=>window.realm.voice.links.size===0);
  assert.equal(await a.evaluate(()=>window.realm.voice.stream),null);
  assert.deepEqual(errors,[]);
  const result={browser:browser.version(),microphones:"two fake inputs from generated PCM",beforeMutualOptInConnections:0,
    sessions:results,muteGain:0,unmuteGain:1,remoteLinksAfterLeave:0,embeddedRose:flower,pageErrors:errors,physicalListening:"unverified"};
  if(process.env.REALM_EVIDENCE){mkdirSync(process.env.REALM_EVIDENCE,{recursive:true});writeFileSync(path.join(process.env.REALM_EVIDENCE,"voice-and-embedded-texture.json"),JSON.stringify(result,null,2));}
  console.log(JSON.stringify(result));
} finally{
  await browser?.close();
  if(child.exitCode===null){const stopped=once(child,"exit");child.kill();await stopped;}
  rmSync(scratch,{recursive:true,force:true});
}
